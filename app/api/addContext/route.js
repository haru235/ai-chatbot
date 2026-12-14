import { NextResponse } from "next/server";
import { getSignedInUser } from "@/app/api/auth";
import { supabase } from "@/app/api/clients";
import { documentsFromNote, documentsFromPage } from "@/app/api/chunking";
import { getEmbeddings } from "@/app/api/embedding";
import { UserError, messageForUser } from "@/app/api/errors";
import { processHTML } from "@/app/api/htmlToText";
import { fetchWebPage } from "@/app/api/safeFetch";
import { streamJsonLines } from "@/app/api/stream";
import { takeQuota } from "@/app/api/usage";
import { LIMITS } from "@/app/limits";
import { isValidHttpUrl } from "@/app/utils";

const EMBED_BATCH = 20; // pieces embedded per OpenAI request

// POST: adds a note or a web page as new knowledge, or, with contextId,
// replaces an existing one: new text for a note, a fresh copy of the page for
// a web page. Streams { percentage } lines, then { done, contextId }, or
// { error } with a message for the user.
export async function POST(req) {
  const user = await getSignedInUser(req);
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "That request couldn't be read." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const isUrl = body.isUrl === true;
  const contextId = body.contextId ?? null;
  if (contextId !== null && !/^[0-9a-f-]{36}$/i.test(String(contextId))) {
    return NextResponse.json({ error: "That knowledge no longer exists." }, { status: 404 });
  }

  return streamJsonLines(async (send) => {
    let created = null; // a context this request made, removed again if saving fails
    try {
      // Check sizes and the daily limit before any OpenAI cost
      if (!isUrl && text.length > LIMITS.noteChars) {
        throw new UserError(`Notes can be up to ${LIMITS.noteChars.toLocaleString("en-US")} characters. Try splitting it into smaller notes.`);
      }
      if (!(await takeQuota(user.uid, "addition", LIMITS.additionsPerDay))) {
        throw new UserError(`You've reached today's limit of ${LIMITS.additionsPerDay} additions and edits. It resets at midnight UTC.`);
      }

      const context = contextId
        ? await getOwnContext(contextId, user.uid)
        : await findOrCreateContext(text, isUrl, user.uid);
      if (context.created) created = context;

      // A web page is always read again from its address; a note uses the new text
      const input = context.kind === "url" ? context.source : text;
      if (!input) throw new UserError("Please enter some text.");
      const pieces = context.kind === "url"
        ? [...documentsFromPage(processHTML(await fetchWebPage(input)), input)]
        : [...documentsFromNote(input, user.name)];
      const usable = pieces.filter((piece) => piece.content.split(" ").length >= 2);
      if (usable.length === 0) throw new UserError("No readable text was found.");
      if (usable.length > LIMITS.piecesPerContext) {
        throw new UserError(`That's too long to add: it would make ${usable.length} pieces, and the limit is ${LIMITS.piecesPerContext}. Try a shorter note or a more specific page.`);
      }

      // Embed everything first, so a failure leaves the saved copy as it was
      const rows = [];
      for (let i = 0; i < usable.length; i += EMBED_BATCH) {
        const batch = usable.slice(i, i + EMBED_BATCH);
        const embeddings = await getEmbeddings(batch.map((piece) => piece.content));
        batch.forEach((piece, j) => rows.push({
          content: piece.content,
          embedding: embeddings[j],
          metadata: { source: piece.metadata.source, by: user.uid },
          context_id: context.id,
        }));
        send({ percentage: Math.round((rows.length / usable.length) * 90) });
      }

      await replaceContextDocuments(context, input, rows);
      created = null; // saved: keep it
      console.log(`Saved ${rows.length} pieces for context ${context.id}`);
      send({ percentage: 100, done: true, contextId: context.id });
    } catch (error) {
      console.error("Error saving knowledge:", error);
      // A context made by this request but never filled would show up empty
      if (created) {
        const { error: cleanupError } = await supabase.from("contexts").delete().eq("id", created.id);
        if (cleanupError) console.error("Couldn't remove the unfinished context:", cleanupError);
      }
      send({ error: messageForUser(error, "Couldn't save that. Please try again.") });
    }
  });
}

// The user's own context with this id
async function getOwnContext(id, userId) {
  const { data, error } = await supabase
    .from("contexts")
    .select("id, kind, source")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new UserError("That knowledge no longer exists.");
  return data;
}

// Creates a context for new input. Adding a web page the user already added
// refreshes that one instead of making a second copy.
async function findOrCreateContext(input, isUrl, userId) {
  if (!input) throw new UserError(isUrl ? "Enter a web page address." : "Please enter some text.");

  if (isUrl) {
    if (!isValidHttpUrl(input)) throw new UserError("That address should start with http:// or https://.");
    const { data: existing, error } = await supabase
      .from("contexts")
      .select("id, kind, source")
      .eq("user_id", userId)
      .eq("kind", "url")
      .eq("source", input)
      .maybeSingle();
    if (error) throw error;
    if (existing) return existing;
  }

  const { data, error } = await supabase
    .from("contexts")
    .insert(isUrl
      ? { user_id: userId, kind: "url", source: input }
      : { user_id: userId, kind: "text", title: noteTitle(input), content: input })
    .select("id, kind, source")
    .single();
  if (error) throw error;
  return { ...data, created: true };
}

// Swaps the context's searchable pieces for new ones, and saves the note's
// latest text.
async function replaceContextDocuments(context, input, rows) {
  const { error: deleteError } = await supabase.from("documents").delete().eq("context_id", context.id);
  if (deleteError) throw deleteError;
  const { error: insertError } = await supabase.from("documents").insert(rows);
  if (insertError) throw insertError;

  const changes = { updated_at: new Date().toISOString() };
  if (context.kind === "text") Object.assign(changes, { title: noteTitle(input), content: input });
  const { error } = await supabase.from("contexts").update(changes).eq("id", context.id);
  if (error) throw error;
}

// The first line of a note, shortened, as its title in the list
function noteTitle(text) {
  const first = text.split("\n").map((line) => line.trim()).find(Boolean) || "Note";
  return first.length > 80 ? `${first.slice(0, 77)}...` : first;
}

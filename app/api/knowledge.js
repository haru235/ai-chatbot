import { supabase } from "@/app/api/clients";
import { getEmbeddings } from "@/app/api/embedding";
import { UserError, isOutOfCredit, messageForUser } from "@/app/api/errors";
import { knowledgeChanged } from "@/app/api/stats";
import { streamJsonLines } from "@/app/api/stream";
import { takeQuota } from "@/app/api/usage";
import { LIMITS } from "@/app/limits";

// Saving knowledge (a note, a web page or an uploaded file), shared by the
// routes that add it. A context is one thing the user added; its searchable
// pieces are rows in "documents" that point to it.

const EMBED_BATCH = 20; // pieces embedded per OpenAI request
const DELETE_BATCH = 50; // pieces deleted per request, as their ids go in its address

// Streams the saving of knowledge: { percentage } lines, then
// { done, contextId }, or { error } with a message for the user.
// `prepare(keep)` finds or creates the context and returns
// { context, pieces, text }; it passes a context it created to keep(), so the
// context is removed again if saving fails.
export function saveKnowledge(user, prepare) {
  return streamJsonLines(async (send) => {
    let created = null;
    try {
      if (!(await takeQuota(user.uid, "addition", LIMITS.additionsPerDay))) {
        throw new UserError(`You've reached today's limit of ${LIMITS.additionsPerDay} additions and edits. It resets at midnight UTC.`);
      }
      const { context, pieces, text } = await prepare((context) => {
        if (context.created) created = context;
        return context;
      });

      // Embed everything first, so a failure leaves the saved copy as it was
      const rows = await embedPieces(user.uid, context, usablePieces(pieces), (share) => send({ percentage: Math.round(share * 90) }));
      await replaceDocuments(context, text, rows);
      created = null; // saved: keep it
      await knowledgeChanged(user.uid);
      console.log(`Saved ${rows.length} pieces for context ${context.id}`);
      send({ percentage: 100, done: true, contextId: context.id });
    } catch (error) {
      console.error("Error saving knowledge:", error);
      if (created) {
        const { error: cleanupError } = await supabase.from("contexts").delete().eq("id", created.id);
        if (cleanupError) console.error("Couldn't remove the unfinished context:", cleanupError);
      }
      send({
        error: isOutOfCredit(error)
          ? "Adding knowledge isn't available right now. Please try again later."
          : messageForUser(error, "Couldn't save that. Please try again."),
      });
    }
  });
}

// The pieces worth searching. Throws a UserError if there are none, or too many.
export function usablePieces(pieces) {
  const usable = pieces.filter((piece) => piece.content.split(" ").length >= 2);
  if (usable.length === 0) throw new UserError("No readable text was found.");
  if (usable.length > LIMITS.piecesPerContext) {
    throw new UserError(`That's too long to add: it would make ${usable.length} pieces, and the limit is ${LIMITS.piecesPerContext}. Try something shorter.`);
  }
  return usable;
}

// The context's rows for "documents": its pieces with their embeddings.
// onProgress gets the share done so far, up to 1.
export async function embedPieces(userId, context, pieces, onProgress = () => {}) {
  const rows = [];
  for (let i = 0; i < pieces.length; i += EMBED_BATCH) {
    const batch = pieces.slice(i, i + EMBED_BATCH);
    const embeddings = await getEmbeddings(batch.map((piece) => piece.content));
    batch.forEach((piece, j) => rows.push({
      content: piece.content,
      embedding: embeddings[j],
      metadata: { source: piece.metadata.source, by: userId, kind: context.kind },
      context_id: context.id,
    }));
    onProgress(rows.length / pieces.length);
  }
  return rows;
}

// Whether a string could be a context id (a UUID), before asking the database
export function isContextId(id) {
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id);
}

// The user's own context with this id
export async function getOwnContext(id, userId) {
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

// The context for a new note, web page or file. Adding a web page or a file
// the user already added (same address or file name) replaces that one
// instead of making a second copy.
export async function findOrCreateContext(userId, kind, { text, source }) {
  if (kind !== "text") {
    const { data: existing, error } = await supabase
      .from("contexts")
      .select("id, kind, source")
      .eq("user_id", userId)
      .eq("kind", kind)
      .eq("source", source)
      .maybeSingle();
    if (error) throw error;
    if (existing) return existing;
  }

  const row = { user_id: userId, kind };
  if (kind === "text") Object.assign(row, { title: noteTitle(text), content: text });
  else if (kind === "file") Object.assign(row, { title: source, source });
  else row.source = source;

  const { data, error } = await supabase.from("contexts").insert(row).select("id, kind, source").single();
  if (error) throw error;
  return { ...data, created: true };
}

// Swaps the context's searchable pieces for new ones, and saves a note's
// latest text. The new pieces go in before the old ones are deleted, so a
// failure in between never leaves the bot without them.
export async function replaceDocuments(context, text, rows) {
  const { data: old, error: oldError } = await supabase.from("documents").select("id").eq("context_id", context.id);
  if (oldError) throw oldError;
  const { error: insertError } = await supabase.from("documents").insert(rows);
  if (insertError) throw insertError;
  const ids = (old ?? []).map((row) => row.id);
  for (let i = 0; i < ids.length; i += DELETE_BATCH) {
    const { error: deleteError } = await supabase.from("documents").delete().in("id", ids.slice(i, i + DELETE_BATCH));
    if (deleteError) throw deleteError;
  }

  const now = new Date().toISOString();
  const changes = { updated_at: now };
  if (context.kind === "text") Object.assign(changes, { title: noteTitle(text), content: text });
  if (context.kind === "url") Object.assign(changes, { checked_at: now, failing_since: null });
  const { error } = await supabase.from("contexts").update(changes).eq("id", context.id);
  if (error) throw error;
}

// The first line of a note, shortened, as its title in the list
function noteTitle(text) {
  const first = text.split("\n").map((line) => line.trim()).find(Boolean) || "Note";
  return first.length > 80 ? `${first.slice(0, 77)}...` : first;
}

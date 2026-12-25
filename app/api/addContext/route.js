import { getSignedInUser } from "@/app/api/auth";
import { documentsFromNote, documentsFromPage } from "@/app/api/chunking";
import { UserError } from "@/app/api/errors";
import { jsonError, readJsonBody, signInFirst, unreadable } from "@/app/api/http";
import { processHTML } from "@/app/api/htmlToText";
import { findOrCreateContext, getOwnContext, isContextId, saveKnowledge } from "@/app/api/knowledge";
import { fetchWebPage } from "@/app/api/safeFetch";
import { LIMITS } from "@/app/limits";
import { isValidHttpUrl } from "@/app/utils";

// POST: adds a note ({ text }) or a web page ({ text: address, isUrl: true }),
// or, with contextId, replaces existing knowledge: new text for a note, a
// fresh copy of the page for a web page. Streams progress (see saveKnowledge).
export async function POST(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();

  const body = await readJsonBody(req);
  if (!body) return unreadable();
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const isUrl = body.isUrl === true;
  const contextId = body.contextId ?? null;
  if (contextId !== null && !isContextId(contextId)) return jsonError("That knowledge no longer exists.", 404);
  if (!isUrl && text.length > LIMITS.noteChars) {
    return jsonError(`Notes can be up to ${LIMITS.noteChars.toLocaleString("en-US")} characters. Try splitting it into smaller notes.`, 400);
  }
  if (!contextId && !text) {
    return jsonError(isUrl ? "Enter a web page address." : "Please enter some text.", 400);
  }
  if (!contextId && isUrl && !isValidHttpUrl(text)) {
    return jsonError("That address should start with http:// or https://.", 400);
  }

  return saveKnowledge(user, async (keep) => {
    const context = keep(contextId
      ? await getOwnContext(contextId, user.uid)
      : await findOrCreateContext(user.uid, isUrl ? "url" : "text", { text, source: text }));

    if (context.kind === "url") {
      // A web page is always read again from its address
      const html = await fetchWebPage(context.source); // size, time and private-address limits: see safeFetch.js
      return { context, pieces: [...documentsFromPage(processHTML(html, context.source), context.source)] };
    }
    if (context.kind === "file") throw new UserError("To update a file, upload it again.");
    if (!text) throw new UserError("Please enter some text.");
    return { context, text, pieces: [...documentsFromNote(text, "note")] };
  });
}

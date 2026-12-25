import { getSignedInUser } from "@/app/api/auth";
import { messageForUser } from "@/app/api/errors";
import { FILE_TOO_BIG, piecesFromFile } from "@/app/api/fileText";
import { jsonError, signInFirst } from "@/app/api/http";
import { findOrCreateContext, saveKnowledge } from "@/app/api/knowledge";
import { LIMITS } from "@/app/limits";

// POST (multipart form with a "file" field): adds an uploaded PDF, Word, text,
// Markdown or picture file as knowledge. Uploading a file with the same name
// again replaces it. The file itself isn't kept, only its text. Streams
// progress (see saveKnowledge).
export async function POST(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();

  // Refuse oversized uploads before reading them
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > LIMITS.fileBytes + 64 * 1024) {
    return jsonError(FILE_TOO_BIG, 413);
  }

  let file;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return jsonError("That upload couldn't be read.", 400);
  }
  if (!file || typeof file === "string") return jsonError("Choose a file to upload.", 400);

  // Read the file first, so a file that can't be used doesn't count toward
  // the daily limit or leave anything behind. Scans and photos are only
  // checked here; their text recognition costs money, so it runs after the
  // daily limit check, inside saveKnowledge.
  let title, pieces, recognize;
  try {
    ({ title, pieces, recognize } = await piecesFromFile(file));
  } catch (error) {
    console.error("Error reading an upload:", error);
    return jsonError(messageForUser(error, "That file couldn't be read."), 400);
  }

  return saveKnowledge(user, async (keep) => {
    if (recognize) pieces = await recognize();
    const context = keep(await findOrCreateContext(user.uid, "file", { source: title }));
    return { context, pieces };
  });
}

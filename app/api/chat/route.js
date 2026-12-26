import { cleanBot, SAMPLE_BOT, SAMPLE_NOTE } from "@/app/bot";
import { LIMITS } from "@/app/limits";
import { getSignedInUser } from "@/app/api/auth";
import { readChat, streamAnswer } from "@/app/api/answer";
import { messageForUser } from "@/app/api/errors";
import { jsonError, readJsonBody, signInFirst, unreadable } from "@/app/api/http";
import { returnQuota, takeQuota } from "@/app/api/usage";

// The sample's knowledge, in the shape of a search result. It's short, so
// it's given whole instead of searched.
const SAMPLE_DOCUMENTS = [{ content: SAMPLE_NOTE, metadata: { source: "the sample coffee shop" }, similarity: null }];

// POST: answers the latest message in the owner's preview, with the setup the
// page sends, streaming one JSON object per line (see streamAnswer). The
// knowledge it found comes first, for "Why this answer?".
export async function POST(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();

  // Check the request and the daily limit before any OpenAI cost
  const body = await readJsonBody(req);
  if (!body) return unreadable();
  const chat = readChat(body);
  if (chat.error) return jsonError(chat.error, 400);
  try {
    if (!(await takeQuota(user.uid, "message", LIMITS.messagesPerDay))) {
      return jsonError(`You've reached today's limit of ${LIMITS.messagesPerDay} messages. It resets at midnight UTC.`, 429);
    }
  } catch (error) {
    return jsonError(messageForUser(error), 503);
  }

  // The built-in sample is the same for everyone and lives in the code;
  // otherwise it's the owner's own setup.
  const isSample = body.sample === true;
  return streamAnswer(req, {
    ownerId: user.uid,
    bot: cleanBot(isSample ? SAMPLE_BOT : body.bot),
    ...chat,
    documents: isSample ? SAMPLE_DOCUMENTS : undefined,
    showSources: true,
    onNoAnswer: () => returnQuota(user.uid, "message"),
  });
}

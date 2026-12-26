import { after } from "next/server";
import { cleanBot } from "@/app/bot";
import { LIMITS } from "@/app/limits";
import { readChat, streamAnswer } from "@/app/api/answer";
import { findPublished, forgetOldVisitors, visitorId } from "@/app/api/embed";
import { jsonError, readJsonBody, unreadable } from "@/app/api/http";
import { returnQuota, takeQuota } from "@/app/api/usage";

const UNAVAILABLE = "This chat isn't available right now. Please try again later.";

// POST: answers a visitor of a bot on its owner's website, streaming one JSON
// object per line like /api/chat, but without the knowledge it found, which is
// the owner's to see. No sign-in: the visitor's message counts toward the
// owner's daily messages, and toward the visitor's own daily share if the
// owner set one. The question shows in the owner's Stats.
export async function POST(req, { params }) {
  const { id } = await params;
  // Only the embed page on this site calls this; browsers always say where a
  // request comes from
  if (req.headers.get("origin") !== new URL(req.url).origin) return jsonError("Not allowed.", 403);

  let published;
  try {
    published = await findPublished(id);
  } catch (error) {
    console.error(error);
    return jsonError(UNAVAILABLE, 503);
  }
  if (!published) return jsonError("This chat has been turned off.", 404);

  const body = await readJsonBody(req);
  if (!body) return unreadable();
  const chat = readChat(body);
  if (chat.error) return jsonError(chat.error, 400);

  const limit = published.visitor_limit;
  const visitor = visitorId(id, req);

  // The visitor's share first, so a visitor at their limit doesn't use up the
  // owner's messages
  try {
    if (limit) {
      after(forgetOldVisitors);
      if (!(await takeQuota(visitor, "embed-message", limit))) {
        return jsonError("You've reached today's message limit for this chat. Please come back tomorrow.", 429);
      }
    }
    if (!(await takeQuota(published.user_id, "message", LIMITS.messagesPerDay))) {
      return jsonError("This chat has reached its limit for today. Please come back tomorrow.", 429);
    }
  } catch {
    return jsonError(UNAVAILABLE, 503);
  }

  return streamAnswer(req, {
    ownerId: published.user_id,
    bot: cleanBot(published.bot),
    ...chat,
    showSources: false,
    onNoAnswer: () => Promise.all([
      returnQuota(published.user_id, "message"),
      limit && returnQuota(visitor, "embed-message"),
    ]),
  });
}

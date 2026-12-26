import { NextResponse } from "next/server";
import { cleanBot } from "@/app/bot";
import { LIMITS } from "@/app/limits";
import { AUDIT_QUESTIONS, checkCoverage, cleanQuestions, likelyQuestions } from "@/app/api/audit";
import { getSignedInUser } from "@/app/api/auth";
import { UserError, isOutOfBudget, messageForUser } from "@/app/api/errors";
import { jsonError, readJsonBody, signInFirst, unreadable } from "@/app/api/http";
import { startOutage } from "@/app/api/outage";
import { returnQuota, takeQuota } from "@/app/api/usage";

const AVOID_MAX = 30;

// POST: checks how well the signed-in user's knowledge covers questions, as
// { results: [{ question, covered }] }. With { bot, avoid } it writes likely
// new questions for that setup; with { questions } it checks those again,
// after the knowledge changed. Nothing is saved, and Stats doesn't count them.
export async function POST(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();
  const body = await readJsonBody(req);
  if (!body) return unreadable();

  const again = cleanQuestions(body.questions, AUDIT_QUESTIONS);
  const bot = cleanBot(body.bot);
  if (again.length === 0 && !bot.identity) {
    return jsonError('Fill in "Who is your bot?" under "Your bot" first, so the questions fit it.', 400);
  }

  const [kind, limit] = again.length ? ["audit-check", LIMITS.auditChecksPerDay] : ["audit", LIMITS.auditsPerDay];
  let taken = false;
  try {
    taken = await takeQuota(user.uid, kind, limit);
    if (!taken) {
      return jsonError(again.length
        ? "These have been checked many times today. Checking resumes at midnight UTC."
        : `You've used today's ${limit} searches for gaps. More are available at midnight UTC.`, 429);
    }
    const questions = again.length ? again : await likelyQuestions(user.uid, bot, cleanQuestions(body.avoid, AVOID_MAX));
    if (questions.length === 0) return jsonError("No new questions came up this time.", 404);
    const results = await checkCoverage(user.uid, questions);
    if (results.length === 0) throw new UserError("The questions couldn't be checked right now. Please try again later.");
    return NextResponse.json({ results });
  } catch (error) {
    console.error("Error looking for gaps:", error);
    if (isOutOfBudget(error)) await startOutage();
    if (taken) await returnQuota(user.uid, kind);
    return jsonError(messageForUser(error, "Couldn't look for gaps right now. Please try again later."), 503);
  }
}

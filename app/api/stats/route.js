import { NextResponse } from "next/server";
import { getSignedInUser } from "@/app/api/auth";
import { jsonError, signInFirst } from "@/app/api/http";
import { STATS_DAYS, clearQuestions, groupQuestions, recentQuestions, recheckQuestions } from "@/app/api/stats";

// Per user and always changing, so never cached
export const dynamic = "force-dynamic";

// GET: the questions the signed-in user's bot got in the last STATS_DAYS days,
// for the Stats tab: { days, questions } (see recentQuestions).
export async function GET(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();
  try {
    return NextResponse.json({ days: STATS_DAYS, questions: await recentQuestions(user.uid) });
  } catch (error) {
    console.error("Error loading stats:", error);
    return jsonError("Couldn't load your stats.", 500);
  }
}

// POST: brings the `pending` questions up to date: checks them against the
// user's knowledge as it is now and groups them. Returns what GET does.
export async function POST(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();
  try {
    await recheckQuestions(user.uid);
    await groupQuestions(user.uid);
    return NextResponse.json({ days: STATS_DAYS, questions: await recentQuestions(user.uid) });
  } catch (error) {
    console.error("Error updating questions:", error);
    return jsonError("Couldn't check your questions against your knowledge.", 500);
  }
}

// DELETE: deletes all the signed-in user's stats.
export async function DELETE(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();
  try {
    await clearQuestions(user.uid);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error clearing stats:", error);
    return jsonError("Please try again.", 500);
  }
}

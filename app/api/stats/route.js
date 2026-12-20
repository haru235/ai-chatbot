import { NextResponse } from "next/server";
import { getSignedInUser } from "@/app/api/auth";
import { STATS_DAYS, clearQuestions, recentQuestions } from "@/app/api/stats";

// Per user and always changing, so never cached
export const dynamic = "force-dynamic";

// GET: the questions the signed-in user's bot got in the last STATS_DAYS days,
// for the Stats tab: { days, questions: [{ question, covered, created_at }] }.
export async function GET(req) {
  const user = await getSignedInUser(req);
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  try {
    return NextResponse.json({ days: STATS_DAYS, questions: await recentQuestions(user.uid) });
  } catch (error) {
    console.error("Error loading stats:", error);
    return NextResponse.json({ error: "Couldn't load your stats." }, { status: 500 });
  }
}

// DELETE: deletes all the signed-in user's stats.
export async function DELETE(req) {
  const user = await getSignedInUser(req);
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  try {
    await clearQuestions(user.uid);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error clearing stats:", error);
    return NextResponse.json({ error: "Please try again." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { supabase } from "@/app/api/clients";
import { isScheduler, jsonError } from "@/app/api/http";

// Supabase pauses free projects after a week without database activity.
// A Vercel Cron Job (see vercel.json) calls this once a day to run one tiny
// query, which keeps the project awake.

// Always run on request; never serve a cached response.
export const dynamic = "force-dynamic";

export async function GET(req) {
  if (!isScheduler(req)) return jsonError("Unauthorized", 401);

  const { error } = await supabase.from("documents").select("id").limit(1);

  if (error) {
    console.error("Keep-alive query failed:", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}

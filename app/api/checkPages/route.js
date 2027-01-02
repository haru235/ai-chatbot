import { NextResponse } from "next/server";
import { isScheduler, jsonError } from "@/app/api/http";
import { checkWebPages } from "@/app/api/webPages";

// A Vercel Cron Job (see vercel.json) calls this once a day to check saved web
// pages for changes.

// Always run on request; never serve a cached response.
export const dynamic = "force-dynamic";
export const maxDuration = 60; // seconds

export async function GET(req) {
  if (!isScheduler(req)) return jsonError("Unauthorized", 401);
  try {
    const counts = await checkWebPages();
    console.log("Checked web pages:", counts);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Checking web pages failed:", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

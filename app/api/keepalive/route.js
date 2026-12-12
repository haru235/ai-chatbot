import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Supabase pauses free projects after a week without database activity.
// A Vercel Cron Job (see vercel.json) calls this once a day to run one tiny
// query, which keeps the project awake.

// Always run on request; never serve a cached response.
export const dynamic = "force-dynamic";

export async function GET(req) {
  // Vercel sends "Authorization: Bearer <CRON_SECRET>" on scheduled calls when
  // a CRON_SECRET environment variable is set. If it is set, require it.
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
  const { error } = await supabase.from("documents").select("id").limit(1);

  if (error) {
    console.error("Keep-alive query failed:", error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}

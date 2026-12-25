import { NextResponse } from "next/server";
import { getSignedInUser } from "@/app/api/auth";
import { supabase } from "@/app/api/clients";
import { jsonError, signInFirst } from "@/app/api/http";

// DELETE: deletes everything the server keeps for the signed-in user: their
// knowledge (contexts, and the searchable pieces that cascade with them, plus
// any older pieces saved before contexts existed), their daily usage counts,
// their question stats and their website bot. The page deletes the chat
// history, bot setup and sign-in itself, since those live in Firebase.
export async function DELETE(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();

  // None depends on another, so they run at the same time
  const results = await Promise.all([
    supabase.from("contexts").delete().eq("user_id", user.uid),
    supabase.from("documents").delete().eq("metadata->>by", user.uid),
    supabase.from("usage_counts").delete().eq("user_id", user.uid),
    supabase.from("chat_events").delete().eq("user_id", user.uid),
    supabase.from("published_bots").delete().eq("user_id", user.uid),
  ]);
  const failed = results.find((result) => result.error);
  if (failed) {
    console.error("Error deleting account data:", failed.error);
    return jsonError("Couldn't delete your data. Please try again.", 500);
  }
  return NextResponse.json({ ok: true });
}

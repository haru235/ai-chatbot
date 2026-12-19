import { NextResponse } from "next/server";
import { getSignedInUser } from "@/app/api/auth";
import { supabase } from "@/app/api/clients";

// DELETE: deletes everything the server keeps for the signed-in user: their
// knowledge (contexts, and the searchable pieces that cascade with them, plus
// any older pieces saved before contexts existed), their daily usage counts and
// their question stats.
// The page deletes the chat history, bot setup and sign-in itself, since
// those live in Firebase.
export async function DELETE(req) {
  const user = await getSignedInUser(req);
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  const steps = [
    supabase.from("contexts").delete().eq("user_id", user.uid),
    supabase.from("documents").delete().eq("metadata->>by", user.uid),
    supabase.from("usage_counts").delete().eq("user_id", user.uid),
    supabase.from("chat_events").delete().eq("user_id", user.uid),
  ];
  for (const step of steps) {
    const { error } = await step;
    if (error) {
      console.error("Error deleting account data:", error);
      return NextResponse.json({ error: "Couldn't delete your data. Please try again." }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true });
}

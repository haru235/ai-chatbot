import { NextResponse } from "next/server";
import { getSignedInUser } from "@/app/api/auth";
import { supabase } from "@/app/api/clients";
import { jsonError, signInFirst } from "@/app/api/http";
import { isContextId } from "@/app/api/knowledge";
import { knowledgeChanged } from "@/app/api/stats";

// The list is per user and changes often, so never cache it
export const dynamic = "force-dynamic";

// GET: the signed-in user's contexts, newest first, with how many searchable
// pieces each one has. Editing and refreshing go through /api/addContext.
export async function GET(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();

  const { data, error } = await supabase
    .from("contexts")
    .select("*, documents(count)")
    .eq("user_id", user.uid)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("Error listing contexts:", error);
    return jsonError("Couldn't load your knowledge.", 500);
  }

  const contexts = data.map(({ id, kind, title, source, content, updated_at, checked_at, failing_since, documents }) => ({
    id, kind, title, source, content, updated_at, checked_at, failing_since,
    pieces: documents?.[0]?.count ?? 0,
  }));
  return NextResponse.json({ contexts });
}

// DELETE /api/contexts?id=...: deletes one of the user's contexts. Its
// searchable pieces go with it (the database cascades the delete).
export async function DELETE(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();

  const id = new URL(req.url).searchParams.get("id");
  if (!isContextId(id)) return jsonError("Not found.", 404);

  const { data, error } = await supabase
    .from("contexts")
    .delete()
    .eq("id", id)
    .eq("user_id", user.uid) // only the owner can delete it
    .select("id");

  if (error) {
    console.error("Error deleting context:", error);
    return jsonError("Couldn't delete it. Please try again.", 500);
  }
  if (!data.length) return jsonError("Not found.", 404);
  await knowledgeChanged(user.uid);
  return NextResponse.json({ ok: true });
}

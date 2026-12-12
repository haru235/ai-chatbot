import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSignedInUser } from "@/app/api/auth";

// The list is per user and changes often, so never cache it
export const dynamic = "force-dynamic";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// GET: the signed-in user's contexts, newest first, with how many searchable
// pieces each one has. Editing and refreshing go through /api/addContext.
export async function GET(req) {
  const user = await getSignedInUser(req);
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  const { data, error } = await supabase
    .from("contexts")
    .select("id, kind, title, source, content, created_at, updated_at, documents(count)")
    .eq("user_id", user.uid)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("Error listing contexts:", error);
    return NextResponse.json({ error: "Couldn't load your context." }, { status: 500 });
  }

  const contexts = data.map(({ documents, ...context }) => ({
    ...context,
    pieces: documents?.[0]?.count ?? 0,
  }));
  return NextResponse.json({ contexts });
}

// DELETE /api/contexts?id=...: deletes one of the user's contexts. Its
// searchable pieces go with it (the database cascades the delete).
export async function DELETE(req) {
  const user = await getSignedInUser(req);
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  const id = new URL(req.url).searchParams.get("id");
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const { data, error } = await supabase
    .from("contexts")
    .delete()
    .eq("id", id)
    .eq("user_id", user.uid) // only the owner can delete it
    .select("id");

  if (error) {
    console.error("Error deleting context:", error);
    return NextResponse.json({ error: "Couldn't delete it." }, { status: 500 });
  }
  if (!data.length) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

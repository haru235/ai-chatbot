import { NextResponse } from "next/server";
import { cleanBot } from "@/app/bot";
import { cleanSites } from "@/app/embedSites";
import { LIMITS } from "@/app/limits";
import { getSignedInUser } from "@/app/api/auth";
import { supabase } from "@/app/api/clients";
import { newEmbedId } from "@/app/api/embed";
import { openAIOutage } from "@/app/api/outage";
import { jsonError, readJsonBody, signInFirst, unreadable } from "@/app/api/http";

// The signed-in owner's website bot, as the page sees it
const COLUMNS = "id, sites, visitor_limit, enabled";
const shape = (row) => row && { id: row.id, sites: row.sites, visitorLimit: row.visitor_limit, enabled: row.enabled };

// GET: { embed } with the owner's website bot ({ id, sites, visitorLimit,
// enabled }), or null if they've never turned it on, and { outage }, when
// OpenAI last refused for lack of budget (null while it works).
export async function GET(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();
  const [{ data, error }, outage] = await Promise.all([
    supabase.from("published_bots").select(COLUMNS).eq("user_id", user.uid).maybeSingle(),
    openAIOutage(),
  ]);
  if (error) {
    console.error("Error loading the website bot:", error);
    return jsonError("Couldn't load your website settings.", 500);
  }
  return NextResponse.json({ embed: shape(data), outage });
}

// PUT: changes the owner's website bot, creating it the first time (which
// needs `bot`). Any of: { bot } their saved setup, { sites } the domains
// allowed to show it, { visitorLimit } a number or null, { enabled }.
// Returns { embed }.
export async function PUT(req) {
  const user = await getSignedInUser(req);
  if (!user) return signInFirst();
  const body = await readJsonBody(req);
  if (!body) return unreadable();

  const changes = { updated_at: new Date().toISOString() };
  if (body.bot !== undefined) changes.bot = cleanBot(body.bot);
  if (body.sites !== undefined) {
    const { sites, invalid } = cleanSites(body.sites);
    if (invalid.length) return jsonError(`"${invalid[0]}" isn't a website address. Enter one like example.com.`, 400);
    changes.sites = sites;
  }
  if (body.visitorLimit !== undefined) {
    const limit = body.visitorLimit;
    if (limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= LIMITS.messagesPerDay)) {
      return jsonError(`A visitor's limit should be a whole number from 1 to ${LIMITS.messagesPerDay}.`, 400);
    }
    changes.visitor_limit = limit;
  }
  if (body.enabled !== undefined) changes.enabled = body.enabled === true;

  // Most saves change a bot that exists, so that's tried first; the owner's
  // first save creates it
  let result = await supabase.from("published_bots").update(changes).eq("user_id", user.uid).select(COLUMNS).maybeSingle();
  if (!result.error && !result.data) {
    if (!changes.bot) return jsonError("Save your bot's setup first.", 400);
    result = await supabase.from("published_bots")
      .insert({ id: newEmbedId(), user_id: user.uid, enabled: true, ...changes })
      .select(COLUMNS)
      .single();
  }
  if (result.error) {
    console.error("Error saving the website bot:", result.error);
    return jsonError("Couldn't save your website settings. Please try again.", 500);
  }
  return NextResponse.json({ embed: shape(result.data) });
}

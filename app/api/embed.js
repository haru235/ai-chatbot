import { createHmac, randomBytes } from "node:crypto";
import { supabase } from "@/app/api/clients";
import { frameAncestors } from "@/app/embedSites";
import { LIMITS } from "@/app/limits";
import { daysAgo } from "@/app/utils";
import { securityHeaders } from "@/securityHeaders.mjs";

// Bots that owners have put on their own websites (the published_bots table,
// supabase/migrations/*_published_bots.sql).

// A new public code for the embed snippet: 12 random URL-safe characters
export function newEmbedId() {
  return randomBytes(9).toString("base64url");
}

// Whether a string could be an embed code, before asking the database
export function isEmbedId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{6,40}$/.test(id);
}

// The turned-on website bot with this code ({ user_id, bot, sites,
// visitor_limit }), or null. Throws if the database can't be reached.
export async function findPublished(id) {
  if (!isEmbedId(id)) return null;
  const { data, error } = await supabase
    .from("published_bots")
    .select("user_id, bot, sites, visitor_limit")
    .eq("id", id)
    .eq("enabled", true)
    .maybeSingle();
  if (error) throw new Error(`Loading the website bot failed: ${error.message}`);
  return data;
}

// The security headers for the embed page of a bot allowed on these sites
// (empty: any site; null: none, when it's unknown or turned off). Unlike the
// rest of the app, which no site may frame, this page is made to be shown in
// a frame on the owner's site.
export function embedPageHeaders(sites) {
  return securityHeaders({ "frame-ancestors": sites ? frameAncestors(sites) : "'none'" });
}

// An id for one visitor of one bot, for their daily limit, made from their
// IP address. Only a keyed hash is stored, never the address, and it differs
// per bot, so visitors can't be followed from one site to another.
export function visitorId(botId, req) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "convocraft";
  return `visitor:${createHmac("sha256", key).update(`${botId}:${ip}`).digest("base64url").slice(0, 32)}`;
}

// Whether this visitor can still get an answer from this bot today: neither
// the owner's daily messages nor the visitor's own share is used up. Only
// looks; sending a message is what counts (takeQuota). If the counts can't be
// read it says yes, and the chat itself explains any problem.
export async function hasMessagesLeft(id, published, req) {
  const visitor = visitorId(id, req);
  const { data, error } = await supabase
    .from("usage_counts")
    .select("user_id, kind, count")
    .eq("day", daysAgo(0).toISOString().slice(0, 10))
    .in("user_id", [published.user_id, visitor]);
  if (error) {
    console.error("Couldn't check the messages left:", error);
    return true;
  }
  const used = (userId, kind) => data.find((row) => row.user_id === userId && row.kind === kind)?.count ?? 0;
  if (used(published.user_id, "message") >= LIMITS.messagesPerDay) return false;
  return !published.visitor_limit || used(visitor, "embed-message") < published.visitor_limit;
}

// Deletes visitors' daily counts from before yesterday: they only matter for
// today's limit. Never throws.
export async function forgetOldVisitors() {
  const cutoff = daysAgo(2).toISOString().slice(0, 10);
  const { error } = await supabase.from("usage_counts").delete().like("user_id", "visitor:%").lt("day", cutoff);
  if (error) console.error("Couldn't remove old visitor counts:", error);
}

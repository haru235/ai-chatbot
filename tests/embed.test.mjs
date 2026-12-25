import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { GET, PUT } from "@/app/api/embed/route";
import { POST as visitorChat } from "@/app/api/embed/[id]/chat/route";
import { DELETE as deleteAccount } from "@/app/api/account/route";
import { embedPageHeaders, hasMessagesLeft, visitorId } from "@/app/api/embed";
import { cleanSites, frameAncestors, parseSite } from "@/app/embedSites";
import { log, openai, resetFakes, streamOf, supabase } from "@/app/api/clients";
import { dropAfterTasks, runAfterTasks } from "next/server";
import { apiRequest, readLines } from "./helpers.mjs";

const PUBLISHED = { user_id: "owner1", bot: { name: "Shop Helper", identity: "Be brief." }, sites: ["shop.com"], visitor_limit: null };
let published; // what the database has for the bot "abc123"
let quotas; // use_quota answers by user id
let replies; // the streamed chat requests

beforeEach(() => {
  resetFakes();
  dropAfterTasks();
  mock.method(console, "log", () => {});
  mock.method(console, "error", () => {});
  published = { ...PUBLISHED };
  quotas = {};
  replies = [];
  supabase.handle = (q) => {
    if (q.rpc === "use_quota") return { data: quotas[q.args.p_user_id] ?? true };
    if (q.rpc === "match_documents") return { data: [{ content: "Open 7am.", metadata: { source: "note" }, similarity: 0.8 }] };
    if (q.table === "published_bots" && q.op === "select") {
      const found = q.filters.some(([, column, value]) => column === "id" && value === "abc123");
      return { data: found ? published : null };
    }
    return {};
  };
  openai.chat.completions.create = async (request) => {
    if (request.stream) {
      replies.push(request);
      return streamOf("We open at 7am.");
    }
    return { choices: [{ message: { content: request.messages[0].content.startsWith("You label") ? "ANSWERED" : "When do you open?" } }] };
  };
});

// A visitor's message, sent from the embed page (same origin) unless said otherwise
function visit(text, { id = "abc123", origin = "http://localhost", ip = "203.0.113.7" } = {}) {
  const req = new Request(`http://localhost/api/embed/${id}/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, "x-forwarded-for": `${ip}, 10.0.0.1` },
    body: JSON.stringify({ query: text, messages: [{ role: "user", content: text }] }),
  });
  return visitorChat(req, { params: Promise.resolve({ id }) });
}

test("website addresses are cleaned the way owners type them", () => {
  assert.equal(parseSite("https://www.Example.com/contact?x=1"), "example.com");
  assert.equal(parseSite("shop.example.com"), "shop.example.com");
  assert.equal(parseSite("www.com"), "www.com");
  assert.equal(parseSite("*.shop.co.uk"), "shop.co.uk");
  assert.equal(parseSite("localhost:3000"), "localhost:3000");
  assert.equal(parseSite("not a site"), null);
  assert.equal(parseSite("javascript:alert(1)"), null);
  assert.deepEqual(cleanSites("shop.com\nwww.shop.com, blog.shop.com  bad_site"), { sites: ["shop.com", "blog.shop.com"], invalid: ["bad_site"] });
});

test("only the listed sites may show the bot, with their subdomains", () => {
  assert.equal(frameAncestors([]), "*");
  assert.equal(frameAncestors(["shop.com"]), "https://shop.com http://shop.com https://*.shop.com http://*.shop.com");
  assert.equal(frameAncestors(["localhost:3000"]), "https://localhost:3000 http://localhost:3000");
  assert.match(embedPageHeaders(["shop.com"])["Content-Security-Policy"], /frame-ancestors https:\/\/shop\.com /);
  assert.match(embedPageHeaders(null)["Content-Security-Policy"], /frame-ancestors 'none'/);
  assert.match(embedPageHeaders([])["Content-Security-Policy"], /frame-ancestors \*$/);
});

test("turning it on needs a sign-in and a saved setup, and makes a public code", async () => {
  assert.equal((await PUT(apiRequest("/api/embed", { method: "PUT", body: { enabled: true }, uid: null }))).status, 401);
  supabase.handle = (q) => (q.op === "select" && q.table === "published_bots" ? { data: null } : {});
  assert.equal((await PUT(apiRequest("/api/embed", { method: "PUT", body: { enabled: true } }))).status, 400);

  supabase.handle = (q) => (q.op === "insert" ? { data: { ...q.values, sites: [], visitor_limit: null } } : { data: null });
  const response = await PUT(apiRequest("/api/embed", { method: "PUT", body: { enabled: true, bot: { name: "Helper", extra: "dropped" } } }));
  const { embed } = await response.json();
  assert.match(embed.id, /^[A-Za-z0-9_-]{12}$/);
  assert.equal(embed.enabled, true);
  const insert = log.find((q) => q.op === "insert");
  assert.equal(insert.values.user_id, "u1");
  assert.equal(insert.values.bot.name, "Helper");
  assert.equal(insert.values.bot.extra, undefined);
});

test("settings are checked before saving, and saved to the owner's own bot", async () => {
  const put = (body) => PUT(apiRequest("/api/embed", { method: "PUT", body }));
  assert.match((await (await put({ sites: ["shop.com", "nope nope"] })).json()).error, /"nope nope" isn't a website address/);
  assert.equal((await put({ visitorLimit: 0 })).status, 400);
  assert.equal((await put({ visitorLimit: 51 })).status, 400);
  assert.equal((await put({ visitorLimit: 2.5 })).status, 400);
  assert.ok(!log.some((q) => q.op === "update" || q.op === "insert"));

  supabase.handle = (q) => (q.op === "update"
    ? { data: { id: "abc123", sites: q.values.sites, visitor_limit: q.values.visitor_limit, enabled: true } }
    : { data: null });
  const { embed } = await (await put({ sites: "https://Shop.com/\nblog.shop.com", visitorLimit: 5 })).json();
  assert.deepEqual(embed, { id: "abc123", sites: ["shop.com", "blog.shop.com"], visitorLimit: 5, enabled: true });
  assert.deepEqual(log.find((q) => q.op === "update").filters, [["eq", "user_id", "u1"], ["maybeSingle"]]);
  assert.ok(!log.some((q) => q.op === "insert")); // an existing bot is only updated
});

test("the owner can read their settings", async () => {
  supabase.handle = () => ({ data: { id: "abc123", sites: [], visitor_limit: 3, enabled: false } });
  assert.deepEqual((await (await GET(apiRequest("/api/embed", { method: "GET" }))).json()).embed,
    { id: "abc123", sites: [], visitorLimit: 3, enabled: false });
  assert.equal((await GET(apiRequest("/api/embed", { method: "GET", uid: null }))).status, 401);
});

test("visitors get an answer from the owner's notes, without the notes themselves", async () => {
  const lines = await readLines(await visit("When do you open?"));
  assert.ok(!lines.some((line) => line.type === "context"));
  assert.equal(lines.map((line) => line.content).join(""), "We open at 7am.");
  assert.equal(log.find((q) => q.rpc === "match_documents").args.user_id, "owner1");
  assert.match(replies[0].messages[0].content, /^You are Shop Helper/);
  // Counted against the owner's daily messages, and shown in their Stats
  assert.equal(log.find((q) => q.rpc === "use_quota").args.p_user_id, "owner1");
  await runAfterTasks();
  assert.equal(log.find((q) => q.table === "chat_events" && q.op === "insert").values.user_id, "owner1");
});

test("only the embed page may ask, and only for a bot that's turned on", async () => {
  assert.equal((await visit("Hi", { origin: "https://evil.example" })).status, 403);
  assert.equal((await visit("Hi", { id: "unknown1" })).status, 404);
  assert.equal((await visit("Hi", { id: "../../x" })).status, 404);
  assert.equal(replies.length, 0);
});

test("the owner's daily messages cap their website too", async () => {
  quotas.owner1 = false;
  const response = await visit("When do you open?");
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /reached its limit for today/);
  assert.equal(replies.length, 0);
});

test("a visitor's own share is checked first, so they can't use up the owner's messages", async () => {
  published.visitor_limit = 3;
  const visitor = visitorId("abc123", new Request("http://x", { headers: { "x-forwarded-for": "203.0.113.7" } }));
  quotas[visitor] = false;
  const response = await visit("When do you open?");
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /You've reached today's message limit/);
  const checks = log.filter((q) => q.rpc === "use_quota");
  assert.deepEqual(checks.map((q) => [q.args.p_user_id, q.args.p_limit]), [[visitor, 3]]);
  // Old visitor counts are cleared up afterwards
  await runAfterTasks();
  assert.ok(log.some((q) => q.table === "usage_counts" && q.op === "delete"));
});

test("the bubble only shows while there are messages left today", async () => {
  const req = { headers: new Headers({ "x-forwarded-for": "203.0.113.7" }) };
  const visitor = visitorId("abc123", req);
  const left = (rows, visitorLimit = null) => {
    supabase.handle = () => ({ data: rows });
    return hasMessagesLeft("abc123", { ...PUBLISHED, visitor_limit: visitorLimit }, req);
  };
  const owner = (count) => ({ user_id: "owner1", kind: "message", count });
  const mine = (count) => ({ user_id: visitor, kind: "embed-message", count });

  assert.equal(await left([]), true);
  assert.equal(await left([owner(49)]), true);
  assert.equal(await left([owner(50)]), false);
  assert.equal(await left([{ user_id: "owner1", kind: "addition", count: 50 }]), true);
  assert.equal(await left([mine(2)], 3), true);
  assert.equal(await left([mine(3)], 3), false);
  assert.equal(await left([mine(3)]), true); // the owner has since removed the visitor limit
  assert.ok(!log.some((q) => q.rpc === "use_quota")); // looking doesn't use one up

  supabase.handle = () => ({ data: null, error: { message: "down" } });
  assert.equal(await hasMessagesLeft("abc123", PUBLISHED, req), true);
});

test("visitors are counted by a hash of their address, different for each bot", () => {
  const request = (ip) => new Request("http://x", { headers: { "x-forwarded-for": ip } });
  const id = visitorId("abc123", request("203.0.113.7"));
  assert.match(id, /^visitor:[A-Za-z0-9_-]{32}$/);
  assert.ok(!id.includes("203"));
  assert.equal(visitorId("abc123", request("203.0.113.7")), id);
  assert.notEqual(visitorId("abc123", request("203.0.113.8")), id);
  assert.notEqual(visitorId("other1", request("203.0.113.7")), id);
});

test("deleting an account deletes its website bot", async () => {
  await deleteAccount(apiRequest("/api/account", { method: "DELETE" }));
  assert.ok(log.some((q) => q.table === "published_bots" && q.op === "delete" && q.filters[0][2] === "u1"));
});

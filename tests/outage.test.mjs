import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { POST as ownerChat } from "@/app/api/chat/route";
import { GET as embedSettings } from "@/app/api/embed/route";
import { POST as visitorChat } from "@/app/api/embed/[id]/chat/route";
import { openAIOutage } from "@/app/api/outage";
import { log, openai, resetFakes, supabase } from "@/app/api/clients";
import { dropAfterTasks, runAfterTasks } from "next/server";
import { apiRequest, readLines } from "./helpers.mjs";

const OUT = Object.assign(new Error("budget"), { status: 429, type: "insufficient_quota", code: "project_spend_limit_exceeded" });
const minutesAgo = (n) => new Date(Date.now() - n * 60 * 1000).toISOString();
let outageAt; // what the outages table has

beforeEach(() => {
  resetFakes();
  dropAfterTasks();
  mock.method(console, "log", () => {});
  mock.method(console, "error", () => {});
  outageAt = null;
  supabase.handle = (q) => {
    if (q.rpc === "use_quota") return { data: true };
    if (q.rpc === "match_documents") return { data: [] };
    if (q.table === "published_bots") return { data: { user_id: "owner1", bot: {}, sites: [], visitor_limit: 5, enabled: true } };
    if (q.table === "outages" && q.op === "select") return { data: outageAt && { at: outageAt } };
    return {};
  };
});

const failReply = (error) => {
  openai.chat.completions.create = async (request) => {
    if (request.stream) throw error;
    return { choices: [{ message: { content: "ANSWERED" } }] };
  };
};
const body = { query: "Hi there", messages: [{ role: "user", content: "Hi there" }] };
const askAsOwner = () => ownerChat(apiRequest("/api/chat", { body }));
const askAsVisitor = () => visitorChat(new Request("http://localhost/api/embed/abc123/chat", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "http://localhost", "x-forwarded-for": "203.0.113.7" },
  body: JSON.stringify(body),
}), { params: Promise.resolve({ id: "abc123" }) });
const returned = () => log.filter((q) => q.rpc === "return_quota").map((q) => q.args.p_kind);
const outageChanges = () => log.filter((q) => q.table === "outages" && q.op !== "select").map((q) => q.op);

test("a message that got no answer is given back", async () => {
  failReply(new Error("socket hang up"));
  await readLines(await askAsOwner());
  assert.deepEqual(returned(), ["message"]);
  assert.deepEqual(outageChanges(), []); // a hiccup isn't a used-up budget

  log.length = 0;
  await readLines(await askAsVisitor());
  assert.deepEqual(returned().sort(), ["embed-message", "message"]);
});

test("a message that was answered, even partly, stays counted", async () => {
  await readLines(await askAsOwner());
  openai.chat.completions.create = async () => (async function* () {
    yield { choices: [{ delta: { content: "We open" } }] };
    throw new Error("socket hang up");
  })();
  await readLines(await askAsOwner());
  assert.deepEqual(returned(), []);
});

test("a used-up budget is remembered, until OpenAI answers again", async () => {
  failReply(OUT);
  await readLines(await askAsOwner());
  await runAfterTasks();
  assert.deepEqual(outageChanges(), ["upsert"]);

  resetFakesKeepingData();
  await readLines(await askAsOwner());
  await runAfterTasks();
  assert.deepEqual(outageChanges(), ["delete"]);
});

test("the dashboard is told about it", async () => {
  outageAt = minutesAgo(1);
  const { outage } = await (await embedSettings(apiRequest("/api/embed", { method: "GET" }))).json();
  assert.equal(outage, outageAt);
});

test("OpenAI is tried again after a while, not on every visit", async () => {
  let tries = 0;
  openai.embeddings.create = async () => {
    tries += 1;
    throw OUT;
  };
  assert.equal(await openAIOutage(), null);
  outageAt = minutesAgo(2);
  assert.equal(await openAIOutage(), outageAt);
  await runAfterTasks();
  assert.equal(tries, 0);

  outageAt = minutesAgo(11);
  assert.equal(await openAIOutage(), outageAt);
  await runAfterTasks();
  assert.equal(tries, 1);
  assert.deepEqual(outageChanges(), ["upsert"]); // still out: wait again

  resetFakesKeepingData();
  await openAIOutage();
  await runAfterTasks();
  assert.deepEqual(outageChanges(), ["delete"]); // it's back
});

test("not being able to check doesn't hide anything", async () => {
  supabase.handle = () => ({ data: null, error: { message: "down" } });
  assert.equal(await openAIOutage(), null);
});

// OpenAI works again, with the same database
function resetFakesKeepingData() {
  const { handle } = supabase;
  resetFakes();
  supabase.handle = handle;
}

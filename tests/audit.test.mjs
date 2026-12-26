import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { POST } from "@/app/api/stats/audit/route";
import { log, openai, resetFakes, supabase } from "@/app/api/clients";
import { apiRequest } from "./helpers.mjs";

const BOT = { name: "Helper", identity: "The assistant of a small café.", starters: ["Do you have oat milk?"] };
let planned; // the requests that wrote questions
let left; // whether today's limit has room

beforeEach(() => {
  resetFakes();
  mock.method(console, "error", () => {});
  planned = [];
  left = true;
  supabase.handle = (q) => (q.rpc === "use_quota" ? { data: left } : q.rpc === "match_documents" ? { data: [{ content: "SECRET NOTE", similarity: 0.6 }] }
    : q.table === "contexts" ? { data: [{ source: "https://pinestreetcafe.example/menu" }] } : {});
  openai.chat.completions.create = async (request) => {
    const [system, user] = request.messages.map((m) => m.content);
    if (system.startsWith("You plan")) {
      planned.push(user);
      return { choices: [{ message: { content: "1. Is there parking?\n- Do you have oat milk\n\n2) Are dogs allowed?" } }] };
    }
    const question = user.split("Question: ")[1];
    if (question === "Fails?") throw new Error("busy");
    return { choices: [{ message: { content: question === "Is there parking?" ? "YES" : "NO" } }] };
  };
});

const audit = async (body, uid) => {
  const response = await POST(apiRequest("/api/stats/audit", { body, uid }));
  return { status: response.status, ...(await response.json()) };
};
const quotas = (rpc) => log.filter((q) => q.rpc === rpc).map((q) => q.args.p_kind);

test("likely questions are written from the setup and source names, then checked", async () => {
  const { status, results } = await audit({ bot: BOT });
  assert.equal(status, 200);
  assert.deepEqual(results, [
    { question: "Do you have oat milk?", covered: false }, // the owner's starter, not repeated
    { question: "Is there parking?", covered: true },
    { question: "Are dogs allowed?", covered: false },
  ]);
  assert.match(planned[0], /small café/);
  assert.match(planned[0], /pinestreetcafe\.example\/menu/);
  assert.ok(!planned[0].includes("SECRET NOTE"));
  const names = log.find((q) => q.table === "contexts");
  assert.deepEqual(names.filters.slice(0, 2), [["eq", "user_id", "u1"], ["in", "kind", ["url", "file"]]]); // only theirs, and no notes
  assert.ok(!log.some((q) => q.table === "chat_events")); // Stats doesn't count them
  assert.ok(log.filter((q) => q.rpc === "match_documents").every((q) => q.args.user_id === "u1"));
});

test("a second search leaves out questions already seen", async () => {
  const { results } = await audit({ bot: BOT, avoid: ["do you have oat milk?", "Is there parking"] });
  assert.deepEqual(results.map((r) => r.question), ["Are dogs allowed?"]);

  const none = await audit({ bot: BOT, avoid: ["Do you have oat milk?", "Is there parking?", "Are dogs allowed?"] });
  assert.match(none.error, /No new questions/);
});

test("the same questions can be checked again, with their own limit", async () => {
  const { results } = await audit({ questions: ["Is there parking?", "Fails?", 5, ""] });
  assert.deepEqual(results, [{ question: "Is there parking?", covered: true }]); // the failed one is left out
  assert.equal(planned.length, 0);
  assert.deepEqual(quotas("use_quota"), ["audit-check"]);
});

test("needs a sign-in, a described bot and room in today's limit", async () => {
  assert.equal((await audit({ bot: BOT }, null)).status, 401);
  assert.equal((await audit({ bot: { name: "Helper" } })).status, 400);
  assert.deepEqual(quotas("use_quota"), []);
  left = false;
  const refused = await audit({ bot: BOT });
  assert.equal(refused.status, 429);
  assert.match(refused.error, /today's 3 searches/);
  assert.equal(planned.length, 0);
  assert.deepEqual(quotas("return_quota"), []); // nothing was taken
});

test("not knowing the source names doesn't stop a search", async () => {
  const { handle } = supabase;
  supabase.handle = (q) => (q.table === "contexts" ? { data: null, error: new Error("down") } : handle(q));
  assert.equal((await audit({ bot: BOT })).status, 200);
});

test("a search that failed isn't counted", async () => {
  openai.chat.completions.create = async () => { throw new Error("internal detail"); };
  const failed = await audit({ bot: BOT });
  assert.equal(failed.status, 503);
  assert.ok(!failed.error.includes("internal"));
  assert.deepEqual(quotas("return_quota"), ["audit"]);
});

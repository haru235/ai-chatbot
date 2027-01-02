import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { GET } from "@/app/api/checkPages/route";
import { log, openai, resetFakes, supabase } from "@/app/api/clients";
import { UserError } from "@/app/api/errors";
import { checkWebPages } from "@/app/api/webPages";

const OLD = "Cafe => We open at 7am and close at 6pm every day. Parking is free behind the shop, and dogs are welcome.";
const NEW = "Cafe => We open at 8am and close at 5pm every day. Parking is free behind the shop, and dogs are welcome.";
const pieces = (...texts) => texts.map((content) => ({ content, metadata: { source: "https://cafe.example/" } }));

let pages;
let claimable;
beforeEach(() => {
  resetFakes();
  mock.method(console, "error", () => {});
  mock.method(console, "log", () => {});
  pages = [{ id: "p1", user_id: "u1", kind: "url", source: "https://cafe.example/", checked_at: "2026-12-01T00:00:00Z", failing_since: null }];
  claimable = true;
  supabase.handle = ({ table, op, filters }) => {
    if (table === "contexts" && op === "select") return { data: [...pages] };
    if (table === "contexts" && op === "update" && filters.some(([name]) => name === "lt")) return { data: claimable ? [{ id: "p1" }] : [] };
    if (table === "documents" && op === "select") return { data: [{ id: "d1", content: OLD }] };
    return { data: null, error: null };
  };
});

const steps = (table) => log.filter((q) => q.table === table && q.op !== "select").map((q) => q.op);
const changes = () => log.filter((q) => q.table === "contexts" && q.op === "update").map((q) => q.values);

test("a changed page is saved, new text first, and its owner's questions are checked again", async () => {
  assert.deepEqual(await checkWebPages(async () => pieces(NEW)), { updated: 1, unchanged: 0, failed: 0 });
  assert.deepEqual(steps("documents"), ["insert", "delete"]);
  const [row] = log.find((q) => q.table === "documents" && q.op === "insert").values;
  assert.deepEqual([row.content, row.context_id, row.metadata.by, row.metadata.kind], [NEW, "p1", "u1", "url"]);
  assert.deepEqual(log.find((q) => q.table === "documents" && q.op === "delete").filters, [["in", "id", ["d1"]]]);
  assert.deepEqual(steps("chat_events"), ["update"]);
});

test("an unchanged page costs nothing and isn't saved again", async () => {
  openai.embeddings.create = mock.fn();
  assert.equal((await checkWebPages(async () => pieces(OLD))).unchanged, 1);
  assert.equal(openai.embeddings.create.mock.callCount(), 0);
  assert.deepEqual([steps("documents"), changes().length], [[], 1]); // only that it was checked
});

test("a page that can't be read, or is nearly empty, keeps its saved text", async () => {
  const bad = [async () => { throw new UserError("down"); }, async () => [], async () => pieces("Just a moment...")];
  for (const read of bad) {
    log.length = 0;
    assert.equal((await checkWebPages(read)).failed, 1);
    assert.deepEqual(steps("documents"), []);
    assert.ok(changes().at(-1).failing_since);
  }
  // It keeps the first date, and forgets it once the page is back
  pages[0].failing_since = "2026-12-24T00:00:00Z";
  log.length = 0;
  await checkWebPages(bad[0]);
  assert.ok(changes().every((values) => !("failing_since" in values)));
  await checkWebPages(async () => pieces(OLD));
  assert.equal(changes().at(-1).failing_since, null);
});

test("when OpenAI is out of credit the run stops, and the page isn't blamed", async () => {
  pages = Array.from({ length: 30 }, (_, i) => ({ ...pages[0], id: `p${i}` }));
  openai.embeddings.create = mock.fn(async () => { throw Object.assign(new Error("quota"), { status: 429, code: "insufficient_quota" }); });
  await checkWebPages(async () => pieces(NEW));
  assert.ok(openai.embeddings.create.mock.callCount() <= 5);
  assert.deepEqual(steps("documents"), []);
  assert.ok(changes().every((values) => !("failing_since" in values)));
  assert.equal(changes().at(-1).checked_at, pages[0].checked_at); // so it's tried again
});

test("a page another run has taken is left alone", async () => {
  claimable = false;
  const read = mock.fn();
  assert.deepEqual(await checkWebPages(read), { updated: 0, unchanged: 0, failed: 0 });
  assert.equal(read.mock.callCount(), 0);
});

test("only pages not checked in the last 20 hours are due", async () => {
  await checkWebPages(async () => pieces(OLD));
  const [, column, limit] = log[0].filters.find(([name]) => name === "lt");
  assert.equal(column, "checked_at");
  assert.ok(Math.abs(Date.now() - new Date(limit) - 20 * 60 * 60 * 1000) < 5000);
});

test("with a secret set, only the scheduler may start it", async () => {
  process.env.CRON_SECRET = "s3cret";
  pages = [];
  try {
    const call = (authorization) => GET(new Request("http://localhost/api/checkPages", { headers: authorization ? { authorization } : {} }));
    assert.equal((await call()).status, 401);
    assert.equal(log.length, 0);
    assert.equal((await call("Bearer s3cret")).status, 200);
  } finally {
    delete process.env.CRON_SECRET;
  }
});

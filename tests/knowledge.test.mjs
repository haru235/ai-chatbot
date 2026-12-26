import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { POST as addContext } from "@/app/api/addContext/route";
import { DELETE as deleteContext } from "@/app/api/contexts/route";
import { saveKnowledge } from "@/app/api/knowledge";
import { takeQuota } from "@/app/api/usage";
import { log, openai, resetFakes, supabase } from "@/app/api/clients";
import { apiRequest, readLines } from "./helpers.mjs";

const PIECES = [{ content: "Shop => Open 7am to 6pm.", metadata: { source: "note" } }];

beforeEach(() => {
  resetFakes();
  mock.method(console, "error", () => {}); // refusals are logged; that's expected here
  mock.method(console, "log", () => {});
  supabase.handle = (q) => (q.rpc === "use_quota" ? { data: true } : {});
});

test("saves the pieces with their owner, reporting progress", async () => {
  const context = { id: "c1", kind: "text" };
  const lines = await readLines(saveKnowledge({ uid: "u1" }, async () => ({ context, pieces: PIECES, text: "Shop\nOpen 7am to 6pm." })));
  assert.deepEqual(lines.at(-1), { percentage: 100, done: true, contextId: "c1" });
  const rows = log.find((q) => q.table === "documents" && q.op === "insert").values;
  assert.deepEqual(rows, [{
    content: "Shop => Open 7am to 6pm.",
    embedding: [0],
    metadata: { source: "note", by: "u1", kind: "text" },
    context_id: "c1",
  }]);
});

test("at the daily limit nothing is read or saved", async () => {
  supabase.handle = (q) => (q.rpc === "use_quota" ? { data: false } : {});
  const prepare = mock.fn();
  const lines = await readLines(saveKnowledge({ uid: "u1" }, prepare));
  assert.match(lines[0].error, /today's limit of 20 additions/);
  assert.equal(prepare.mock.callCount(), 0);
});

test("if saving fails, a new entry is removed and the reason stays private", async () => {
  openai.embeddings.create = async () => { throw new Error("internal: connection reset by 10.0.0.5"); };
  const lines = await readLines(saveKnowledge({ uid: "u1" }, async (keep) => ({
    context: keep({ id: "new1", kind: "text", created: true }),
    pieces: PIECES,
  })));
  assert.equal(lines.at(-1).error, "Couldn't save that. Please try again.");
  assert.ok(log.some((q) => q.table === "contexts" && q.op === "delete" && q.filters[0][2] === "new1"));
});

test("when OpenAI is out of credit, saving says to come back later", async () => {
  openai.embeddings.create = async () => { throw Object.assign(new Error("quota"), { status: 429, code: "insufficient_quota" }); };
  const lines = await readLines(saveKnowledge({ uid: "u1" }, async (keep) => ({
    context: keep({ id: "new1", kind: "text", created: true }),
    pieces: PIECES,
  })));
  assert.equal(lines.at(-1).error, "Adding knowledge isn't available right now. Please try again later.");
  assert.ok(log.some((q) => q.table === "contexts" && q.op === "delete" && q.filters[0][2] === "new1"));
});

test("text with nothing to search is refused", async () => {
  const lines = await readLines(saveKnowledge({ uid: "u1" }, async () => ({ context: { id: "c1" }, pieces: [{ content: "x", metadata: {} }] })));
  assert.equal(lines.at(-1).error, "No readable text was found.");
});

test("a typed note is saved as \"note\", without the owner's name", async () => {
  supabase.handle = (q) => {
    if (q.rpc === "use_quota") return { data: true };
    if (q.table === "contexts" && q.op === "insert") return { data: { id: "c1", kind: "text", source: null } };
    return {};
  };
  const lines = await readLines(await addContext(apiRequest("/api/addContext", { body: { text: "Hours\nOpen 7am to 6pm." } })));
  assert.equal(lines.at(-1).done, true);
  const rows = log.find((q) => q.table === "documents" && q.op === "insert").values;
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => row.metadata.source === "note" && row.metadata.by === "u1"));
  assert.equal(log.find((q) => q.table === "contexts" && q.op === "insert").values.user_id, "u1");
});

test("adding needs a sign-in and sensible input", async () => {
  assert.equal((await addContext(apiRequest("/api/addContext", { body: { text: "Hi" }, uid: null }))).status, 401);
  assert.equal((await addContext(apiRequest("/api/addContext", { body: { text: "" } }))).status, 400);
  assert.equal((await addContext(apiRequest("/api/addContext", { body: { text: "x".repeat(20001) } }))).status, 400);
  assert.equal((await addContext(apiRequest("/api/addContext", { body: { text: "javascript:alert(1)", isUrl: true } }))).status, 400);
  assert.equal((await addContext(apiRequest("/api/addContext", { body: { contextId: "../../etc" } }))).status, 404);
});

test("a failed limit check is reported, not ignored", async () => {
  supabase.handle = () => ({ error: new Error("function use_quota does not exist") });
  await assert.rejects(takeQuota("u1", "message", 50), /Couldn't check your daily limit/);
});

test("saving or deleting knowledge marks uncovered questions to be checked again", async () => {
  const marked = () => log.filter((q) => q.table === "chat_events" && q.op === "update").map((q) => q.values);
  await readLines(await addContext(apiRequest("/api/addContext", { body: { text: "Parking is free behind the shop." } })));
  assert.deepEqual(marked(), [{ recheck: true }]);

  log.length = 0;
  const id = "00000000-0000-0000-0000-000000000001";
  supabase.handle = () => ({ data: [{ id }] });
  assert.equal((await deleteContext(apiRequest(`/api/contexts?id=${id}`, { method: "DELETE" }))).status, 200);
  assert.deepEqual(marked(), [{ recheck: true }]);
});

import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { clearQuestions, recentQuestions, recordQuestion } from "@/app/api/stats";
import { log, openai, resetFakes, supabase } from "@/app/api/clients";

const MATCH = { content: "x", similarity: 0.6 };
const judgeSays = (label) => {
  openai.chat.completions.create = async () => ({ choices: [{ message: { content: label } }] });
};
const inserted = () => log.filter((q) => q.table === "chat_events" && q.op === "insert").map((q) => q.values);

beforeEach(() => resetFakes());

test("a reply is recorded as answered or not, as the judge says", async () => {
  judgeSays("ANSWERED");
  await recordQuestion("u1", { question: "When do you open?", documents: [MATCH], reply: "At 7am.", complete: true });
  judgeSays("UNANSWERED");
  await recordQuestion("u1", { question: "How old is he?", documents: [MATCH], reply: "I'm not sure.", complete: true });
  assert.deepEqual(inserted().map((row) => row.answered), [true, false]);
  assert.deepEqual(inserted()[0], { user_id: "u1", question: "When do you open?", matches: 1, best_match: 0.6, answered: true });
});

test("small talk isn't recorded", async () => {
  judgeSays("CHAT");
  await recordQuestion("u1", { question: "thanks!", documents: [], reply: "You're welcome!", complete: true });
  assert.deepEqual(inserted(), []);
});

test("a reply that was stopped, failed or couldn't be judged is recorded without a verdict", async () => {
  mock.method(console, "error", () => {});
  openai.chat.completions.create = async () => assert.fail("a stopped reply isn't judged");
  await recordQuestion("u1", { question: "Stopped", documents: [], reply: "We", complete: false });
  openai.chat.completions.create = async () => { throw new Error("no credit"); };
  await recordQuestion("u1", { question: "Judge failed", documents: [], reply: "At 7am.", complete: true });
  judgeSays("Sure, it answered!");
  await recordQuestion("u1", { question: "Odd label", documents: [], reply: "At 7am.", complete: true });
  assert.deepEqual(inserted().map((row) => row.answered), [null, null, null]);
});

test("long questions are cut, and questions older than 90 days removed", async () => {
  await recordQuestion("u1", { question: "q".repeat(900), documents: [], reply: "ok", complete: true });
  assert.equal(inserted()[0].question.length, 500);
  const prune = log.find((q) => q.table === "chat_events" && q.op === "delete");
  assert.deepEqual(prune.filters[0], ["eq", "user_id", "u1"]);
  const [, column, cutoff] = prune.filters[1];
  assert.equal(column, "created_at");
  const days = (Date.now() - new Date(cutoff)) / 86400000;
  assert.ok(Math.abs(days - 90) < 0.01);
});

test("Stats never breaks the chat, even when the database fails", async () => {
  mock.method(console, "error", () => {});
  supabase.handle = () => ({ error: new Error("database down") });
  await recordQuestion("u1", { question: "Hi?", documents: [], reply: "ok", complete: true }); // doesn't throw
});

test("a question is covered when knowledge matched and the reply answered", async () => {
  supabase.handle = () => ({
    data: [
      { question: "a", matches: 2, answered: true, created_at: "t" },
      { question: "b", matches: 2, answered: false, created_at: "t" },
      { question: "c", matches: 0, answered: true, created_at: "t" },
      { question: "d", matches: 1, answered: null, created_at: "t" },
    ],
  });
  assert.deepEqual((await recentQuestions("u1")).map((q) => [q.question, q.covered]), [
    ["a", true], ["b", false], ["c", false], ["d", true],
  ]);
  assert.deepEqual(log[0].filters[0], ["eq", "user_id", "u1"]);
});

test("clearing stats deletes only this user's questions", async () => {
  await clearQuestions("u1");
  assert.deepEqual(log, [{ table: "chat_events", op: "delete", values: undefined, filters: [["eq", "user_id", "u1"]] }]);
});

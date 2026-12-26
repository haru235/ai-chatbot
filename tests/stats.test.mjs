import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { clearQuestions, groupQuestions, knowledgeChanged, recentQuestions, recheckQuestions, recordQuestion } from "@/app/api/stats";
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

test("a question the knowledge covers now is told apart from one it still doesn't", async () => {
  supabase.handle = () => ({
    data: [
      { question: "a", matches: 0, answered: false, resolved: true, recheck: false, created_at: "t" },
      { question: "b", matches: 0, answered: false, resolved: false, recheck: true, created_at: "t" },
      { question: "c", matches: 1, answered: true, resolved: false, recheck: true, created_at: "t" },
      { question: "d", matches: 0, answered: false, created_at: "t" }, // before the columns existed
      { question: "e", matches: 0, answered: false, resolved: false, recheck: false, topic: null, created_at: "t" }, // not grouped yet
    ],
  });
  assert.deepEqual((await recentQuestions("u1")).map((q) => [q.question, q.covered, q.resolved, q.pending]), [
    ["a", false, true, false], ["b", false, false, true], ["c", true, false, false], ["d", false, false, false], ["e", false, false, true],
  ]);
});

test("changed knowledge marks only this user's uncovered questions", async () => {
  await knowledgeChanged("u1");
  assert.deepEqual(log, [{
    table: "chat_events", op: "update", values: { recheck: true },
    filters: [["eq", "user_id", "u1"], ["or", "matches.eq.0,answered.eq.false"]],
  }]);
});

test("uncovered questions are checked once each against the knowledge as it is now", async () => {
  mock.method(console, "error", () => {});
  const rows = [
    { id: 1, question: "Open today?", matches: 1, answered: false },
    { id: 2, question: "open today", matches: 0, answered: false },
    { id: 3, question: "How old is he?", matches: 1, answered: false },
    { id: 4, question: "Failing", matches: 1, answered: false },
    { id: 5, question: "Already covered", matches: 1, answered: true },
  ];
  supabase.handle = (q) => (q.rpc ? { data: [MATCH] } : q.op === "select" ? { data: rows } : {});
  const asked = [];
  openai.chat.completions.create = async ({ messages }) => {
    const question = messages.at(-1).content.split("Question: ")[1];
    asked.push(question);
    if (question === "Failing") throw new Error("busy");
    return { choices: [{ message: { content: question === "Open today?" ? "YES" : "NO" } }] };
  };
  await recheckQuestions("u1");
  assert.deepEqual(asked.sort(), ["Failing", "How old is he?", "Open today?"]);
  const updates = log.filter((q) => q.op === "update").map((q) => [q.values, q.filters.find(([f]) => f === "in")[2]]);
  assert.deepEqual(updates, [
    [{ recheck: false }, [1, 2, 3, 4]],
    [{ resolved: true }, [1, 2]],
    [{ resolved: false }, [3]],
    [{ recheck: true }, [4]], // tried again next time
  ]);
  assert.ok(log.filter((q) => q.table).every((q) => q.filters.some(([, column, id]) => column === "user_id" && id === "u1")));
});

test("a question nothing matches is still uncovered, without asking the model", async () => {
  supabase.handle = (q) => (q.rpc ? { data: [] } : q.op === "select" ? { data: [{ id: 1, question: "Parking?", matches: 0, answered: false }] } : {});
  openai.chat.completions.create = async () => assert.fail("nothing to check");
  await recheckQuestions("u1");
  assert.deepEqual(log.filter((q) => q.op === "update").map((q) => q.values), [{ recheck: false }, { resolved: false }]);
});

const uncovered = (id, text, topic = null) => ({ id, question: text, matches: 0, answered: false, resolved: false, topic });
const topicsSaved = () => Object.fromEntries(log.filter((q) => q.op === "update")
  .flatMap((q) => q.filters.find(([f]) => f === "in")[2].map((id) => [id, q.values.topic])));

test("questions one answer would settle are grouped, also with earlier groups", async () => {
  supabase.handle = (q) => (q.op === "select" ? { data: [
    uncovered(1, "Is there parking?", "Is there parking?"),
    uncovered(2, "is there parking"), // the same words: no need to ask
    uncovered(3, "Where do I park?"),
    uncovered(4, "Are dogs allowed?"),
    uncovered(5, "Can I bring my dog?"),
    { ...uncovered(6, "Covered now"), resolved: true },
  ] } : {});
  let sent;
  openai.chat.completions.create = async ({ messages }) => {
    sent = messages.at(-1).content;
    return { choices: [{ message: { content: "2=1\n3=3\n4=3" } }] };
  };
  await groupQuestions("u1");
  assert.equal(sent, "1. Is there parking?\n2. Where do I park?\n3. Are dogs allowed?\n4. Can I bring my dog?");
  assert.deepEqual(topicsSaved(), {
    2: "Is there parking?", 3: "Is there parking?", 4: "Are dogs allowed?", 5: "Are dogs allowed?",
  });
});

test("an odd grouping reply leaves questions on their own, and a failed one leaves them for later", async () => {
  mock.method(console, "error", () => {});
  supabase.handle = (q) => (q.op === "select" ? { data: [uncovered(1, "A?"), uncovered(2, "B?"), uncovered(3, "C?")] } : {});
  openai.chat.completions.create = async () => ({ choices: [{ message: { content: "1=9\n2=0\nnonsense" } }] });
  await groupQuestions("u1");
  assert.deepEqual(topicsSaved(), { 1: "A?", 2: "B?", 3: "C?" });

  log.length = 0;
  openai.chat.completions.create = async () => { throw new Error("busy"); };
  await groupQuestions("u1");
  assert.deepEqual(topicsSaved(), {});
});

test("clearing stats deletes only this user's questions", async () => {
  await clearQuestions("u1");
  assert.deepEqual(log, [{ table: "chat_events", op: "delete", values: undefined, filters: [["eq", "user_id", "u1"]] }]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { describeSource, isValidHttpUrl, noteForQuestions, splitPieceLabel } from "@/app/utils";
import { UserError, isOutOfBudget, isOutOfCredit, messageForUser } from "@/app/api/errors";

test("only http and https addresses count as web addresses", () => {
  assert.ok(isValidHttpUrl("https://example.com/menu"));
  assert.ok(isValidHttpUrl("http://example.com"));
  for (const bad of ["javascript:alert(1)", "ftp://example.com", "example.com", ""]) assert.ok(!isValidHttpUrl(bad), bad);
});

test("a piece's label is split from its text", () => {
  assert.deepEqual(splitPieceLabel("Resume > Experience > Barista => Made coffee."), {
    section: "Experience > Barista",
    text: "Made coffee.",
  });
  assert.deepEqual(splitPieceLabel("Notes => Hi"), { section: "Notes", text: "Hi" });
  assert.deepEqual(splitPieceLabel("No label here"), { section: "", text: "No label here" });
});

test("sources are described for the owner", () => {
  assert.equal(describeSource({ source: "note", by: "u1", kind: "text" }, "u1"), "Your note");
  assert.equal(describeSource({ source: "cv.pdf", by: "u1", kind: "file" }, "u1"), "cv.pdf");
  assert.equal(describeSource({ source: "https://www.example.com/" }, "u1"), "example.com");
  assert.equal(describeSource({ source: "https://example.com/menu" }, "u1"), "example.com/menu");
  assert.equal(describeSource({ source: "the sample coffee shop" }, "u1"), "Note from the sample coffee shop");
});

test("only messages written for users are shown to them", () => {
  assert.equal(messageForUser(new UserError("Files can be up to 4 MB.")), "Files can be up to 4 MB.");
  assert.equal(messageForUser(new Error("relation documents does not exist")), "Something went wrong. Please try again.");
  assert.ok(isOutOfCredit({ status: 429 }));
  assert.ok(isOutOfCredit({ code: "insufficient_quota" }));
  assert.ok(!isOutOfCredit({ status: 500 }));
});

test("a used-up budget is told apart from asking too fast", () => {
  assert.ok(isOutOfBudget({ status: 429, code: "insufficient_quota" }));
  assert.ok(isOutOfBudget({ status: 429, code: "project_spend_limit_exceeded" }));
  assert.ok(isOutOfBudget({ status: 429, type: "insufficient_quota", code: "something_new" }));
  assert.ok(!isOutOfBudget({ status: 429, type: "rate_limit_error", code: "slow_down" }));
  assert.ok(!isOutOfBudget(new Error("socket hang up")));
});

test("a note started from questions lists up to five of them, ready for the answer", () => {
  assert.equal(noteForQuestions(["Is there parking?"]), "Q: Is there parking?\nA: ");
  assert.equal(noteForQuestions(["1", "2", "3", "4", "5", "6"]), "Q: 1\nQ: 2\nQ: 3\nQ: 4\nQ: 5\nA: ");
});

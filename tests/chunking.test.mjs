import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PIECE, documentsFromNote, documentsFromPage } from "@/app/api/chunking";

const textOf = (piece) => piece.content.split(" => ").slice(1).join(" => ") || piece.content;

test("a note's first line is its title, and short lines start sections", () => {
  const note = "Harbor Bean\nHours\nMonday to Friday 7am to 6pm.\nMenu\nLatte $5, cappuccino $4.50.";
  assert.deepEqual([...documentsFromNote(note, "note")], [
    { content: "Harbor Bean > Hours => Monday to Friday 7am to 6pm.", metadata: { source: "note" } },
    { content: "Harbor Bean > Menu => Latte $5, cappuccino $4.50.", metadata: { source: "note" } },
  ]);
});

test("a one-line note has no title", () => {
  assert.deepEqual([...documentsFromNote("Parking is free after 6pm.", "note")].map((p) => p.content), [
    "Parking is free after 6pm.",
  ]);
});

test("bullet points and sentences aren't mistaken for headings", () => {
  const note = "Perks\n- Free wifi\n- Oat milk\nOpen late on Fridays.\nAsk at the counter.";
  const pieces = [...documentsFromNote(note, "note")];
  assert.equal(pieces.length, 1);
  assert.equal(pieces[0].content, "Perks => - Free wifi\n- Oat milk\nOpen late on Fridays.\nAsk at the counter.");
});

test("long text is split between sentences, with some overlap, never mid-sentence", () => {
  const sentences = Array.from({ length: 40 }, (_, i) => `Item ${i + 1} costs $6.50 from 7:00 a.m. to 5 p.m. today.`);
  const pieces = [...documentsFromNote(`Prices\n${sentences.join(" ")}`, "note")];
  assert.ok(pieces.length > 1);
  for (const piece of pieces) {
    assert.ok(piece.content.startsWith("Prices => "));
    assert.ok(textOf(piece).length <= MAX_PIECE, `piece of ${textOf(piece).length} characters`);
  }
  // Every sentence appears whole somewhere, with "$6.50" and "a.m." intact
  for (const sentence of sentences) assert.ok(pieces.some((p) => p.content.includes(sentence)), sentence);
  // Each piece after the first repeats a sentence from the end of the one before
  for (let i = 1; i < pieces.length; i++) {
    const firstSentence = textOf(pieces[i]).match(/^.*?today\./)[0];
    assert.ok(textOf(pieces[i - 1]).includes(firstSentence));
  }
});

test("a web page is split under its headings", () => {
  const blocks = [
    { tag: "title", text: "Harbor Bean" },
    { tag: "h1", text: "About" },
    { tag: "text", text: "We roast our coffee beans every morning in small batches." },
    { tag: "h2", text: "Team" },
    { tag: "text", text: "Sam roasts the beans." },
  ];
  assert.deepEqual([...documentsFromPage(blocks, "https://example.com")].map((p) => p.content), [
    "Harbor Bean > About => We roast our coffee beans every morning in small batches.",
    "Harbor Bean > About > Team => Sam roasts the beans.",
  ]);
});

test("a short line before a heading stays with what follows it", () => {
  const blocks = [
    { tag: "title", text: "Resume" },
    { tag: "h2", text: "Experience" },
    { tag: "text", text: "2024 - Now" },
    { tag: "h3", text: "Barista" },
    { tag: "text", text: "Made coffee for the morning rush." },
  ];
  assert.deepEqual([...documentsFromPage(blocks, "cv.pdf")].map((p) => p.content), [
    "Resume > Experience > Barista => 2024 - Now\nMade coffee for the morning rush.",
  ]);
});

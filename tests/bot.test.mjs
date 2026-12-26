import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_BOT, SAMPLE_BOT, cleanBot, parseColor } from "@/app/bot";

test("a valid setup comes back unchanged", () => {
  assert.deepEqual(cleanBot(DEFAULT_BOT), DEFAULT_BOT);
  assert.deepEqual(cleanBot(SAMPLE_BOT), SAMPLE_BOT);
});

test("missing or unknown fields fall back to the defaults", () => {
  assert.deepEqual(cleanBot(null), DEFAULT_BOT);
  const old = cleanBot({ name: "Old", identity: "x", onlyNotes: false, updatedAt: 1 });
  assert.equal(old.color, DEFAULT_BOT.color);
  assert.deepEqual(old.starters, []);
  assert.deepEqual([old.theme, old.side, old.teaser], ["dark", "right", ""]);
  assert.equal(old.onlyNotes, false);
  assert.ok(!("updatedAt" in old));
  assert.equal(cleanBot({ name: "  ", greeting: "" }).name, DEFAULT_BOT.name);
});

test("text fields are trimmed and cut to their limits", () => {
  const bot = cleanBot({ name: `  ${"n".repeat(100)}  `, identity: "i".repeat(5000) });
  assert.equal(bot.name.length, 40);
  assert.equal(bot.identity.length, 1000);
});

test("color codes are read in their usual forms", () => {
  const cases = [
    ["#1A73E8", "#1a73e8"], ["1a73e8", "#1a73e8"], ["#18e", "#1188ee"],
    ["red", null], ["#12345", null], ["", null], [5, null], ["#fff;background:url(x)", null],
  ];
  for (const [input, expected] of cases) assert.equal(parseColor(input), expected, String(input));
});

test("only small PNG or WebP pictures are kept as the logo", () => {
  const good = "data:image/webp;base64,AAAA";
  assert.equal(cleanBot({ logo: good }).logo, good);
  for (const bad of [
    "https://example.com/logo.png",
    "data:image/svg+xml;base64,AAAA",
    "data:text/html;base64,AAAA",
    'data:image/png;base64,AA" onerror="x',
    `data:image/png;base64,${"A".repeat(100000)}`,
    5,
  ]) assert.equal(cleanBot({ logo: bad }).logo, "", String(bad).slice(0, 40));
});

test("theme and corner are one of the choices, and the message is short", () => {
  const chosen = cleanBot({ theme: "auto", side: "left", teaser: ` ${"t".repeat(100)}` });
  assert.deepEqual([chosen.theme, chosen.side, chosen.teaser.length], ["auto", "left", 80]);
  const invalid = cleanBot({ theme: "blue", side: "top", teaser: 5 });
  assert.deepEqual([invalid.theme, invalid.side, invalid.teaser], ["dark", "right", ""]);
});

test("starter questions: up to three, trimmed, no blanks or repeats", () => {
  assert.deepEqual(cleanBot({ starters: ["", " a ", "a", 5, "b", "c", "d"] }).starters, ["a", "b", "c"]);
  assert.equal(cleanBot({ starters: ["x".repeat(200)] }).starters[0].length, 80);
  assert.deepEqual(cleanBot({ starters: "a" }).starters, []);
});

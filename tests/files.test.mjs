import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, mock, test } from "node:test";
import { piecesFromFile } from "@/app/api/fileText";
import { openai, resetFakes } from "@/app/api/clients";
import { makePdf } from "./helpers.mjs";

beforeEach(() => {
  resetFakes();
  mock.method(console, "error", () => {}); // unreadable files are logged; that's expected here
});

const file = (contents, name) => new File([contents], name);
const contents = (pieces) => pieces.map((p) => p.content);

test("Markdown files are split under their headings", async () => {
  const { title, pieces } = await piecesFromFile(file("# Menu\n\nLatte $5.\n\n## Hours\n\nOpen 7am to 6pm on weekdays.", "notes.md"));
  assert.equal(title, "notes.md");
  assert.deepEqual(contents(pieces), ["notes > Menu => Latte $5.", "notes > Hours => Open 7am to 6pm on weekdays."]);
  assert.ok(pieces.every((p) => p.metadata.source === "notes.md"));
});

test("Word documents keep their headings", async () => {
  const { pieces } = await piecesFromFile(file(readFileSync(new URL("./fixtures/policy.docx", import.meta.url)), "policy.docx"));
  assert.deepEqual(contents(pieces), [
    "policy > Return policy => Unopened bags can be returned within 30 days for a full refund.",
    "policy > Return policy > Damaged items => If a bag arrives damaged, email us a photo and we will send a new one.",
  ]);
});

test("PDFs with text are read without text recognition", async () => {
  openai.chat.completions.create = async () => assert.fail("text recognition shouldn't run");
  const pdf = makePdf(["Sam Lee - Barista", "Made coffee for the morning rush at Harbor Bean."]);
  const { pieces, recognize } = await piecesFromFile(file(pdf, "menu.pdf"));
  assert.equal(recognize, undefined);
  const text = contents(pieces).join("\n");
  assert.ok(text.startsWith("menu => "));
  assert.match(text, /Sam Lee - Barista/);
  assert.match(text, /morning rush at Harbor Bean/);
});

test("scans and photos are read only when asked, after the daily limit check", async () => {
  let calls = 0;
  openai.chat.completions.create = async (request) => {
    calls++;
    assert.match(request.messages[1].content[0].image_url.url, /^data:image\/png;base64,/);
    return { choices: [{ message: { content: "```markdown\n# Hours\nOpen daily 8am to 4pm.\n```" } }] };
  };
  const scan = await piecesFromFile(file(makePdf(), "scan.pdf"));
  assert.equal(typeof scan.recognize, "function");

  const photo = await piecesFromFile(file(new Uint8Array([1, 2, 3]), "photo.png"));
  assert.equal(calls, 0);
  assert.deepEqual(contents(await photo.recognize()), ["photo > Hours => Open daily 8am to 4pm."]);
  assert.equal(calls, 1);
});

test("a photo with no readable text says so", async () => {
  openai.chat.completions.create = async () => ({ choices: [{ message: { content: "" } }] });
  const { recognize } = await piecesFromFile(file(new Uint8Array([1]), "blank.jpg"));
  await assert.rejects(recognize(), /No text could be read/);
});

test("files that can't be used are refused with a clear reason", async () => {
  const cases = [
    [file("x", "old.doc"), /Save it as \.docx/],
    [file("x", "photo.heic"), /HEIC/],
    [file("x", "app.exe"), /Upload a PDF/],
    [file(new Uint8Array(4 * 1024 * 1024 + 1), "big.pdf"), /up to 4 MB/],
    [file("   ", "empty.txt"), /No text was found/],
    [file("word ".repeat(13000), "long.txt"), /too much text/],
    [file("not a zip", "broken.docx"), /Word file couldn't be read/],
    [file("not a pdf", "broken.pdf"), /PDF couldn't be read/],
  ];
  for (const [upload, reason] of cases) await assert.rejects(piecesFromFile(upload), reason, upload.name);
});

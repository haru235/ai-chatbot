import assert from "node:assert/strict";
import { test } from "node:test";
import { processHTML } from "@/app/api/htmlToText";

test("keeps the page's readable text and skips menus, scripts and hidden parts", () => {
  const html = `<title> Harbor Bean </title><body>
    <nav><a href="/">Home</a><a href="/about">About</a></nav>
    <script>track()</script>
    <h1>Menu</h1>
    <p>A latte costs $5 at the counter.</p>
    <p hidden>secret</p><div style="display: none">gone</div><span aria-hidden="true">icon</span>
    <dl><dt>Hours</dt><dd>7am to 6pm</dd></dl>
    <table><tr><td>Latte</td><td>$5</td></tr></table>
    <ul><li>Oat</li><li>Soy</li></ul>
    <p>A latte costs $5 at the counter.</p>
    <footer>Copyright</footer>
  </body>`;
  assert.deepEqual([...processHTML(html)], [
    { tag: "title", text: "Harbor Bean" },
    { tag: "h1", text: "Menu" },
    { tag: "text", text: "A latte costs $5 at the counter." },
    { tag: "text", text: "Hours: 7am to 6pm" },
    { tag: "text", text: "Latte | $5" },
    { tag: "text", text: "Oat, Soy" },
  ]);
});

test("a page without a title still gets one", () => {
  assert.deepEqual([...processHTML("<p>Hello there</p>")][0], { tag: "title", text: "No Title" });
});

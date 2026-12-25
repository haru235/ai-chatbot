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

test("links keep where they go, so the bot can give the address", () => {
  const html = `<title>Haru</title><body>
    <a href="#main">Skip to content</a>
    <ul><li><a href="/resume.pdf">Résumé</a></li><li><a href="https://www.linkedin.com/in/someone/">LinkedIn</a></li><li><a href="#contact">Email</a></li></ul>
    <p>Write to <a href="mailto:hello@example.com?subject=Hi">hello@example.com</a> or call <a href="tel:+15550142290">us</a>.</p>
    <p>Code is on <a href="https://github.com/someone">github.com/someone</a>. <a href="javascript:void(0)">Menu</a></p>
    <h3><a href="https://example.com/app">Pantry AI</a></h3>
  </body>`;
  assert.deepEqual([...processHTML(html, "https://www.example.com/")], [
    { tag: "title", text: "Haru" },
    {
      tag: "text",
      text: "Résumé (https://www.example.com/resume.pdf), LinkedIn (https://www.linkedin.com/in/someone/), Email (https://www.example.com/#contact)",
    },
    // An address already in the text isn't repeated, and an email link's subject is left off
    { tag: "text", text: "Write to hello@example.com or call us (+15550142290) ." },
    { tag: "text", text: "Code is on github.com/someone . Menu" },
    // The heading stays short, since it labels every piece of its section
    { tag: "h3", text: "Pantry AI" },
    { tag: "text", text: "Pantry AI: https://example.com/app" },
  ]);
});

test("without the page's address, links written relative to it are left as text", () => {
  const blocks = [...processHTML(`<p>See <a href="/menu">the menu</a> or <a href="https://example.com/x">this</a>.</p>`)];
  assert.equal(blocks[1].text, "See the menu or this (https://example.com/x) .");
});

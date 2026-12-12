import { parse } from "node-html-parser";

// Turns a web page into the pieces of text worth saving as context, in reading
// order: { tag: "title" | "h1".."h6" | "text", text }.
//
// - Menus, page headers and footers, forms, scripts and hidden parts are skipped.
// - Text is taken from any block, not just <p> and <li>, and each piece is kept
//   once: a card made of a heading and a paragraph inside a list item gives the
//   heading and the paragraph, not the whole card again.
// - Label/value lists (<dt>/<dd>) become "Label: value", table rows "a | b | c".
// - Empty headings and exact repeats are dropped.

const SKIP = new Set([
  "script", "style", "noscript", "template", "svg", "canvas", "iframe",
  "nav", "header", "footer", "form", "button", "select", "textarea", "dialog",
]);
const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
// Elements that start a new piece of text. Anything else is inline.
const BLOCKS = new Set([
  "address", "article", "aside", "blockquote", "body", "dd", "details", "div",
  "dl", "dt", "fieldset", "figcaption", "figure", "hr", "li", "main", "ol", "p",
  "pre", "section", "summary", "table", "tbody", "thead", "tfoot", "tr", "td",
  "th", "caption", "ul", ...HEADINGS,
]);

const clean = (s) => s.replace(/\s+/g, " ").trim();

function isHidden(el) {
  const a = el.attributes || {};
  return "hidden" in a || a["aria-hidden"] === "true" || /display\s*:\s*none/i.test(a.style || "");
}

const tagOf = (node) => (node.nodeType === 1 ? (node.rawTagName || "").toLowerCase() : "");

// Visible text of an element, with block boundaries turned into spaces.
function textOf(el) {
  let out = "";
  for (const node of el.childNodes) {
    if (node.nodeType === 3) out += node.text;
    else if (node.nodeType === 1) {
      const tag = tagOf(node);
      if (SKIP.has(tag) || isHidden(node)) continue;
      const pad = BLOCKS.has(tag) || tag === "a" || tag === "br" ? " " : "";
      out += pad + (tag === "br" ? "" : textOf(node)) + pad;
    }
  }
  return out;
}

export function* processHTML(html) {
  const root = parse(html);
  const seen = new Set();

  const title = clean(root.querySelector("title")?.text || "");
  yield { tag: "title", text: title || "No Title" };

  const pieces = [];
  const emit = (tag, text) => {
    text = clean(text);
    if (!text) return;
    if (tag === "text") {
      if (text.length < 2) return;
      // Drop repeats of longer text (the same card shown twice); short ones
      // like a year or a tag mean something new wherever they appear.
      if (text.length >= 20) {
        if (seen.has(text)) return;
        seen.add(text);
      }
    }
    pieces.push({ tag, text });
  };

  function walk(el) {
    let inline = ""; // text gathered since the last block boundary
    const flush = () => { emit("text", inline); inline = ""; };

    for (const node of el.childNodes) {
      if (node.nodeType === 3) { inline += node.text; continue; }
      if (node.nodeType !== 1) continue;
      const tag = tagOf(node);
      if (SKIP.has(tag) || isHidden(node)) continue;

      if (tag === "br") { inline += " "; continue; }
      if (!BLOCKS.has(tag)) {
        // Links often sit side by side with no space between them
        inline += tag === "a" ? ` ${textOf(node)} ` : textOf(node);
        continue;
      }

      flush();
      if (HEADINGS.has(tag)) {
        emit(tag, textOf(node));
      } else if (tag === "dl") {
        walkDefinitionList(node);
      } else if (tag === "tr") {
        const cells = node.childNodes.filter((c) => ["td", "th"].includes(tagOf(c)));
        emit("text", cells.map((c) => clean(textOf(c))).filter(Boolean).join(" | "));
      } else if ((tag === "ul" || tag === "ol") && isShortList(node)) {
        // A list of tags or links reads better as one line: "Next.js, OpenAI, Stripe"
        emit("text", listItems(node).join(", "));
      } else if (tag === "pre") {
        emit("text", node.text);
      } else {
        walk(node);
      }
    }
    flush();
  }

  const listItems = (list) =>
    list.childNodes.filter((c) => tagOf(c) === "li" && !isHidden(c)).map((li) => clean(textOf(li))).filter(Boolean);

  // True for a list whose items are all a few words with no blocks inside.
  function isShortList(list) {
    const items = list.childNodes.filter((c) => tagOf(c) === "li" && !isHidden(c));
    return items.length > 1 && items.every((li) =>
      !li.querySelector(Array.from(BLOCKS).join(",")) && clean(textOf(li)).split(" ").length <= 4);
  }

  // Pairs each <dt> with the <dd>s after it, even when wrapped in <div>s.
  function walkDefinitionList(dl) {
    let label = "";
    const visit = (el) => {
      for (const node of el.childNodes) {
        const tag = tagOf(node);
        if (!tag || SKIP.has(tag) || isHidden(node)) continue;
        if (tag === "dt") label = clean(textOf(node));
        else if (tag === "dd") {
          const list = node.querySelector("ul, ol");
          const value = list && isShortList(list) && clean(textOf(node)) === clean(textOf(list))
            ? listItems(list).join(", ")
            : clean(textOf(node));
          emit("text", label && value ? `${label}: ${value}` : label || value);
        } else if (tag === "div") visit(node);
      }
    };
    visit(dl);
  }

  walk(root.querySelector("body") || root);
  yield* pieces;
}

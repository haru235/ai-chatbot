import { parse } from "node-html-parser";

// Turns a web page into the pieces of text worth saving as context, in reading
// order: { tag: "title" | "h1".."h6" | "text", text }.
//
// - Menus, page headers and footers, forms, scripts and hidden parts are skipped.
// - Text is taken from any block, not just <p> and <li>, and each piece is kept
//   once: a card made of a heading and a paragraph inside a list item gives the
//   heading and the paragraph, not the whole card again.
// - Label/value lists (<dt>/<dd>) become "Label: value", table rows "a | b | c".
// - Links keep where they go, so the bot can give a visitor the address:
//   "LinkedIn (https://www.linkedin.com/in/...)", or an email or phone number.
//   A heading's links follow it as "Heading: address".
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

// Hidden parts, and "Skip to content" links, which are for keyboard users
// moving around the page and say nothing about it
function isHidden(el) {
  const a = el.attributes || {};
  return "hidden" in a || a["aria-hidden"] === "true" || /display\s*:\s*none/i.test(a.style || "")
    || (el.rawTagName?.toLowerCase() === "a" && /^\s*skip (to|navigation)/i.test(el.text));
}

const tagOf = (node) => (node.nodeType === 1 ? (node.rawTagName || "").toLowerCase() : "");

// Where a link goes, in the form a visitor needs: a full web address (an
// address relative to the page is resolved against baseUrl), an email address
// or a phone number. Empty for anything else, like "javascript:" links.
function linkTarget(a, baseUrl) {
  const href = (a.getAttribute("href") || "").trim();
  if (/^mailto:/i.test(href)) return safeDecode(href.slice(7).split("?")[0]);
  if (/^tel:/i.test(href)) return safeDecode(href.slice(4));
  try {
    const url = new URL(href, baseUrl);
    return href && (url.protocol === "http:" || url.protocol === "https:") ? url.href : "";
  } catch {
    return ""; // relative, with no page address to resolve it against
  }
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s).trim();
  } catch {
    return s.trim();
  }
}

// A link's text with where it goes, unless the text already says it
// ("github.com/haru235" needs no address after it)
function withTarget(text, target) {
  const plain = (s) => s.toLowerCase().replace(/^[a-z]+:(\/\/)?/, "").replace(/^www\./, "").replace(/\/$/, "");
  if (!target || plain(clean(text)).includes(plain(target))) return text;
  return clean(text) ? `${text} (${target})` : target;
}

// Visible text of an element, with block boundaries turned into spaces, and
// each link followed by where it goes (unless `links` is false).
function textOf(el, baseUrl, links = true) {
  let out = "";
  for (const node of el.childNodes) {
    if (node.nodeType === 3) out += node.text;
    else if (node.nodeType === 1) {
      const tag = tagOf(node);
      if (SKIP.has(tag) || isHidden(node)) continue;
      if (tag === "br") { out += " "; continue; }
      let text = textOf(node, baseUrl, links);
      if (tag === "a" && links) text = withTarget(text, linkTarget(node, baseUrl));
      const pad = BLOCKS.has(tag) || tag === "a" ? " " : "";
      out += pad + text + pad;
    }
  }
  return out;
}

// baseUrl is the page's own address, for links written relative to it
export function* processHTML(html, baseUrl) {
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

  const text = (el, links = true) => textOf(el, baseUrl, links);
  const linkText = (a) => withTarget(text(a), linkTarget(a, baseUrl));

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
        inline += tag === "a" ? ` ${linkText(node)} ` : text(node);
        continue;
      }

      flush();
      if (HEADINGS.has(tag)) {
        // Kept out of the heading, which labels every piece of its section
        const heading = clean(text(node, false));
        emit(tag, heading);
        const targets = node.querySelectorAll("a").map((a) => linkTarget(a, baseUrl)).filter(Boolean);
        if (heading && targets.length) emit("text", `${heading}: ${[...new Set(targets)].join(", ")}`);
      } else if (tag === "dl") {
        walkDefinitionList(node);
      } else if (tag === "tr") {
        const cells = node.childNodes.filter((c) => ["td", "th"].includes(tagOf(c)));
        emit("text", cells.map((c) => clean(text(c))).filter(Boolean).join(" | "));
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
    list.childNodes.filter((c) => tagOf(c) === "li" && !isHidden(c)).map((li) => clean(text(li))).filter(Boolean);

  // True for a list whose items are all a few words with no blocks inside.
  function isShortList(list) {
    const items = list.childNodes.filter((c) => tagOf(c) === "li" && !isHidden(c));
    return items.length > 1 && items.every((li) =>
      !li.querySelector(Array.from(BLOCKS).join(",")) && clean(text(li, false)).split(" ").length <= 4);
  }

  // Pairs each <dt> with the <dd>s after it, even when wrapped in <div>s.
  function walkDefinitionList(dl) {
    let label = "";
    const visit = (el) => {
      for (const node of el.childNodes) {
        const tag = tagOf(node);
        if (!tag || SKIP.has(tag) || isHidden(node)) continue;
        if (tag === "dt") label = clean(text(node));
        else if (tag === "dd") {
          const list = node.querySelector("ul, ol");
          const value = list && isShortList(list) && clean(text(node)) === clean(text(list))
            ? listItems(list).join(", ")
            : clean(text(node));
          emit("text", label && value ? `${label}: ${value}` : label || value);
        } else if (tag === "div") visit(node);
      }
    };
    visit(dl);
  }

  walk(root.querySelector("body") || root);
  yield* pieces;
}

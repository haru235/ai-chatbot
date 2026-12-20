// Splits saved context into searchable pieces.
//
// Pieces follow the text's own structure: sections, then paragraphs (lines),
// then sentences, packed up to about MAX_PIECE characters. The text itself is
// never changed: "$6.50" or "p.m." stay as written, and line breaks are kept.
// Each piece is labelled with where it came from ("Note title > Section"), so
// a piece like "black teas at 205 degrees..." still says what it's about.

export const MAX_PIECE = 800; // characters per piece, before its label: enough for a whole job, FAQ answer or short section
const OVERLAP = 150; // up to this much of the previous piece's end is repeated, in whole sentences

// A sentence ends at . ! ? (plus closing quotes or brackets) followed by
// whitespace and not a lowercase word ("7:00 a.m. to" goes on), or right after
// 。！？. Periods inside "$6.50" or an email address have no space after them.
const SENTENCE_END = /(?<=[.!?]["'”’)\]]*)\s+(?![a-z])|(?<=[。！？])/;

function splitLongSentence(sentence, maxSize) {
  const parts = [];
  let rest = sentence;
  while (rest.length > maxSize) {
    const cut = rest.lastIndexOf(" ", maxSize);
    const at = cut > maxSize / 2 ? cut : maxSize; // no good space: cut mid-word
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

// Splits text into pieces of at most maxSize characters, never inside a
// sentence unless the sentence alone is too long.
function splitIntoPieces(text, maxSize = MAX_PIECE, overlap = OVERLAP) {
  // Units in reading order, each remembering what separated it from the one before
  const units = [];
  for (const line of text.split(/\r?\n/)) {
    const paragraph = line.trim();
    if (!paragraph) continue;
    const sentences = paragraph.length <= maxSize
      ? [paragraph]
      : paragraph.split(SENTENCE_END).filter(Boolean).flatMap((s) => splitLongSentence(s.trim(), maxSize));
    sentences.forEach((s, i) => units.push({ text: s, sep: i === 0 ? "\n" : " " }));
  }

  const pieces = [];
  let current = []; // units in the piece being built
  const length = (list) => list.reduce((n, u, i) => n + u.text.length + (i ? u.sep.length : 0), 0);
  const render = (list) => list.map((u, i) => (i ? u.sep : "") + u.text).join("");

  for (const unit of units) {
    if (current.length && length([...current, unit]) > maxSize) {
      pieces.push(render(current));
      // Start the next piece with the last whole sentences of this one, for overlap
      const carry = [];
      for (let i = current.length - 1; i >= 0; i--) {
        if (length([current[i], ...carry]) > overlap) break;
        carry.unshift(current[i]);
      }
      current = length([...carry, unit]) <= maxSize ? carry : [];
    }
    current.push(unit);
  }
  if (current.length) pieces.push(render(current));
  return pieces;
}

// A short line on its own, like "Opening hours", that starts a new section.
function isHeading(line, nextLine) {
  const t = line.trim();
  return Boolean(nextLine)
    && t.length > 0 && t.length <= 60
    && t.split(/\s+/).length <= 8
    && !/[.!?,;:。！？]$/.test(t)
    && !/^([-*•]|\d+[.)])\s/.test(t);
}

// Breaks a typed note into a title and sections. The first line is the
// note's title when the note has more than one line.
function sectionsFromNote(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { title: null, sections: [{ heading: null, text: lines.join("\n") }] };

  const [title, ...body] = lines;
  const sections = [];
  let section = { heading: null, lines: [] };
  body.forEach((line, i) => {
    if (isHeading(line, body[i + 1])) {
      if (section.heading || section.lines.length) sections.push(section);
      section = { heading: line, lines: [] };
    } else {
      section.lines.push(line);
    }
  });
  sections.push(section);

  return {
    title,
    sections: sections
      // a heading with nothing under it is kept as text
      .map((s) => (s.lines.length ? s : { heading: null, lines: s.heading ? [s.heading] : [] }))
      .filter((s) => s.lines.length)
      .map((s) => ({ heading: s.heading, text: s.lines.join("\n") })),
  };
}

// The searchable pieces of a typed note or a plain text file, each labelled
// "Title > Section => text". The source is "note" or the file's name.
export function* documentsFromNote(text, source) {
  const { title, sections } = sectionsFromNote(text);
  for (const { heading, text: sectionText } of sections) {
    const label = [title, heading].filter(Boolean).join(" > ");
    for (const piece of splitIntoPieces(sectionText)) {
      yield { content: label ? `${label} => ${piece}` : piece, metadata: { source } };
    }
  }
}

// The searchable pieces of a web page, from processHTML's output, each
// labelled "Page title > Heading > Subheading => text".
export function* documentsFromPage(blocks, url) {
  let headings = [];
  let section = "";
  const flush = function* () {
    if (section.trim()) {
      for (const piece of splitIntoPieces(section.trim())) {
        yield { content: `${headings.join(" > ")} => ${piece}`, metadata: { source: url } };
      }
    }
    section = "";
  };

  for (const { tag, text } of blocks) {
    if (tag === "title") {
      headings = [text];
    } else if (/^h[1-6]$/.test(tag)) {
      // A short leftover like "2024 — Now" usually belongs to the heading that
      // follows, so it's carried into the next section instead.
      if (section.trim().length >= 40) yield* flush();
      headings = headings.slice(0, Number(tag[1])).concat(text);
    } else {
      // One piece per line, so labels and values from separate blocks don't run together
      section += `\n${text}`;
    }
  }
  yield* flush();
}

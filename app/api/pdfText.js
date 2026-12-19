import { getDocumentProxy } from "unpdf";

// Reads a PDF's text with its layout, in the same shape processHTML gives for
// web pages: { tag: "title" | "h1".."h3" | "text", text }, in reading order.
// Returns { blocks, pages }.
//
// A PDF has no paragraphs or headings, only positioned pieces of text, and its
// lines are the printed lines. So the structure is rebuilt:
// - Pieces on the same baseline become one line.
// - Text bigger than the body text is a heading (the biggest size is h1, the
//   next h2), and a short line that is all in a different font from the body
//   (usually bold) is a subheading.
// - Wrapped lines are joined back into paragraphs. A paragraph ends at a
//   bullet, a sentence end, a change of indent, a heading, or a line that
//   starts with a label in another font ("Frameworks: ...").

const BULLET = /^[●•▪◦‣∙·*–-]$/;

export async function pdfBlocks(bytes, title) {
  const pdf = await getDocumentProxy(bytes);
  const lines = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number);
    const { items } = await page.getTextContent();
    lines.push(...linesOf(items));
  }

  // The body text's size and font: whatever most of the characters use
  const bodySize = mostCommon(lines.flatMap((line) => line.items.map((item) => [item.size, item.str.length])));
  const bodyFont = mostCommon(lines.flatMap((line) => line.items.map((item) => [item.font, item.str.length])));
  const headingSizes = [...new Set(lines.map((line) => line.size).filter((size) => size > bodySize * 1.05))]
    .sort((a, b) => b - a)
    .slice(0, 2);

  const blocks = [{ tag: "title", text: title }];
  let paragraph = null; // { text, x } being built
  const endParagraph = () => {
    if (paragraph) blocks.push({ tag: "text", text: paragraph.text });
    paragraph = null;
  };

  for (const line of lines) {
    const level = headingLevel(line, headingSizes, bodyFont);
    if (level) {
      endParagraph();
      blocks.push({ tag: `h${level}`, text: line.text });
      continue;
    }
    const startsWithLabel = line.items[0].font !== bodyFont && /:$/.test(line.items[0].str.trim());
    const continues = paragraph
      && !line.bullet
      && !startsWithLabel
      && Math.abs(line.x - paragraph.x) < 3
      && !/[.!?;]$/.test(paragraph.text);
    if (continues) {
      paragraph.text += ` ${line.text}`;
    } else {
      endParagraph();
      paragraph = { text: line.bullet ? `• ${line.text}` : line.text, x: line.x };
    }
  }
  endParagraph();
  return { blocks, pages: pdf.numPages };
}

// Groups a page's text pieces into printed lines, in the PDF's own order
// (which follows columns). A new line starts when the baseline moves or the
// text jumps back to the left.
function linesOf(items) {
  const lines = [];
  let line = null;
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const [, , , d, x, y] = item.transform;
    const piece = { str: item.str, x, y, size: Math.round(Math.abs(d) * 10) / 10, font: item.fontName, end: x + item.width };
    const sameLine = line && Math.abs(piece.y - line.y) < piece.size * 0.5 && piece.x >= line.end - 1;
    if (!sameLine) {
      line = { items: [], y: piece.y, end: piece.x };
      lines.push(line);
    }
    line.items.push(piece);
    line.end = piece.end;
  }

  return lines.map(({ items: pieces }) => {
    // A bullet is its own piece; the text starts after it
    const bullet = pieces.length > 1 && BULLET.test(pieces[0].str.trim());
    const words = bullet ? pieces.slice(1) : pieces;
    let text = "";
    let end = null;
    for (const piece of words) {
      const gap = end !== null && piece.x - end > piece.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(piece.str);
      text += (gap ? " " : "") + piece.str;
      end = piece.end;
    }
    return {
      items: pieces,
      text: text.replace(/\s+/g, " ").trim(),
      x: words[0].x,
      size: Math.max(...pieces.map((piece) => piece.size)),
      bullet,
    };
  }).filter((line) => line.text);
}

// 1 or 2 for a line in a heading size, 3 for a short line that is all in
// another font than the body (usually bold), otherwise 0 (body text).
function headingLevel(line, headingSizes, bodyFont) {
  const sizeLevel = headingSizes.indexOf(line.size) + 1;
  if (sizeLevel) return sizeLevel;
  const short = line.text.length <= 70 && line.text.split(" ").length <= 10;
  const allOtherFont = line.items.every((item) => item.font !== bodyFont);
  return !line.bullet && short && allOtherFont && !/[.:,;]$/.test(line.text) ? 3 : 0;
}

// The value with the largest total weight, from [value, weight] pairs
function mostCommon(pairs) {
  const totals = new Map();
  for (const [value, weight] of pairs) totals.set(value, (totals.get(value) || 0) + weight);
  return [...totals].sort((a, b) => b[1] - a[1])[0]?.[0];
}

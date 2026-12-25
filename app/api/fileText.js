import mammoth from "mammoth";
import { documentsFromNote, documentsFromPage } from "@/app/api/chunking";
import { UserError } from "@/app/api/errors";
import { processHTML } from "@/app/api/htmlToText";
import { pdfBlocks } from "@/app/api/pdfText";
import { markdownBlocks, recognizeText } from "@/app/api/recognize";
import { LIMITS } from "@/app/limits";

// The kinds of file that can be uploaded, by extension. Old .doc files use a
// different format that can't be read, so they're asked for as .docx.
const FILE_TYPES = {
  pdf: "PDF",
  docx: "Word document",
  txt: "text file",
  md: "Markdown file",
  png: "picture",
  jpg: "picture",
  jpeg: "picture",
  webp: "picture",
};
const IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

export const FILE_TOO_BIG = `Files can be up to ${LIMITS.fileBytes / 1024 / 1024} MB.`;

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Reads an uploaded file. Word documents and PDFs keep their headings, so
// they're split into sections like a web page; text and Markdown files are
// split like a typed note, with the file name as the title. Returns
// { title, pieces }.
//
// A scanned PDF (only pictures of text) or a photo needs text recognition,
// which costs money, so it isn't done here: the result is then
// { title, recognize }, and recognize() returns the pieces once the caller has
// checked the daily limit.
export async function piecesFromFile(file) {
  const name = String(file.name || "file").slice(0, 200);
  const extension = name.split(".").pop().toLowerCase();
  if (!FILE_TYPES[extension]) {
    throw new UserError(
      extension === "doc"
        ? "Old .doc files can't be read. Save it as .docx in Word, then upload that."
        : extension === "heic" || extension === "heif"
          ? "iPhone HEIC photos can't be read. Take a screenshot of it, or save it as JPG, then upload that."
          : "Upload a PDF, Word (.docx), text (.txt), Markdown (.md) or picture (PNG, JPG, WebP) file."
    );
  }
  if (file.size > LIMITS.fileBytes) {
    throw new UserError(FILE_TOO_BIG);
  }

  const title = name.replace(/\.[^.]+$/, "");
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (IMAGE_TYPES[extension]) {
    return { title: name, recognize: () => recognizedPieces(bytes, IMAGE_TYPES[extension], name, title) };
  }

  if (extension === "docx" || extension === "pdf") {
    let blocks;
    let pages = 0;
    try {
      if (extension === "pdf") {
        ({ blocks, pages } = await pdfBlocks(bytes, title));
      } else {
        const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
        blocks = [...processHTML(`<title>${escapeHtml(title)}</title><body>${html}</body>`)];
      }
    } catch (error) {
      console.error(`Reading a .${extension} file failed:`, error);
      throw new UserError(extension === "pdf"
        ? "That PDF couldn't be read. It may be damaged or password-protected."
        : "That Word file couldn't be read. Is it a .docx file that opens in Word?");
    }
    const length = textLength(blocks);

    // A PDF with no text is a scan: its text is read from the pictures
    if (extension === "pdf" && length === 0) {
      if (pages > LIMITS.scanPages) {
        throw new UserError(`That PDF is a scan, and scans can be up to ${LIMITS.scanPages} pages. Try a shorter part of it.`);
      }
      return { title: name, recognize: () => recognizedPieces(bytes, "application/pdf", name, title) };
    }
    return { title: name, pieces: checkedPieces(length, length ? [...documentsFromPage(blocks, name)] : []) };
  }

  let text = new TextDecoder().decode(bytes);
  text = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
  // Markdown headings ("## Hours") become plain lines, which are read as headings
  if (extension === "md") text = text.replace(/^#{1,6}[ \t]+/gm, "");
  return { title: name, pieces: checkedPieces(text.length, [...documentsFromNote(`${title}\n${text}`, name)]) };
}

// The pieces of a scan or photo, from its recognized text
async function recognizedPieces(bytes, mimeType, name, title) {
  const markdown = await recognizeText(bytes, mimeType, name);
  const blocks = markdownBlocks(markdown, title);
  const length = textLength(blocks);
  if (length === 0) throw new UserError("No text could be read in that file. Is the writing clear and the right way up?");
  return checkedPieces(length, [...documentsFromPage(blocks, name)]);
}

// How much text there is in blocks. The first, the title, is the file name,
// not the file's text.
function textLength(blocks) {
  return blocks.slice(1).reduce((n, block) => n + block.text.length, 0);
}

function checkedPieces(length, pieces) {
  if (length === 0 || pieces.length === 0) throw new UserError("No text was found in that file.");
  if (length > LIMITS.fileChars) {
    throw new UserError(`That file has too much text (over ${LIMITS.fileChars.toLocaleString("en-US")} characters). Try a shorter file or split it up.`);
  }
  return pieces;
}

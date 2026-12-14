import mammoth from "mammoth";
import { extractText } from "unpdf";
import { documentsFromNote, documentsFromPage } from "@/app/api/chunking";
import { UserError } from "@/app/api/errors";
import { processHTML } from "@/app/api/htmlToText";
import { LIMITS } from "@/app/limits";

// The kinds of file that can be uploaded, by extension. Old .doc files use a
// different format that can't be read, so they're asked for as .docx.
export const FILE_TYPES = {
  pdf: "PDF",
  docx: "Word document",
  txt: "text file",
  md: "Markdown file",
};

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The searchable pieces of an uploaded file. Word documents keep their
// headings, so they're split into sections like a web page; PDFs and text
// files are split like a typed note, with the file name as the title.
export async function piecesFromFile(file) {
  const name = String(file.name || "file").slice(0, 200);
  const extension = name.split(".").pop().toLowerCase();
  if (!FILE_TYPES[extension]) {
    throw new UserError(
      extension === "doc"
        ? "Old .doc files can't be read. Save it as .docx in Word, then upload that."
        : "Upload a PDF, Word (.docx), text (.txt) or Markdown (.md) file."
    );
  }
  if (file.size > LIMITS.fileBytes) {
    throw new UserError(`Files can be up to ${LIMITS.fileBytes / 1024 / 1024} MB.`);
  }

  const title = name.replace(/\.[^.]+$/, "");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let pieces;
  let length;

  if (extension === "docx") {
    let html;
    try {
      ({ value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) }));
    } catch (error) {
      console.error("Reading a Word file failed:", error);
      throw new UserError("That Word file couldn't be read. Is it a .docx file that opens in Word?");
    }
    const blocks = [...processHTML(`<title>${escapeHtml(title)}</title><body>${html}</body>`)];
    length = blocks.reduce((n, block) => n + block.text.length, 0);
    pieces = [...documentsFromPage(blocks, name)];
  } else {
    let text;
    if (extension === "pdf") {
      try {
        ({ text } = await extractText(bytes, { mergePages: true }));
      } catch (error) {
        console.error("Reading a PDF failed:", error);
        throw new UserError("That PDF couldn't be read. It may be damaged or password-protected.");
      }
    } else {
      text = new TextDecoder().decode(bytes);
    }
    text = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
    // Markdown headings ("## Hours") become plain lines, which are read as headings
    if (extension === "md") text = text.replace(/^#{1,6}[ \t]+/gm, "");
    length = text.length;
    pieces = [...documentsFromNote(`${title}\n${text}`, name)];
  }

  if (length === 0 || pieces.length === 0) {
    throw new UserError(
      extension === "pdf"
        ? "No text was found in that PDF. If it's a scan, it's only pictures of text, which can't be read."
        : "No text was found in that file."
    );
  }
  if (length > LIMITS.fileChars) {
    throw new UserError(`That file has too much text (over ${LIMITS.fileChars.toLocaleString("en-US")} characters). Try a shorter file or split it up.`);
  }
  return { title: name, pieces };
}

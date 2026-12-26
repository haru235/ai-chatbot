// True for an http:// or https:// address.
export function isValidHttpUrl(string) {
  try {
    const url = new URL(string);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// Saved pieces look like "Title > Section => text". Returns the part after the
// title as the section ("Training", or "Experience > AVID Tutor"), and the text.
export function splitPieceLabel(content) {
  const at = (content || "").indexOf(" => ");
  if (at === -1) return { section: "", text: content || "" };
  const path = content.slice(0, at).split(" > ");
  return { section: (path.length > 1 ? path.slice(1) : path).join(" > "), text: content.slice(at + 4) };
}

// A short, readable label for where a matched source came from: a web page
// shows its address, a file its name, and a typed note whose note it is.
export function describeSource(metadata, currentUserId) {
  const source = metadata?.source || "";
  if (metadata?.kind === "file") return source;
  if (isValidHttpUrl(source)) {
    const url = new URL(source);
    return url.hostname.replace(/^www\./, "") + (url.pathname === "/" ? "" : url.pathname);
  }
  if (currentUserId && metadata?.by === currentUserId) return "Your note";
  return source ? `Note from ${source}` : "Note";
}

// The same question typed slightly differently ("Open today?" and "open today")
// gives the same key
export function questionKey(question) {
  return question.trim().toLowerCase().replace(/[?!.\s]+$/, "");
}

// The start of a note that answers these questions, ready for the answer. A few
// wordings help the note match however it's asked.
export function noteForQuestions(questions) {
  return `${questions.slice(0, 5).map((question) => `Q: ${question}`).join("\n")}\nA: `;
}

// The time this many days before now
export function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

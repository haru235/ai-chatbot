export function isValidHttpUrl(string) {
    let url;
    
    try {
      url = new URL(string);
    } catch (_) {
      return false;  
    }
  
    return url.protocol === "http:" || url.protocol === "https:";
  }

// Saved pieces look like "Title > Section => text". Returns the part after the
// title as the section ("Training", or "Experience > AVID Tutor"), and the text.
export function splitPieceLabel(content) {
    const at = (content || "").indexOf(" => ");
    if (at === -1) return { section: "", text: content || "" };
    const path = content.slice(0, at).split(" > ");
    return { section: (path.length > 1 ? path.slice(1) : path).join(" > "), text: content.slice(at + 4) };
  }

// A short, readable label for where a matched source came from:
// a website shows its address, a typed note shows whose note it is.
export function describeSource(metadata, currentUserId) {
    const source = metadata?.source || "";
    if (isValidHttpUrl(source)) {
      const url = new URL(source);
      return url.hostname.replace(/^www\./, "") + (url.pathname === "/" ? "" : url.pathname);
    }
    if (currentUserId && metadata?.by === currentUserId) return "Your note";
    return source ? `Note from ${source}` : "Note";
  }
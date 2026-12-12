export function isValidHttpUrl(string) {
    let url;
    
    try {
      url = new URL(string);
    } catch (_) {
      return false;  
    }
  
    return url.protocol === "http:" || url.protocol === "https:";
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
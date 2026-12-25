// Reading the API routes' replies in the browser, shared by the app
// (firebase.js, page.js) and each bot's embed page (EmbedChat.js).

// The server's reason for refusing a request, as an error to throw
export async function refusal(response) {
  const data = await response.json().catch(() => ({}));
  return new Error(data.error || `Something went wrong (error ${response.status}).`);
}

// Reads a streamed reply, which comes as one JSON object per line, calling
// onLine with each object
export async function readJsonLines(response, onLine) {
  const handle = (line) => {
    if (!line.trim()) return;
    try {
      onLine(JSON.parse(line));
    } catch (error) {
      if (error instanceof SyntaxError) console.error("Unreadable line from the server:", line);
      else throw error;
    }
  };

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    lines.forEach(handle);
  }
  handle(buffer + decoder.decode());
}

// The body for a chat request: the conversation, ending with the new message
export function chatBody(messages, text) {
  return {
    messages: messages.map(({ role, content }) => ({ role, content })),
    query: text,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, // so the bot knows today's date here
  };
}

// Reads a chat reply (see app/api/answer.js), calling onText with the reply so
// far as it streams in, and onContext with the knowledge it was based on.
// Returns the whole reply, or throws with the reason there isn't one.
export async function readReply(response, { onText, onContext }) {
  if (!response.ok) throw await refusal(response);
  let reply = "";
  let serverError = null;
  await readJsonLines(response, (data) => {
    if (data.type === "context") {
      onContext?.(data.documents);
    } else if (data.type === "content") {
      reply += data.content;
      onText(reply);
    } else if (data.error) {
      serverError = data.error;
    }
  });
  if (serverError) throw new Error(serverError);
  if (!reply) throw new Error("No reply came back. Please try again.");
  return reply;
}

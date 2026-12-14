import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// The browser's Firebase connection: Google sign-in and the Firestore database
// (chat history and bot setups). These values are public by design; the
// Firestore rules decide what each user may read and write.
const app = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});

export const auth = getAuth(app);
export const db = getFirestore(app);

// fetch() with the signed-in user's token, which the API routes require
export async function authedFetch(url, options = {}) {
  const token = await auth.currentUser?.getIdToken();
  return fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
}

// Posts to an API route (JSON, or a FormData upload) and reads its streamed
// reply line by line (see readJsonLines). Throws with the server's message if
// it refuses. An AbortSignal in options stops it (it then throws an AbortError).
export async function postStream(url, body, onLine, { signal } = {}) {
  const response = await authedFetch(url, body instanceof FormData
    ? { method: "POST", body, signal }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Something went wrong (error ${response.status}).`);
  }
  await readJsonLines(response, onLine);
}

// The API routes stream one JSON object per line. A line can arrive split
// across chunks, so unfinished text waits for the next chunk.
async function readJsonLines(response, onLine) {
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

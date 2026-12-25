import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { readJsonLines, refusal } from "./apiClient";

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

// fetch() with the signed-in user's token, which the API routes require. A
// `json` option is sent as the JSON body.
async function authedFetch(url, { json, ...options } = {}) {
  const token = await auth.currentUser?.getIdToken();
  const headers = { ...options.headers, Authorization: `Bearer ${token}` };
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(json);
  }
  return fetch(url, { ...options, headers });
}

// Calls an API route and returns its JSON. Throws with the server's message if
// it refuses.
export async function fetchJson(url, options) {
  const response = await authedFetch(url, options);
  if (!response.ok) throw await refusal(response);
  return response.json();
}

// Posts JSON, or a FormData upload, to an API route, returning the response.
// An AbortSignal in options stops it (it then throws an AbortError).
export function post(url, body, { signal } = {}) {
  return authedFetch(url, body instanceof FormData
    ? { method: "POST", body, signal }
    : { method: "POST", json: body, signal });
}

// Posts to an API route and reads its streamed reply line by line (see
// readJsonLines). Throws with the server's message if it refuses.
export async function postStream(url, body, onLine, options) {
  const response = await post(url, body, options);
  if (!response.ok) throw await refusal(response);
  await readJsonLines(response, onLine);
}

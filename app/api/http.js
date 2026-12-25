import { NextResponse } from "next/server";

// Replies and request reading shared by the API routes.

// A JSON reply of { error } with this status
export function jsonError(error, status) {
  return NextResponse.json({ error }, { status });
}

export const signInFirst = () => jsonError("Please sign in first.", 401);
export const unreadable = () => jsonError("That request couldn't be read.", 400);

// The request's JSON body, or null if it isn't a JSON object
export async function readJsonBody(req) {
  try {
    const body = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

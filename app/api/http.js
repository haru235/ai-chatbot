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

// Whether a call may run a daily job. Vercel sends "Authorization: Bearer
// <CRON_SECRET>" on scheduled calls when that environment variable is set. If
// it isn't, anyone may: the jobs do nothing harmful when called often.
export function isScheduler(req) {
  const secret = process.env.CRON_SECRET;
  return !secret || req.headers.get("authorization") === `Bearer ${secret}`;
}

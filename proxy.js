import { NextResponse } from "next/server";
import { embedPageHeaders, findPublished } from "@/app/api/embed";

// Runs before each bot's embed page (/embed/<code>) to set its own security
// headers: the page may be shown in a frame only on the sites its owner
// listed. The rest of the app gets its headers from next.config.mjs, which
// leaves this page out.
export async function proxy(request) {
  const id = request.nextUrl.pathname.split("/")[2];
  let sites = null; // unknown or turned off: no site may show it
  try {
    sites = (await findPublished(id))?.sites ?? null;
  } catch (error) {
    console.error(error);
  }
  const response = NextResponse.next();
  for (const [key, value] of Object.entries(embedPageHeaders(sites))) response.headers.set(key, value);
  return response;
}

export const config = { matcher: "/embed/:id" };

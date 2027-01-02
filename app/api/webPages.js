import { documentsFromPage } from "@/app/api/chunking";
import { supabase } from "@/app/api/clients";
import { UserError, isOutOfCredit } from "@/app/api/errors";
import { processHTML } from "@/app/api/htmlToText";
import { embedPieces, replaceDocuments, usablePieces } from "@/app/api/knowledge";
import { fetchWebPage } from "@/app/api/safeFetch";
import { knowledgeChanged } from "@/app/api/stats";

// Reading web pages, and keeping the saved ones current: once a day each page
// is read again, and saved if its text changed.

const PAGES_PER_RUN = 50; // those waiting longest go first, so the rest get their turn on later days
const AT_ONCE = 5;
const RUN_MS = 40000; // no new page is started after this, so the run ends within the route's time limit
const DUE_AFTER_MS = 20 * 60 * 60 * 1000; // a little under a day, as the scheduler's time varies
// A page with much less text than before is more likely an error message or a
// "checking your browser" screen than the real page
const SMALLEST_SHARE = 0.3;

// The searchable pieces of the page at this address, as it is now
export async function readWebPage(address) {
  const html = await fetchWebPage(address); // size, time and private-address limits: see safeFetch.js
  return [...documentsFromPage(processHTML(html, address), address)];
}

// Checks the pages that are due, returning how many of each result there were:
// { updated, unchanged, failed }. Calling it more often than daily does
// nothing, so its route can be public.
export async function checkWebPages(read = readWebPage) {
  const started = Date.now();
  const due = new Date(started - DUE_AFTER_MS).toISOString();
  const { data: pages, error } = await supabase
    .from("contexts")
    .select("id, user_id, kind, source, checked_at, failing_since")
    .eq("kind", "url")
    .lt("checked_at", due)
    .order("checked_at", { ascending: true })
    .limit(PAGES_PER_RUN);
  if (error) throw error;

  const counts = { updated: 0, unchanged: 0, failed: 0 };
  let stopped = false;
  const work = async () => {
    while (pages.length && !stopped && Date.now() - started < RUN_MS) {
      const page = pages.shift();
      try {
        const result = await checkPage(page, due, read);
        if (result) counts[result] += 1;
      } catch (failure) {
        // Ours, the database's or OpenAI's fault, not the page's: try again next time
        console.error(`Checking web page ${page.id} failed:`, failure);
        counts.failed += 1;
        await update(page, { checked_at: page.checked_at }).catch(console.error);
        if (isOutOfCredit(failure)) stopped = true; // the rest would fail too
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return counts;
}

async function checkPage(page, due, read) {
  const now = new Date().toISOString();
  // Claims the page, so two runs at once don't both do it
  const { data: claimed, error } = await supabase
    .from("contexts").update({ checked_at: now }).eq("id", page.id).lt("checked_at", due).select("id");
  if (error) throw error;
  if (!claimed.length) return null;

  const { data: saved, error: savedError } = await supabase.from("documents").select("content").eq("context_id", page.id);
  if (savedError) throw savedError;

  let pieces;
  try {
    pieces = usablePieces(await read(page.source));
    if (textLength(pieces) < textLength(saved) * SMALLEST_SHARE) throw new UserError("The page has much less text than before.");
  } catch (failure) {
    // The bot keeps the copy it has
    console.log(`Web page ${page.id} couldn't be read: ${failure.message}`);
    if (!page.failing_since) await update(page, { failing_since: now });
    return "failed";
  }

  if (sameText(pieces, saved)) {
    if (page.failing_since) await update(page, { failing_since: null });
    return "unchanged";
  }
  await replaceDocuments(page, null, await embedPieces(page.user_id, page, pieces));
  await knowledgeChanged(page.user_id);
  return "updated";
}

async function update(page, changes) {
  const { error } = await supabase.from("contexts").update(changes).eq("id", page.id);
  if (error) throw error;
}

const textLength = (pieces) => pieces.reduce((sum, { content }) => sum + content.length, 0);
const sorted = (pieces) => JSON.stringify(pieces.map(({ content }) => content).sort());
const sameText = (a, b) => sorted(a) === sorted(b);

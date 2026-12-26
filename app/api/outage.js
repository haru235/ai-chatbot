import { after } from "next/server";
import { supabase } from "@/app/api/clients";
import { getEmbedding } from "@/app/api/embedding";
import { isOutOfBudget } from "@/app/api/errors";

// Remembers when OpenAI refuses requests because the app's budget is used up
// (the outages table, supabase/migrations/*_openai_failures.sql), so bubbles
// on owners' websites can hide instead of failing. Nothing here throws: a
// problem with it must not break the chat.

const RETRY_MS = 10 * 60 * 1000; // how long to wait before asking OpenAI again

// When OpenAI last refused for lack of budget, or null if it's working (or
// that can't be read). If that was a while ago, it's tried again after the
// response, so everything comes back by itself, without a visitor's message
// being the one to find out.
export async function openAIOutage() {
  const { data, error } = await supabase.from("outages").select("at").eq("service", "openai").maybeSingle();
  if (error) console.error("Couldn't check for an OpenAI outage:", error);
  if (error || !data) return null;
  if (Date.now() - new Date(data.at).getTime() > RETRY_MS) after(tryAgain);
  return data.at;
}

async function startOutage() {
  const { error } = await supabase.from("outages").upsert({ service: "openai", at: new Date().toISOString() });
  if (error) console.error("Couldn't remember the OpenAI outage:", error);
}

// Remembers it if this error is OpenAI refusing for lack of budget
export async function noteOutage(error) {
  if (isOutOfBudget(error)) await startOutage();
}

export async function endOutage() {
  const { error } = await supabase.from("outages").delete().eq("service", "openai");
  if (error) console.error("Couldn't clear the OpenAI outage:", error);
}

// The smallest request there is; it costs next to nothing
async function tryAgain() {
  try {
    await getEmbedding("hi");
    await endOutage();
  } catch (error) {
    if (isOutOfBudget(error)) await startOutage();
    else console.error("Trying OpenAI again failed:", error);
  }
}

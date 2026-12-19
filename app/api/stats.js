import { supabase } from "@/app/api/clients";

// Stats about the questions each bot gets (supabase/chat-stats.sql).

const KEEP_DAYS = 90;
export const STATS_DAYS = 30; // how far back the Stats tab looks

// Records a question asked of a user's own bot, with how much of its knowledge
// matched, and removes that user's rows older than KEEP_DAYS. Never throws:
// stats must not break the chat.
export async function recordQuestion(userId, question, documents) {
  try {
    const similarities = documents.map((doc) => doc.similarity).filter((s) => typeof s === "number");
    const { error } = await supabase.from("chat_events").insert({
      user_id: userId,
      question: question.slice(0, 500),
      matches: documents.length,
      best_match: similarities.length ? Math.max(...similarities) : null,
    });
    if (error) throw error;
    const cutoff = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { error: pruneError } = await supabase.from("chat_events").delete().eq("user_id", userId).lt("created_at", cutoff);
    if (pruneError) throw pruneError;
  } catch (error) {
    console.error("Couldn't record the question for stats:", error);
  }
}

// The user's questions from the last STATS_DAYS days, newest first:
// [{ question, matches, created_at }]. The page groups them by its own
// time zone.
export async function recentQuestions(userId) {
  const since = new Date(Date.now() - STATS_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("chat_events")
    .select("question, matches, created_at")
    .eq("user_id", userId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw error;
  return data;
}

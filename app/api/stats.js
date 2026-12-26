import { supabase } from "@/app/api/clients";
import { isAnswerable, judgeReply, matchTopics } from "@/app/api/judge";
import { daysAgo, questionKey } from "@/app/utils";

// The questions each bot gets, for the Stats tab (the chat_events table,
// supabase/migrations/*_chat_stats.sql and *_uncovered_questions.sql).

const KEEP_DAYS = 90;
export const STATS_DAYS = 30; // how far back the Stats tab looks
const RECHECK_AT_ONCE = 20; // different questions checked again per visit to the Stats tab
const GROUP_AT_ONCE = 50; // different questions grouped per visit

// Records a question asked of a user's own bot: how much of its knowledge
// matched, and whether the reply answered it. `complete` is false for a reply
// that failed or was stopped, which can't be judged. Small talk isn't
// recorded. Also removes the user's rows older than KEEP_DAYS. Never throws:
// stats must not break the chat.
export async function recordQuestion(userId, { question, documents, reply, complete }) {
  try {
    const verdict = complete && reply ? await judgeReply(question, reply) : null;
    if (verdict === "chat") return;
    const similarities = documents.map((doc) => doc.similarity).filter((s) => typeof s === "number");
    const { error } = await supabase.from("chat_events").insert({
      user_id: userId,
      question: question.slice(0, 500),
      matches: documents.length,
      best_match: similarities.length ? Math.max(...similarities) : null,
      answered: verdict ? verdict === "answered" : null,
    });
    if (error) throw error;
    const cutoff = daysAgo(KEEP_DAYS).toISOString();
    const { error: pruneError } = await supabase.from("chat_events").delete().eq("user_id", userId).lt("created_at", cutoff);
    if (pruneError) throw pruneError;
  } catch (error) {
    console.error("Couldn't record the question for stats:", error);
  }
}

// Deletes every question recorded for the user, also those older than the
// Stats tab shows.
export async function clearQuestions(userId) {
  const { error } = await supabase.from("chat_events").delete().eq("user_id", userId);
  if (error) throw error;
}

// A question is covered if some knowledge matched it and the reply answered it.
// Where the reply wasn't judged, the match alone decides.
const isCovered = ({ matches, answered }) => matches > 0 && answered !== false;

// Remembers that the user's knowledge changed, so questions it didn't cover
// are checked again when they next open Stats. Never throws: the knowledge
// itself is saved.
export async function knowledgeChanged(userId) {
  const { error } = await supabase
    .from("chat_events")
    .update({ recheck: true })
    .eq("user_id", userId)
    .or("matches.eq.0,answered.eq.false");
  if (error) console.error("Couldn't mark questions to check again:", error);
}

// The user's questions from the last STATS_DAYS days, as a query to add to
const recentEvents = (userId, columns) =>
  supabase.from("chat_events").select(columns).eq("user_id", userId).gte("created_at", daysAgo(STATS_DAYS).toISOString());

// These rows by question, so the same one asked twice is handled once: a Map
// of its key (see questionKey) to { question, ids }, with at most `max` of them
function byQuestion(rows, max) {
  const groups = new Map();
  for (const { id, question } of rows) {
    const key = questionKey(question);
    if (groups.has(key)) groups.get(key).ids.push(id);
    else if (groups.size < max) groups.set(key, { question, ids: [id] });
  }
  return groups;
}

// Changes these rows of the user's questions
async function updateQuestions(userId, ids, values) {
  if (ids.length === 0) return;
  const { error } = await supabase.from("chat_events").update(values).eq("user_id", userId).in("id", ids);
  if (error) throw error;
}

// Checks the questions that weren't covered against the user's knowledge as it
// is now, where it changed since the last check, and saves which ones it
// covers. Ones that couldn't be checked stay marked for next time.
export async function recheckQuestions(userId) {
  const { data, error } = await recentEvents(userId, "id, question, matches, answered")
    .eq("recheck", true)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  const checks = [...byQuestion(data.filter((row) => !isCovered(row)), RECHECK_AT_ONCE).values()];

  const save = (ids, values) => updateQuestions(userId, ids, values);
  // Unmarked first, so knowledge added during the check marks them again
  await save(checks.flatMap((check) => check.ids), { recheck: false });
  const results = await Promise.all(checks.map((check) => isAnswerable(userId, check.question)));
  const idsWith = (result) => checks.flatMap((check, i) => (results[i] === result ? check.ids : []));
  await save(idsWith(true), { resolved: true });
  await save(idsWith(false), { resolved: false });
  await save(idsWith(null), { recheck: true });
}

// Puts the uncovered questions that aren't in a group yet with those the same
// answer would settle ("Is there parking?" and "Where do I park?"). If the
// model can't be asked, they stay ungrouped until next time.
export async function groupQuestions(userId) {
  const { data, error } = await recentEvents(userId, "id, question, matches, answered, resolved, topic")
    .order("created_at", { ascending: true })
    .limit(2000);
  if (error) throw error;

  const uncovered = data.filter((row) => !isCovered(row) && !row.resolved);
  const topics = [...new Set(uncovered.map((row) => row.topic).filter(Boolean))].slice(-GROUP_AT_ONCE);
  const topicOf = new Map(topics.map((topic) => [questionKey(topic), topic])); // by question
  for (const row of uncovered) if (row.topic) topicOf.set(questionKey(row.question), row.topic);

  const loose = byQuestion(uncovered.filter((row) => !row.topic), GROUP_AT_ONCE);
  const isNew = [...loose].filter(([key]) => !topicOf.has(key)).map(([, { question }]) => question);
  const found = await matchTopics(topics, isNew);
  if (!found) return;
  isNew.forEach((question, i) => topicOf.set(questionKey(question), found[i]));
  await Promise.all([...loose].map(([key, { ids }]) => updateQuestions(userId, ids, { topic: topicOf.get(key) })));
}

// The user's questions from the last STATS_DAYS days, newest first:
// [{ question, topic, covered, resolved, pending, created_at }]. `covered` is
// whether the bot answered it at the time. For the others, `resolved` is
// whether the knowledge covers it now, and `pending` whether it still needs
// checking again or grouping. Questions with the same `topic` are a group.
export async function recentQuestions(userId) {
  const { data, error } = await recentEvents(userId, "*") // not by name: works just before a new column is added too
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw error;
  return data.map((row) => {
    const covered = isCovered(row);
    return {
      question: row.question,
      covered,
      topic: row.topic || row.question,
      resolved: !covered && row.resolved === true,
      pending: !covered && (row.recheck === true || (!row.resolved && row.topic === null)),
      created_at: row.created_at,
    };
  });
}

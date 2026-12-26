import { openai } from "@/app/api/clients";

// The OpenAI model behind everything but search (see embedding.js): replies,
// rewriting questions, the judging for Stats, and reading scans. Use askModel,
// or spread it into a chat completion request to stream the reply.
//
// It can think before answering, which is turned off: replies start sooner,
// and thinking is billed and counts toward max_completion_tokens. Models like
// this may refuse `temperature` and `max_tokens`, so requests don't use them.
// Shutdown dates: https://developers.openai.com/api/docs/deprecations
export const MODEL = { model: "gpt-6-luna", reasoning_effort: "none" };

// The model's whole reply to these instructions and input (text, or a list of
// content parts such as a file), or "" if it said nothing. Throws if OpenAI
// can't be reached or refuses.
export async function askModel(instructions, input, maxTokens) {
  const completion = await openai.chat.completions.create({
    ...MODEL,
    max_completion_tokens: maxTokens,
    messages: [
      { role: "system", content: instructions },
      { role: "user", content: input },
    ],
  });
  return (completion.choices[0]?.message?.content || "").trim();
}

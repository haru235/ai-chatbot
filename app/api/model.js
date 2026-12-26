// The OpenAI model behind everything but search (see embedding.js): replies,
// rewriting questions, judging replies for Stats, and reading scans. Spread it
// into a chat completion request.
//
// It can think before answering, which is turned off: replies start sooner,
// and thinking is billed and counts toward max_completion_tokens. Models like
// this may refuse `temperature` and `max_tokens`, so requests don't use them.
// Shutdown dates: https://developers.openai.com/api/docs/deprecations
export const MODEL = { model: "gpt-6-luna", reasoning_effort: "none" };

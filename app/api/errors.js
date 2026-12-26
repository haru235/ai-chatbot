// An error whose message is written for the user and safe to show them.
// Anything else (database, network or OpenAI errors) is logged on the server
// and replaced with a general message, so internal details never reach the page.
export class UserError extends Error {}

// Whether OpenAI refused because of too many requests or no credit left
export function isOutOfCredit(error) {
  return error?.status === 429 || error?.code === "insufficient_quota";
}

// Whether OpenAI refused because the budget or credit is used up, which lasts
// until someone raises it or the month ends. Unlike isOutOfCredit, this leaves
// out sending requests too fast, which passes by itself. The codes are from
// https://developers.openai.com/api/docs/guides/error-codes
const BUDGET_CODES = [
  "insufficient_quota",
  "credit_balance_exhausted",
  "organization_spend_limit_exceeded",
  "project_spend_limit_exceeded",
  "api_key_spend_limit_exceeded",
  "organization_usage_limit_exceeded",
];
export function isOutOfBudget(error) {
  return error?.type === "insufficient_quota" || BUDGET_CODES.includes(error?.code);
}

export function messageForUser(error, fallback = "Something went wrong. Please try again.") {
  return error instanceof UserError ? error.message : fallback;
}

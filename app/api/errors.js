// An error whose message is written for the user and safe to show them.
// Anything else (database, network or OpenAI errors) is logged on the server
// and replaced with a general message, so internal details never reach the page.
export class UserError extends Error {}

// Whether OpenAI refused because of too many requests or no credit left
export function isOutOfCredit(error) {
  return error?.status === 429 || error?.code === "insufficient_quota";
}

export function messageForUser(error, fallback = "Something went wrong. Please try again.") {
  return error instanceof UserError ? error.message : fallback;
}

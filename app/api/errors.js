// An error whose message is written for the user and safe to show them.
// Anything else (database, network or OpenAI errors) is logged on the server
// and replaced with a general message, so internal details never reach the page.
export class UserError extends Error {}

export function messageForUser(error, fallback = "Something went wrong. Please try again.") {
  return error instanceof UserError ? error.message : fallback;
}

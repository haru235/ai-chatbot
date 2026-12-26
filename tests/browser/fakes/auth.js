// Stands in for app/api/auth.js in the browser tests: the token is the id of
// the made-up user (see firebase-auth.js).
export async function getSignedInUser(req) {
  const uid = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  return uid.startsWith("user-") ? { uid } : null;
}

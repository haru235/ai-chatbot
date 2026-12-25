// Stand-in for app/api/auth.js: "Authorization: Bearer test-<uid>" is signed in
// as <uid>; anything else isn't signed in.
export async function getSignedInUser(req) {
  const header = req.headers.get("authorization") || "";
  return header.startsWith("Bearer test-") ? { uid: header.slice("Bearer test-".length) } : null;
}

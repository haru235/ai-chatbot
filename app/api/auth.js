import { createRemoteJWKSet, jwtVerify } from "jose";

// Google's public keys for Firebase Auth ID tokens. jose caches them and
// refetches when Google rotates them, so no service account or secret is needed.
const FIREBASE_KEYS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

// Returns the signed-in user ({ uid, name }) for a request that carries a valid
// Firebase ID token as "Authorization: Bearer <token>", or null otherwise.
// Use the uid from here, never a userId sent in the request body.
export async function getSignedInUser(req) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token || !projectId) return null;

  try {
    const { payload } = await jwtVerify(token, FIREBASE_KEYS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
    });
    if (!payload.sub) return null;
    return { uid: payload.sub, name: payload.name || "Anonymous" };
  } catch {
    return null;
  }
}

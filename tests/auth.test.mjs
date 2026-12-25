import assert from "node:assert/strict";
import { test } from "node:test";
// The real module, not the stand-in the other tests use
import { getSignedInUser } from "../app/api/auth.js";

const withToken = (token) => new Request("http://localhost/api/chat", { headers: token ? { authorization: token } : {} });

test("requests without a valid sign-in token are refused", async () => {
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "test-project";
  for (const token of [null, "", "Basic abc", "Bearer ", "Bearer not-a-token", "Bearer a.b.c"]) {
    assert.equal(await getSignedInUser(withToken(token)), null, String(token));
  }
});

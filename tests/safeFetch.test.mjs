import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchWebPage } from "@/app/api/safeFetch";

// None of these reach the network: each is refused before connecting.

test("addresses on private networks are refused", async () => {
  for (const url of [
    "http://127.0.0.1/",
    "http://10.1.2.3/",
    "http://192.168.0.1/admin",
    "http://169.254.169.254/latest/meta-data", // cloud servers' secret settings
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://localhost:9/", // a name that leads to a private address
  ]) {
    await assert.rejects(fetchWebPage(url), /private network/, url);
  }
});

test("only http and https addresses are fetched", async () => {
  await assert.rejects(fetchWebPage("ftp://example.com/menu.txt"), /Only http/);
  await assert.rejects(fetchWebPage("file:///etc/passwd"), /Only http/);
});

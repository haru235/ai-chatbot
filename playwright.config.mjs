import { defineConfig, devices } from "@playwright/test";

// The browser tests (tests/browser): the real pages and API routes in a real
// browser, with stand-ins for Google sign-in, Firestore, Supabase and OpenAI.
// They use the Chrome or Edge that's already installed.
const PORT = 3210;
const SITE_PORT = 3211;
const APP = `http://localhost:${PORT}`;
const browser = process.platform === "win32" ? "msedge" : "chrome"; // every Windows PC has Edge

export default defineConfig({
  testDir: "tests/browser",
  testMatch: "**/*.spec.mjs",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: APP,
    channel: browser,
    trace: "retain-on-failure",
    contextOptions: { reducedMotion: "reduce" }, // or clicks can land beside a chat that is still growing open
  },
  projects: [
    { name: "computer", testIgnore: "**/phone.spec.mjs", use: { viewport: { width: 1366, height: 850 } } },
    {
      name: "phone",
      testMatch: "**/phone.spec.mjs",
      // At a higher scale, emulated taps miss their target in another site's frame
      use: { ...devices["Pixel 7"], deviceScaleFactor: 1, channel: browser },
    },
  ],
  webServer: [
    {
      command: `npx next build && npx next start -p ${PORT}`,
      url: APP,
      env: { BROWSER_TESTS: "1" },
      timeout: 180_000,
    },
    { command: `node tests/browser/site.mjs ${SITE_PORT} ${APP}`, url: `http://127.0.0.1:${SITE_PORT}` },
  ],
  metadata: { site: `http://127.0.0.1:${SITE_PORT}` },
});

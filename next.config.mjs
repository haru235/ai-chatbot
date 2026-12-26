import { BASE_POLICY, securityHeaders } from "./securityHeaders.mjs";

// Security headers for every page and API route, except each bot's embed page
// (/embed/<code>), which is made to be shown on owners' websites and gets its
// own headers from proxy.js. Besides this site, pages may use Google sign-in
// and Firebase (Firestore and Auth).
const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "";
const firebaseAuth = authDomain ? ` https://${authDomain}` : "";

const headers = {
  ...securityHeaders({
    "script-src": `${BASE_POLICY["script-src"]} https://apis.google.com`,
    "connect-src": `'self' https://*.googleapis.com wss://*.googleapis.com${firebaseAuth}`,
    "frame-src": `https://accounts.google.com https://apis.google.com${firebaseAuth}`,
  }),
  "X-Frame-Options": "DENY", // frame-ancestors, for older browsers
};

// The browser tests (playwright.config.mjs) build the app with stand-ins for
// everything outside it, into a folder of their own. Anyone could sign in to
// that build, so it must never be deployed.
const browserTests = process.env.BROWSER_TESTS === "1";
if (browserTests && process.env.VERCEL) throw new Error("BROWSER_TESTS must not be set on Vercel.");
const testBuild = browserTests && {
  distDir: ".next-browser-tests",
  turbopack: {
    resolveAlias: {
      "firebase/app": "./tests/browser/fakes/firebase-app.js",
      "firebase/auth": "./tests/browser/fakes/firebase-auth.js",
      "firebase/firestore": "./tests/browser/fakes/firebase-firestore.js",
      "@/app/api/auth": "./tests/browser/fakes/auth.js",
      "@/app/api/clients": "./tests/browser/fakes/clients.js",
    },
  },
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  ...testBuild,
  async headers() {
    return [{
      source: "/((?!embed/).*)",
      headers: Object.entries(headers).map(([key, value]) => ({ key, value })),
    }];
  },
};

export default nextConfig;

// Security headers for every page and API route.
//
// The Content Security Policy lists where the page may load code and data
// from: this site, Google sign-in and Firebase (Firestore and Auth). Images
// in chat replies may come from any https site. Inline scripts and styles
// stay allowed because Next.js and MUI's styles use them.
const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "";
const isDev = process.env.NODE_ENV !== "production";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://apis.google.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://*.googleapis.com wss://*.googleapis.com${authDomain ? ` https://${authDomain}` : ""}`,
  `frame-src https://accounts.google.com https://apis.google.com${authDomain ? ` https://${authDomain}` : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'", // no other site may show the app in a frame
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" }, // frame-ancestors, for older browsers
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

// Security headers shared by next.config.mjs (the app) and proxy.js (each
// bot's embed page, which differs only in where it may be shown in a frame).

const isDev = process.env.NODE_ENV !== "production";

// The Content Security Policy lists where a page may load code and data from.
// Images (in chat replies too) may come from any https site. Inline scripts
// and styles stay allowed because Next.js and MUI's styles use them.
export const BASE_POLICY = {
  "default-src": "'self'",
  "script-src": `'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' data: blob: https:",
  "font-src": "'self' data:",
  "connect-src": "'self'",
  "object-src": "'none'",
  "base-uri": "'self'",
  "form-action": "'self'",
  "frame-ancestors": "'none'", // no other site may show the page in a frame
};

// The headers for a page whose policy adds to or replaces BASE_POLICY's
// directives with `policy`'s
export function securityHeaders(policy = {}) {
  const directives = Object.entries({ ...BASE_POLICY, ...policy });
  return {
    "Content-Security-Policy": directives.map(([name, value]) => `${name} ${value}`).join("; "),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  };
}

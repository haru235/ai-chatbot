import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

// Lets the tests import the app's code the way Next.js does, and swaps the
// parts that reach outside services for stand-ins in tests/fakes, so tests
// never call OpenAI or Supabase, cost money or touch real data.
// Loaded with `node --import` (see "test" in package.json).

const root = new URL("../", import.meta.url);
const app = new URL("app/", root).href;
const FAKES = {
  "@/app/api/clients": "./fakes/clients.mjs",
  "@/app/api/auth": "./fakes/auth.mjs",
  "next/server": "./fakes/next-server.mjs",
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (FAKES[specifier]) return { url: new URL(FAKES[specifier], import.meta.url).href, shortCircuit: true };
    // "@/app/bot" is the project's own path alias (jsconfig.json)
    let target = specifier.startsWith("@/") ? new URL(specifier.slice(2), root).href : specifier;
    // The app imports its files without ".js", as Next.js allows
    if (context.parentURL?.startsWith(app) || specifier.startsWith("@/")) {
      if (target.startsWith("file:") || target.startsWith(".")) {
        const url = new URL(target, context.parentURL);
        if (!/\.(c|m)?js$/.test(url.pathname) && existsSync(`${fileURLToPath(url)}.js`)) target = `${url.href}.js`;
      }
    }
    return nextResolve(target, context);
  },
  load(url, context, nextLoad) {
    // The app's .js files are ES modules
    if (url.startsWith(app) && url.endsWith(".js")) return nextLoad(url, { ...context, format: "module" });
    return nextLoad(url, context);
  },
});

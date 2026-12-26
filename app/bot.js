import { LIMITS } from "./limits";

// The owner's setup for their chatbot: what it's called, how it greets
// visitors, who it is, what it does when the notes don't have the answer, and
// how its chat looks. color is "#rrggbb", logo a small image as a data URL (or
// empty), and starters the questions offered under the greeting. theme is
// "dark", "light" or "auto" (as the visitor's device), side the corner the
// bubble is in, and teaser a short message beside it (or empty). Shared by the
// page (the setup form) and the chat API (the instructions).
export const DEFAULT_BOT = {
  name: "Assistant",
  greeting: "Hi! How can I help you today?",
  identity: "",
  fallback: "",
  onlyNotes: true,
  color: "#7c4dff",
  logo: "",
  starters: [],
  theme: "dark",
  side: "right",
  teaser: "",
};

export const THEMES = ["light", "dark", "auto"];
export const SIDES = ["left", "right"];

const FIELD_LIMITS = {
  name: LIMITS.botNameChars,
  greeting: LIMITS.botGreetingChars,
  identity: LIMITS.botIdentityChars,
  fallback: LIMITS.botFallbackChars,
  teaser: LIMITS.botTeaserChars,
};

// A color code like "#1A73E8", "1a73e8" or "#18e" as "#rrggbb", or null if it
// isn't one
export function parseColor(value) {
  const hex = typeof value === "string" ? value.trim().replace(/^#/, "").toLowerCase() : "";
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((digit) => digit + digit).join("")}`;
  return null;
}

function cleanLogo(logo) {
  const valid = typeof logo === "string" && logo.length <= LIMITS.botLogoChars
    && /^data:image\/(png|webp);base64,[A-Za-z0-9+/]+=*$/.test(logo);
  return valid ? logo : "";
}

function cleanStarters(starters) {
  return (Array.isArray(starters) ? starters : [])
    .map((text) => (typeof text === "string" ? text.trim().slice(0, LIMITS.botStarterChars) : ""))
    .filter((text, i, all) => text && all.indexOf(text) === i)
    .slice(0, LIMITS.botStarters);
}

// Keeps only known fields, valid and within their limits, so anything saved or
// sent is the same shape. An empty name, greeting or color falls back to the
// default.
export function cleanBot(bot) {
  const clean = {
    ...DEFAULT_BOT, // also keeps the fields in the same order, so setups can be compared as text
    onlyNotes: typeof bot?.onlyNotes === "boolean" ? bot.onlyNotes : DEFAULT_BOT.onlyNotes,
    color: parseColor(bot?.color) || DEFAULT_BOT.color,
    logo: cleanLogo(bot?.logo),
    starters: cleanStarters(bot?.starters),
    theme: THEMES.includes(bot?.theme) ? bot.theme : DEFAULT_BOT.theme,
    side: SIDES.includes(bot?.side) ? bot.side : DEFAULT_BOT.side,
  };
  for (const [field, max] of Object.entries(FIELD_LIMITS)) {
    const value = typeof bot?.[field] === "string" ? bot[field].trim().slice(0, max) : "";
    clean[field] = value || (field === "name" || field === "greeting" ? DEFAULT_BOT[field] : "");
  }
  return clean;
}

// Only how a bot's chat looks, which the preview shows before it's saved
export function lookOf({ color, logo, starters, theme, side, teaser }) {
  return { color, logo, starters, theme, side, teaser };
}

// The built-in sample: a made-up coffee shop, so anyone can see the idea
// working in one click. It's the same for everyone and is never copied into
// an account; the chat API uses SAMPLE_NOTE as the sample's whole knowledge.
export const SAMPLE_BOT = {
  name: "Harbor Bean Helper",
  greeting: "Hi, welcome to Harbor Bean Coffee! Ask me about our menu, hours or orders.",
  identity:
    "You are the customer support assistant for Harbor Bean Coffee, a small café and online coffee shop. Be warm and friendly, keep answers to a few sentences, and suggest a drink when it fits.",
  fallback:
    "Say you're not sure, and suggest emailing hello@harborbean.example or calling the café at (555) 014-2290.",
  onlyNotes: true,
  color: "#8d4f2b",
  logo: "",
  starters: ["When are you open on weekends?", "Do you have oat milk?", "How much is shipping?"],
  theme: "dark",
  side: "right",
  teaser: "",
};

export const SAMPLE_NOTE = `Harbor Bean Coffee: hours, menu and policies

Hours
Monday to Friday 7am to 6pm. Saturday and Sunday 8am to 4pm. Closed on New Year's Day and Thanksgiving.

Location
14 Pier Street, on the waterfront. Street parking is free after 6pm and all day Sunday. Bike racks are by the front door.

Menu
Drip coffee $3, latte $5, cappuccino $4.50, cold brew $4.50, seasonal maple oat latte $6. Oat, almond and soy milk are free. Pastries are baked fresh each morning: croissants $3.50, blueberry muffins $3, and a vegan banana bread $3.75.

Online orders
We ship whole-bean coffee in 12 oz bags ($16). Orders ship within 2 business days. Shipping is free on orders over $40, otherwise $5.

Returns
Unopened bags can be returned within 30 days for a full refund. If a bag arrives damaged, email us a photo and we'll send a new one.

Loyalty
Every 10th drink is free with the Harbor Bean card, which you can get at the counter.

Wi-Fi
Free Wi-Fi for customers; the password is on your receipt.`;

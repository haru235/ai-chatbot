import { LIMITS } from "./limits";

// The owner's setup for their chatbot: what it's called, how it greets
// visitors, who it is, and what it does when the notes don't have the answer.
// Shared by the page (the setup form) and the chat API (the instructions).
export const DEFAULT_BOT = {
  name: "Assistant",
  greeting: "Hi! How can I help you today?",
  identity: "",
  fallback: "",
  onlyNotes: true,
};

const FIELD_LIMITS = {
  name: LIMITS.botNameChars,
  greeting: LIMITS.botGreetingChars,
  identity: LIMITS.botIdentityChars,
  fallback: LIMITS.botFallbackChars,
};

// Keeps only known fields, as trimmed strings within their limits, so
// anything saved or sent is the same shape. Empty name and greeting fall back
// to the defaults.
export function cleanBot(bot) {
  const clean = { onlyNotes: typeof bot?.onlyNotes === "boolean" ? bot.onlyNotes : DEFAULT_BOT.onlyNotes };
  for (const [field, max] of Object.entries(FIELD_LIMITS)) {
    const value = typeof bot?.[field] === "string" ? bot[field].trim().slice(0, max) : "";
    clean[field] = value || (field === "name" || field === "greeting" ? DEFAULT_BOT[field] : "");
  }
  return clean;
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

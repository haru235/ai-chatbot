import { headers } from "next/headers";
import { cleanBot, lookOf } from "@/app/bot";
import { findPublished, hasMessagesLeft } from "@/app/api/embed";
import { openAIOutage } from "@/app/api/outage";
import EmbedChat from "@/app/components/EmbedChat";

// A bot's chat bubble, shown in a frame on its owner's website by
// public/embed.js. proxy.js sets which sites may show it.

export const dynamic = "force-dynamic"; // the owner's latest saved setup, always
export const metadata = { title: "Chat", robots: { index: false, follow: false } };

export default async function EmbedPage({ params }) {
  const { id } = await params;
  // Unknown, turned off, not loadable, out of messages for today, or OpenAI's
  // budget is used up: the bubble stays hidden. If that happens later, the chat
  // says so instead.
  let bot = null;
  try {
    const published = await findPublished(id);
    const [messagesLeft, outage] = published
      ? await Promise.all([hasMessagesLeft(id, published, { headers: await headers() }), openAIOutage()])
      : [];
    if (messagesLeft && !outage) {
      const saved = cleanBot(published.bot);
      bot = { name: saved.name, greeting: saved.greeting, ...lookOf(saved) }; // not its instructions
    }
  } catch (error) {
    console.error(error);
  }
  return <EmbedChat id={id} bot={bot} />;
}

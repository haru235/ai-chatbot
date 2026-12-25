import { headers } from "next/headers";
import { cleanBot } from "@/app/bot";
import { findPublished, hasMessagesLeft } from "@/app/api/embed";
import EmbedChat from "@/app/components/EmbedChat";

// A bot's chat bubble, shown in a frame on its owner's website by
// public/embed.js. proxy.js sets which sites may show it.

export const dynamic = "force-dynamic"; // the owner's latest saved setup, always
export const metadata = { title: "Chat", robots: { index: false, follow: false } };

export default async function EmbedPage({ params }) {
  const { id } = await params;
  // Unknown, turned off, not loadable or out of messages for today: the bubble
  // stays hidden. If they run out later, the chat says so instead.
  let bot = null;
  try {
    const published = await findPublished(id);
    if (published && (await hasMessagesLeft(id, published, { headers: await headers() }))) {
      const { name, greeting, color, logo, starters } = cleanBot(published.bot);
      bot = { name, greeting, color, logo, starters };
    }
  } catch (error) {
    console.error(error);
  }
  return <EmbedChat id={id} bot={bot} />;
}

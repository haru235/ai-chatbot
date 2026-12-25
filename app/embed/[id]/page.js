import { cleanBot } from "@/app/bot";
import { findPublished } from "@/app/api/embed";
import EmbedChat from "@/app/components/EmbedChat";

// A bot's chat bubble, shown in a frame on its owner's website by
// public/embed.js. proxy.js sets which sites may show it.

export const dynamic = "force-dynamic"; // the owner's latest saved setup, always
export const metadata = { title: "Chat", robots: { index: false, follow: false } };

export default async function EmbedPage({ params }) {
  const { id } = await params;
  let bot = null; // unknown, turned off or not loadable: the bubble stays hidden
  try {
    const published = await findPublished(id);
    if (published) {
      const { name, greeting, color, logo, starters } = cleanBot(published.bot);
      bot = { name, greeting, color, logo, starters };
    }
  } catch (error) {
    console.error(error);
  }
  return <EmbedChat id={id} bot={bot} />;
}

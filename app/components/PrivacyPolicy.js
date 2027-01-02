"use client";

import Link from "next/link";
import { Box, Link as MuiLink, Paper, ThemeProvider, Typography } from "@mui/material";
import { darkTheme, mutedText } from "@/app/theme";

const UPDATED = "December 25, 2026";

function Outside({ href, children }) {
  return <MuiLink href={href} target="_blank" rel="noopener noreferrer">{children}</MuiLink>;
}

function Section({ title, children }) {
  return (
    <Box component="section" sx={{ mt: 4, "& p": { mb: 1.5 }, "& ul": { pl: 2.5 }, "& li": { mb: 1 } }}>
      <Typography variant="h6" component="h2" sx={{ color: "#b388ff", mb: 1 }}>{title}</Typography>
      {children}
    </Box>
  );
}

// The privacy page. Keep it true: when the app starts storing something new,
// sending it somewhere new or keeping it longer, change this page and its date.
export default function PrivacyPolicy() {
  return (
    <ThemeProvider theme={darkTheme}>
      <Box component="main" sx={{ minHeight: "100vh", p: { xs: 1, sm: 3 }, bgcolor: "#131118", color: "text.primary" }}>
        <Paper elevation={3} sx={{
          mx: "auto",
          maxWidth: 760,
          p: { xs: 2.5, sm: 5 },
          bgcolor: "#211f28",
          backgroundImage: "none",
          border: "1px solid rgba(255, 255, 255, 0.1)",
          borderRadius: "15px",
          lineHeight: 1.6,
        }}>
          <MuiLink component={Link} href="/">Back to ConvoCraft</MuiLink>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mt: 2 }}>Privacy</Typography>
          <Typography variant="body2" sx={{ ...mutedText, mt: 0.5, mb: 3 }}>Last updated {UPDATED}</Typography>
          <p>
            ConvoCraft is a personal project by Haru Sakai. It saves what you put in so your bot can work, and sends
            text to OpenAI to write the replies. There are no ads or tracking tools, and your data isn&apos;t sold.
          </p>

          <Section title="What is stored">
            <ul>
              <li><strong>Your Google sign-in:</strong> your name, email address, profile picture address and an account ID. ConvoCraft never sees your Google password.</li>
              <li><strong>Your bot:</strong> its name, instructions, colors, logo and other settings.</li>
              <li><strong>Its knowledge:</strong> the text of your notes, web pages and files, with file names and page addresses. The files themselves aren&apos;t kept, only their text. Web pages are read again once a day to keep the text current.</li>
              <li><strong>Your chat:</strong> your messages and your bot&apos;s replies. The sample coffee shop chat isn&apos;t saved.</li>
              <li><strong>Stats:</strong> the questions your bot was asked and whether it could answer them. Questions older than 90 days are removed the next time your bot is asked something.</li>
              <li><strong>Daily counts:</strong> how many messages, additions and searches for gaps you made each day, for the daily limits.</li>
              <li><strong>Your website bot:</strong> if you add your bot to your website, a copy of its setup, the sites you allowed and the limit you set for visitors.</li>
            </ul>
            <p>Your browser also keeps you signed in, and remembers if you closed the get started list.</p>
          </Section>

          <Section title="What is sent to OpenAI">
            <ul>
              <li>When you add knowledge, its text is sent so it can be searched. Scanned PDFs and pictures are sent whole, so their text can be read.</li>
              <li>When you chat, your message, the recent conversation, your bot&apos;s name and instructions, and the matching parts of its knowledge are sent. Your question and the reply are sent once more to work out the stats.</li>
            </ul>
            <p>
              OpenAI says it doesn&apos;t train its models on data sent this way unless the app&apos;s owner opts in, and
              that it normally keeps it for up to 30 days to check for misuse. See{" "}
              <Outside href="https://developers.openai.com/api/docs/guides/your-data">OpenAI&apos;s data page</Outside>.
            </p>
          </Section>

          <Section title="If you chat with a ConvoCraft bot on another website">
            <p>
              The website&apos;s owner set up the bot. You don&apos;t sign in, and no cookies are used.
            </p>
            <ul>
              <li>Your messages are sent to OpenAI to write the replies, as described above.</li>
              <li>Your questions, and whether the bot could answer them, show in the owner&apos;s Stats for up to 90 days. Nothing else about you is stored with them, so leave personal details out of your questions. Your full conversation isn&apos;t stored.</li>
              <li>Your chat is kept only in your browser tab, so it lasts while you move around the site and is gone when you close the tab.</li>
              <li>If the owner limits messages per visitor, your IP address is turned into a code that can&apos;t be turned back into it, to count your messages for the day. Only the code is stored, and it&apos;s deleted after two days.</li>
            </ul>
          </Section>

          <Section title="Who can see it">
            <p>
              Other users can&apos;t see your bot, knowledge, chats or stats. Haru runs the databases, so Haru is able to
              see what&apos;s stored there. These companies store or handle data to run the app:
            </p>
            <ul>
              <li><strong>Google Firebase:</strong> sign-in, bot settings and chats</li>
              <li><strong>Supabase:</strong> knowledge, stats and daily counts</li>
              <li><strong>OpenAI:</strong> replies, search and reading text in pictures</li>
              <li><strong>Vercel:</strong> runs the website</li>
            </ul>
            <p>Like most web services, they may also log technical details such as your IP address.</p>
          </Section>

          <Section title="How to delete it">
            <ul>
              <li><strong>One note, web page or file:</strong> delete it under Knowledge.</li>
              <li><strong>Your chat:</strong> use Clear chat in the chat window. The questions in Stats are separate.</li>
              <li><strong>Your stats:</strong> use the Clear stats button in the Stats tab.</li>
              <li><strong>Everything:</strong> open the menu with your name and choose &quot;Delete my account&quot;. This deletes your sign-in, bot, website bot, knowledge, chat, stats and daily counts from the app. It can&apos;t be undone.</li>
            </ul>
            <p>
              Copies in the companies&apos; backups and logs can last longer. Google, for example, says deleted sign-in data
              is gone from its backups{" "}
              <Outside href="https://firebase.google.com/support/privacy">within 180 days</Outside>.
            </p>
          </Section>

          <Section title="Before you upload">
            <p>
              Only add things you&apos;re allowed to share, and leave out anything very sensitive, such as passwords, ID
              numbers, or bank or health details. If a file is about someone else, ask them first.
            </p>
          </Section>

          <Section title="Questions">
            <p>
              Use the contact form at <Outside href="https://harusakai.com/#contact">harusakai.com</Outside>. If what the
              app does with your data changes, this page and its date will change too.
            </p>
          </Section>
        </Paper>
      </Box>
    </ThemeProvider>
  );
}

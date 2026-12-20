"use client";

import Link from "next/link";
import { Box, Button, Link as MuiLink, Typography } from "@mui/material";
import { Login } from "@mui/icons-material";
import { SAMPLE_BOT } from "@/app/bot";
import { brandSx, mutedText, purpleButtonSx } from "@/app/theme";
import BotAvatar from "./BotAvatar";

const STEPS = [
  ["Set it up", "Give it a name, a personality and your brand color."],
  ["Teach it", "Add notes, web pages and files. It answers from those."],
  ["Try it", "Chat with it on a preview website, then see what it couldn't answer."],
];

const SAMPLE_CHAT = [
  { role: "assistant", text: SAMPLE_BOT.greeting },
  { role: "user", text: "Do you have oat milk?" },
  { role: "assistant", text: "We do, and it's free! It's lovely in our maple oat latte." },
];

// A picture of a chat with the sample bot, to show what the app makes
function ChatPicture() {
  return (
    <Box
      role="img"
      aria-label="Example: a coffee shop's chatbot telling a visitor that oat milk is free"
      sx={{ width: "100%", maxWidth: 360, mx: "auto", borderRadius: 3, overflow: "hidden", bgcolor: "#2b2a30", boxShadow: 12 }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1.25, ...brandSx(SAMPLE_BOT.color) }}>
        <BotAvatar bot={SAMPLE_BOT} size={30} />
        <Typography sx={{ fontWeight: 600 }}>{SAMPLE_BOT.name}</Typography>
      </Box>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25, p: 1.5, pb: 3 }}>
        {SAMPLE_CHAT.map(({ role, text }) => (
          <Box
            key={text}
            sx={{
              alignSelf: role === "user" ? "flex-end" : "flex-start",
              maxWidth: "85%",
              px: 1.5,
              py: 1,
              borderRadius: 3,
              fontSize: 14,
              lineHeight: 1.5,
              ...(role === "user" ? brandSx(SAMPLE_BOT.color) : { bgcolor: "rgba(255, 255, 255, 0.1)" }),
            }}
          >
            {text}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

// What signed-out visitors see
export default function Welcome({ onSignIn }) {
  return (
    <Box sx={{
      display: "grid",
      gridTemplateColumns: { md: "1.1fr 1fr" },
      alignItems: "center",
      gap: { xs: 5, md: 8 },
      minHeight: { md: "calc(100vh - 140px)" },
      px: { xs: 2.5, sm: 5, md: 8 },
      py: { xs: 4, md: 6 },
    }}>
      <Box>
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: { xs: 30, md: 42 }, lineHeight: 1.15, letterSpacing: "-0.02em", mb: 2 }}>
          A support chatbot that knows your business
        </Typography>
        <Typography sx={{ ...mutedText, fontSize: { xs: 16, md: 18 }, mb: 3.5, maxWidth: 480 }}>
          Build a chatbot for your website that answers from your own notes, web pages and files.
        </Typography>
        <Button variant="contained" onClick={onSignIn} startIcon={<Login />} size="large" sx={purpleButtonSx}>
          Sign in with Google
        </Button>
        <Typography variant="body2" sx={{ ...mutedText, mt: 1.5 }}>
          See <MuiLink component={Link} href="/privacy">what&apos;s stored and who can see it</MuiLink>.
        </Typography>
        <Box component="ol" sx={{ listStyle: "none", p: 0, m: 0, mt: 5, display: "grid", gap: 2 }}>
          {STEPS.map(([title, text], i) => (
            <Box component="li" key={title} sx={{ display: "flex", gap: 1.5 }}>
              <Box aria-hidden="true" sx={{
                width: 28, height: 28, flexShrink: 0, borderRadius: "50%", display: "grid", placeItems: "center",
                fontSize: 14, fontWeight: 600, color: "#b388ff", bgcolor: "rgba(124, 77, 255, 0.18)",
              }}>
                {i + 1}
              </Box>
              <Box>
                <Typography variant="body1" component="h3" sx={{ fontWeight: 600 }}>{title}</Typography>
                <Typography variant="body2" sx={mutedText}>{text}</Typography>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
      <ChatPicture />
    </Box>
  );
}

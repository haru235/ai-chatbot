"use client";

import { useEffect, useRef } from "react";
import { Box, Fab, Typography } from "@mui/material";
import { ChatBubble, Close } from "@mui/icons-material";
import { purpleButtonSx } from "@/app/theme";

// A gray placeholder line in the mock website
const Placeholder = ({ width, sx }) => (
  <Box sx={{ width, height: 10, borderRadius: 1, bgcolor: "#e2ddd5", ...sx }} />
);

// A mock website with the chat bubble in the corner, so the bot can be tried
// the way visitors would meet it. The chat window is passed in as children.
export default function SitePreview({ isSample, botName, chatOpen, onToggleChat, children }) {
  // When the chat closes, focus goes back to the bubble, so keyboard users
  // don't lose their place.
  const bubble = useRef(null);
  const wasOpen = useRef(chatOpen);
  useEffect(() => {
    if (wasOpen.current && !chatOpen) bubble.current?.focus();
    wasOpen.current = chatOpen;
  }, [chatOpen]);

  return (
    <Box sx={{
      position: "relative",
      flexGrow: 1,
      borderRadius: 2,
      overflow: "hidden",
      bgcolor: "#f7f4ef",
      border: "1px solid rgba(255, 255, 255, 0.15)",
      display: "flex",
      flexDirection: "column",
    }}>
      {/* Browser bar */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1, bgcolor: "#e6e1d9" }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((color) => (
          <Box key={color} sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: color }} />
        ))}
        <Box sx={{ ml: 1, px: 1.5, py: 0.25, borderRadius: 5, bgcolor: "#f7f4ef", color: "#6b645a", fontSize: 12, flexGrow: 1, maxWidth: 320 }}>
          {isSample ? "harborbean.example" : "yourwebsite.com"}
        </Box>
      </Box>

      {/* Page content */}
      <Box aria-hidden="true" sx={{ p: { xs: 2, sm: 4 }, color: "#3e3a35", overflow: "hidden", flexGrow: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 5 }}>
          <Typography sx={{ fontWeight: 700, fontSize: 18 }}>
            {isSample ? "Harbor Bean Coffee" : "Your Business"}
          </Typography>
          <Box sx={{ display: { xs: "none", sm: "flex" }, gap: 2 }}>
            <Placeholder width={48} /><Placeholder width={48} /><Placeholder width={48} />
          </Box>
        </Box>
        <Typography sx={{ fontWeight: 700, fontSize: { xs: 24, sm: 32 }, lineHeight: 1.2, mb: 2, maxWidth: 420 }}>
          {isSample ? "Fresh coffee on the waterfront" : "Welcome to our website"}
        </Typography>
        <Placeholder width="70%" sx={{ mb: 1 }} />
        <Placeholder width="60%" sx={{ mb: 1 }} />
        <Placeholder width="45%" sx={{ mb: 3 }} />
        <Box sx={{ width: 120, height: 36, borderRadius: 1, bgcolor: "#3e3a35", mb: 5 }} />
        <Box sx={{ display: "flex", gap: 2 }}>
          {[0, 1, 2].map((i) => (
            <Box key={i} sx={{ flex: 1, height: 110, borderRadius: 2, bgcolor: "#ebe6de" }} />
          ))}
        </Box>
      </Box>

      {chatOpen && children}

      <Fab
        ref={bubble}
        onClick={onToggleChat}
        aria-label={chatOpen ? "Close chat" : `Chat with ${botName}`}
        sx={{ position: "absolute", right: 20, bottom: 20, color: "white", ...purpleButtonSx }}
      >
        {chatOpen ? <Close /> : <ChatBubble />}
      </Fab>
    </Box>
  );
}

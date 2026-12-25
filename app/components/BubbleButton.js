import { useState } from "react";
import { Box, Fab } from "@mui/material";
import { ChatBubble, Close } from "@mui/icons-material";
import { brandButtonSx } from "@/app/theme";

// The round chat button. Pointing at it with a mouse shows "Chat with <bot>"
// beside it. With onLabel, the parent shows that text instead (it's given the
// text, or "" when the mouse leaves).
export default function BubbleButton({ ref, bot, open = false, onClick, onLabel, sx }) {
  const [hovered, setHovered] = useState(false);
  const text = `Chat with ${bot.name}`;
  const hover = (value) => {
    if (onLabel) onLabel(value ? text : "");
    else setHovered(value);
  };

  return (
    <Box sx={sx}>
      {hovered && !open && (
        <Box
          aria-hidden="true" // the button already has this name
          sx={{
            position: "absolute",
            right: "calc(100% + 10px)",
            top: "50%",
            transform: "translateY(-50%)",
            maxWidth: 220,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            px: 1.25,
            py: 0.75,
            borderRadius: 2,
            bgcolor: "#333",
            color: "white",
            fontSize: 13,
            pointerEvents: "none",
            animation: "show-label 0.15s ease-out",
            "@keyframes show-label": { from: { opacity: 0 } },
          }}
        >
          {text}
        </Box>
      )}
      <Fab
        ref={ref}
        onClick={onClick}
        // Not on touch screens, where a tap opens the chat right away
        onPointerEnter={(e) => e.pointerType === "mouse" && hover(true)}
        onPointerLeave={() => hover(false)}
        aria-label={open ? "Close chat" : text}
        sx={brandButtonSx(bot.color)}
      >
        {open ? <Close /> : <ChatBubble />}
      </Fab>
    </Box>
  );
}

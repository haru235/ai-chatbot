import { useState } from "react";
import { Box, ButtonBase, Fab, IconButton } from "@mui/material";
import { ChatBubble, Close } from "@mui/icons-material";
import { brandButtonSx } from "@/app/theme";
import useChatMode from "./useChatMode";

// The round chat button. Pointing at it with a mouse shows "Chat with <bot>"
// beside it. With onLabel, the parent shows that text instead (it's given the
// text, or "" when the mouse leaves). With showTeaser, the bot's message for
// visitors is beside it too; on websites, public/embed.js draws that.
export default function BubbleButton({ ref, bot, open = false, onClick, onLabel, showTeaser = false, sx }) {
  const [hovered, setHovered] = useState(false);
  const [closedTeaser, setClosedTeaser] = useState("");
  const dark = useChatMode(bot.theme) === "dark";
  const teaser = showTeaser && !open && bot.teaser !== closedTeaser ? bot.teaser : "";
  const away = bot.side === "left" ? "left" : "right"; // the edge it hangs from, so it grows into the page
  const text = `Chat with ${bot.name}`;
  const hover = (value) => {
    if (onLabel) onLabel(value ? text : "");
    else setHovered(value);
  };

  return (
    <Box sx={sx}>
      {teaser && (
        <Box
          sx={{
            position: "absolute",
            [away]: "calc(100% + 12px)",
            top: "50%",
            transform: "translateY(-50%)",
            display: "flex",
            alignItems: "flex-start",
            width: "max-content",
            maxWidth: { xs: 200, sm: 260 },
            borderRadius: "12px",
            boxShadow: "0 4px 16px rgba(0, 0, 0, 0.25)",
            bgcolor: dark ? "#1e1e1e" : "#ffffff",
            color: dark ? "#ffffff" : "#1f1f1f",
          }}
        >
          <ButtonBase onClick={onClick} sx={{ font: "inherit", fontSize: 14, lineHeight: 1.4, textAlign: "left", overflowWrap: "anywhere", minWidth: 0, py: 1.25, pl: 1.75, borderRadius: "12px" }}>
            {teaser}
          </ButtonBase>
          <IconButton color="inherit" size="small" onClick={() => setClosedTeaser(teaser)} aria-label="Close message" sx={{ m: 0.5 }}>
            <Close sx={{ fontSize: 16 }} />
          </IconButton>
        </Box>
      )}
      {hovered && !open && !teaser && (
        <Box
          aria-hidden="true" // the button already has this name
          sx={{
            position: "absolute",
            [away]: "calc(100% + 10px)",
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

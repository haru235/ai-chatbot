"use client";

import { Avatar, getContrastRatio } from "@mui/material";
import { DEFAULT_BOT, parseColor } from "@/app/bot";

// The bot's logo in a circle, or the first letter of its name without one
export default function BotAvatar({ bot, size }) {
  const name = bot.name.trim() || DEFAULT_BOT.name;
  const color = parseColor(bot.color) || DEFAULT_BOT.color;
  return (
    <Avatar
      src={bot.logo || undefined}
      alt=""
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        fontSize: size * 0.53,
        fontWeight: 600,
        bgcolor: "white",
        color: getContrastRatio(color, "#ffffff") >= 4.5 ? color : "#333333",
      }}
    >
      {/* Array.from doesn't cut an emoji in half */}
      {Array.from(name)[0].toUpperCase()}
    </Avatar>
  );
}

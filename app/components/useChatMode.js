import { useMediaQuery } from "@mui/material";

// Whether a bot's chat window is "light" or "dark" for this visitor
export default function useChatMode(theme) {
  const deviceIsDark = useMediaQuery("(prefers-color-scheme: dark)", { noSsr: true });
  if (theme === "auto") return deviceIsDark ? "dark" : "light";
  return theme;
}

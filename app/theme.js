import { createTheme, getContrastRatio } from "@mui/material";

// Colors are chosen to meet WCAG AA contrast on the dark panels: 4.5 for text,
// 3 for the outlines of fields and controls.
export const outlineColor = "rgba(179, 136, 255, 0.7)";

// Shows which control has keyboard focus: a white ring inside a dark one, so it
// stands out on the dark panels, the light preview and any brand color.
const focusRing = { outline: "2px solid #ffffff", boxShadow: "0 0 0 4px #131118" };

// What the app and the chat windows on owners' websites have in common
const base = {
  typography: { fontFamily: "inherit" }, // the page's font, set in layout.js
  components: {
    MuiButton: { styleOverrides: { root: { textTransform: "none", borderRadius: 8 } } },
    MuiButtonBase: { styleOverrides: { root: { "&.Mui-focusVisible": { ...focusRing, zIndex: 1 } } } },
    MuiDialog: { styleOverrides: { paper: { backgroundColor: "#2a2833", backgroundImage: "none" } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 8 } } },
    // The tab bar cuts off anything outside it, so a tab's ring goes inside
    MuiTab: { styleOverrides: { root: { textTransform: "none", "&.Mui-focusVisible": { outlineOffset: -2, boxShadow: "none" } } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: "none" } } },
  },
};

export const darkTheme = createTheme({
  ...base,
  palette: {
    mode: "dark",
    primary: { main: "#b388ff" },
    secondary: { main: "#7c4dff" },
    background: { default: "#121212", paper: "#1E1E1E" },
    text: { primary: "#ffffff", secondary: "#b3b3b3" },
  },
});

// Only for chat windows: the app itself is dark
export const lightTheme = createTheme({
  ...base,
  palette: { mode: "light", background: { paper: "#ffffff" }, text: { primary: "#1f1f1f", secondary: "#5f6368" } },
});

// The rest of a chat window's colors, as CSS variables for everything in it.
// "line" also keeps a brand color close to the background visible.
export const chatColors = {
  dark: {
    "--chat-bubble": "rgba(255, 255, 255, 0.08)",
    "--chat-line": "rgba(255, 255, 255, 0.12)",
    "--chat-outline": "rgba(255, 255, 255, 0.5)",
    "--chat-muted": "#b3b3b3",
    "--chat-code": "#333333",
    "--chat-link": "#61dafb",
    "--chat-error": "#ff8a80",
  },
  light: {
    "--chat-bubble": "#f1f1f4",
    "--chat-line": "rgba(0, 0, 0, 0.12)",
    "--chat-outline": "rgba(0, 0, 0, 0.5)",
    "--chat-muted": "#5f6368",
    "--chat-code": "#e3e3e8",
    "--chat-link": "#0b57d0",
    "--chat-error": "#b3261e",
  },
};

// Shared styles
export const fieldSx = {
  "& .MuiOutlinedInput-root": {
    "& fieldset": { borderColor: outlineColor },
    "&:hover fieldset": { borderColor: "#b388ff" },
  },
};
export const purpleButtonSx = { bgcolor: "#7c4dff", color: "white", "&:hover": { bgcolor: "#651fff" } };
// A background in the bot's brand color, with white text if that's readable on
// it (a contrast of 4.5, the WCAG AA standard), otherwise black
export const brandSx = (color) => ({
  bgcolor: color,
  backgroundImage: "none", // MUI lightens raised surfaces, which would change the contrast
  color: getContrastRatio(color, "#ffffff") >= 4.5 ? "#ffffff" : "#000000",
});
export const brandButtonSx = (color) => ({ ...brandSx(color), "&:hover": { bgcolor: color, filter: "brightness(0.88)" } });
export const toggleSx = {
  "& .MuiToggleButton-root": { px: 1.5, color: "#b3b3b3", borderColor: outlineColor },
  "& .Mui-selected": { color: "white !important", bgcolor: "rgba(124, 77, 255, 0.45) !important" },
};
export const progressSx = {
  height: 6,
  borderRadius: 3,
  bgcolor: "rgba(124, 77, 255, 0.2)",
  "& .MuiLinearProgress-bar": { bgcolor: "#7c4dff" },
};
export const cardSx = { bgcolor: "rgba(124, 77, 255, 0.1)", borderRadius: "10px" };
export const mutedText = { color: "#b3b3b3" };
export const errorText = { color: "#ff8a80" };
export const successText = { color: "#b9f6ca" };
export const linkSx = { p: 0, minWidth: 0 }; // a text button that lines up with the text around it

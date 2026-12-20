import { createTheme, getContrastRatio } from "@mui/material";

export const darkTheme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: "#9c27b0" },
    secondary: { main: "#7c4dff" },
    background: { default: "#121212", paper: "#1E1E1E" },
    text: { primary: "#ffffff", secondary: "#b3b3b3" },
  },
  typography: { fontFamily: "inherit" }, // the page's font, set in layout.js
  components: {
    MuiButton: { styleOverrides: { root: { textTransform: "none", borderRadius: 8 } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiTab: { styleOverrides: { root: { textTransform: "none" } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: "none" } } },
  },
});

// Shared styles
export const fieldSx = {
  "& .MuiOutlinedInput-root": {
    "& fieldset": { borderColor: "rgba(179, 136, 255, 0.5)" },
    "&:hover fieldset": { borderColor: "#b388ff" },
  },
};
export const purpleButtonSx = { bgcolor: "#7c4dff", "&:hover": { bgcolor: "#651fff" } };
// A background in the bot's brand color, with white text if that's readable on
// it (a contrast of 4.5, the WCAG AA standard), otherwise black
export const brandSx = (color) => ({
  bgcolor: color,
  color: getContrastRatio(color, "#ffffff") >= 4.5 ? "#ffffff" : "#000000",
});
export const brandButtonSx = (color) => ({ ...brandSx(color), "&:hover": { bgcolor: color, filter: "brightness(0.88)" } });
export const toggleSx = {
  "& .MuiToggleButton-root": { px: 1.5, color: "#b3b3b3", borderColor: "rgba(179, 136, 255, 0.4)" },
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

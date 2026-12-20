"use client";

import { Box, CircularProgress } from "@mui/material";

// A loading circle that only appears if loading takes a moment, so a fast
// load doesn't flicker.
export default function PageLoading() {
  return (
    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "80vh" }}>
      <CircularProgress
        aria-label="Loading"
        sx={{
          color: "#b388ff",
          opacity: 0,
          animation: "show-loading 0.2s ease-out 0.4s forwards",
          "@keyframes show-loading": { to: { opacity: 1 } },
        }}
      />
    </Box>
  );
}

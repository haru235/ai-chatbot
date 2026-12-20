"use client";

import { Box, Button, Typography } from "@mui/material";
import { Login } from "@mui/icons-material";
import { purpleButtonSx } from "@/app/theme";

// What signed-out visitors see
export default function Welcome({ onSignIn }) {
  return (
    <Box sx={{
      p: 3,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      height: "80vh",
      background: "linear-gradient(135deg, rgba(156, 39, 176, 0.1) 0%, rgba(124, 77, 255, 0.1) 100%)",
    }}>
      <Typography variant="h6" gutterBottom sx={{ color: "#b388ff" }}>Welcome to ConvoCraft</Typography>
      <Typography variant="body1" gutterBottom sx={{ textAlign: "center", maxWidth: 600, mb: 3, color: "#e1bee7" }}>
        Build a support chatbot for a website. Tell it who it is, teach it with your notes and web pages,
        and try it in a live preview, the way your visitors would.
      </Typography>
      <Button variant="contained" onClick={onSignIn} startIcon={<Login />} size="large" sx={purpleButtonSx}>
        Sign In with Google
      </Button>
    </Box>
  );
}

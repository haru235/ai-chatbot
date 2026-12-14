"use client";

import { useEffect, useRef } from "react";
import { Box, CircularProgress, IconButton, Paper, Portal, TextField, Tooltip, Typography } from "@mui/material";
import { Close, DeleteSweep, Send, SmartToy } from "@mui/icons-material";
import ReactMarkdown from "react-markdown";
import { LIMITS } from "@/app/limits";
import { errorText, fieldSx, purpleButtonSx } from "@/app/theme";

// How chat replies render their markdown
const MARKDOWN_COMPONENTS = {
  p: ({ children }) => <p style={{ margin: "0.25rem 0" }}>{children}</p>,
  ol: ({ children }) => <ol style={{ paddingLeft: "1.5rem", margin: "0.5rem 0" }}>{children}</ol>,
  ul: ({ children }) => <ul style={{ paddingLeft: "1.5rem", margin: "0.5rem 0" }}>{children}</ul>,
  li: ({ children }) => <li style={{ marginBottom: "0.25rem" }}>{children}</li>,
  blockquote: ({ children }) => (
    <blockquote style={{ borderLeft: "4px solid #ddd", paddingLeft: "1rem", margin: "0.5rem 0", color: "#aaa" }}>
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code style={{ backgroundColor: "#333", padding: "2px 4px", borderRadius: "4px", color: "#f5f5f5" }}>{children}</code>
  ),
  pre: ({ children }) => (
    <pre style={{ backgroundColor: "#333", padding: "0.75rem", borderRadius: "4px", overflowX: "auto" }}>{children}</pre>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: "#61dafb", textDecoration: "none" }}>{children}</a>
  ),
  img: ({ alt, src }) => (
    // eslint-disable-next-line @next/next/no-img-element -- images in replies come from any site, with unknown sizes
    <img alt={alt} src={src} style={{ maxWidth: "100%", borderRadius: "4px" }} />
  ),
  table: ({ children }) => (
    <div style={{ overflowX: "auto", width: "100%" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>{children}</table>
    </div>
  ),
  th: ({ children }) => <th style={{ border: "1px solid #555", padding: "0.4rem", textAlign: "left" }}>{children}</th>,
  td: ({ children }) => <td style={{ border: "1px solid #555", padding: "0.4rem", wordWrap: "break-word" }}>{children}</td>,
};

// The chat window that opens from the bubble in the preview. On phones it
// covers the whole screen, as chat widgets do; it renders at the page level
// there, because the blurred panel around the preview would otherwise hold
// the full-screen window.
export default function ChatWindow({
  bot, messages, streamingReply, error, isLoading, isPhone,
  draft, onDraftChange, onSend, onClear, onClose,
}) {
  const endRef = useRef(null);
  const inputRef = useRef(null);

  // The greeting, the history, and the reply that's streaming in
  const shown = [
    { role: "assistant", content: bot.greeting },
    ...messages,
    ...(streamingReply !== null ? [{ role: "assistant", content: streamingReply || "…" }] : []),
  ];

  // Keep the latest message in view
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, streamingReply, error]);

  // The message box stays usable while a reply streams in (sending waits for
  // it), and gets focus back when the reply is done, also after clicking Send.
  useEffect(() => {
    if (!isLoading) inputRef.current?.focus();
  }, [isLoading]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <Portal disablePortal={!isPhone}>
      <Paper
        elevation={8}
        role="dialog"
        aria-label={`Chat with ${bot.name}`}
        sx={{
          position: { xs: "fixed", sm: "absolute" },
          inset: { xs: 0, sm: "auto" },
          right: { sm: 20 },
          bottom: { sm: 92 },
          width: { xs: "100%", sm: 370 },
          height: { xs: "100%", sm: "min(540px, calc(100% - 112px))" },
          display: "flex",
          flexDirection: "column",
          borderRadius: { xs: 0, sm: 3 },
          overflow: "hidden",
          bgcolor: "#1e1e1e",
          zIndex: 1300,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1, bgcolor: "#7c4dff" }}>
          <SmartToy />
          <Typography sx={{ fontWeight: 600, flexGrow: 1 }} noWrap>{bot.name}</Typography>
          <Tooltip title="Clear chat">
            <span>
              <IconButton size="small" onClick={onClear} disabled={isLoading || messages.length === 0} aria-label="Clear chat" sx={{ color: "white" }}>
                <DeleteSweep fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <IconButton size="small" onClick={onClose} aria-label="Close chat" sx={{ color: "white" }}>
            <Close fontSize="small" />
          </IconButton>
        </Box>

        <Box sx={{ flexGrow: 1, overflowY: "auto", p: 1.5 }}>
          {shown.map((msg, index) => (
            <Box
              key={msg.id || `m${index}`}
              sx={{ display: "flex", justifyContent: msg.role === "assistant" ? "flex-start" : "flex-end", mb: 1 }}
            >
              <Paper
                elevation={1}
                sx={{
                  px: 1.25,
                  py: 0.75,
                  maxWidth: "85%",
                  fontSize: 14,
                  overflowWrap: "anywhere",
                  bgcolor: msg.role === "assistant" ? "rgba(156, 39, 176, 0.2)" : "rgba(124, 77, 255, 0.35)",
                  borderRadius: "12px",
                }}
              >
                <ReactMarkdown components={MARKDOWN_COMPONENTS}>{msg.content}</ReactMarkdown>
              </Paper>
            </Box>
          ))}
          <div ref={endRef} />
        </Box>

        {error && (
          <Typography role="alert" variant="body2" sx={{ ...errorText, px: 1.5, pb: 1 }}>
            {error}
          </Typography>
        )}
        <Box sx={{ display: "flex", gap: 1, p: 1.5, pt: 0 }}>
          <TextField
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder="Type your message..."
            slotProps={{ htmlInput: { maxLength: LIMITS.messageChars, "aria-label": "Message" } }}
            fullWidth
            size="small"
            inputRef={inputRef}
            onKeyDown={handleKeyDown}
            sx={fieldSx}
          />
          <IconButton
            onClick={onSend}
            onMouseDown={(e) => e.preventDefault()} // keep focus in the message box
            disabled={isLoading}
            aria-label="Send"
            sx={{ ...purpleButtonSx, color: "white", borderRadius: 2, width: 40, height: 40 }}
          >
            {isLoading ? <CircularProgress size={20} color="inherit" /> : <Send fontSize="small" />}
          </IconButton>
        </Box>
      </Paper>
    </Portal>
  );
}

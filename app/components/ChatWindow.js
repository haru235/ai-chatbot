"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Button, Fab, IconButton, Paper, Portal, TextField, ThemeProvider, Tooltip, Typography } from "@mui/material";
import { Check, Close, ContentCopy, DeleteSweep, KeyboardArrowDown, Send, Stop } from "@mui/icons-material";
import ReactMarkdown from "react-markdown";
import { LIMITS } from "@/app/limits";
import { brandButtonSx, brandSx, chatColors, darkTheme, lightTheme } from "@/app/theme";
import BotAvatar from "./BotAvatar";
import useChatMode from "./useChatMode";
import useKeyboardSpace from "./useKeyboardSpace";

// How chat replies render their markdown. The colors are chatColors in theme.js.
const MARKDOWN_COMPONENTS = {
  p: ({ children }) => <p style={{ margin: "0.25rem 0" }}>{children}</p>,
  ol: ({ children }) => <ol style={{ paddingLeft: "1.5rem", margin: "0.5rem 0" }}>{children}</ol>,
  ul: ({ children }) => <ul style={{ paddingLeft: "1.5rem", margin: "0.5rem 0" }}>{children}</ul>,
  li: ({ children }) => <li style={{ marginBottom: "0.25rem" }}>{children}</li>,
  blockquote: ({ children }) => (
    <blockquote style={{ borderLeft: "4px solid var(--chat-outline)", paddingLeft: "1rem", margin: "0.5rem 0", color: "var(--chat-muted)" }}>
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code style={{ backgroundColor: "var(--chat-code)", padding: "2px 4px", borderRadius: "4px" }}>{children}</code>
  ),
  pre: ({ children }) => (
    <pre style={{ backgroundColor: "var(--chat-code)", padding: "0.75rem", borderRadius: "4px", overflowX: "auto" }}>{children}</pre>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: "var(--chat-link)", textDecoration: "none" }}>{children}</a>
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
  th: ({ children }) => <th style={{ border: "1px solid var(--chat-outline)", padding: "0.4rem", textAlign: "left" }}>{children}</th>,
  td: ({ children }) => <td style={{ border: "1px solid var(--chat-outline)", padding: "0.4rem", wordWrap: "break-word" }}>{children}</td>,
};

// Three dots that pulse while the bot is thinking, before its reply starts
function TypingDots() {
  return (
    <Box role="status" aria-label="Typing" sx={{ display: "flex", gap: 0.5, py: 0.75, px: 0.25 }}>
      {[0, 1, 2].map((i) => (
        <Box
          key={i}
          sx={{
            width: 7,
            height: 7,
            borderRadius: "50%",
            bgcolor: "var(--chat-muted)",
            animation: "typing 1.2s ease-in-out infinite",
            animationDelay: `${i * 0.15}s`,
            "@keyframes typing": { "0%, 60%, 100%": { opacity: 0.3 }, "30%": { opacity: 1 } },
            "@media (prefers-reduced-motion: reduce)": { animation: "none", opacity: 0.7 },
          }}
        />
      ))}
    </Box>
  );
}

// Copies a reply's text, and says so for a moment
function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error("Copying failed:", error);
    }
  };
  return (
    <Tooltip title={copied ? "Copied" : "Copy"}>
      <IconButton size="small" onClick={copy} aria-label={copied ? "Copied" : "Copy reply"} sx={{ color: "var(--chat-muted)", p: 0.5 }}>
        {copied ? <Check sx={{ fontSize: 16 }} /> : <ContentCopy sx={{ fontSize: 16 }} />}
      </IconButton>
    </Tooltip>
  );
}

// The chat window that opens from the bubble in the preview. On phones it
// covers the whole screen, as chat widgets do; it renders at the page level
// there, because the blurred panel around the preview would otherwise hold
// the full-screen window. It's drawn in the bot's brand color and neutral grays,
// not in the app's own purple. onSend sends the draft, or the starter question
// it's given. It's light or dark as the bot's theme says, and in the corner
// bot.side. hasSources(id) says whether a reply offers "Why this answer?"
// (none do unless it's given). animated grows the window out of the bubble's
// corner, and back into it while closing is true; on owners' websites
// public/embed.js does that to the whole frame.
export default function ChatWindow({
  bot, messages, hasSources = () => false, onShowSources, streamingReply, error, isLoading, isPhone, animated = false, closing = false,
  draft, onDraftChange, onSend, onStop, onClear, onClose,
}) {
  // The list and message box, once they're on the page. On phones the window
  // renders through a Portal, which mounts its contents a moment later, so
  // the effects below wait for these instead of reading refs on first render.
  const [list, setList] = useState(null);
  const [input, setInput] = useState(null);
  const atBottom = useRef(true); // whether the visitor is reading the latest messages
  const [showJump, setShowJump] = useState(false);
  const keyboardSpace = useKeyboardSpace();
  const mode = useChatMode(bot.theme);

  // The greeting, the history, and the reply that's streaming in
  const shown = [
    { role: "assistant", content: bot.greeting, greeting: true },
    ...messages,
    ...(streamingReply !== null ? [{ role: "assistant", content: streamingReply, streaming: true }] : []),
  ];

  const handleScroll = () => {
    atBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    setShowJump(!atBottom.current);
  };
  // Scrolling up with the wheel or a finger stops following the reply right
  // away, before the scroll event; otherwise the next word could arrive first
  // and pull the view back down.
  const stopFollowing = (e) => {
    if (e.type === "touchmove" || e.deltaY < 0) atBottom.current = false;
  };

  // New text keeps the latest message in view, unless the visitor has
  // scrolled up to read. Sending a message always scrolls down to it.
  const sentCount = messages.filter((m) => m.role === "user").length;
  useEffect(() => {
    atBottom.current = true;
    list?.scrollTo({ top: list.scrollHeight });
  }, [list, sentCount]);
  useEffect(() => {
    if (atBottom.current) list?.scrollTo({ top: list.scrollHeight });
  }, [list, messages.length, streamingReply, error]);
  // Also when the list gets shorter, as when a phone's keyboard opens
  useEffect(() => {
    if (!list) return;
    const observer = new ResizeObserver(() => {
      if (atBottom.current) list.scrollTo({ top: list.scrollHeight });
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [list]);

  // The message box stays usable while a reply streams in (sending waits for
  // it), and gets focus back when the reply is done, also after clicking Send.
  useEffect(() => {
    if (!isLoading) input?.focus();
  }, [input, isLoading]);

  // Clearing the chat turns its button off, so focus moves to the message box
  // instead of getting lost.
  const clearButton = useRef(null);
  const isEmpty = messages.length === 0;
  useEffect(() => {
    const focused = document.activeElement;
    if (isEmpty && (focused === document.body || focused === clearButton.current)) input?.focus();
  }, [input, isEmpty]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };
  const replyStreaming = streamingReply !== null;

  return (
    <ThemeProvider theme={mode === "light" ? lightTheme : darkTheme}>
      <Portal disablePortal={!isPhone}>
        <Paper
          elevation={8}
          role="dialog"
          aria-label={`Chat with ${bot.name}`}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
          }}
          style={isPhone && keyboardSpace ? { top: keyboardSpace.top, bottom: "auto", height: keyboardSpace.height } : undefined}
          sx={{
            position: { xs: "fixed", sm: "absolute" },
            inset: { xs: 0, sm: "auto" },
            [bot.side]: { xs: 0, sm: 20 },
            bottom: { sm: 92 },
            width: { xs: "100%", sm: 370 },
            height: { xs: "100%", sm: "min(540px, calc(100% - 112px))" },
            display: "flex",
            flexDirection: "column",
            borderRadius: { xs: 0, sm: 3 },
            overflow: "hidden",
            ...chatColors[mode],
            colorScheme: mode, // for scrollbars and the text cursor
            zIndex: 1300,
            ...(animated && {
              transformOrigin: `bottom ${bot.side}`,
              animation: closing ? "shrink-out 0.16s ease-in forwards" : "grow-in 0.22s cubic-bezier(0.2, 0, 0, 1)",
              "@keyframes grow-in": { from: { opacity: 0, transform: "translateY(16px) scale(0.9)" } },
              "@keyframes shrink-out": { to: { opacity: 0, transform: "translateY(16px) scale(0.9)" } },
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }),
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1, ...brandSx(bot.color) }}>
            <BotAvatar bot={bot} size={30} />
            <Typography sx={{ fontWeight: 600, flexGrow: 1 }} noWrap>{bot.name}</Typography>
            <Tooltip title="Clear chat">
              <span>
                <IconButton
                  ref={clearButton}
                  size="small"
                  color="inherit"
                  onClick={onClear}
                  disabled={isLoading || isEmpty}
                  aria-label="Clear chat"
                  sx={{ "&.Mui-disabled": { color: "inherit", opacity: 0.45 } }}
                >
                  <DeleteSweep fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <IconButton size="small" color="inherit" onClick={onClose} aria-label="Close chat">
              <Close fontSize="small" />
            </IconButton>
          </Box>

          <Box
            ref={setList}
            onScroll={handleScroll}
            onWheel={stopFollowing}
            onTouchMove={stopFollowing}
            role="log"
            aria-label="Conversation"
            aria-busy={replyStreaming}
            sx={{ flexGrow: 1, overflowY: "auto", overscrollBehavior: "contain", p: 1.5, position: "relative" }}
          >
            {shown.map((msg, index) => (
              <Box
                key={msg.id || `m${index}`}
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: msg.role === "assistant" ? "flex-start" : "flex-end",
                  mb: 1,
                  "&:hover .copy, &:focus-within .copy": { opacity: 1 },
                }}
              >
                <Paper
                  elevation={1}
                  sx={{
                    px: 1.25,
                    py: 0.75,
                    maxWidth: "85%",
                    fontSize: 14,
                    overflowWrap: "anywhere",
                    borderRadius: "12px",
                    border: "1px solid var(--chat-line)",
                    ...(msg.role === "assistant"
                      ? { bgcolor: "var(--chat-bubble)" }
                      : { ...brandSx(bot.color), "& a": { color: "inherit !important", textDecoration: "underline !important" } }),
                  }}
                >
                  {msg.streaming && !msg.content
                    ? <TypingDots />
                    : <ReactMarkdown components={MARKDOWN_COMPONENTS}>{msg.content}</ReactMarkdown>}
                </Paper>
                {msg.role === "assistant" && !msg.greeting && !msg.streaming && (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.25 }}>
                    {/* For the owner trying the bot; replies from before the page loaded don't have it */}
                    {hasSources(msg.id) && (
                      <Button
                        size="small"
                        onClick={() => onShowSources(msg.id)}
                        sx={{ fontSize: 12, color: "var(--chat-muted)", px: 0.75, py: 0.25, minWidth: 0 }}
                      >
                        Why this answer?
                      </Button>
                    )}
                    {/* Always shown on touch screens, which can't hover */}
                    <Box className="copy" sx={{ opacity: { xs: 1, sm: 0 }, transition: "opacity 0.15s" }}>
                      <CopyButton text={msg.content} />
                    </Box>
                  </Box>
                )}
              </Box>
            ))}
            {/* Only until the visitor has asked something */}
            {isEmpty && !isLoading && bot.starters.length > 0 && (
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.75, mt: 1.5 }}>
                {bot.starters.map((question) => (
                  <Button
                    key={question}
                    size="small"
                    variant="outlined"
                    onClick={() => onSend(question)}
                    sx={{
                      textAlign: "left",
                      overflowWrap: "anywhere",
                      maxWidth: "85%",
                      borderRadius: "12px",
                      color: "text.primary",
                      borderColor: "var(--chat-outline)",
                      "&:hover": { borderColor: "text.primary", bgcolor: "var(--chat-bubble)" },
                    }}
                  >
                    {question}
                  </Button>
                ))}
              </Box>
            )}
          </Box>
          {showJump && (
            <Box sx={{ position: "relative", height: 0 }}>
              <Fab
                size="small"
                onClick={() => list?.scrollTo({ top: list.scrollHeight, behavior: "smooth" })}
                aria-label="Jump to the latest message"
                sx={{ position: "absolute", right: 12, bottom: 8, bgcolor: "#333", color: "white", "&:hover": { bgcolor: "#444" } }}
              >
                <KeyboardArrowDown />
              </Fab>
            </Box>
          )}

          {error && (
            <Typography role="alert" variant="body2" sx={{ color: "var(--chat-error)", px: 1.5, pb: 1 }}>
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
              inputRef={setInput}
              onKeyDown={handleKeyDown}
              sx={{
                "& .MuiOutlinedInput-root": {
                  "& fieldset": { borderColor: "var(--chat-outline)" },
                  "&.Mui-focused fieldset": { borderColor: "text.primary" },
                },
                "& input::placeholder": { opacity: 0.65 },
              }}
            />
            {/* While a reply is coming, the button stops it */}
            <Tooltip title={isLoading ? "Stop the reply" : "Send"}>
              <IconButton
                onClick={isLoading ? onStop : () => onSend()}
                onMouseDown={(e) => e.preventDefault()} // keep focus in the message box
                aria-label={isLoading ? "Stop the reply" : "Send"}
                sx={{ ...brandButtonSx(bot.color), borderRadius: 2, width: 40, height: 40, flexShrink: 0, border: "1px solid var(--chat-line)" }}
              >
                {isLoading ? <Stop fontSize="small" /> : <Send fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Box>
        </Paper>
      </Portal>
    </ThemeProvider>
  );
}

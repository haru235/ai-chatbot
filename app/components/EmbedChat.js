"use client";

import { useEffect, useRef, useState } from "react";
import { ThemeProvider } from "@mui/material";
import { LIMITS } from "@/app/limits";
import { chatBody, readReply } from "@/app/apiClient";
import { darkTheme } from "@/app/theme";
import BubbleButton from "./BubbleButton";
import ChatWindow from "./ChatWindow";
import useChatMode from "./useChatMode";
import useClosing from "./useClosing";

// Tells public/embed.js on the owner's page how big to make the frame:
// "hidden" (no bot), "closed" (just the bubble), "open" (the chat) or
// "closing" (the chat, on its way out). side is the corner it's in.
const tellPage = (state, side) => window.parent.postMessage({ convocraft: state, side }, "*");
// Has it show the bubble's hover text on the page, as the frame is only as big
// as the bubble. (Widening the frame would move the bubble under the mouse.)
const tellLabel = (text) => window.parent.postMessage({ convocraftLabel: text }, "*");

// The owner's message beside the bubble, which the page shows too
const tellTeaser = (text, dark) => window.parent.postMessage({ convocraftTeaser: text, dark }, "*");
const TEASER_DELAY = 2000; // ms after the bubble shows, so visitors see the page first

// Links in replies open in a new tab, except those to the site the chat is on
// (which the browser gives as the referrer): the page goes there itself, or
// scrolls if it's already there. Ctrl+click and the like still open a new tab.
const bareHost = (host) => host.replace(/^www\./, "");
function followLink(event) {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest("a[href]");
  if (!link || !document.referrer) return;
  if (bareHost(link.host) !== bareHost(new URL(document.referrer).host)) return;
  event.preventDefault();
  window.parent.postMessage({ convocraftLink: link.href }, "*");
}

// Kept only in this tab (sessionStorage), so the chat survives moving between
// the owner's pages and is gone when the visitor closes the tab. A browser
// that blocks storage just doesn't keep it.
function load(key, fallback) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function store(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // not kept
  }
}

// The bubble and chat window for a visitor of a bot on its owner's website.
// The window fills the frame, which embed.js sizes and places on the page.
export default function EmbedChat({ id, bot }) {
  const key = `convocraft:${id}`;
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamingReply, setStreamingReply] = useState(null);
  const [error, setError] = useState("");
  const replyControl = useRef(null);
  const bubble = useRef(null);
  const mode = useChatMode(bot?.theme);

  // Restore this tab's chat once on the visitor's side, where storage is
  useEffect(() => {
    const saved = load(key, {});
    /* eslint-disable react-hooks/set-state-in-effect -- sessionStorage only exists in the browser */
    setMessages(Array.isArray(saved.messages) ? saved.messages : []);
    setOpen(saved.open === true);
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    store(key, { messages, open });
    // The frame is transparent around the bubble only if its color scheme
    // matches the owner's page (usually light); the open chat covers it.
    document.documentElement.style.colorScheme = open ? mode : "normal";
  }, [ready, key, messages, open, mode]);

  const [closing, close] = useClosing(() => {
    setOpen(false);
    setTimeout(() => bubble.current?.focus()); // so keyboard users don't lose their place
  });

  useEffect(() => {
    if (!ready) return;
    if (!bot) tellPage("hidden");
    else if (open) tellPage(closing ? "closing" : "open", bot.side);
    else tellPage("closed", bot.side);
  }, [ready, bot, open, closing]);

  // Invites visitors who haven't chatted yet, once per visit
  const teaser = ready && !open && messages.length === 0 ? bot?.teaser : "";
  useEffect(() => {
    if (!teaser || load(`${key}:invited`, false)) return;
    const timer = setTimeout(() => {
      store(`${key}:invited`, true);
      tellTeaser(teaser, mode === "dark");
    }, TEASER_DELAY);
    return () => clearTimeout(timer);
  }, [key, teaser, mode]);

  // On phones the open chat covers the page, so the page has it close before
  // following a link. Clicking the message beside the bubble opens the chat.
  useEffect(() => {
    const onMessage = (event) => {
      if (event.source !== window.parent) return;
      if (event.data?.convocraft === "close" && open) close();
      if (event.data?.convocraft === "open") setOpen(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  });

  if (!bot || !ready) return <Transparent />;

  // Sends the draft, or the starter question clicked, and streams the reply
  const send = async (starter) => {
    const text = starter ?? draft.trim();
    if (!text || busy) return;
    if (text.length > LIMITS.messageChars) return setError(`Messages can be up to ${LIMITS.messageChars} characters.`);
    const history = [...messages, { role: "user", content: text }];
    setMessages(history);
    if (!starter) setDraft("");
    setBusy(true);
    setError("");
    setStreamingReply("");
    const control = new AbortController();
    replyControl.current = control;
    let reply = "";
    try {
      const response = await fetch(`/api/embed/${encodeURIComponent(id)}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chatBody(history, text)),
        signal: control.signal,
      });
      await readReply(response, {
        onText: (soFar) => {
          reply = soFar;
          setStreamingReply(soFar);
        },
      });
    } catch (failure) {
      if (control.signal.aborted) {
        if (!reply) setError("Stopped.");
      } else {
        setError(failure.message);
      }
    } finally {
      replyControl.current = null;
      if (reply) setMessages((list) => [...list, { role: "assistant", content: reply.slice(0, LIMITS.replyChars) }]);
      setStreamingReply(null);
      setBusy(false);
    }
  };

  return (
    <ThemeProvider theme={darkTheme}>
      <Transparent />
      {open ? (
        <div onClick={followLink}>
          <ChatWindow
            bot={bot}
            messages={messages}
            streamingReply={streamingReply}
            error={error}
            isLoading={busy}
            isPhone // fills the frame
            draft={draft}
            onDraftChange={setDraft}
            onSend={send}
            onStop={() => replyControl.current?.abort()}
            onClear={() => {
              setMessages([]);
              setError("");
            }}
            onClose={close}
          />
        </div>
      ) : (
        <BubbleButton
          ref={bubble}
          bot={bot}
          onClick={() => setOpen(true)}
          onLabel={tellLabel}
          sx={{ position: "fixed", right: 16, bottom: 16 }} // the middle of the frame, in either corner
        />
      )}
    </ThemeProvider>
  );
}

// Lets the owner's page show through around the bubble
function Transparent() {
  return <style>{"html, body { background: transparent !important; overflow: hidden; }"}</style>;
}

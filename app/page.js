"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Box, Button, Chip, Grid, IconButton, Paper, Tab, Tabs, ThemeProvider, ToggleButton, ToggleButtonGroup,
  Tooltip, Typography, useMediaQuery,
} from "@mui/material";
import { Info, Login, Logout } from "@mui/icons-material";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import {
  addDoc, collection, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, where, writeBatch,
} from "firebase/firestore";
import { auth, authedFetch, db, postStream } from "./firebase";
import { DEFAULT_BOT, SAMPLE_BOT, cleanBot } from "./bot";
import { LIMITS } from "./limits";
import { SAME_AS_MESSAGE } from "./languages";
import { darkTheme, mutedText, purpleButtonSx } from "./theme";
import BotSettings from "./components/BotSettings";
import ChatWindow from "./components/ChatWindow";
import ConfirmDialog from "./components/ConfirmDialog";
import EditNoteDialog from "./components/EditNoteDialog";
import HelpDialog from "./components/HelpDialog";
import KnowledgePanel from "./components/KnowledgePanel";
import SitePreview from "./components/SitePreview";
import SourcesPanel from "./components/SourcesPanel";

const panelHeight = { md: "calc(100vh - 140px)" };

export default function Home() {
  const [user, setUser] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [setupTab, setSetupTab] = useState("bot"); // "bot", "knowledge" or "sources"
  const isPhone = useMediaQuery(darkTheme.breakpoints.down("sm"));

  // Bot setup: the saved one the chat uses, and the one being edited
  const [savedBot, setSavedBot] = useState(DEFAULT_BOT);
  const [botForm, setBotForm] = useState(DEFAULT_BOT);
  const [botSaving, setBotSaving] = useState(false);
  const [botNotice, setBotNotice] = useState(null); // { text, error }

  // Knowledge: the notes and web pages the user has added
  const [contexts, setContexts] = useState([]);
  const [contextsError, setContextsError] = useState("");
  const [knowledgeBusy, setKnowledgeBusy] = useState(false);
  const [knowledgeProgress, setKnowledgeProgress] = useState(0);
  const [knowledgeNotice, setKnowledgeNotice] = useState(null); // { text, error }
  const [editing, setEditing] = useState(null); // the note being edited
  const [deleting, setDeleting] = useState(null); // the context waiting for delete confirmation

  // Chat: saved history for the user's bot; the sample's chat is kept only in this tab
  const [previewMode, setPreviewMode] = useState("mine"); // "mine" or "sample"
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [sampleMessages, setSampleMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [streamingReply, setStreamingReply] = useState(null); // the reply as it streams in, before it's saved
  const [chatError, setChatError] = useState("");
  const [sources, setSources] = useState([]); // what the last answer was based on
  const [language, setLanguage] = useState(SAME_AS_MESSAGE);
  const [confirmClear, setConfirmClear] = useState(false);

  const isSample = previewMode === "sample";
  const activeBot = isSample ? SAMPLE_BOT : savedBot;
  const activeMessages = isSample ? sampleMessages : messages;

  const loadContexts = useCallback(async () => {
    try {
      const response = await authedFetch("/api/contexts");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Something went wrong (error ${response.status}).`);
      setContexts(data.contexts);
      setContextsError("");
    } catch (error) {
      console.error("Error loading knowledge:", error);
      setContextsError(error.message);
    }
  }, []);

  // Load the signed-in user's chat history, bot setup and knowledge, and
  // reset everything when they sign out or another user signs in.
  useEffect(() => {
    let stopMessages = null;
    const stopAuth = onAuthStateChanged(auth, (signedIn) => {
      stopMessages?.();
      stopMessages = null;
      setUser(signedIn);
      setChatOpen(false);
      setPreviewMode("mine");
      setSampleMessages([]);
      setSources([]);
      setBotNotice(null);
      setKnowledgeNotice(null);
      setSavedBot(DEFAULT_BOT);
      setBotForm(DEFAULT_BOT);
      setMessages([]);
      setContexts([]);
      if (!signedIn) return;

      const history = query(collection(db, "messages"), where("userId", "==", signedIn.uid), orderBy("timestamp", "asc"));
      stopMessages = onSnapshot(history, (snapshot) => {
        setMessages(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      });
      getDoc(doc(db, "bots", signedIn.uid))
        .then((snapshot) => {
          const bot = snapshot.exists() ? cleanBot(snapshot.data()) : DEFAULT_BOT;
          setSavedBot(bot);
          setBotForm(bot);
        })
        .catch((error) => {
          console.error("Error loading the bot setup:", error);
          setBotNotice({ text: "Couldn't load your bot setup, so the defaults are shown.", error: true });
        });
      loadContexts();
    });
    return () => {
      stopAuth();
      stopMessages?.();
    };
  }, [loadContexts]);

  const signIn = () => signInWithPopup(auth, new GoogleAuthProvider()).catch((error) => console.error("Error signing in:", error));
  const signOutUser = () => signOut(auth).catch((error) => console.error("Error signing out:", error));

  const handleSaveBot = async () => {
    setBotSaving(true);
    setBotNotice(null);
    try {
      const bot = cleanBot(botForm);
      await setDoc(doc(db, "bots", user.uid), { ...bot, updatedAt: serverTimestamp() });
      setSavedBot(bot);
      setBotForm(bot);
      setBotNotice({ text: "Saved. The chat uses this setup now." });
    } catch (error) {
      console.error("Error saving the bot setup:", error);
      setBotNotice({ text: "Couldn't save your bot setup. Please try again.", error: true });
    } finally {
      setBotSaving(false);
    }
  };

  // Adds, edits or refreshes knowledge, showing its progress. For
  // /api/addContext, body is { text, isUrl } to add, { contextId, text } to
  // edit a note, or { contextId } to read a web page again; /api/addFile takes
  // a FormData upload. Returns true if saved.
  const saveKnowledge = async (url, body, doneMessage) => {
    setKnowledgeBusy(true);
    setKnowledgeProgress(1);
    setKnowledgeNotice(null);
    try {
      let serverError = null;
      await postStream(url, body, (data) => {
        if (data.error) serverError = data.error;
        else if (data.percentage !== undefined) setKnowledgeProgress(Math.max(1, data.percentage));
      });
      if (serverError) throw new Error(serverError);
      setKnowledgeNotice({ text: doneMessage });
      return true;
    } catch (error) {
      console.error("Error saving knowledge:", error);
      setKnowledgeNotice({ text: error.message, error: true });
      return false;
    } finally {
      setKnowledgeBusy(false);
      setKnowledgeProgress(0);
      loadContexts();
    }
  };

  // { text }, { url } or { file } from the Knowledge tab
  const addKnowledge = ({ text, url, file }) => {
    const done = "Added. Your bot can use it now.";
    if (file) {
      const form = new FormData();
      form.append("file", file);
      return saveKnowledge("/api/addFile", form, done);
    }
    return saveKnowledge("/api/addContext", url ? { text: url, isUrl: true } : { text }, done);
  };

  const handleDelete = async () => {
    const context = deleting;
    setDeleting(null);
    setKnowledgeNotice(null);
    try {
      const response = await authedFetch(`/api/contexts?id=${encodeURIComponent(context.id)}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Something went wrong (error ${response.status}).`);
      }
      setContexts((list) => list.filter((c) => c.id !== context.id));
    } catch (error) {
      console.error("Error deleting knowledge:", error);
      setKnowledgeNotice({ text: `Couldn't delete it: ${error.message}`, error: true });
      loadContexts();
    }
  };

  const switchPreview = (mode) => {
    if (!mode) return; // clicking the selected button again
    setPreviewMode(mode);
    setChatError("");
    setSources([]);
  };

  // Sends a message and streams the reply. The reply shows as it arrives and
  // is saved to the history once, when it's complete. If something fails, the
  // reason shows in the chat; nothing empty is saved, and a partial reply is
  // kept. The sample's chat is never saved to the account.
  const handleSend = async () => {
    const text = draft.trim();
    if (!user || !text || chatBusy) return;
    if (text.length > LIMITS.messageChars) {
      setChatError(`Messages can be up to ${LIMITS.messageChars} characters.`);
      return;
    }
    const sample = isSample;
    const history = activeMessages;

    setChatBusy(true);
    setChatError("");
    let reply = "";
    try {
      const userMessage = { userId: user.uid, role: "user", content: text, timestamp: new Date() };
      if (sample) setSampleMessages((list) => [...list, userMessage]);
      else await addDoc(collection(db, "messages"), userMessage);
      setDraft("");
      setStreamingReply("");

      let serverError = null;
      await postStream("/api/chat", {
        messages: [...history, userMessage].map(({ role, content }) => ({ role, content })),
        query: text,
        ...(sample ? { sample: true } : { bot: savedBot }),
        language: language.code === SAME_AS_MESSAGE.code ? null : language.name, // null: reply in the visitor's language
      }, (data) => {
        if (data.type === "context") {
          setSources(data.documents);
        } else if (data.type === "content") {
          reply += data.content;
          setStreamingReply(reply);
        } else if (data.error) {
          serverError = data.error;
        }
      });
      if (serverError) throw new Error(serverError);
      if (!reply) throw new Error("No reply came back. Please try again.");
    } catch (error) {
      console.error("Error sending message:", error);
      setChatError(error.message);
    } finally {
      if (reply && sample) {
        setSampleMessages((list) => [...list, { role: "assistant", content: reply }]);
      } else if (reply) {
        // Firestore shows the saved reply right away, so the streaming copy
        // can go at the same time.
        addDoc(collection(db, "messages"), {
          userId: user.uid,
          role: "assistant",
          content: reply.slice(0, LIMITS.replyChars),
          timestamp: new Date(),
        }).catch((error) => {
          console.error("Error saving the reply:", error);
          setChatError("The reply couldn't be saved to your history.");
        });
      }
      setStreamingReply(null);
      setChatBusy(false);
    }
  };

  // Deletes the user's chat history; the sample's chat just starts over
  const handleClearChat = async () => {
    setConfirmClear(false);
    setChatError("");
    setSources([]);
    if (isSample) return setSampleMessages([]);
    try {
      const snapshot = await getDocs(query(collection(db, "messages"), where("userId", "==", user.uid)));
      // Firestore takes at most 500 writes per batch
      for (let i = 0; i < snapshot.docs.length; i += 450) {
        const batch = writeBatch(db);
        snapshot.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      console.error("Error clearing chat:", error);
      setChatError("Couldn't clear the chat. Please try again.");
    }
  };

  return (
    <ThemeProvider theme={darkTheme}>
      <Box sx={{
        display: "flex",
        minHeight: "100vh",
        p: { xs: 1, sm: 3 },
        background: "linear-gradient(45deg, #121212 30%, #1a237e 90%)",
        boxShadow: "inset 0 0 100px rgba(156, 39, 176, 0.3)",
      }}>
        <Paper elevation={3} sx={{
          m: "auto",
          width: "100%",
          maxWidth: 1300,
          overflow: "hidden",
          bgcolor: "rgba(30, 30, 30, 0.8)",
          backdropFilter: "blur(10px)",
          border: "1px solid rgba(255, 255, 255, 0.1)",
          borderRadius: "15px",
        }}>
          <Grid container>
            {/* Header */}
            <Grid size={12} sx={{ p: 2, borderBottom: 1, borderColor: "rgba(255, 255, 255, 0.1)" }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                <Box sx={{ display: "flex", alignItems: "center" }}>
                  <Typography variant="h5" component="h1" sx={{ color: "#b388ff" }}>ConvoCraft</Typography>
                  <Tooltip title="How to use">
                    <IconButton onClick={() => setHelpOpen(true)} color="secondary" aria-label="How to use">
                      <Info />
                    </IconButton>
                  </Tooltip>
                </Box>
                {user && (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                    <Chip label={`Hello, ${user.displayName}`} sx={{ bgcolor: "rgba(156, 39, 176, 0.2)" }} />
                    <Button variant="outlined" onClick={signOutUser} startIcon={<Logout />} sx={{ borderColor: "#b388ff", color: "#b388ff" }}>
                      Sign Out
                    </Button>
                  </Box>
                )}
              </Box>
            </Grid>

            {!user ? (
              <Grid size={12} sx={{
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
                <Button variant="contained" onClick={signIn} startIcon={<Login />} size="large" sx={purpleButtonSx}>
                  Sign In with Google
                </Button>
              </Grid>
            ) : (
              <>
                {/* Setup panel */}
                <Grid size={{ xs: 12, md: 5 }} sx={{
                  p: 3,
                  display: "flex",
                  flexDirection: "column",
                  height: panelHeight,
                  minHeight: { md: 560 },
                  bgcolor: "rgba(30, 30, 30, 0.6)",
                  borderRight: { md: "1px solid rgba(255, 255, 255, 0.1)" },
                }}>
                  <Tabs
                    value={setupTab}
                    onChange={(_, tab) => setSetupTab(tab)}
                    variant="fullWidth"
                    textColor="inherit"
                    sx={{
                      mb: 2,
                      minHeight: 40,
                      flexShrink: 0,
                      borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
                      "& .MuiTab-root": { minHeight: 40, textTransform: "none", color: "#b3b3b3" },
                      "& .Mui-selected": { color: "#b388ff" },
                      "& .MuiTabs-indicator": { bgcolor: "#7c4dff" },
                    }}
                  >
                    <Tab value="bot" label="Your bot" />
                    <Tab value="knowledge" label={`Knowledge${contexts.length ? ` (${contexts.length})` : ""}`} />
                    <Tab value="sources" label="Last answer" />
                  </Tabs>
                  <Box sx={{ flexGrow: 1, overflowY: "auto", pr: 0.5 }}>
                    {setupTab === "bot" && (
                      <BotSettings
                        form={botForm}
                        onChange={setBotForm}
                        saved={savedBot}
                        saving={botSaving}
                        notice={botNotice}
                        onSave={handleSaveBot}
                        language={language}
                        onLanguageChange={setLanguage}
                      />
                    )}
                    {setupTab === "knowledge" && (
                      <KnowledgePanel
                        contexts={contexts}
                        loadError={contextsError}
                        busy={knowledgeBusy}
                        progress={knowledgeProgress}
                        message={knowledgeNotice}
                        onAdd={addKnowledge}
                        onEdit={setEditing}
                        onRefresh={(context) => saveKnowledge("/api/addContext", { contextId: context.id }, "The web page was read again.")}
                        onDelete={setDeleting}
                      />
                    )}
                    {setupTab === "sources" && <SourcesPanel sources={sources} userId={user.uid} />}
                  </Box>
                </Grid>

                {/* Preview */}
                <Grid size={{ xs: 12, md: 7 }} sx={{
                  p: { xs: 2, sm: 3 },
                  display: "flex",
                  flexDirection: "column",
                  height: { xs: 620, ...panelHeight },
                  minHeight: { md: 560 },
                }}>
                  <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1.5, mb: 1.5 }}>
                    <ToggleButtonGroup
                      size="small"
                      exclusive
                      value={previewMode}
                      onChange={(_, mode) => switchPreview(mode)}
                      disabled={chatBusy}
                      aria-label="Which bot the preview shows"
                      sx={{
                        "& .MuiToggleButton-root": { textTransform: "none", px: 1.5, color: "#b3b3b3", borderColor: "rgba(179, 136, 255, 0.4)" },
                        "& .Mui-selected": { color: "white !important", bgcolor: "rgba(124, 77, 255, 0.45) !important" },
                      }}
                    >
                      <ToggleButton value="mine">Your bot</ToggleButton>
                      <ToggleButton value="sample">Sample: coffee shop</ToggleButton>
                    </ToggleButtonGroup>
                    <Typography variant="body2" sx={mutedText}>
                      {isSample ? "A ready-made example. Its chat isn't saved." : "Your bot on a website, as visitors see it."}
                      {" "}Click the bubble to chat.
                    </Typography>
                  </Box>
                  <SitePreview isSample={isSample} botName={activeBot.name} chatOpen={chatOpen} onToggleChat={() => setChatOpen((open) => !open)}>
                    <ChatWindow
                      bot={activeBot}
                      messages={activeMessages}
                      streamingReply={streamingReply}
                      error={chatError}
                      isLoading={chatBusy}
                      isPhone={isPhone}
                      draft={draft}
                      onDraftChange={setDraft}
                      onSend={handleSend}
                      onClear={() => (isSample ? handleClearChat() : setConfirmClear(true))}
                      onClose={() => setChatOpen(false)}
                    />
                  </SitePreview>
                </Grid>
              </>
            )}
          </Grid>
        </Paper>

        {editing && (
          <EditNoteDialog
            note={editing}
            onCancel={() => setEditing(null)}
            onSave={(text) => {
              const id = editing.id;
              setEditing(null);
              saveKnowledge("/api/addContext", { contextId: id, text }, "The note was saved.");
            }}
          />
        )}

        <ConfirmDialog
          open={confirmClear}
          title="Clear this chat?"
          confirmLabel="Clear chat"
          danger
          onConfirm={handleClearChat}
          onCancel={() => setConfirmClear(false)}
        >
          All messages in this conversation will be deleted. Your bot setup and its knowledge stay. This can&apos;t be undone.
        </ConfirmDialog>

        <ConfirmDialog
          open={Boolean(deleting)}
          title={`Delete this ${{ url: "web page", file: "file" }[deleting?.kind] || "note"}?`}
          confirmLabel="Delete"
          danger
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        >
          &quot;{deleting?.kind === "url" ? deleting?.source : deleting?.title}&quot; will be removed, and the chatbot
          won&apos;t use it anymore. This can&apos;t be undone.
        </ConfirmDialog>

        <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      </Box>
    </ThemeProvider>
  );
}

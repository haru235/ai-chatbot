"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, Divider, Grid, IconButton, ListItemIcon, Menu, MenuItem, Paper, Tab, Tabs, ThemeProvider, ToggleButton,
  ToggleButtonGroup, Tooltip, Typography, useMediaQuery,
} from "@mui/material";
import { ArrowDropDown, DeleteForeverOutlined, Info, Login, Logout } from "@mui/icons-material";
import {
  GoogleAuthProvider, deleteUser, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut,
} from "firebase/auth";
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, where,
  writeBatch,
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
import GettingStarted from "./components/GettingStarted";
import HelpDialog from "./components/HelpDialog";
import KnowledgePanel from "./components/KnowledgePanel";
import SitePreview from "./components/SitePreview";
import SourcesDialog from "./components/SourcesDialog";
import StatsPanel from "./components/StatsPanel";

const panelHeight = { md: "calc(100vh - 140px)" };

export default function Home() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false); // whether Firebase has said if someone is signed in
  const [helpOpen, setHelpOpen] = useState(false);
  const [accountMenu, setAccountMenu] = useState(null); // the element the account menu opens from
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [accountStatus, setAccountStatus] = useState(null); // { text, error } while or after deleting the account
  const [setupTab, setSetupTab] = useState("bot"); // "bot", "knowledge" or "stats"
  const isPhone = useMediaQuery(darkTheme.breakpoints.down("sm"));

  // Bot setup: the saved one the chat uses, and the one being edited
  const [savedBot, setSavedBot] = useState(DEFAULT_BOT);
  const [botForm, setBotForm] = useState(DEFAULT_BOT);
  const [botSaving, setBotSaving] = useState(false);
  const [botNotice, setBotNotice] = useState(null); // { text, error }
  const [hasSavedBot, setHasSavedBot] = useState(false);

  // The get-started list is for new accounts. Once the account's data has
  // loaded, it's "shown" if the bot or its knowledge isn't set up yet, and
  // "hidden" for good when every step is done or the owner closes it
  // (remembered in this browser). Clearing the chat later doesn't bring it back.
  const [loaded, setLoaded] = useState({ bot: false, contexts: false, messages: false });
  const [checklistState, setChecklistState] = useState("undecided"); // "undecided", "shown" or "hidden"

  // Knowledge: the notes and web pages the user has added
  const [contexts, setContexts] = useState([]);
  const [contextsError, setContextsError] = useState("");
  const [knowledgeBusy, setKnowledgeBusy] = useState(false);
  const [knowledgeProgress, setKnowledgeProgress] = useState(0);
  const [knowledgeNotice, setKnowledgeNotice] = useState(null); // { text, error }
  const [editing, setEditing] = useState(null); // the note being edited
  const [deleting, setDeleting] = useState(null); // the context waiting for delete confirmation
  const [noteStart, setNoteStart] = useState(null); // { text } to start a new note with, from the Stats tab

  // Chat: saved history for the user's bot; the sample's chat is kept only in this tab
  const [previewMode, setPreviewMode] = useState("mine"); // "mine" or "sample"
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [sampleMessages, setSampleMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [streamingReply, setStreamingReply] = useState(null); // the reply as it streams in, before it's saved
  const [chatError, setChatError] = useState("");
  const [sources, setSources] = useState({}); // what each reply was based on, by message id; kept until the page reloads
  const [viewedReply, setViewedReply] = useState(null); // id of the reply whose sources are open
  const [language, setLanguage] = useState(SAME_AS_MESSAGE);
  const [confirmClear, setConfirmClear] = useState(false);
  const replyControl = useRef(null); // stops the reply that's coming in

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
    } finally {
      setLoaded((parts) => (parts.contexts ? parts : { ...parts, contexts: true }));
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
      setAuthChecked(true);
      setChatOpen(false);
      setPreviewMode("mine");
      setSampleMessages([]);
      setSources({});
      setViewedReply(null);
      setBotNotice(null);
      setKnowledgeNotice(null);
      setSavedBot(DEFAULT_BOT);
      setBotForm(DEFAULT_BOT);
      setMessages([]);
      setContexts([]);
      setHasSavedBot(false);
      setLoaded({ bot: false, contexts: false, messages: false });
      if (!signedIn) return;
      setChecklistState(localStorage.getItem(`checklist-hidden:${signedIn.uid}`) === "1" ? "hidden" : "undecided");

      const history = query(collection(db, "messages"), where("userId", "==", signedIn.uid), orderBy("timestamp", "asc"));
      stopMessages = onSnapshot(history, (snapshot) => {
        setMessages(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoaded((parts) => (parts.messages ? parts : { ...parts, messages: true }));
      });
      getDoc(doc(db, "bots", signedIn.uid))
        .then((snapshot) => {
          const bot = snapshot.exists() ? cleanBot(snapshot.data()) : DEFAULT_BOT;
          setSavedBot(bot);
          setBotForm(bot);
          setHasSavedBot(snapshot.exists());
        })
        .catch((error) => {
          console.error("Error loading the bot setup:", error);
          setBotNotice({ text: "Couldn't load your bot setup, so the defaults are shown.", error: true });
        })
        .finally(() => setLoaded((parts) => ({ ...parts, bot: true })));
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
      setHasSavedBot(true);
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
  };

  // Sends a message and streams the reply. The reply shows as it arrives and
  // is saved to the history once, when it's complete. If something fails, the
  // reason shows in the chat; nothing empty is saved, and a partial reply is
  // kept, as it is when the visitor presses Stop. The sample's chat is never
  // saved to the account.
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
    const control = new AbortController();
    replyControl.current = control;
    const replyRef = doc(collection(db, "messages")); // the reply's id, known before it's saved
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
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, // so the bot knows today's date here
        language: language.code === SAME_AS_MESSAGE.code ? null : language.name, // null: reply in the visitor's language
      }, (data) => {
        if (data.type === "context") {
          setSources((byReply) => ({ ...byReply, [replyRef.id]: data.documents }));
        } else if (data.type === "content") {
          reply += data.content;
          setStreamingReply(reply);
        } else if (data.error) {
          serverError = data.error;
        }
      }, { signal: control.signal });
      if (serverError) throw new Error(serverError);
      if (!reply) throw new Error("No reply came back. Please try again.");
    } catch (error) {
      if (control.signal.aborted) {
        if (!reply) setChatError("Stopped.");
      } else {
        console.error("Error sending message:", error);
        setChatError(error.message);
      }
    } finally {
      replyControl.current = null;
      if (reply && sample) {
        setSampleMessages((list) => [...list, { id: replyRef.id, role: "assistant", content: reply }]);
      } else if (reply) {
        // Firestore shows the saved reply right away, so the streaming copy
        // can go at the same time.
        setDoc(replyRef, {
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

  // Deletes all of a user's saved chat messages
  const deleteChatHistory = async (userId) => {
    const snapshot = await getDocs(query(collection(db, "messages"), where("userId", "==", userId)));
    // Firestore takes at most 500 writes per batch
    for (let i = 0; i < snapshot.docs.length; i += 450) {
      const batch = writeBatch(db);
      snapshot.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  };

  // Deletes the user's chat history; the sample's chat just starts over
  const handleClearChat = async () => {
    setConfirmClear(false);
    setChatError("");
    if (isSample) return setSampleMessages([]);
    try {
      await deleteChatHistory(user.uid);
    } catch (error) {
      console.error("Error clearing chat:", error);
      setChatError("Couldn't clear the chat. Please try again.");
    }
  };

  // Deletes the account and everything saved for it. Google asks the user to
  // confirm it's them first (Firebase requires a recent sign-in to delete an
  // account), so nothing is deleted unless that succeeds. Then the server
  // deletes the knowledge, the page deletes the chat and bot setup, and last
  // the sign-in itself, which signs the user out.
  const handleDeleteAccount = async () => {
    setConfirmDeleteAccount(false);
    const current = auth.currentUser;
    try {
      await reauthenticateWithPopup(current, new GoogleAuthProvider());
    } catch (error) {
      console.error("Confirming the sign-in failed:", error);
      setAccountStatus({ text: "Your account wasn't deleted, because the Google sign-in wasn't confirmed.", error: true });
      return;
    }
    setAccountStatus({ text: "Deleting your account…" });
    try {
      const response = await authedFetch("/api/account", { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Something went wrong (error ${response.status}).`);
      }
      await deleteChatHistory(current.uid);
      await deleteDoc(doc(db, "bots", current.uid));
      localStorage.removeItem(`checklist-hidden:${current.uid}`);
      await deleteUser(current);
      setAccountStatus({ text: "Your account and everything in it were deleted." });
    } catch (error) {
      console.error("Error deleting the account:", error);
      setAccountStatus({ text: `The account couldn't be fully deleted: ${error.message} Please try again.`, error: true });
    }
  };

  const checklist = [
    { label: "Name your bot and say who it is", done: hasSavedBot, onClick: () => setSetupTab("bot") },
    { label: "Add what it should know", done: contexts.length > 0, onClick: () => setSetupTab("knowledge") },
    {
      label: "Ask it a question in the preview",
      done: messages.length > 0,
      onClick: () => {
        switchPreview("mine");
        setChatOpen(true);
      },
    },
  ];
  const accountLoaded = loaded.bot && loaded.contexts && loaded.messages && !contextsError;
  if (user && accountLoaded && checklistState === "undecided") {
    setChecklistState(hasSavedBot && contexts.length > 0 ? "hidden" : "shown");
  } else if (checklistState === "shown" && checklist.every((step) => step.done)) {
    setChecklistState("hidden");
  }
  const hideChecklist = () => {
    setChecklistState("hidden");
    localStorage.setItem(`checklist-hidden:${user.uid}`, "1");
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
                    <Button
                      onClick={(e) => setAccountMenu(e.currentTarget)}
                      endIcon={<ArrowDropDown />}
                      aria-haspopup="menu"
                      aria-expanded={Boolean(accountMenu)}
                      sx={{ bgcolor: "rgba(156, 39, 176, 0.2)", color: "white", borderRadius: 4, textTransform: "none", px: 1.5 }}
                    >
                      Hello, {user.displayName}
                    </Button>
                    {/* Everything about the account in one place */}
                    <Menu anchorEl={accountMenu} open={Boolean(accountMenu)} onClose={() => setAccountMenu(null)}>
                      <MenuItem
                        onClick={() => {
                          setAccountMenu(null);
                          signOutUser();
                        }}
                      >
                        <ListItemIcon><Logout fontSize="small" /></ListItemIcon>
                        Sign out
                      </MenuItem>
                      <Divider />
                      <MenuItem
                        onClick={() => {
                          setAccountMenu(null);
                          setConfirmDeleteAccount(true);
                        }}
                        sx={{ color: "#ff8a80" }}
                      >
                        <ListItemIcon><DeleteForeverOutlined fontSize="small" sx={{ color: "#ff8a80" }} /></ListItemIcon>
                        Delete my account…
                      </MenuItem>
                    </Menu>
                  </Box>
                )}
              </Box>
            </Grid>

            {accountStatus && (
              <Grid size={12} sx={{ p: 2, pb: 0 }}>
                <Alert
                  severity={accountStatus.error ? "error" : "info"}
                  onClose={accountStatus.text.endsWith("…") ? undefined : () => setAccountStatus(null)}
                >
                  {accountStatus.text}
                </Alert>
              </Grid>
            )}

            {!authChecked || (user && !loaded.bot) ? (
              // Until it's known who is signed in and their bot has loaded, so
              // the sign-in button and default settings don't flash first. The
              // circle only appears if that takes a moment.
              <Grid size={12} sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "80vh" }}>
                <CircularProgress
                  aria-label="Loading"
                  sx={{
                    color: "#b388ff",
                    opacity: 0,
                    animation: "show-loading 0.2s ease-out 0.4s forwards",
                    "@keyframes show-loading": { to: { opacity: 1 } },
                  }}
                />
              </Grid>
            ) : !user ? (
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
                  {checklistState === "shown" && <GettingStarted steps={checklist} onHide={hideChecklist} />}
                  <Tabs
                    value={setupTab}
                    onChange={(_, tab) => {
                      setSetupTab(tab);
                      setNoteStart(null);
                    }}
                    variant="fullWidth"
                    textColor="inherit"
                    sx={{
                      mb: 2,
                      minHeight: 40,
                      flexShrink: 0,
                      borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
                      "& .MuiTab-root": { minHeight: 40, minWidth: 0, px: { xs: 0.5, sm: 2 }, textTransform: "none", color: "#b3b3b3" },
                      "& .Mui-selected": { color: "#b388ff" },
                      "& .MuiTabs-indicator": { bgcolor: "#7c4dff" },
                    }}
                  >
                    <Tab value="bot" label="Your bot" id="tab-bot" aria-controls="setup-panel" />
                    <Tab value="knowledge" label={`Knowledge${contexts.length ? ` (${contexts.length})` : ""}`} id="tab-knowledge" aria-controls="setup-panel" />
                    <Tab value="stats" label="Stats" id="tab-stats" aria-controls="setup-panel" />
                  </Tabs>
                  <Box id="setup-panel" role="tabpanel" aria-labelledby={`tab-${setupTab}`} sx={{ flexGrow: 1, overflowY: "auto", pr: 0.5 }}>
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
                        noteStart={noteStart}
                      />
                    )}
                    {setupTab === "stats" && (
                      <StatsPanel
                        onAddAnswer={(question) => {
                          setNoteStart({ text: `Q: ${question}\nA: ` });
                          setSetupTab("knowledge");
                        }}
                      />
                    )}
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
                      hasSources={(id) => Boolean(sources[id])}
                      onShowSources={setViewedReply}
                      streamingReply={streamingReply}
                      error={chatError}
                      isLoading={chatBusy}
                      isPhone={isPhone}
                      draft={draft}
                      onDraftChange={setDraft}
                      onSend={handleSend}
                      onStop={() => replyControl.current?.abort()}
                      onClear={() => (isSample ? handleClearChat() : setConfirmClear(true))}
                      onClose={() => setChatOpen(false)}
                    />
                  </SitePreview>
                </Grid>
              </>
            )}
          </Grid>
        </Paper>

        {viewedReply && sources[viewedReply] && (
          <SourcesDialog sources={sources[viewedReply]} userId={user?.uid} onClose={() => setViewedReply(null)} />
        )}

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

        <ConfirmDialog
          open={confirmDeleteAccount}
          title="Delete your account?"
          confirmLabel="Delete account"
          danger
          onConfirm={handleDeleteAccount}
          onCancel={() => setConfirmDeleteAccount(false)}
        >
          Your bot setup, everything in its knowledge, your chat history and your ConvoCraft sign-in will be deleted.
          Google will ask you to confirm it&apos;s you first. This can&apos;t be undone.
        </ConfirmDialog>

        <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      </Box>
    </ThemeProvider>
  );
}

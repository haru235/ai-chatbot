"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert, Box, Grid, IconButton, Paper, Tab, Tabs, ThemeProvider, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
  useMediaQuery,
} from "@mui/material";
import { HelpOutlined } from "@mui/icons-material";
import {
  GoogleAuthProvider, deleteUser, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut,
} from "firebase/auth";
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, where,
  writeBatch,
} from "firebase/firestore";
import { auth, db, fetchJson, post, postStream } from "./firebase";
import { chatBody, readReply } from "./apiClient";
import { DEFAULT_BOT, SAMPLE_BOT, cleanBot, lookOf } from "./bot";
import { LIMITS } from "./limits";
import { darkTheme, mutedText, toggleSx } from "./theme";
import { noteForQuestions } from "./utils";
import AccountMenu from "./components/AccountMenu";
import BotSettings from "./components/BotSettings";
import ChatWindow from "./components/ChatWindow";
import ConfirmDialog from "./components/ConfirmDialog";
import EditNoteDialog from "./components/EditNoteDialog";
import EmbedDialog from "./components/EmbedDialog";
import GettingStarted from "./components/GettingStarted";
import HelpDialog from "./components/HelpDialog";
import KnowledgePanel from "./components/KnowledgePanel";
import OutageNotice from "./components/OutageNotice";
import PageLoading from "./components/PageLoading";
import SitePreview from "./components/SitePreview";
import SourcesDialog from "./components/SourcesDialog";
import StatsPanel from "./components/StatsPanel";
import WebsiteButton from "./components/WebsiteButton";
import Welcome from "./components/Welcome";
import useClosing from "./components/useClosing";

const panelHeight = { md: "calc(100vh - 140px)" };

// Which parts of the signed-in account have loaded
const NOTHING_LOADED = { bot: false, contexts: false, messages: false, embed: false };
const withLoaded = (part) => (parts) => (parts[part] ? parts : { ...parts, [part]: true });

// Remembers in this browser that the owner closed the get-started list
const checklistKey = (uid) => `checklist-hidden:${uid}`;

export default function Home() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false); // whether Firebase has said if someone is signed in
  const [helpOpen, setHelpOpen] = useState(false);
  const [accountStatus, setAccountStatus] = useState(null); // { text, error } while or after deleting the account
  const [setupTab, setSetupTab] = useState("bot"); // "bot", "knowledge" or "stats"
  const isPhone = useMediaQuery(darkTheme.breakpoints.down("sm"));
  // Where the preview doesn't fit beside the setup, it's a tab of its own. The
  // setup tab stays as it was behind it, with anything half-typed.
  const isNarrow = useMediaQuery(darkTheme.breakpoints.down("md"));
  const [previewTab, setPreviewTab] = useState(false);
  const onPreviewTab = isNarrow && previewTab;

  // Bot setup: the saved one the chat uses, and the one being edited
  const [savedBot, setSavedBot] = useState(DEFAULT_BOT);
  const [botForm, setBotForm] = useState(DEFAULT_BOT);
  const [botSaving, setBotSaving] = useState(false);
  const [botNotice, setBotNotice] = useState(null); // { text, error }
  const [hasSavedBot, setHasSavedBot] = useState(false);

  // The bot on the owner's own website: { id, sites, visitorLimit, enabled },
  // or null if never turned on. `stale` when saving the setup reached
  // Firestore but not the website copy.
  const [embed, setEmbed] = useState(null);
  const [embedOpen, setEmbedOpen] = useState(false);
  const [embedStale, setEmbedStale] = useState(false);
  const [outage, setOutage] = useState(null); // when OpenAI last refused for lack of budget, if it's not working

  // The get-started list is for new accounts. Once the account's data has
  // loaded, it's "shown" if the bot or its knowledge isn't set up yet, and
  // "hidden" for good when every step is done or the owner closes it
  // (remembered in this browser). Clearing the chat later doesn't bring it back.
  const [loaded, setLoaded] = useState(NOTHING_LOADED);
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
  const [audit, setAudit] = useState(null); // the last "Find gaps" in the Knowledge tab (see FindGaps); kept until the page reloads

  // Chat: saved history for the user's bot; the sample's chat is kept only in this tab
  const [previewMode, setPreviewMode] = useState("mine"); // "mine" or "sample"
  const [chatOpen, setChatOpen] = useState(false);
  const [chatClosing, closeChat] = useClosing(() => setChatOpen(false));
  const [messages, setMessages] = useState([]);
  const [sampleMessages, setSampleMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [streamingReply, setStreamingReply] = useState(null); // the reply as it streams in, before it's saved
  const [chatError, setChatError] = useState("");
  const [sources, setSources] = useState({}); // what each reply was based on, by message id; kept until the page reloads
  const [viewedReply, setViewedReply] = useState(null); // id of the reply whose sources are open
  const [confirmClear, setConfirmClear] = useState(false);
  const replyControl = useRef(null); // stops the reply that's coming in

  const isSample = previewMode === "sample";
  // Your bot is previewed with the look being edited; the rest is as saved
  const activeBot = isSample ? SAMPLE_BOT : { ...savedBot, ...lookOf(cleanBot(botForm)) };
  const activeMessages = isSample ? sampleMessages : messages;

  // Loads can overlap, as when a note is added while the first is still coming.
  // Only the latest counts, or an older list could arrive last and replace it.
  const latestLoad = useRef(0);
  const loadContexts = useCallback(async () => {
    const load = ++latestLoad.current;
    const isLatest = () => load === latestLoad.current;
    try {
      const { contexts: list } = await fetchJson("/api/contexts");
      if (!isLatest()) return;
      setContexts(list);
      setContextsError("");
    } catch (error) {
      if (!isLatest()) return;
      console.error("Error loading knowledge:", error);
      setContextsError(error.message);
    } finally {
      if (isLatest()) setLoaded(withLoaded("contexts"));
    }
  }, []);

  // Load the signed-in user's chat history, bot setup and knowledge, and
  // reset everything when they sign out or another user signs in.
  useEffect(() => {
    let stopMessages = null;
    const stopAuth = onAuthStateChanged(auth, (signedIn) => {
      stopMessages?.();
      stopMessages = null;
      latestLoad.current++; // a list still loading is the previous user's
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
      setAudit(null);
      setNoteStart(null);
      setPreviewTab(false);
      setDraft("");
      setChatError("");
      setHasSavedBot(false);
      setEmbed(null);
      setEmbedOpen(false);
      setEmbedStale(false);
      setOutage(null);
      setLoaded(NOTHING_LOADED);
      if (!signedIn) return;
      setChecklistState(localStorage.getItem(checklistKey(signedIn.uid)) === "1" ? "hidden" : "undecided");

      const history = query(collection(db, "messages"), where("userId", "==", signedIn.uid), orderBy("timestamp", "asc"));
      stopMessages = onSnapshot(history, (snapshot) => {
        setMessages(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoaded(withLoaded("messages"));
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
        .finally(() => setLoaded(withLoaded("bot")));
      loadContexts();
      fetchJson("/api/embed")
        .then((data) => {
          setEmbed(data.embed);
          setOutage(data.outage);
        })
        .catch((error) => console.error("Error loading the website settings:", error))
        .finally(() => setLoaded(withLoaded("embed")));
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
      if (embed?.enabled) {
        try {
          await putEmbed({ bot });
        } catch (error) {
          console.error("Error updating the website bot:", error);
          setEmbedStale(true);
          setBotNotice({ text: "Saved, but your website still shows the previous setup. Open \"Add to your website\" to update it.", error: true });
          return;
        }
      }
      setBotNotice({ text: embed?.enabled ? "Saved. The chat here and on your website use this setup now." : "Saved. The chat uses this setup now." });
    } catch (error) {
      console.error("Error saving the bot setup:", error);
      setBotNotice({ text: "Couldn't save your bot setup. Please try again.", error: true });
    } finally {
      setBotSaving(false);
    }
  };

  // Changes the website bot (see EmbedDialog), returning its new settings
  const putEmbed = async (changes) => {
    const data = await fetchJson("/api/embed", { method: "PUT", json: changes });
    setEmbed(data.embed);
    setEmbedStale(false);
    return data.embed;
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
      await fetchJson(`/api/contexts?id=${encodeURIComponent(context.id)}`, { method: "DELETE" });
      document.getElementById("tab-knowledge")?.focus(); // the button that had focus is about to go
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
  // saved to the account. Sends the draft, or the starter question clicked.
  const handleSend = async (starter) => {
    const text = starter ?? draft.trim();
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
      if (!starter) setDraft("");
      setStreamingReply("");

      const response = await post("/api/chat", {
        ...chatBody([...history, userMessage], text),
        ...(sample ? { sample: true } : { bot: { ...savedBot, logo: undefined } }), // the reply doesn't need the logo
      }, { signal: control.signal });
      await readReply(response, {
        onText: (soFar) => {
          reply = soFar;
          setOutage(null); // it's answering again
          setStreamingReply(soFar);
        },
        onContext: (documents) => setSources((byReply) => ({ ...byReply, [replyRef.id]: documents })),
      });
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
      await fetchJson("/api/account", { method: "DELETE" });
      await deleteChatHistory(current.uid);
      await deleteDoc(doc(db, "bots", current.uid));
      localStorage.removeItem(checklistKey(current.uid));
      await deleteUser(current);
      setAccountStatus({ text: "Your account and everything in it were deleted." });
    } catch (error) {
      console.error("Error deleting the account:", error);
      setAccountStatus({ text: `The account couldn't be fully deleted: ${error.message} Please try again.`, error: true });
    }
  };

  const openSetup = (tab) => {
    setSetupTab(tab);
    setPreviewTab(false);
  };

  const checklist = [
    { label: "Name your bot and say who it is", done: hasSavedBot, onClick: () => openSetup("bot") },
    { label: "Add what it should know", done: contexts.length > 0, onClick: () => openSetup("knowledge") },
    {
      label: "Ask it a question in the preview",
      done: messages.length > 0,
      onClick: () => {
        switchPreview("mine");
        setPreviewTab(true);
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
    document.getElementById(onPreviewTab ? "tab-preview" : `tab-${setupTab}`)?.focus(); // the button that had focus is about to go
    setChecklistState("hidden");
    localStorage.setItem(checklistKey(user.uid), "1");
  };

  return (
    <ThemeProvider theme={darkTheme}>
      <Box component="main" sx={{
        display: "flex",
        minHeight: "100vh",
        p: { xs: 1, sm: 3 },
        background: "radial-gradient(circle at 85% 0%, rgba(124, 77, 255, 0.22), transparent 55%), #131118",
      }}>
        {/* On phones the open chat covers the page, so the page can't be reached behind it */}
        <Paper elevation={3} inert={isPhone && chatOpen} sx={{
          m: "auto",
          width: "100%",
          maxWidth: 1300,
          overflow: "clip", // rounds the corners without stopping the Save bar from sticking to the screen
          bgcolor: "#211f28",
          backgroundImage: "none",
          border: "1px solid rgba(255, 255, 255, 0.1)",
          borderRadius: "15px",
        }}>
          <Grid container>
            {/* Header */}
            <Grid size={12} sx={{ p: 2, borderBottom: 1, borderColor: "rgba(255, 255, 255, 0.1)" }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                <Box sx={{ display: "flex", alignItems: "center" }}>
                  <Typography variant="h5" component="h1" sx={{ color: "#b388ff", fontWeight: 700, letterSpacing: "-0.01em", mr: 0.5 }}>ConvoCraft</Typography>
                  <Tooltip title="How to use">
                    <IconButton onClick={() => setHelpOpen(true)} size="small" aria-label="How to use" sx={mutedText}>
                      <HelpOutlined fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
                {user && (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                    {/* On phones it's above the preview, as it doesn't fit here */}
                    {!isPhone && loaded.bot && loaded.embed && <WebsiteButton enabled={embed?.enabled} onClick={() => setEmbedOpen(true)} />}
                    <AccountMenu name={user.displayName} onSignOut={signOutUser} onDeleteAccount={handleDeleteAccount} />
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
              // the sign-in button and default settings don't flash first
              <Grid size={12}><PageLoading /></Grid>
            ) : !user ? (
              <Grid size={12}><Welcome onSignIn={signIn} /></Grid>
            ) : (
              <>
                {outage && <Grid size={12}><OutageNotice since={outage} hidesBubble={embed?.enabled} /></Grid>}
                {/* Setup panel */}
                <Grid size={{ xs: 12, md: 5 }} sx={{
                  p: { xs: 2, sm: 3 },
                  display: "flex",
                  flexDirection: "column",
                  height: panelHeight,
                  minHeight: { md: 560 },
                  ...(onPreviewTab && { pb: 0 }),
                  bgcolor: "#1a1920",
                  borderRight: { md: "1px solid rgba(255, 255, 255, 0.1)" },
                }}>
                  {checklistState === "shown" && <GettingStarted steps={checklist} onHide={hideChecklist} />}
                  <Tabs
                    value={onPreviewTab ? "preview" : setupTab}
                    onChange={(_, tab) => {
                      if (tab === "preview") return setPreviewTab(true);
                      openSetup(tab);
                      if (tab !== setupTab) setNoteStart(null);
                    }}
                    variant="fullWidth"
                    textColor="inherit"
                    sx={{
                      mb: onPreviewTab ? 0 : 2,
                      minHeight: 40,
                      flexShrink: 0,
                      borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
                      "& .MuiTab-root": { flex: "1 1 auto", minHeight: 40, minWidth: 0, px: 1, whiteSpace: "nowrap", color: "#b3b3b3", opacity: 1 },
                      "& .Mui-selected": { color: "#b388ff" },
                      "& .MuiTabs-indicator": { bgcolor: "#7c4dff" },
                    }}
                  >
                    <Tab value="bot" label="Your bot" id="tab-bot" aria-controls="setup-panel" />
                    <Tab value="knowledge" label={`Knowledge${contexts.length ? ` (${contexts.length})` : ""}`} id="tab-knowledge" aria-controls="setup-panel" />
                    <Tab value="stats" label="Stats" id="tab-stats" aria-controls="setup-panel" />
                    {isNarrow && <Tab value="preview" label="Preview" id="tab-preview" aria-controls="preview-panel" />}
                  </Tabs>
                  <Box id="setup-panel" role="tabpanel" aria-labelledby={`tab-${setupTab}`} hidden={onPreviewTab} sx={{ flexGrow: 1, overflowY: { md: "auto" }, pr: { md: 0.5 }, pl: 0.5, ml: -0.5 }}>
                    {setupTab === "bot" && (
                      <BotSettings
                        form={botForm}
                        onChange={setBotForm}
                        saved={savedBot}
                        saving={botSaving}
                        notice={botNotice}
                        onSave={handleSaveBot}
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
                        gaps={{ bot: savedBot, knowledgeKey: contexts.map((c) => `${c.id} ${c.updated_at}`).sort().join(), audit, setAudit }}
                      />
                    )}
                    {setupTab === "stats" && (
                      <StatsPanel
                        onAddAnswer={(questions) => {
                          setNoteStart({ text: noteForQuestions(questions) });
                          setSetupTab("knowledge");
                        }}
                      />
                    )}
                  </Box>
                </Grid>

                {/* Preview */}
                {(!isNarrow || previewTab) && (
                  <Grid
                    size={{ xs: 12, md: 7 }}
                    {...(isNarrow && { id: "preview-panel", role: "tabpanel", "aria-labelledby": "tab-preview" })}
                    sx={{
                      p: { xs: 2, sm: 3 },
                      display: "flex",
                      flexDirection: "column",
                      height: { xs: 620, ...panelHeight },
                      minHeight: { md: 560 },
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1.5, mb: 1.5 }}>
                      <ToggleButtonGroup
                        size="small"
                        exclusive
                        value={previewMode}
                        onChange={(_, mode) => switchPreview(mode)}
                        disabled={chatBusy}
                        aria-label="Which bot the preview shows"
                        sx={toggleSx}
                      >
                        <ToggleButton value="mine">Your bot</ToggleButton>
                        <ToggleButton value="sample">Sample: coffee shop</ToggleButton>
                      </ToggleButtonGroup>
                      <Typography variant="body2" sx={mutedText}>
                        {isSample ? "A ready-made example. Its chat isn't saved." : "Your bot on a website, as visitors see it."}
                        {" "}Click the bubble to chat.
                      </Typography>
                      {isPhone && loaded.embed && <WebsiteButton enabled={embed?.enabled} onClick={() => setEmbedOpen(true)} sx={{ width: "100%" }} />}
                    </Box>
                    <SitePreview isSample={isSample} bot={activeBot} chatOpen={chatOpen} onToggleChat={() => (chatOpen ? closeChat() : setChatOpen(true))}>
                      <ChatWindow
                        bot={activeBot}
                        messages={activeMessages}
                        hasSources={(id) => Boolean(sources[id])}
                        onShowSources={setViewedReply}
                        streamingReply={streamingReply}
                        error={chatError}
                        isLoading={chatBusy}
                        isPhone={isPhone}
                        animated
                        closing={chatClosing}
                        draft={draft}
                        onDraftChange={setDraft}
                        onSend={handleSend}
                        onStop={() => replyControl.current?.abort()}
                        onClear={() => (isSample ? handleClearChat() : setConfirmClear(true))}
                        onClose={closeChat}
                      />
                    </SitePreview>
                  </Grid>
                )}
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

        {embedOpen && (
          <EmbedDialog
            embed={embed}
            hasSavedBot={hasSavedBot}
            stale={embedStale}
            onSave={(changes) => putEmbed({ ...changes, bot: savedBot })}
            onClose={() => setEmbedOpen(false)}
          />
        )}

        <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      </Box>
    </ThemeProvider>
  );
}

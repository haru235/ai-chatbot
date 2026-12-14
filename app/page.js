"use client"; // Indicates this is a client-side component

// Import necessary modules and components
import { isValidHttpUrl, describeSource, splitPieceLabel } from './utils'; // URL check and source labels
import { LIMITS } from './limits'; // Daily and size limits
import { DEFAULT_BOT, SAMPLE_BOT, cleanBot } from './bot'; // The owner's bot setup, and the built-in sample
import {
  Box, Button, TextField, Checkbox, CircularProgress,
  Typography, Paper, Grid, FormControlLabel, LinearProgress,
  Autocomplete,
  Modal,
  Tooltip,
  IconButton,
  Chip,
  Switch,
  Fab,
  Portal,
  useMediaQuery,
  ToggleButton,
  ToggleButtonGroup,
  ThemeProvider,
  createTheme,
  Tabs, Tab,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions
} from '@mui/material'; // MUI components for UI
import { useState, useEffect, useRef, useCallback } from "react"; // React hooks
import { initializeApp } from "firebase/app"; // Firebase initialization
import {
  getAuth, signInWithPopup, GoogleAuthProvider, signOut
} from "firebase/auth"; // Firebase authentication functions
import {
  getFirestore, collection, addDoc, query, where,
  orderBy, onSnapshot, getDocs, writeBatch,
  doc, getDoc, setDoc, serverTimestamp
} from "firebase/firestore"; // Firebase Firestore functions
import {
  Send, Add, Logout, Login, Info, Edit, DeleteOutlined, Refresh, Language, Notes, DeleteSweep,
  SmartToy, ChatBubble, Close
} from '@mui/icons-material'; // MUI icons
import languages from '@cospired/i18n-iso-languages' // Used to get languages
import englishLanguageNames from '@cospired/i18n-iso-languages/langs/en.json';
import ReactMarkdown from 'react-markdown'; // For formatting response from openai

// Reply language choices: "Same as my message" first, then every language by name
languages.registerLocale(englishLanguageNames);
const SAME_AS_MESSAGE = { code: "auto", name: "Same as the visitor's message" };
const LANGUAGE_OPTIONS = [
  SAME_AS_MESSAGE,
  ...Object.entries(languages.getNames("en"))
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name)),
];

// Firebase configuration with environment variables
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Create a custom theme
const darkTheme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#9c27b0',
    },
    secondary: {
      main: '#7c4dff',
    },
    background: {
      default: '#121212',
      paper: '#1E1E1E',
    },
    text: {
      primary: '#ffffff',
      secondary: '#b3b3b3',
    },
  },
});

// Shared look for text fields in the setup panel
const fieldSx = {
  '& .MuiOutlinedInput-root': {
    '& fieldset': { borderColor: 'rgba(179, 136, 255, 0.5)' },
    '&:hover fieldset': { borderColor: '#b388ff' },
  },
};

const purpleButtonSx = { bgcolor: '#7c4dff', '&:hover': { bgcolor: '#651fff' } };

// How chat replies render their markdown
const MARKDOWN_COMPONENTS = {
  p: ({ children }) => <p style={{ margin: '0.25rem 0' }}>{children}</p>,
  ol: ({ children }) => <ol style={{ paddingLeft: '1.5rem', margin: '0.5rem 0' }}>{children}</ol>,
  ul: ({ children }) => <ul style={{ paddingLeft: '1.5rem', margin: '0.5rem 0' }}>{children}</ul>,
  li: ({ children }) => <li style={{ marginBottom: '0.25rem' }}>{children}</li>,
  blockquote: ({ children }) => (
    <blockquote style={{ borderLeft: '4px solid #ddd', paddingLeft: '1rem', margin: '0.5rem 0', color: '#aaa' }}>
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code style={{ backgroundColor: '#333', padding: '2px 4px', borderRadius: '4px', color: '#f5f5f5' }}>{children}</code>
  ),
  pre: ({ children }) => (
    <pre style={{ backgroundColor: '#333', padding: '0.75rem', borderRadius: '4px', overflowX: 'auto' }}>{children}</pre>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: '#61dafb', textDecoration: 'none' }}>{children}</a>
  ),
  img: ({ alt, src }) => (
    // eslint-disable-next-line @next/next/no-img-element -- images in replies come from any site, with unknown sizes
    <img alt={alt} src={src} style={{ maxWidth: '100%', borderRadius: '4px' }} />
  ),
  table: ({ children }) => (
    <div style={{ overflowX: 'auto', width: '100%' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>{children}</table>
    </div>
  ),
  th: ({ children }) => <th style={{ border: '1px solid #555', padding: '0.4rem', textAlign: 'left' }}>{children}</th>,
  td: ({ children }) => <td style={{ border: '1px solid #555', padding: '0.4rem', wordWrap: 'break-word' }}>{children}</td>,
};

// A gray placeholder line in the mock website
const Skeleton = ({ width, height = 10, sx }) => (
  <Box sx={{ width, height, borderRadius: 1, bgcolor: '#e2ddd5', ...sx }} />
);

export default function Home() {
  // State variables
  const [user, setUser] = useState(null); // Stores the authenticated user
  const [messages, setMessages] = useState([]); // Saved chat messages (the greeting isn't one)
  const [message, setMessage] = useState(""); // Stores current message being typed
  const [isLoading, setIsLoading] = useState(false); // Loading state for API calls
  const [newContext, setNewContext] = useState(""); // Stores new context input
  const [contextUsed, setContextUsed] = useState([]); // Stores the context used in responses
  const [expandedSources, setExpandedSources] = useState([]); // Matched sources shown in full
  const [isUrl, setIsUrl] = useState(false); // Determines if input is a URL
  const [addingContextProgress, setAddingContextProgress] = useState(0); // Progress of adding context
  const messagesEndRef = useRef(null); // Reference to the end of the messages list for auto-scroll
  const [language, setLanguage] = useState(SAME_AS_MESSAGE); // Language the chatbot will reply with
  const [infoOpen, setInfoOpen] = useState(false); // Toggle info
  const [setupTab, setSetupTab] = useState("bot"); // Setup panel: "bot", "knowledge" or "sources"
  const [myContexts, setMyContexts] = useState([]); // Notes and websites the user has added
  const [contextsError, setContextsError] = useState(""); // Why the list couldn't load, if it couldn't
  const [editing, setEditing] = useState(null); // { id, text } of the note being edited
  const [deleting, setDeleting] = useState(null); // The context waiting for delete confirmation
  const [confirmClear, setConfirmClear] = useState(false); // Clear chat dialog open
  const [streamingReply, setStreamingReply] = useState(null); // The reply as it streams in, before it's saved
  const [chatError, setChatError] = useState(""); // Why the last message got no (full) reply
  const [chatOpen, setChatOpen] = useState(false); // The chat window in the preview is open
  const [savedBot, setSavedBot] = useState(DEFAULT_BOT); // The bot setup the chat uses
  const [botForm, setBotForm] = useState(DEFAULT_BOT); // The setup being edited
  const [botSaving, setBotSaving] = useState(false); // Saving the setup
  const [botNotice, setBotNotice] = useState(null); // { text, error } under the setup form
  const [previewMode, setPreviewMode] = useState("mine"); // The preview shows "mine" (your bot) or "sample"
  const [sampleMessages, setSampleMessages] = useState([]); // The sample's chat, kept only in this tab
  // On phones the chat window covers the whole screen, as chat widgets do
  const isPhone = useMediaQuery(darkTheme.breakpoints.down('sm'));

  // Effect to auto-scroll to the latest message
  useEffect(() => {
    if (messagesEndRef.current) {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 0);
    }
  }, [messages, sampleMessages, streamingReply, chatError, chatOpen, previewMode]);

  // Function to load messages from Firestore
  const loadMessages = useCallback((userId) => {
    const q = query(
      collection(db, "messages"),
      where("userId", "==", userId),
      orderBy("timestamp", "asc")
    );

    return onSnapshot(q, (querySnapshot) => {
      setMessages(querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })));
    });
  }, []);

  // Loads the user's saved bot setup, or the defaults if there's none yet
  const loadBot = useCallback(async (userId) => {
    try {
      const snapshot = await getDoc(doc(db, "bots", userId));
      const bot = snapshot.exists() ? cleanBot(snapshot.data()) : DEFAULT_BOT;
      setSavedBot(bot);
      setBotForm(bot);
    } catch (error) {
      console.error("Error loading the bot setup:", error);
      setBotNotice({ text: "Couldn't load your bot setup, so the defaults are shown.", error: true });
    }
  }, []);

  // Function to handle Google sign-in
  const signIn = async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      console.error("Error signing in:", error);
    }
  };

  // Function to handle sign-out
  const signOutUser = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  // fetch() with the signed-in user's token, which the API routes require
  const authedFetch = async (url, options = {}) => {
    const token = await auth.currentUser?.getIdToken();
    return fetch(url, {
      ...options,
      headers: { ...options.headers, Authorization: `Bearer ${token}` },
    });
  };

  // Loads the list of context the user has added
  const loadMyContexts = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const response = await fetch("/api/contexts", { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP error! Status: ${response.status}`);
      setMyContexts(data.contexts);
      setContextsError("");
    } catch (error) {
      console.error("Error loading context:", error);
      setContextsError(error.message);
    }
  }, []);

  // Effect to monitor authentication state changes
  useEffect(() => {
    let stopMessages = null; // stops listening to the previous user's chat
    const unsubscribe = auth.onAuthStateChanged((user) => {
      stopMessages?.();
      stopMessages = null;
      setUser(user);
      setChatOpen(false);
      setBotNotice(null);
      setPreviewMode("mine");
      setSampleMessages([]);
      if (user) {
        stopMessages = loadMessages(user.uid); // Load messages if user is signed in
        loadMyContexts(); // and the context they've added
        loadBot(user.uid); // and their bot setup
      } else {
        setMessages([]); // Clear messages if user is signed out
        setMyContexts([]);
        setSavedBot(DEFAULT_BOT);
        setBotForm(DEFAULT_BOT);
      }
    });
    return () => {
      unsubscribe();
      stopMessages?.();
    };
  }, [loadMessages, loadMyContexts, loadBot]);

  // Saves context through /api/addContext and follows its progress.
  // body is { text, isUrl } to add, { contextId, text } to edit a note,
  // or { contextId } to refresh a website. Throws if the server reports an error.
  const saveContext = async (body) => {
    setIsLoading(true);
    setAddingContextProgress(1);
    try {
      const response = await authedFetch("/api/addContext", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Something went wrong (error ${response.status}).`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let serverError = null;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep a partial line for the next chunk
        for (const line of lines.filter((l) => l.trim())) {
          const data = JSON.parse(line);
          if (data.error) serverError = data.error;
          else if (data.percentage !== undefined) setAddingContextProgress(Math.max(1, data.percentage));
        }
      }
      if (serverError) throw new Error(serverError);
    } finally {
      setIsLoading(false);
      setAddingContextProgress(0);
      loadMyContexts();
    }
  };

  // Function to handle adding context or URL
  const handleAddContext = async () => {
    try {
      if (!newContext.trim()) {
        throw new Error("Context or URL must be provided");
      }
      if (isUrl && !isValidHttpUrl(newContext.trim())) {
        throw new Error("Invalid URL provided");
      }
      await saveContext({ text: newContext, isUrl });
      setNewContext("");
      setIsUrl(false);
    } catch (error) {
      console.error("Error adding context:", error);
      alert(`Failed to add context: ${error.message}`);
    }
  };

  // Saves the edited text of a note
  const handleSaveEdit = async () => {
    const { id, text } = editing;
    if (!text.trim()) return alert("A note can't be empty. Delete it instead.");
    setEditing(null);
    try {
      await saveContext({ contextId: id, text });
    } catch (error) {
      console.error("Error saving note:", error);
      alert(`Failed to save the note: ${error.message}`);
    }
  };

  // Reads a website again, replacing its saved copy
  const handleRefresh = async (context) => {
    try {
      await saveContext({ contextId: context.id });
    } catch (error) {
      console.error("Error refreshing website:", error);
      alert(`Failed to refresh the website: ${error.message}`);
    }
  };

  // Saves the bot setup to Firestore and makes it the one the chat uses
  const handleSaveBot = async () => {
    setBotSaving(true);
    setBotNotice(null);
    try {
      const clean = cleanBot(botForm);
      await setDoc(doc(db, "bots", user.uid), { ...clean, updatedAt: serverTimestamp() });
      setSavedBot(clean);
      setBotForm(clean);
      setBotNotice({ text: "Saved. The chat uses this setup now." });
    } catch (error) {
      console.error("Error saving the bot setup:", error);
      setBotNotice({ text: "Couldn't save your bot setup. Please try again.", error: true });
    } finally {
      setBotSaving(false);
    }
  };

  // Deletes the user's whole chat history. The open chat updates by itself,
  // since it listens to the same messages. The sample's chat isn't saved, so
  // it just starts over.
  const handleClearChat = async () => {
    setConfirmClear(false);
    setChatError("");
    if (previewMode === "sample") {
      setSampleMessages([]);
      return;
    }
    try {
      const snapshot = await getDocs(query(collection(db, "messages"), where("userId", "==", user.uid)));
      // Firestore takes at most 500 writes per batch
      for (let i = 0; i < snapshot.docs.length; i += 450) {
        const batch = writeBatch(db);
        snapshot.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      setContextUsed([]);
      setExpandedSources([]);
      setChatError("");
    } catch (error) {
      console.error("Error clearing chat:", error);
      alert(`Failed to clear the chat: ${error.message}`);
    }
  };

  // Deletes a note or website and everything saved from it
  const handleDelete = async () => {
    const context = deleting;
    setDeleting(null);
    try {
      const response = await authedFetch(`/api/contexts?id=${encodeURIComponent(context.id)}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `HTTP error! Status: ${response.status}`);
      }
      setMyContexts((list) => list.filter((c) => c.id !== context.id));
    } catch (error) {
      console.error("Error deleting context:", error);
      alert(`Failed to delete: ${error.message}`);
      loadMyContexts();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault(); // Prevents newline if Shift+Enter is not pressed
      handleSendMessage();
    }
  };

  // Sends a message and streams the reply. The reply shows as it arrives and
  // is saved to the history once, when it's complete, instead of on every
  // chunk. If something fails, the reason shows under the chat; nothing empty
  // is saved, and a partial reply is kept. The sample's chat stays in this tab
  // and is never saved to the account.
  const handleSendMessage = async () => {
    const isSample = previewMode === "sample";
    const history = isSample ? sampleMessages : messages;
    const text = message.trim();
    if (!user || !text || isLoading) return;
    if (text.length > LIMITS.messageChars) {
      setChatError(`Messages can be up to ${LIMITS.messageChars} characters.`);
      return;
    }

    setIsLoading(true);
    setChatError("");
    let reply = "";

    try {
      const userMessage = {
        userId: user.uid,
        content: text,
        role: "user",
        timestamp: new Date(),
      };
      if (isSample) setSampleMessages((list) => [...list, userMessage]);
      else await addDoc(collection(db, "messages"), userMessage);
      setMessage("");
      setStreamingReply("");

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify({
          messages: [...history, userMessage].map(({ role, content }) => ({ role, content })),
          query: text,
          ...(isSample ? { sample: true } : { bot: savedBot }),
          language: language.code === SAME_AS_MESSAGE.code ? null : language.name, // null: reply in the language they wrote in
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Something went wrong (error ${response.status}).`);
      }

      // The server sends one JSON object per line. A line can arrive split
      // across chunks, so unfinished text waits for the next chunk.
      let serverError = null;
      const handleLine = (line) => {
        let data;
        try {
          data = JSON.parse(line);
        } catch {
          console.error("Unreadable line from the server:", line);
          return;
        }
        if (data.type === "context") {
          setContextUsed(data.documents);
          setExpandedSources([]);
        } else if (data.type === "content") {
          reply += data.content;
          setStreamingReply(reply);
        } else if (data.error) {
          serverError = data.error;
        }
      };

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();
        lines.filter((line) => line.trim()).forEach(handleLine);
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleLine(buffer);

      if (serverError) throw new Error(serverError);
      if (!reply) throw new Error("No reply came back. Please try again.");
    } catch (error) {
      console.error("Error sending message:", error);
      setChatError(error.message);
    } finally {
      if (reply && isSample) {
        setSampleMessages((list) => [...list, { role: "assistant", content: reply }]);
        setStreamingReply(null);
      } else if (reply) {
        // Hand the reply over to the saved history. Firestore shows the new
        // message right away, so the streaming copy can go at the same time.
        const saving = addDoc(collection(db, "messages"), {
          userId: user.uid,
          content: reply.slice(0, 20000), // the database rules' size limit
          role: "assistant",
          timestamp: new Date(),
        });
        setStreamingReply(null);
        try {
          await saving;
        } catch (error) {
          console.error("Error saving the reply:", error);
          setChatError("The reply couldn't be saved to your history.");
        }
      } else {
        setStreamingReply(null);
      }
      setIsLoading(false);
    }
  };

  const botChanged = JSON.stringify(cleanBot(botForm)) !== JSON.stringify(savedBot);
  const isSample = previewMode === "sample";
  const activeBot = isSample ? SAMPLE_BOT : savedBot; // the bot in the preview
  const activeMessages = isSample ? sampleMessages : messages;
  const setField = (field) => (e) => setBotForm((form) => ({ ...form, [field]: e.target.value }));
  const counter = (field, max) => `${(botForm[field] || '').length}/${max}`;

  // The chat as visitors see it: the greeting, the saved history, and the
  // reply that's streaming in
  const chatMessages = [
    { role: "assistant", content: activeBot.greeting },
    ...activeMessages,
    ...(streamingReply !== null ? [{ role: "assistant", content: streamingReply || "…" }] : []),
  ];

  return (
    <ThemeProvider theme={darkTheme}>
      <Box sx={{
        display: 'flex',
        minHeight: '100vh',
        bgcolor: 'background.default',
        p: { xs: 1, sm: 3 },
        background: 'linear-gradient(45deg, #121212 30%, #1a237e 90%)',
        boxShadow: 'inset 0 0 100px rgba(156, 39, 176, 0.3)'  // Purple ambient lighting
      }}>
        <Paper elevation={3} sx={{
          m: 'auto',
          width: '100%',
          maxWidth: '1300px',
          overflow: 'hidden',
          bgcolor: 'rgba(30, 30, 30, 0.8)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '15px',
        }}>
          <Grid container>
            <Grid size={12} sx={{ p: 2, borderBottom: 1, borderColor: 'rgba(255, 255, 255, 0.1)' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <Typography variant="h5" component="h1" sx={{ color: '#b388ff' }}>ConvoCraft</Typography>
                  <Tooltip title="How to use">
                    <IconButton onClick={() => setInfoOpen(true)} color="secondary">
                      <Info />
                    </IconButton>
                  </Tooltip>
                </Box>
                {user && (
                  <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <Chip label={"Hello, " + user.displayName} sx={{ mr: 2, bgcolor: 'rgba(156, 39, 176, 0.2)' }} />
                    <Button
                      variant="outlined"
                      onClick={signOutUser}
                      startIcon={<Logout />}
                      sx={{ borderColor: '#b388ff', color: '#b388ff' }}
                    >
                      Sign Out
                    </Button>
                  </Box>
                )}
              </Box>
            </Grid>
            {!user ? (
              <Grid size={12} sx={{
                p: 3,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '80vh',
                background: 'linear-gradient(135deg, rgba(156, 39, 176, 0.1) 0%, rgba(124, 77, 255, 0.1) 100%)',
              }}>
                <Typography variant="h6" gutterBottom sx={{ color: '#b388ff' }}>Welcome to ConvoCraft</Typography>
                <Typography variant="body1" gutterBottom sx={{ textAlign: 'center', maxWidth: '600px', mb: 3, color: '#e1bee7' }}>
                  Build a support chatbot for a website. Tell it who it is, teach it with your notes and web pages,
                  and try it in a live preview, the way your visitors would.
                </Typography>
                <Button
                  variant="contained"
                  onClick={signIn}
                  startIcon={<Login />}
                  size="large"
                  sx={purpleButtonSx}
                >
                  Sign In with Google
                </Button>
              </Grid>
            ) : (
              <>
                {/* Setup panel */}
                <Grid size={{ xs: 12, md: 5 }} sx={{
                  p: 3,
                  display: 'flex',
                  flexDirection: 'column',
                  height: { md: 'calc(100vh - 140px)' },
                  minHeight: { md: 560 },
                  bgcolor: 'rgba(30, 30, 30, 0.6)',
                  borderRight: { md: '1px solid rgba(255, 255, 255, 0.1)' },
                }}>
                  <Tabs
                    value={setupTab}
                    onChange={(e, value) => setSetupTab(value)}
                    variant="fullWidth"
                    textColor="inherit"
                    sx={{
                      mb: 2,
                      minHeight: 40,
                      flexShrink: 0,
                      borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                      '& .MuiTab-root': { minHeight: 40, textTransform: 'none', color: '#b3b3b3' },
                      '& .Mui-selected': { color: '#b388ff' },
                      '& .MuiTabs-indicator': { bgcolor: '#7c4dff' },
                    }}
                  >
                    <Tab value="bot" label="Your bot" />
                    <Tab value="knowledge" label={`Knowledge${myContexts.length ? ` (${myContexts.length})` : ''}`} />
                    <Tab value="sources" label="Last answer" />
                  </Tabs>
                  <Box sx={{ flexGrow: 1, overflowY: 'auto', pr: 0.5 }}>
                    {setupTab === "bot" && (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        <TextField
                          label="Bot name"
                          value={botForm.name}
                          onChange={setField('name')}
                          slotProps={{ htmlInput: { maxLength: LIMITS.botNameChars } }}
                          size="small"
                          sx={fieldSx}
                        />
                        <TextField
                          label="Greeting"
                          value={botForm.greeting}
                          onChange={setField('greeting')}
                          helperText={`The first message visitors see · ${counter('greeting', LIMITS.botGreetingChars)}`}
                          slotProps={{ htmlInput: { maxLength: LIMITS.botGreetingChars } }}
                          size="small"
                          sx={fieldSx}
                        />
                        <TextField
                          label="Who is your bot?"
                          value={botForm.identity}
                          onChange={setField('identity')}
                          placeholder="You are the customer support assistant for Acme Bikes. Be friendly and keep answers short."
                          helperText={`Its role, its tone, and anything it should always do · ${counter('identity', LIMITS.botIdentityChars)}`}
                          slotProps={{ htmlInput: { maxLength: LIMITS.botIdentityChars }, inputLabel: { shrink: true } }}
                          multiline
                          minRows={3}
                          maxRows={8}
                          sx={fieldSx}
                        />
                        <TextField
                          label="When it doesn't know the answer"
                          value={botForm.fallback}
                          onChange={setField('fallback')}
                          placeholder="Say you're not sure, and suggest emailing support@acmebikes.com."
                          helperText={`What to do when its knowledge doesn't cover a question · ${counter('fallback', LIMITS.botFallbackChars)}`}
                          slotProps={{ htmlInput: { maxLength: LIMITS.botFallbackChars }, inputLabel: { shrink: true } }}
                          multiline
                          minRows={2}
                          maxRows={6}
                          sx={fieldSx}
                        />
                        <FormControlLabel
                          control={
                            <Switch
                              checked={botForm.onlyNotes}
                              onChange={(e) => setBotForm((form) => ({ ...form, onlyNotes: e.target.checked }))}
                              color="secondary"
                            />
                          }
                          label={
                            <Box>
                              <Typography variant="body2">Answer only from its knowledge</Typography>
                              <Typography variant="caption" sx={{ color: '#b3b3b3' }}>
                                Off: it may also answer general questions from what it already knows.
                              </Typography>
                            </Box>
                          }
                          sx={{ mx: 0, alignItems: 'flex-start', '& .MuiSwitch-root': { mt: -0.5 } }}
                        />
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                          <Button
                            variant="contained"
                            onClick={handleSaveBot}
                            disabled={!botChanged || botSaving}
                            sx={purpleButtonSx}
                          >
                            {botSaving ? 'Saving…' : 'Save'}
                          </Button>
                          {botChanged && (
                            <Button onClick={() => setBotForm(savedBot)} disabled={botSaving} sx={{ color: '#b3b3b3', textTransform: 'none' }}>
                              Undo changes
                            </Button>
                          )}
                        </Box>
                        {(botNotice || addingContextProgress > 0) && (
                          <Box>
                            {addingContextProgress > 0 && (
                              <LinearProgress variant="determinate" value={addingContextProgress} sx={{ mb: 1, height: 6, borderRadius: 3, bgcolor: 'rgba(124, 77, 255, 0.2)', '& .MuiLinearProgress-bar': { bgcolor: '#7c4dff' } }} />
                            )}
                            {botNotice && (
                              <Typography role={botNotice.error ? "alert" : "status"} variant="body2" sx={{ color: botNotice.error ? '#ff8a80' : '#b9f6ca' }}>
                                {botNotice.text}
                              </Typography>
                            )}
                          </Box>
                        )}
                        <Autocomplete
                          size="small"
                          options={LANGUAGE_OPTIONS}
                          disableClearable
                          isOptionEqualToValue={(option, value) => option.code === value.code}
                          getOptionLabel={(option) => option.name}
                          value={language}
                          onChange={(_, newValue) => setLanguage(newValue || SAME_AS_MESSAGE)}
                          renderInput={(params) => (
                            <TextField {...params} label="Reply language" helperText="For trying it out in this preview" sx={fieldSx} />
                          )}
                          sx={{ mt: 1 }}
                        />
                      </Box>
                    )}

                    {setupTab === "knowledge" && (
                      <>
                        <Typography variant="body2" sx={{ color: '#b3b3b3', mb: 2 }}>
                          What your bot knows: notes and web pages it answers from, such as your FAQ, prices or policies.
                        </Typography>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={isUrl}
                              onChange={(e) => {
                                setIsUrl(e.target.checked);
                                setNewContext('');
                              }}
                              sx={{ color: '#b388ff', '&.Mui-checked': { color: '#7c4dff' } }}
                            />
                          }
                          label="Add a web page"
                          sx={{ mb: 1, '& .MuiFormControlLabel-label': { fontSize: '0.9rem' } }}
                        />
                        <TextField
                          label={isUrl ? "Web page address" : "Note"}
                          placeholder={isUrl ? "https://…" : "Paste your FAQ, opening hours, prices…"}
                          value={newContext}
                          onChange={(e) => setNewContext(e.target.value)}
                          multiline={!isUrl}
                          rows={isUrl ? 1 : 4}
                          fullWidth
                          slotProps={{ inputLabel: { shrink: true } }}
                          sx={{ mb: 2, ...fieldSx }}
                        />
                        <Button
                          variant="contained"
                          onClick={handleAddContext}
                          disabled={isLoading}
                          startIcon={<Add />}
                          fullWidth
                          sx={{ mb: 2, ...purpleButtonSx }}
                        >
                          {isLoading ? 'Adding...' : 'Add to knowledge'}
                        </Button>
                        {addingContextProgress > 0 && (
                          <LinearProgress
                            variant="determinate"
                            value={addingContextProgress}
                            sx={{
                              mb: 2,
                              height: 8,
                              borderRadius: 4,
                              bgcolor: 'rgba(124, 77, 255, 0.2)',
                              '& .MuiLinearProgress-bar': { bgcolor: '#7c4dff' },
                            }}
                          />
                        )}
                        {contextsError && (
                          <Typography variant="body2" sx={{ color: '#ff8a80', mb: 2 }}>
                            Couldn&apos;t load your knowledge: {contextsError}
                          </Typography>
                        )}
                        {!contextsError && myContexts.length === 0 && (
                          <Typography variant="body2" sx={{ color: '#b3b3b3' }}>
                            Nothing added yet. Notes and web pages you add will show up here.
                          </Typography>
                        )}
                        {myContexts.map((context) => (
                          <Paper key={context.id} elevation={1} sx={{
                            p: 1.5,
                            pl: 2,
                            mb: 1.5,
                            bgcolor: 'rgba(124, 77, 255, 0.1)',
                            borderRadius: '10px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                          }}>
                            {context.kind === 'url'
                              ? <Language fontSize="small" sx={{ color: '#b388ff' }} />
                              : <Notes fontSize="small" sx={{ color: '#b388ff' }} />}
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                              <Typography variant="body2" noWrap title={context.kind === 'url' ? context.source : context.content}>
                                {context.kind === 'url' ? describeSource({ source: context.source }) : context.title}
                              </Typography>
                              <Typography variant="caption" sx={{ color: '#b3b3b3' }}>
                                {context.kind === 'url' ? 'Web page' : 'Note'} · {context.pieces} piece{context.pieces === 1 ? '' : 's'} · {new Date(context.updated_at).toLocaleDateString()}
                              </Typography>
                            </Box>
                            {context.kind === 'url' ? (
                              <Tooltip title="Read the web page again">
                                <span>
                                  <IconButton size="small" disabled={isLoading} onClick={() => handleRefresh(context)} aria-label="Refresh web page">
                                    <Refresh fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            ) : (
                              <Tooltip title="Edit note">
                                <span>
                                  <IconButton size="small" disabled={isLoading} onClick={() => setEditing({ id: context.id, text: context.content || '' })} aria-label="Edit note">
                                    <Edit fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            )}
                            <Tooltip title="Delete">
                              <span>
                                <IconButton size="small" disabled={isLoading} onClick={() => setDeleting(context)} aria-label="Delete">
                                  <DeleteOutlined fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Paper>
                        ))}
                      </>
                    )}

                    {setupTab === "sources" && (
                      <>
                        <Typography variant="body2" sx={{ color: '#b3b3b3', mb: 2 }}>
                          What your bot found in its knowledge for the last question. Visitors don&apos;t see this.
                        </Typography>
                        <Typography variant="subtitle1" gutterBottom sx={{ color: '#b388ff' }}>
                          {contextUsed.length === 0
                            ? 'No matching knowledge'
                            : `${contextUsed.length} match${contextUsed.length === 1 ? '' : 'es'}`}
                        </Typography>
                        {contextUsed.map((context, index) => {
                          // Pieces are saved as "Title > Section => text"
                          const { section, text } = splitPieceLabel(context.content);
                          const isOpen = expandedSources.includes(index);
                          return (
                            <Paper key={index} elevation={1} sx={{
                              p: 2,
                              mb: 2,
                              bgcolor: 'rgba(124, 77, 255, 0.1)',
                              borderRadius: '10px',
                            }}>
                              <Typography variant="subtitle2" sx={{ color: '#e1bee7' }}>{describeSource(context.metadata, user?.uid)}{typeof context.similarity === 'number' ? ` · ${Math.round(context.similarity * 100)}% match` : ''}</Typography>
                              {section && (
                                <Typography variant="caption" component="div" noWrap title={section} sx={{ color: '#b3b3b3' }}>{section}</Typography>
                              )}
                              <Typography variant="body2" sx={{
                                mt: 1,
                                whiteSpace: 'pre-line',
                                ...(isOpen ? {} : {
                                  display: '-webkit-box',
                                  WebkitLineClamp: 3,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                }),
                              }}>
                                {text}
                              </Typography>
                              {text.length > 160 && (
                                <Button
                                  size="small"
                                  onClick={() => setExpandedSources((open) => isOpen ? open.filter((i) => i !== index) : [...open, index])}
                                  sx={{ mt: 0.5, p: 0, minWidth: 0, textTransform: 'none', color: '#b388ff' }}
                                >
                                  {isOpen ? 'Show less' : 'Show more'}
                                </Button>
                              )}
                            </Paper>
                          );
                        })}
                      </>
                    )}
                  </Box>
                </Grid>

                {/* Preview: a mock website with the chat bubble in the corner */}
                <Grid size={{ xs: 12, md: 7 }} sx={{
                  p: { xs: 2, sm: 3 },
                  display: 'flex',
                  flexDirection: 'column',
                  height: { xs: 620, md: 'calc(100vh - 140px)' },
                  minHeight: { md: 560 },
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 1.5 }}>
                    <ToggleButtonGroup
                      size="small"
                      exclusive
                      value={previewMode}
                      onChange={(_, mode) => {
                        if (!mode) return;
                        setPreviewMode(mode);
                        setChatError("");
                        setContextUsed([]);
                        setExpandedSources([]);
                      }}
                      disabled={isLoading}
                      aria-label="Which bot the preview shows"
                      sx={{
                        '& .MuiToggleButton-root': { textTransform: 'none', px: 1.5, color: '#b3b3b3', borderColor: 'rgba(179, 136, 255, 0.4)' },
                        '& .Mui-selected': { color: 'white !important', bgcolor: 'rgba(124, 77, 255, 0.45) !important' },
                      }}
                    >
                      <ToggleButton value="mine">Your bot</ToggleButton>
                      <ToggleButton value="sample">Sample: coffee shop</ToggleButton>
                    </ToggleButtonGroup>
                    <Typography variant="body2" sx={{ color: '#b3b3b3' }}>
                      {isSample
                        ? "A ready-made example. Its chat isn't saved."
                        : "Your bot on a website, as visitors see it."}
                      {' '}Click the bubble to chat.
                    </Typography>
                  </Box>
                  <Box sx={{
                    position: 'relative',
                    flexGrow: 1,
                    borderRadius: 2,
                    overflow: 'hidden',
                    bgcolor: '#f7f4ef',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    display: 'flex',
                    flexDirection: 'column',
                  }}>
                    {/* Browser bar */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1, bgcolor: '#e6e1d9' }}>
                      {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
                        <Box key={c} sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c }} />
                      ))}
                      <Box sx={{ ml: 1, px: 1.5, py: 0.25, borderRadius: 5, bgcolor: '#f7f4ef', color: '#6b645a', fontSize: 12, flexGrow: 1, maxWidth: 320 }}>
                        {isSample ? 'harborbean.example' : 'yourwebsite.com'}
                      </Box>
                    </Box>
                    {/* Page content */}
                    <Box aria-hidden="true" sx={{ p: { xs: 2, sm: 4 }, color: '#3e3a35', overflow: 'hidden', flexGrow: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 5 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: 18 }}>
                          {isSample ? 'Harbor Bean Coffee' : 'Your Business'}
                        </Typography>
                        <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: 2 }}>
                          <Skeleton width={48} /><Skeleton width={48} /><Skeleton width={48} />
                        </Box>
                      </Box>
                      <Typography sx={{ fontWeight: 700, fontSize: { xs: 24, sm: 32 }, lineHeight: 1.2, mb: 2, maxWidth: 420 }}>
                        {isSample ? 'Fresh coffee on the waterfront' : 'Welcome to our website'}
                      </Typography>
                      <Skeleton width="70%" sx={{ mb: 1 }} />
                      <Skeleton width="60%" sx={{ mb: 1 }} />
                      <Skeleton width="45%" sx={{ mb: 3 }} />
                      <Box sx={{ width: 120, height: 36, borderRadius: 1, bgcolor: '#3e3a35', mb: 5 }} />
                      <Box sx={{ display: 'flex', gap: 2 }}>
                        {[0, 1, 2].map((i) => (
                          <Box key={i} sx={{ flex: 1, height: 110, borderRadius: 2, bgcolor: '#ebe6de' }} />
                        ))}
                      </Box>
                    </Box>

                    {/* Chat window */}
                    {chatOpen && (
                      // On phones it renders at the page level: the blurred panel
                      // around the preview would otherwise hold the full-screen window
                      <Portal disablePortal={!isPhone}>
                      <Paper
                        elevation={8}
                        role="dialog"
                        aria-label={`Chat with ${activeBot.name}`}
                        sx={{
                          position: { xs: 'fixed', sm: 'absolute' },
                          inset: { xs: 0, sm: 'auto' },
                          right: { sm: 20 },
                          bottom: { sm: 92 },
                          width: { xs: '100%', sm: 370 },
                          height: { xs: '100%', sm: 'min(540px, calc(100% - 112px))' },
                          display: 'flex',
                          flexDirection: 'column',
                          borderRadius: { xs: 0, sm: 3 },
                          overflow: 'hidden',
                          bgcolor: '#1e1e1e',
                          zIndex: 1300,
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1, bgcolor: '#7c4dff' }}>
                          <SmartToy />
                          <Typography sx={{ fontWeight: 600, flexGrow: 1 }} noWrap>{activeBot.name}</Typography>
                          <Tooltip title="Clear chat">
                            <span>
                              <IconButton size="small" onClick={() => (isSample ? handleClearChat() : setConfirmClear(true))} disabled={isLoading || activeMessages.length === 0} aria-label="Clear chat" sx={{ color: 'white' }}>
                                <DeleteSweep fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <IconButton size="small" onClick={() => setChatOpen(false)} aria-label="Close chat" sx={{ color: 'white' }}>
                            <Close fontSize="small" />
                          </IconButton>
                        </Box>
                        <Box sx={{ flexGrow: 1, overflowY: 'auto', p: 1.5 }}>
                          {chatMessages.map((msg, index) => (
                            <Box
                              key={msg.id || `m${index}`}
                              sx={{ display: 'flex', justifyContent: msg.role === 'assistant' ? 'flex-start' : 'flex-end', mb: 1 }}
                            >
                              <Paper
                                elevation={1}
                                sx={{
                                  px: 1.25,
                                  py: 0.75,
                                  maxWidth: '85%',
                                  fontSize: 14,
                                  overflowWrap: 'anywhere',
                                  bgcolor: msg.role === 'assistant' ? 'rgba(156, 39, 176, 0.2)' : 'rgba(124, 77, 255, 0.35)',
                                  borderRadius: '12px',
                                }}
                              >
                                <ReactMarkdown components={MARKDOWN_COMPONENTS}>{msg.content}</ReactMarkdown>
                              </Paper>
                            </Box>
                          ))}
                          <div ref={messagesEndRef} />
                        </Box>
                        {chatError && (
                          <Typography role="alert" variant="body2" sx={{ color: '#ff8a80', px: 1.5, pb: 1 }}>
                            {chatError}
                          </Typography>
                        )}
                        <Box sx={{ display: 'flex', gap: 1, p: 1.5, pt: 0 }}>
                          <TextField
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Type your message..."
                            slotProps={{ htmlInput: { maxLength: LIMITS.messageChars, 'aria-label': 'Message' } }}
                            fullWidth
                            size="small"
                            disabled={isLoading}
                            onKeyDown={handleKeyDown}
                            autoFocus
                            sx={fieldSx}
                          />
                          <IconButton
                            onClick={handleSendMessage}
                            disabled={isLoading}
                            aria-label="Send"
                            sx={{ ...purpleButtonSx, color: 'white', borderRadius: 2, width: 40, height: 40 }}
                          >
                            {isLoading ? <CircularProgress size={20} color="inherit" /> : <Send fontSize="small" />}
                          </IconButton>
                        </Box>
                      </Paper>
                      </Portal>
                    )}

                    {/* Chat bubble */}
                    <Fab
                      onClick={() => setChatOpen((open) => !open)}
                      aria-label={chatOpen ? "Close chat" : `Chat with ${activeBot.name}`}
                      sx={{ position: 'absolute', right: 20, bottom: 20, color: 'white', ...purpleButtonSx }}
                    >
                      {chatOpen ? <Close /> : <ChatBubble />}
                    </Fab>
                  </Box>
                </Grid>
              </>
            )}
          </Grid>
        </Paper>

        {/* Edit a note */}
        <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} fullWidth maxWidth="sm">
          <DialogTitle sx={{ color: '#b388ff' }}>Edit note</DialogTitle>
          <DialogContent>
            <TextField
              value={editing?.text ?? ''}
              onChange={(e) => setEditing((current) => ({ ...current, text: e.target.value }))}
              multiline
              minRows={6}
              maxRows={16}
              fullWidth
              autoFocus
              sx={{ mt: 1 }}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditing(null)} sx={{ color: '#b3b3b3' }}>Cancel</Button>
            <Button onClick={handleSaveEdit} variant="contained" sx={purpleButtonSx}>Save</Button>
          </DialogActions>
        </Dialog>

        {/* Confirm clearing the chat */}
        <Dialog open={confirmClear} onClose={() => setConfirmClear(false)}>
          <DialogTitle>Clear this chat?</DialogTitle>
          <DialogContent>
            <DialogContentText>
              All messages in this conversation will be deleted. Your bot setup and its knowledge
              stay. This can&apos;t be undone.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setConfirmClear(false)} sx={{ color: '#b3b3b3' }}>Cancel</Button>
            <Button onClick={handleClearChat} color="error" variant="contained">Clear chat</Button>
          </DialogActions>
        </Dialog>

        {/* Confirm a delete */}
        <Dialog open={Boolean(deleting)} onClose={() => setDeleting(null)}>
          <DialogTitle>Delete this {deleting?.kind === 'url' ? 'web page' : 'note'}?</DialogTitle>
          <DialogContent>
            <DialogContentText>
              &quot;{deleting?.kind === 'url' ? deleting?.source : deleting?.title}&quot; will be removed, and the chatbot
              won&apos;t use it anymore. This can&apos;t be undone.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeleting(null)} sx={{ color: '#b3b3b3' }}>Cancel</Button>
            <Button onClick={handleDelete} color="error" variant="contained">Delete</Button>
          </DialogActions>
        </Dialog>

        <Modal
          open={infoOpen}
          onClose={() => setInfoOpen(false)}
          aria-labelledby="info-modal-title"
          aria-describedby="info-modal-description"
        >
          <Box sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 'min(440px, calc(100% - 32px))',
            bgcolor: 'rgba(30, 30, 30, 0.95)',
            boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.37)',
            p: 4,
            borderRadius: 2,
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}>
            <Typography id="info-modal-title" variant="h6" component="h2" gutterBottom sx={{ color: '#b388ff' }}>
              How to use ConvoCraft
            </Typography>
            <Typography id="info-modal-description" component="div" sx={{ mt: 2, color: '#e1bee7' }}>
              1. Under &quot;Your bot&quot;, give it a name, a greeting, and tell it who it is. To see an example first, switch the preview to &quot;Sample: coffee shop&quot;.<br />
              2. Say what it should do when it doesn&apos;t know an answer, such as pointing visitors to your email.<br />
              3. Under &quot;Knowledge&quot;, add notes or web pages it should answer from. Edit or delete them any time.<br />
              4. Click the chat bubble in the preview and talk to it like a visitor would.<br />
              5. &quot;Last answer&quot; shows what it found in its knowledge for your last question.<br /><br />
              Each account can send {LIMITS.messagesPerDay} messages and add or edit {LIMITS.additionsPerDay} notes or web pages a day.
            </Typography>
            <Button onClick={() => setInfoOpen(false)} sx={{ mt: 2, color: '#b388ff' }}>Close</Button>
          </Box>
        </Modal>
      </Box>
    </ThemeProvider>
  );
}

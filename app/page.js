"use client"; // Indicates this is a client-side component

// Import necessary modules and components
import { isValidHttpUrl, describeSource, splitPieceLabel } from './utils'; // URL check and source labels
import { LIMITS } from './limits'; // Daily and size limits
import {
  Box, Button, TextField, Checkbox, CircularProgress,
  Typography, Paper, Grid, FormControlLabel, LinearProgress,
  Autocomplete,
  Modal,
  Tooltip,
  IconButton,
  Chip,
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
  orderBy, onSnapshot, getDocs, writeBatch
} from "firebase/firestore"; // Firebase Firestore functions
import { Send, Add, Logout, Login, Info, Edit, DeleteOutlined, Refresh, Language, Notes, DeleteSweep } from '@mui/icons-material'; // MUI icons
import languages from '@cospired/i18n-iso-languages' // Used to get languages
import englishLanguageNames from '@cospired/i18n-iso-languages/langs/en.json';
import ReactMarkdown from 'react-markdown'; // For formatting response from openai

// Reply language choices: "Same as my message" first, then every language by name
languages.registerLocale(englishLanguageNames);
const SAME_AS_MESSAGE = { code: "auto", name: "Same as my message" };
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

export default function Home() {
  // State variables
  const [user, setUser] = useState(null); // Stores the authenticated user
  const [messages, setMessages] = useState([{ role: "assistant", content: "Ask me anything!" }]); // Stores chat messages
  const [message, setMessage] = useState(""); // Stores current message being typed
  const [isLoading, setIsLoading] = useState(false); // Loading state for API calls
  const [newContext, setNewContext] = useState(""); // Stores new context input
  const [contextUsed, setContextUsed] = useState([]); // Stores the context used in responses
  const [expandedSources, setExpandedSources] = useState([]); // Matched sources shown in full
  const [isUrl, setIsUrl] = useState(false); // Determines if input is a URL
  const [addingContextProgress, setAddingContextProgress] = useState(0); // Progress of adding context
  const messagesEndRef = useRef(null); // Reference to the end of the messages list for auto-scroll
  const [useOnlyMyContext, setUseOnlyMyContext] = useState(false); // Toggle only using context added by user
  const [language, setLanguage] = useState(SAME_AS_MESSAGE); // Language the chatbot will reply with
  const [infoOpen, setInfoOpen] = useState(false); // Toggle info
  const [panelTab, setPanelTab] = useState("sources"); // Right panel: "sources" (matched) or "mine" (my context)
  const [myContexts, setMyContexts] = useState([]); // Notes and websites the user has added
  const [contextsError, setContextsError] = useState(""); // Why the list couldn't load, if it couldn't
  const [editing, setEditing] = useState(null); // { id, text } of the note being edited
  const [deleting, setDeleting] = useState(null); // The context waiting for delete confirmation
  const [confirmClear, setConfirmClear] = useState(false); // Clear chat dialog open
  const [streamingReply, setStreamingReply] = useState(null); // The reply as it streams in, before it's saved
  const [chatError, setChatError] = useState(""); // Why the last message got no (full) reply

  // Effect to auto-scroll to the latest message
  useEffect(() => {
    if (messagesEndRef.current) {
      setTimeout(() => {
        messagesEndRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 0);
    }
  }, [messages, streamingReply, chatError]);

  // Function to load messages from Firestore
  const loadMessages = useCallback((userId) => {
    const q = query(
      collection(db, "messages"),
      where("userId", "==", userId),
      orderBy("timestamp", "asc")
    );

    return onSnapshot(q, (querySnapshot) => {
      const loadedMessages = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setMessages([{ role: "assistant", content: "Ask me anything!" }, ...loadedMessages]);
    });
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
      if (user) {
        stopMessages = loadMessages(user.uid); // Load messages if user is signed in
        loadMyContexts(); // and the context they've added
      } else {
        setMessages([]); // Clear messages if user is signed out
        setMyContexts([]);
      }
    });
    return () => {
      unsubscribe();
      stopMessages?.();
    };
  }, [loadMessages, loadMyContexts]);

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
      setPanelTab("mine");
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

  // Deletes the user's whole chat history. The open chat updates by itself,
  // since it listens to the same messages.
  const handleClearChat = async () => {
    setConfirmClear(false);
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
  // is saved, and a partial reply is kept.
  const handleSendMessage = async () => {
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
      await addDoc(collection(db, "messages"), userMessage);
      setMessage("");
      setStreamingReply("");

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify({
          messages: [...messages, userMessage].map(({ role, content }) => ({ role, content })),
          query: text,
          useOnlyMyContext: useOnlyMyContext,
          language: language.code === SAME_AS_MESSAGE.code ? null : language.name, // null: reply in the language I wrote in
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
          setPanelTab("sources");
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
      if (reply) {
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

  return (
    <ThemeProvider theme={darkTheme}>
      <Box sx={{
        display: 'flex',
        height: '100vh',
        bgcolor: 'background.default',
        p: 3,
        background: 'linear-gradient(45deg, #121212 30%, #1a237e 90%)',
        boxShadow: 'inset 0 0 100px rgba(156, 39, 176, 0.3)'  // Purple ambient lighting
      }}>
        <Paper elevation={3} sx={{
          m: 'auto',
          width: '100%',
          maxWidth: '1200px',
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
                  Sign in to start training your chatbot, manage context, and engage in conversations.
                </Typography>
                <Button
                  variant="contained"
                  onClick={signIn}
                  startIcon={<Login />}
                  size="large"
                  sx={{
                    bgcolor: '#7c4dff',
                    '&:hover': {
                      bgcolor: '#651fff',
                    }
                  }}
                >
                  Sign In with Google
                </Button>
              </Grid>
            ) : (
              <>
                <Grid size={{ xs: 12, md: 7 }} sx={{ p: 3, display: 'flex', flexDirection: 'column', height: 'calc(80vh - 64px)' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                    <Autocomplete
                      size="small"
                      options={LANGUAGE_OPTIONS}
                      disableClearable
                      isOptionEqualToValue={(option, value) => option.code === value.code}
                      getOptionLabel={(option) => option.name}
                      value={language}
                      onChange={(_, newValue) => setLanguage(newValue || SAME_AS_MESSAGE)}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Reply language"
                          variant="outlined"
                          sx={{
                            width: 240,
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: 'rgba(179, 136, 255, 0.5)',
                              },
                              '&:hover fieldset': {
                                borderColor: '#b388ff',
                              },
                            },
                          }}
                        />
                      )}
                    />
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={useOnlyMyContext}
                          onChange={(e) => setUseOnlyMyContext(e.target.checked)}
                          sx={{
                            color: '#b388ff',
                            '&.Mui-checked': {
                              color: '#7c4dff',
                            },
                          }}
                        />
                      }
                      label="Only use my context"
                      sx={{ ml: 'auto', mr: 0, '& .MuiFormControlLabel-label': { fontSize: '0.9rem' } }}
                    />
                    <Tooltip title="Delete this conversation">
                      <span>
                        <Button
                          size="small"
                          startIcon={<DeleteSweep />}
                          onClick={() => setConfirmClear(true)}
                          disabled={isLoading || messages.length <= 1}
                          sx={{ color: '#b388ff', textTransform: 'none', fontSize: '0.9rem' }}
                        >
                          Clear chat
                        </Button>
                      </span>
                    </Tooltip>
                  </Box>
                  <Box sx={{ flexGrow: 1, overflowY: 'auto', mb: 2, bgcolor: 'rgba(30, 30, 30, 0.6)', p: 2, borderRadius: 2 }}>
                    {[...messages, ...(streamingReply !== null ? [{ role: "assistant", content: streamingReply || "…" }] : [])].map((msg, index) => (
                      <Box
                        key={index}
                        sx={{
                          display: 'flex',
                          justifyContent: msg.role === 'assistant' ? 'flex-start' : 'flex-end',
                          mb: 1
                        }}
                      >
                        <Paper
                          elevation={1}
                          sx={{
                            p: 1,
                            maxWidth: '80%',
                            bgcolor: msg.role === 'assistant' ? 'rgba(156, 39, 176, 0.2)' : 'rgba(124, 77, 255, 0.2)',
                            borderRadius: '10px',
                          }}
                        >
                          <ReactMarkdown components={{
                            ol: ({ children }) => (
                              <ol style={{ paddingLeft: '2rem', paddingTop: '1rem', paddingBottom: '.5rem'}}>
                                {children}
                              </ol>
                            ),
                            ul: ({ children }) => (
                              <ul style={{ paddingLeft: '2rem', paddingTop: '1rem', paddingBottom: '.5rem'}}>
                                {children}
                              </ul>
                            ),
                            li: ({ children }) => (
                              <li style={{ marginBottom: '0.5rem' }}>
                                {children}
                              </li>
                            ),
                            blockquote: ({ children }) => (
                              <blockquote style={{ borderLeft: '4px solid #ddd', paddingLeft: '2rem', paddingTop: '1rem', paddingBottom: '1rem', color: '#aaa' }}>
                                {children}
                              </blockquote>
                            ),
                            code: ({ inline, children }) => (
                              inline ? (
                                <code style={{ backgroundColor: '#f5f5f5', padding: '2px 4px', borderRadius: '4px' }}>
                                  {children}
                                </code>
                              ) : (
                                <pre style={{ backgroundColor: '#333', padding: '1rem', borderRadius: '4px', color: '#f5f5f5' }}>
                                  <code>
                                    {children}
                                  </code>
                                </pre>
                              )
                            ),
                            a: ({ href, children }) => (
                              <a href={href} style={{ color: '#61dafb', textDecoration: 'none' }}>
                                {children}
                              </a>
                            ),
                            img: ({ alt, src }) => (
                              // eslint-disable-next-line @next/next/no-img-element -- images in replies come from any site, with unknown sizes
                              <img alt={alt} src={src} style={{ maxWidth: '100%', borderRadius: '4px' }} />
                            ),
                            table: ({ children }) => (
                              <div style={{ overflowX: 'auto', width: '100%' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                  {children}
                                </table>
                              </div>
                            ),
                            th: ({ children }) => (
                              <th style={{ border: '1px solid #ddd', padding: '0.5rem', textAlign: 'left', backgroundColor: '#f5f5f5' }}>
                                {children}
                              </th>
                            ),
                            td: ({ children }) => (
                              <td style={{ border: '1px solid #ddd', padding: '0.5rem', wordWrap: 'break-word' }}>
                                {children}
                              </td>
                            ),
                          }}>{msg.content}</ReactMarkdown>
                        </Paper>
                      </Box>
                    ))}
                    <div ref={messagesEndRef} />
                  </Box>
                  {chatError && (
                    <Typography role="alert" variant="body2" sx={{ color: '#ff8a80', mt: -1, mb: 1 }}>
                      {chatError}
                    </Typography>
                  )}
                  <Box sx={{ display: 'flex' }}>
                    <TextField
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Type your message..."
                      slotProps={{ htmlInput: { maxLength: LIMITS.messageChars } }}
                      fullWidth
                      variant="outlined"
                      disabled={isLoading}
                      onKeyDown={handleKeyDown}
                      sx={{
                        mr: 1,
                        '& .MuiOutlinedInput-root': {
                          '& fieldset': {
                            borderColor: 'rgba(179, 136, 255, 0.5)',
                          },
                          '&:hover fieldset': {
                            borderColor: '#b388ff',
                          },
                        },
                      }}
                    />
                    <Button
                      variant="contained"
                      onClick={handleSendMessage}
                      disabled={isLoading}
                      sx={{
                        minWidth: 0,
                        width: 56,
                        height: 56,
                        bgcolor: '#7c4dff',
                        '&:hover': {
                          bgcolor: '#651fff',
                        }
                      }}
                    >
                      {isLoading ? <CircularProgress size={24} /> : <Send />}
                    </Button>
                  </Box>
                </Grid>
                <Grid size={{ xs: 12, md: 5 }} sx={{
                  bgcolor: 'rgba(30, 30, 30, 0.6)',
                  p: 3,
                  display: 'flex',
                  flexDirection: 'column',
                  height: 'calc(80vh - 64px)',
                  borderLeft: '1px solid rgba(255, 255, 255, 0.1)',
                }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={isUrl}
                        onChange={(e) => {
                          setIsUrl(e.target.checked);
                          setNewContext('');
                        }}
                        sx={{
                          color: '#b388ff',
                          '&.Mui-checked': {
                            color: '#7c4dff',
                          },
                        }}
                      />
                    }
                    label="Add Website"
                    sx={{ mb: 2, '& .MuiFormControlLabel-label': { fontSize: '0.9rem' } }}
                  />
                  <TextField
                    label={isUrl ? "Enter URL" : "Enter Context"}
                    value={newContext}
                    onChange={(e) => setNewContext(e.target.value)}
                    multiline={!isUrl}
                    rows={isUrl ? 1 : 4}
                    fullWidth
                    variant="outlined"
                    sx={{
                      mb: 2,
                      '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                          borderColor: 'rgba(179, 136, 255, 0.5)',
                        },
                        '&:hover fieldset': {
                          borderColor: '#b388ff',
                        },
                      },
                    }}
                  />
                  <Button
                    variant="contained"
                    onClick={handleAddContext}
                    disabled={isLoading}
                    startIcon={<Add />}
                    sx={{
                      mb: 2,
                      bgcolor: '#7c4dff',
                      '&:hover': {
                        bgcolor: '#651fff',
                      }
                    }}
                  >
                    {isLoading ? 'Adding...' : 'Add Context'}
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
                        '& .MuiLinearProgress-bar': {
                          bgcolor: '#7c4dff',
                        }
                      }}
                    />
                  )}
                  <Tabs
                    value={panelTab}
                    onChange={(e, value) => setPanelTab(value)}
                    variant="fullWidth"
                    textColor="inherit"
                    sx={{
                      mb: 2,
                      minHeight: 40,
                      borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                      '& .MuiTab-root': { minHeight: 40, textTransform: 'none', color: '#b3b3b3' },
                      '& .Mui-selected': { color: '#b388ff' },
                      '& .MuiTabs-indicator': { bgcolor: '#7c4dff' },
                    }}
                  >
                    <Tab value="sources" label="Matched sources" />
                    <Tab value="mine" label={`My context${myContexts.length ? ` (${myContexts.length})` : ''}`} />
                  </Tabs>
                  <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
                    {panelTab === "mine" ? (
                      <>
                        {contextsError && (
                          <Typography variant="body2" sx={{ color: '#ff8a80', mb: 2 }}>
                            Couldn&apos;t load your context: {contextsError}
                          </Typography>
                        )}
                        {!contextsError && myContexts.length === 0 && (
                          <Typography variant="body2" sx={{ color: '#b3b3b3' }}>
                            Nothing added yet. Notes and websites you add will show up here.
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
                                {context.kind === 'url' ? 'Website' : 'Note'} · {context.pieces} piece{context.pieces === 1 ? '' : 's'} · {new Date(context.updated_at).toLocaleDateString()}
                              </Typography>
                            </Box>
                            {context.kind === 'url' ? (
                              <Tooltip title="Read the website again">
                                <span>
                                  <IconButton size="small" disabled={isLoading} onClick={() => handleRefresh(context)} aria-label="Refresh website">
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
                    ) : (
                    <>
                    <Typography variant="subtitle1" gutterBottom sx={{ color: '#b388ff' }}>
                      {contextUsed.length === 0
                        ? 'No matching sources'
                        : `${contextUsed.length} matched source${contextUsed.length === 1 ? '' : 's'}`}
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
                          <Typography variant="subtitle2" sx={{ color: '#e1bee7' }}>{describeSource(context.metadata, user?.uid)} · {Math.round(context.similarity * 100)}% match</Typography>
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
            <Button onClick={handleSaveEdit} variant="contained" sx={{ bgcolor: '#7c4dff', '&:hover': { bgcolor: '#651fff' } }}>Save</Button>
          </DialogActions>
        </Dialog>

        {/* Confirm clearing the chat */}
        <Dialog open={confirmClear} onClose={() => setConfirmClear(false)}>
          <DialogTitle>Clear this chat?</DialogTitle>
          <DialogContent>
            <DialogContentText>
              All messages in this conversation will be deleted. Your notes and websites under
              &quot;My context&quot; stay. This can&apos;t be undone.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setConfirmClear(false)} sx={{ color: '#b3b3b3' }}>Cancel</Button>
            <Button onClick={handleClearChat} color="error" variant="contained">Clear chat</Button>
          </DialogActions>
        </Dialog>

        {/* Confirm a delete */}
        <Dialog open={Boolean(deleting)} onClose={() => setDeleting(null)}>
          <DialogTitle>Delete this {deleting?.kind === 'url' ? 'website' : 'note'}?</DialogTitle>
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
            width: 400,
            bgcolor: 'rgba(30, 30, 30, 0.9)',
            boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.37)',
            p: 4,
            borderRadius: 2,
            border: '1px solid rgba(255, 255, 255, 0.18)',
          }}>
            <Typography id="info-modal-title" variant="h6" component="h2" gutterBottom sx={{ color: '#b388ff' }}>
              How to Use This Chatbot
            </Typography>
            <Typography id="info-modal-description" sx={{ mt: 2, color: '#e1bee7' }}>
              1. Select your preferred language from the dropdown menu.<br />
              2. Type your message in the text field at the bottom and click the send button.<br />
              3. To add context, use the right panel. You can add text directly or provide a URL. Edit or delete it under &quot;My context&quot;.<br />
              4. Check &quot;Only use my context&quot; to answer only from your notes, without general knowledge.<br />
              5. See the sources used for each answer in the right panel.<br />
              Each account can send {LIMITS.messagesPerDay} messages and add or edit {LIMITS.additionsPerDay} notes or websites a day.
            </Typography>
            <Button onClick={() => setInfoOpen(false)} sx={{ mt: 2, color: '#b388ff' }}>Close</Button>
          </Box>
        </Modal>
      </Box>
    </ThemeProvider>
  );
}
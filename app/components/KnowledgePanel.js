"use client";

import { useEffect, useRef, useState } from "react";
import {
  Box, Button, IconButton, LinearProgress, Paper, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import { Add, DeleteOutlined, Description, Edit, Language, Notes, Refresh, UploadFile } from "@mui/icons-material";
import { LIMITS } from "@/app/limits";
import { describeSource, isValidHttpUrl, noteForQuestions } from "@/app/utils";
import { cardSx, errorText, fieldSx, mutedText, outlineColor, progressSx, purpleButtonSx, toggleSx } from "@/app/theme";
import FindGaps from "./FindGaps";
import Notice from "./Notice";

const FILE_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp"];
const KIND_ICONS = { url: Language, file: Description, text: Notes };
const KIND_NAMES = { url: "Web page", file: "File", text: "Note" };

// A date on its own, or "today"
function day(time) {
  const date = new Date(time).toLocaleDateString();
  return date === new Date().toLocaleDateString() ? "today" : date;
}

// What the list says under each entry. Web pages are checked for changes daily
// (app/api/webPages.js), so they say when that last happened.
function describeEntry({ kind, pieces, updated_at, checked_at }) {
  const size = `${pieces} piece${pieces === 1 ? "" : "s"}`;
  const when = kind === "url" && checked_at ? `checked ${day(checked_at)}` : new Date(updated_at).toLocaleDateString();
  return `${KIND_NAMES[kind] || "Note"} · ${size} · ${when}`;
}

// The "Knowledge" tab: add notes, web pages and files, and manage what's been
// added. onAdd gets { text }, { url } or { file } and resolves to true once
// the addition is saved. noteStart ({ text }) starts it with a note, such as a
// question from the Stats tab to answer. `gaps` is what FindGaps needs from
// the page.
export default function KnowledgePanel({
  contexts, loadError, busy, progress, message, onAdd, onEdit, onRefresh, onDelete, noteStart, gaps,
}) {
  const [mode, setMode] = useState("text"); // "text", "url" or "file"
  const [input, setInput] = useState(noteStart?.text || "");
  const [file, setFile] = useState(null);
  const [inputError, setInputError] = useState("");
  const [started, setStarted] = useState(noteStart ? 1 : 0); // how many notes were started for the owner to finish
  const fileInput = useRef(null);
  const noteBox = useRef(null);

  // Put the cursor after the started text, ready to type the answer
  useEffect(() => {
    const box = noteBox.current;
    if (!started || !box) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }, [started]);

  // Starts a note that answers a question from "Find gaps", after anything
  // already written
  const startAnswer = (questions) => {
    if (busy) return;
    const written = mode === "text" ? input.trim() : "";
    switchMode("text");
    setInput(`${written ? `${written}\n\n` : ""}${noteForQuestions(questions)}`);
    setStarted((count) => count + 1);
  };

  const switchMode = (next) => {
    if (!next) return;
    setMode(next);
    setInput("");
    setFile(null);
    setInputError("");
  };

  const chooseFile = (chosen) => {
    setInputError("");
    setFile(null);
    if (!chosen) return;
    const extension = `.${chosen.name.split(".").pop().toLowerCase()}`;
    if (extension === ".doc") return setInputError("Old .doc files can't be read. Save it as .docx in Word, then upload that.");
    if (extension === ".heic" || extension === ".heif") {
      return setInputError("iPhone HEIC photos can't be read. Take a screenshot of it, or save it as JPG, then upload that.");
    }
    if (!FILE_EXTENSIONS.includes(extension)) {
      return setInputError("Choose a PDF, Word (.docx), text (.txt), Markdown (.md) or picture (PNG, JPG, WebP) file.");
    }
    if (chosen.size > LIMITS.fileBytes) return setInputError(`Files can be up to ${LIMITS.fileBytes / 1024 / 1024} MB.`);
    setFile(chosen);
  };

  const handleAdd = async () => {
    const text = input.trim();
    if (mode === "file" && !file) return setInputError("Choose a file first.");
    if (mode === "text" && !text) return setInputError("Write a note first.");
    if (mode === "url" && !text) return setInputError("Enter a web page address.");
    if (mode === "url" && !isValidHttpUrl(text)) return setInputError("That address should start with http:// or https://.");
    setInputError("");
    const added = await onAdd(mode === "file" ? { file } : mode === "url" ? { url: text } : { text });
    if (added) {
      setInput("");
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const shownMessage = inputError ? { text: inputError, error: true } : message;

  return (
    <>
      <Typography variant="body2" sx={{ ...mutedText, mb: 2 }}>
        What your bot knows: notes, web pages and files it answers from, such as your FAQ, prices or policies.
      </Typography>
      <ToggleButtonGroup
        size="small"
        exclusive
        fullWidth
        value={mode}
        onChange={(_, next) => switchMode(next)}
        disabled={busy}
        aria-label="What to add"
        sx={{ mb: 2, ...toggleSx }}
      >
        <ToggleButton value="text">Note</ToggleButton>
        <ToggleButton value="url">Web page</ToggleButton>
        <ToggleButton value="file">File</ToggleButton>
      </ToggleButtonGroup>
      {mode === "file" ? (
        <Box sx={{ mb: 2 }}>
          <input
            ref={fileInput}
            type="file"
            accept={FILE_EXTENSIONS.join(",")}
            hidden
            onChange={(e) => chooseFile(e.target.files?.[0])}
          />
          <Button
            variant="outlined"
            startIcon={<UploadFile />}
            onClick={() => fileInput.current?.click()}
            disabled={busy}
            fullWidth
            sx={{ borderColor: outlineColor, color: "#e1bee7", justifyContent: "flex-start", py: 1.5 }}
          >
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {file ? file.name : "Choose a file"}
            </Box>
          </Button>
          <Typography variant="caption" component="div" sx={{ ...mutedText, mt: 0.5 }}>
            PDF, Word (.docx), text, Markdown, or a picture or scan of text, up to {LIMITS.fileBytes / 1024 / 1024} MB.
            Uploading a file with the same name replaces it.
          </Typography>
        </Box>
      ) : (
        <TextField
          label={mode === "url" ? "Web page address" : "Note"}
          placeholder={mode === "url" ? "https://…" : "Paste your FAQ, opening hours, prices…"}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          multiline={mode === "text"}
          inputRef={noteBox}
          rows={mode === "url" ? 1 : 4}
          fullWidth
          helperText={mode === "url" ? "Checked once a day, so changes reach your bot by themselves" : undefined}
          slotProps={{ inputLabel: { shrink: true } }}
          sx={{ mb: 2, ...fieldSx }}
        />
      )}
      <Button
        variant="contained"
        onClick={handleAdd}
        disabled={busy}
        startIcon={<Add />}
        fullWidth
        sx={{ mb: 2, ...purpleButtonSx }}
      >
        {busy ? "Saving…" : "Add to knowledge"}
      </Button>
      {progress > 0 && <LinearProgress variant="determinate" value={progress} sx={{ mb: 2, ...progressSx }} />}
      <Notice notice={shownMessage} sx={{ mb: 2 }} />

      {loadError && (
        <Typography variant="body2" sx={{ ...errorText, mb: 2 }}>
          Couldn&apos;t load your knowledge: {loadError}
        </Typography>
      )}
      {!loadError && contexts.length === 0 && (
        <Typography variant="body2" sx={mutedText}>
          Nothing added yet. Notes, web pages and files you add will show up here.
        </Typography>
      )}
      {contexts.map((context) => {
        const isPage = context.kind === "url";
        const Icon = KIND_ICONS[context.kind] || Notes;
        return (
          <Paper key={context.id} elevation={1} sx={{ ...cardSx, p: 1.5, pl: 2, mb: 1.5, display: "flex", alignItems: "center", gap: 1 }}>
            <Icon fontSize="small" sx={{ color: "#b388ff" }} />
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="body2" noWrap title={isPage ? context.source : context.content || context.title}>
                {isPage ? describeSource({ source: context.source }) : context.title}
              </Typography>
              <Typography variant="caption" component="p" sx={context.failing_since ? errorText : mutedText}>
                {context.failing_since
                  ? `Couldn't be read since ${new Date(context.failing_since).toLocaleDateString()}. Your bot uses the copy from ${new Date(context.updated_at).toLocaleDateString()}.`
                  : describeEntry(context)}
              </Typography>
            </Box>
            {context.kind === "file" ? null : isPage ? (
              <Tooltip title="Read the web page again">
                <span>
                  <IconButton size="small" disabled={busy} onClick={() => onRefresh(context)} aria-label="Refresh web page" sx={mutedText}>
                    <Refresh fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            ) : (
              <Tooltip title="Edit note">
                <span>
                  <IconButton size="small" disabled={busy} onClick={() => onEdit(context)} aria-label="Edit note" sx={mutedText}>
                    <Edit fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            )}
            <Tooltip title="Delete">
              <span>
                <IconButton size="small" disabled={busy} onClick={() => onDelete(context)} aria-label="Delete" sx={mutedText}>
                  <DeleteOutlined fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Paper>
        );
      })}
      {contexts.length > 0 && <FindGaps {...gaps} onAddAnswer={startAnswer} />}
    </>
  );
}

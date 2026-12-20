"use client";

import { useEffect, useRef, useState } from "react";
import {
  Box, Button, IconButton, LinearProgress, Paper, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "@mui/material";
import { Add, DeleteOutlined, Description, Edit, Language, Notes, Refresh, UploadFile } from "@mui/icons-material";
import { LIMITS } from "@/app/limits";
import { describeSource, isValidHttpUrl } from "@/app/utils";
import { cardSx, errorText, fieldSx, mutedText, progressSx, purpleButtonSx } from "@/app/theme";

const FILE_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp"];
const KIND_ICONS = { url: Language, file: Description, text: Notes };
const KIND_NAMES = { url: "Web page", file: "File", text: "Note" };

// The "Knowledge" tab: add notes, web pages and files, and manage what's been
// added. onAdd gets { text }, { url } or { file } and resolves to true once
// the addition is saved. A new noteStart ({ text }) starts a note with that
// text, such as a question from the Stats tab to answer.
export default function KnowledgePanel({
  contexts, loadError, busy, progress, message, onAdd, onEdit, onRefresh, onDelete, noteStart,
}) {
  const [mode, setMode] = useState("text"); // "text", "url" or "file"
  const [input, setInput] = useState(noteStart?.text || "");
  const [file, setFile] = useState(null);
  const [inputError, setInputError] = useState("");
  const fileInput = useRef(null);
  const noteBox = useRef(null);

  // Put the cursor after the started text, ready to type the answer
  useEffect(() => {
    const box = noteBox.current;
    if (!noteStart || !box) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }, [noteStart]);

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
        sx={{
          mb: 2,
          "& .MuiToggleButton-root": { textTransform: "none", color: "#b3b3b3", borderColor: "rgba(179, 136, 255, 0.4)" },
          "& .Mui-selected": { color: "white !important", bgcolor: "rgba(124, 77, 255, 0.45) !important" },
        }}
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
            sx={{ borderColor: "rgba(179, 136, 255, 0.5)", color: "#e1bee7", textTransform: "none", justifyContent: "flex-start", py: 1.5 }}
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
        {busy ? "Saving..." : "Add to knowledge"}
      </Button>
      {progress > 0 && <LinearProgress variant="determinate" value={progress} sx={{ mb: 2, ...progressSx }} />}
      {shownMessage && (
        <Typography
          role={shownMessage.error ? "alert" : "status"}
          variant="body2"
          sx={{ mb: 2, ...(shownMessage.error ? errorText : { color: "#b9f6ca" }) }}
        >
          {shownMessage.text}
        </Typography>
      )}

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
              <Typography variant="caption" sx={mutedText}>
                {KIND_NAMES[context.kind] || "Note"} · {context.pieces} piece{context.pieces === 1 ? "" : "s"} · {new Date(context.updated_at).toLocaleDateString()}
              </Typography>
            </Box>
            {context.kind === "file" ? null : isPage ? (
              <Tooltip title="Read the web page again">
                <span>
                  <IconButton size="small" disabled={busy} onClick={() => onRefresh(context)} aria-label="Refresh web page">
                    <Refresh fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            ) : (
              <Tooltip title="Edit note">
                <span>
                  <IconButton size="small" disabled={busy} onClick={() => onEdit(context)} aria-label="Edit note">
                    <Edit fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            )}
            <Tooltip title="Delete">
              <span>
                <IconButton size="small" disabled={busy} onClick={() => onDelete(context)} aria-label="Delete">
                  <DeleteOutlined fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Paper>
        );
      })}
    </>
  );
}

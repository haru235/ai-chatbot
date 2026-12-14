"use client";

import { useState } from "react";
import {
  Box, Button, Checkbox, FormControlLabel, IconButton, LinearProgress, Paper, TextField, Tooltip, Typography,
} from "@mui/material";
import { Add, DeleteOutlined, Edit, Language, Notes, Refresh } from "@mui/icons-material";
import { describeSource, isValidHttpUrl } from "@/app/utils";
import { cardSx, errorText, fieldSx, mutedText, progressSx, purpleButtonSx } from "@/app/theme";

// The "Knowledge" tab: add notes and web pages, and manage what's been added.
// onAdd resolves to true once the addition is saved.
export default function KnowledgePanel({
  contexts, loadError, busy, progress, message, onAdd, onEdit, onRefresh, onDelete,
}) {
  const [input, setInput] = useState("");
  const [isUrl, setIsUrl] = useState(false);
  const [inputError, setInputError] = useState("");

  const handleAdd = async () => {
    const text = input.trim();
    if (!text) return setInputError(isUrl ? "Enter a web page address." : "Write a note first.");
    if (isUrl && !isValidHttpUrl(text)) return setInputError("That address should start with http:// or https://.");
    setInputError("");
    if (await onAdd(text, isUrl)) {
      setInput("");
      setIsUrl(false);
    }
  };

  const shownMessage = inputError ? { text: inputError, error: true } : message;

  return (
    <>
      <Typography variant="body2" sx={{ ...mutedText, mb: 2 }}>
        What your bot knows: notes and web pages it answers from, such as your FAQ, prices or policies.
      </Typography>
      <FormControlLabel
        control={
          <Checkbox
            checked={isUrl}
            onChange={(e) => {
              setIsUrl(e.target.checked);
              setInput("");
              setInputError("");
            }}
            sx={{ color: "#b388ff", "&.Mui-checked": { color: "#7c4dff" } }}
          />
        }
        label="Add a web page"
        sx={{ mb: 1, "& .MuiFormControlLabel-label": { fontSize: "0.9rem" } }}
      />
      <TextField
        label={isUrl ? "Web page address" : "Note"}
        placeholder={isUrl ? "https://…" : "Paste your FAQ, opening hours, prices…"}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        multiline={!isUrl}
        rows={isUrl ? 1 : 4}
        fullWidth
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ mb: 2, ...fieldSx }}
      />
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
          Nothing added yet. Notes and web pages you add will show up here.
        </Typography>
      )}
      {contexts.map((context) => {
        const isPage = context.kind === "url";
        return (
          <Paper key={context.id} elevation={1} sx={{ ...cardSx, p: 1.5, pl: 2, mb: 1.5, display: "flex", alignItems: "center", gap: 1 }}>
            {isPage ? <Language fontSize="small" sx={{ color: "#b388ff" }} /> : <Notes fontSize="small" sx={{ color: "#b388ff" }} />}
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="body2" noWrap title={isPage ? context.source : context.content}>
                {isPage ? describeSource({ source: context.source }) : context.title}
              </Typography>
              <Typography variant="caption" sx={mutedText}>
                {isPage ? "Web page" : "Note"} · {context.pieces} piece{context.pieces === 1 ? "" : "s"} · {new Date(context.updated_at).toLocaleDateString()}
              </Typography>
            </Box>
            {isPage ? (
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

"use client";

import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from "@mui/material";
import { LIMITS } from "@/app/limits";
import { errorText, mutedText, purpleButtonSx } from "@/app/theme";

// Edits the text of a note. Rendered only while a note is being edited, so
// it starts from that note's text each time.
export default function EditNoteDialog({ note, onSave, onCancel }) {
  const [text, setText] = useState(note.content || "");
  const [error, setError] = useState("");

  const handleSave = () => {
    if (!text.trim()) return setError("A note can't be empty. Delete it instead.");
    onSave(text);
  };

  return (
    <Dialog open onClose={onCancel} fullWidth maxWidth="sm">
      <DialogTitle sx={{ color: "#b388ff" }}>Edit note</DialogTitle>
      <DialogContent>
        <TextField
          value={text}
          onChange={(e) => setText(e.target.value)}
          slotProps={{ htmlInput: { maxLength: LIMITS.noteChars, "aria-label": "Note" } }}
          multiline
          minRows={6}
          maxRows={16}
          fullWidth
          autoFocus
          sx={{ mt: 1 }}
        />
        {error && <Typography role="alert" variant="body2" sx={{ ...errorText, mt: 1 }}>{error}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} sx={mutedText}>Cancel</Button>
        <Button onClick={handleSave} variant="contained" sx={purpleButtonSx}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}

"use client";

import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from "@mui/material";
import { mutedText, purpleButtonSx } from "@/app/theme";

// Asks before something that can't be undone. `danger` makes the confirm
// button red.
export default function ConfirmDialog({ open, title, children, confirmLabel, danger, onConfirm, onCancel }) {
  return (
    <Dialog open={open} onClose={onCancel}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{children}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} sx={mutedText}>Cancel</Button>
        <Button
          onClick={onConfirm}
          variant="contained"
          {...(danger ? { color: "error" } : { sx: purpleButtonSx })}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

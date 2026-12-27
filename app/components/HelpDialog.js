"use client";

import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import { LIMITS } from "@/app/limits";

export default function HelpDialog({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs">
      <DialogTitle sx={{ color: "#b388ff" }}>How to use ConvoCraft</DialogTitle>
      <DialogContent>
        <Typography component="ol" sx={{ color: "#e1bee7", pl: 2.5, m: 0, "& li": { mb: 1 } }}>
          <li>Under &quot;Your bot&quot;, give it a name and tell it who it is. To see an example first, switch the preview to &quot;Sample: coffee shop&quot;.</li>
          <li>Say what it should do when it doesn&apos;t know an answer, such as pointing visitors to your email.</li>
          <li>Under &quot;Knowledge&quot;, add notes, web pages or files (PDF, Word, text, or a photo or scan of text) it should answer from. Edit or delete them any time. &quot;Find gaps&quot; below them shows what visitors may ask that they don&apos;t answer yet.</li>
          <li>If you like, write a greeting and suggest questions visitors can click. Under &quot;Look&quot;, pick your colors, add a logo and choose the bubble&apos;s corner.</li>
          <li>Click the chat bubble in the preview (on a phone, open the &quot;Preview&quot; tab) and talk to it like a visitor would.</li>
          <li>&quot;Why this answer?&quot; under a reply shows what it found in its knowledge. &quot;Stats&quot; shows which questions it couldn&apos;t cover.</li>
          <li>When it&apos;s ready, &quot;Add to your website&quot; gives you a line of code to paste into your own site.</li>
        </Typography>
        <Typography variant="body2" sx={{ color: "#e1bee7", mt: 2 }}>
          Each account can send {LIMITS.messagesPerDay} messages and add or edit {LIMITS.additionsPerDay} notes, web pages or files a day.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ color: "#b388ff" }}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

"use client";

import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Typography } from "@mui/material";
import { describeSource, splitPieceLabel } from "@/app/utils";
import { cardSx, mutedText } from "@/app/theme";

// Opens from "Why this answer?" under a reply: what the bot found in its
// knowledge for that question. Only the owner sees this, not visitors.
export default function SourcesDialog({ sources, userId, onClose }) {
  const [expanded, setExpanded] = useState([]); // indexes shown in full

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ color: "#b388ff" }}>Why this answer?</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ ...mutedText, mb: 2 }}>
          {sources.length === 0
            ? "Nothing in your bot's knowledge matched this question. If it should know this, add it under Knowledge."
            : "Your bot found these parts of its knowledge for this question, best match first."}
          {" "}Visitors don&apos;t see this.
        </Typography>
        {sources.map((source, index) => {
          // Pieces are saved as "Title > Section => text"
          const { section, text } = splitPieceLabel(source.content);
          const isOpen = expanded.includes(index);
          const match = typeof source.similarity === "number" ? ` · ${Math.round(source.similarity * 100)}% match` : "";
          return (
            <Paper key={index} elevation={0} sx={{ ...cardSx, p: 2, mb: 1.5 }}>
              <Typography variant="subtitle2" sx={{ color: "#e1bee7" }}>
                {describeSource(source.metadata, userId)}{match}
              </Typography>
              {section && (
                <Typography variant="caption" component="div" noWrap title={section} sx={mutedText}>{section}</Typography>
              )}
              <Typography variant="body2" sx={{
                mt: 1,
                whiteSpace: "pre-line",
                overflowWrap: "anywhere",
                ...(isOpen ? {} : { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }),
              }}>
                {text}
              </Typography>
              {text.length > 160 && (
                <Button
                  size="small"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded((open) => (isOpen ? open.filter((i) => i !== index) : [...open, index]))}
                  sx={{ mt: 0.5, p: 0, minWidth: 0, textTransform: "none", color: "#b388ff" }}
                >
                  {isOpen ? "Show less" : "Show more"}
                </Button>
              )}
            </Paper>
          );
        })}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ color: "#b388ff" }}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

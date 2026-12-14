"use client";

import { useState } from "react";
import { Button, Paper, Typography } from "@mui/material";
import { describeSource, splitPieceLabel } from "@/app/utils";
import { cardSx, mutedText } from "@/app/theme";

// The "Last answer" tab: what the bot found in its knowledge for the last
// question. Visitors don't see this.
export default function SourcesPanel({ sources, userId }) {
  const [expanded, setExpanded] = useState([]); // indexes shown in full
  const [shownSources, setShownSources] = useState(sources);
  // A new answer's sources start collapsed
  if (sources !== shownSources) {
    setShownSources(sources);
    setExpanded([]);
  }

  return (
    <>
      <Typography variant="body2" sx={{ ...mutedText, mb: 2 }}>
        What your bot found in its knowledge for the last question. Visitors don&apos;t see this.
      </Typography>
      <Typography variant="subtitle1" gutterBottom sx={{ color: "#b388ff" }}>
        {sources.length === 0 ? "No matching knowledge" : `${sources.length} match${sources.length === 1 ? "" : "es"}`}
      </Typography>
      {sources.map((source, index) => {
        // Pieces are saved as "Title > Section => text"
        const { section, text } = splitPieceLabel(source.content);
        const isOpen = expanded.includes(index);
        const match = typeof source.similarity === "number" ? ` · ${Math.round(source.similarity * 100)}% match` : "";
        return (
          <Paper key={index} elevation={1} sx={{ ...cardSx, p: 2, mb: 2 }}>
            <Typography variant="subtitle2" sx={{ color: "#e1bee7" }}>
              {describeSource(source.metadata, userId)}{match}
            </Typography>
            {section && (
              <Typography variant="caption" component="div" noWrap title={section} sx={mutedText}>{section}</Typography>
            )}
            <Typography variant="body2" sx={{
              mt: 1,
              whiteSpace: "pre-line",
              ...(isOpen ? {} : { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }),
            }}>
              {text}
            </Typography>
            {text.length > 160 && (
              <Button
                size="small"
                onClick={() => setExpanded((open) => (isOpen ? open.filter((i) => i !== index) : [...open, index]))}
                sx={{ mt: 0.5, p: 0, minWidth: 0, textTransform: "none", color: "#b388ff" }}
              >
                {isOpen ? "Show less" : "Show more"}
              </Button>
            )}
          </Paper>
        );
      })}
    </>
  );
}

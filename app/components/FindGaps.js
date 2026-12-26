"use client";

import { useCallback, useEffect, useState } from "react";
import { Box, Button, CircularProgress, IconButton, Paper, Tooltip, Typography } from "@mui/material";
import { Add, CheckCircleOutlined, Close, TravelExplore } from "@mui/icons-material";
import { fetchJson } from "@/app/firebase";
import { cardSx, errorText, mutedText } from "@/app/theme";

const linkSx = { color: "#b388ff", p: 0, minWidth: 0 };

// "Find gaps" in the Stats tab: likely questions for this bot, and which ones
// its knowledge doesn't cover. The page keeps the audit, so it's still there
// after going to the Knowledge tab to add an answer:
// { id, busy, error, results: [{ question, covered }], knowledge, seen }.
// `knowledgeKey` changes when the knowledge does, and the same questions are
// then checked again.
export default function FindGaps({ bot, knowledgeKey, audit, setAudit, onAddAnswer }) {
  const [showCovered, setShowCovered] = useState(false);
  const results = audit?.results || [];
  const gaps = results.filter((result) => !result.covered);
  const covered = results.filter((result) => result.covered);

  const run = useCallback(async (request, seen) => {
    const id = Math.random();
    // Ignored if another account signed in meanwhile, which clears the audit
    const update = (changes) => setAudit((current) => (current?.id === id ? { ...current, ...changes, busy: false, knowledge: knowledgeKey } : current));
    setAudit((current) => ({ ...current, id, busy: true, error: "" }));
    try {
      const { results: checked } = await fetchJson("/api/stats/audit", { method: "POST", json: request });
      update({ results: checked, seen: [...new Set([...seen, ...checked.map((result) => result.question)])].slice(-30) });
    } catch (error) {
      console.error("Error looking for gaps:", error);
      update({ error: error.message });
    }
  }, [knowledgeKey, setAudit]);

  // Check the same questions again when the knowledge has changed
  useEffect(() => {
    if (!audit?.results?.length || audit.busy || audit.knowledge === knowledgeKey) return;
    run({ questions: audit.results.map((result) => result.question) }, audit.seen);
  }, [audit, knowledgeKey, run]);

  const findGaps = () => {
    if (audit?.busy) return;
    setShowCovered(false);
    const seen = audit?.seen || [];
    run({ bot: { ...bot, logo: undefined }, avoid: seen }, seen);
  };
  const dismiss = (question) =>
    setAudit((current) => ({ ...current, results: current.results.filter((result) => result.question !== question) }));

  return (
    <Box component="section" sx={{ mt: 3 }}>
      <Typography variant="subtitle2" component="h2" sx={{ color: "#b388ff", mb: 0.5 }}>
        Find gaps before visitors do
      </Typography>
      <Typography variant="caption" component="p" sx={{ ...mutedText, mb: 1 }}>
        {bot.identity
          ? "Thinks up questions your visitors are likely to ask, and checks if your bot's knowledge answers them. They don't count in the numbers above."
          : "Fill in \"Who is your bot?\" under \"Your bot\" and save it first, so the questions fit your bot."}
      </Typography>

      {results.length > 0 && (
        <Typography role="status" variant="body2" sx={{ mb: 1 }}>
          {covered.length} of {results.length} covered{audit.busy ? ". Checking again..." : ""}
        </Typography>
      )}
      {gaps.map(({ question }) => (
        <Paper key={question} elevation={0} sx={{ ...cardSx, p: 1.25, pl: 1.5, mb: 1, display: "flex", alignItems: "center", gap: 0.5 }}>
          <Typography variant="body2" sx={{ flexGrow: 1, minWidth: 0, overflowWrap: "anywhere" }}>{question}</Typography>
          <Button size="small" startIcon={<Add />} onClick={() => onAddAnswer([question])} sx={{ flexShrink: 0, color: "#b388ff" }}>
            Add an answer
          </Button>
          <Tooltip title="Doesn't matter">
            <IconButton size="small" onClick={() => dismiss(question)} aria-label={`Dismiss: ${question}`} sx={mutedText}>
              <Close fontSize="small" />
            </IconButton>
          </Tooltip>
        </Paper>
      ))}
      {covered.length > 0 && (
        <Box sx={{ mb: 1.5 }}>
          <Button size="small" onClick={() => setShowCovered((show) => !show)} aria-expanded={showCovered} sx={linkSx}>
            {showCovered ? "Hide covered questions" : `Show ${covered.length} covered`}
          </Button>
          {showCovered && covered.map(({ question }) => (
            <Box key={question} sx={{ display: "flex", gap: 1, mt: 0.75, ...mutedText }}>
              <CheckCircleOutlined sx={{ fontSize: 18, mt: "1px", color: "#b9f6ca" }} />
              <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{question}</Typography>
            </Box>
          ))}
        </Box>
      )}

      {audit?.error && <Typography role="alert" variant="body2" sx={{ ...errorText, mb: 1 }}>{audit.error}</Typography>}
      <Button
        variant="outlined"
        size="small"
        startIcon={audit?.busy ? <CircularProgress size={14} color="inherit" /> : <TravelExplore />}
        onClick={findGaps}
        disabled={!bot.identity}
      >
        {audit?.busy ? "Checking..." : results.length > 0 ? "Try other questions" : "Find gaps"}
      </Button>
    </Box>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { Box, Button, CircularProgress, IconButton, Paper, Tooltip, Typography } from "@mui/material";
import { DeleteSweep, Refresh } from "@mui/icons-material";
import { fetchJson } from "@/app/firebase";
import { cardSx, errorText, linkSx, mutedText } from "@/app/theme";
import { questionKey } from "@/app/utils";
import ConfirmDialog from "./ConfirmDialog";
import FindGaps from "./FindGaps";
import QuestionCard from "./QuestionCard";
import QuestionsPerDay from "./QuestionsPerDay";

// Questions the bot's knowledge still doesn't answer, most asked first. Ones
// that a single answer would settle are together:
// [{ topic, count, last, wordings: [{ question, count }] }]
function uncoveredQuestions(questions) {
  const groups = new Map();
  for (const q of questions) {
    if (q.covered || q.resolved) continue;
    const topic = questionKey(q.topic);
    if (!groups.has(topic)) groups.set(topic, { topic, count: 0, last: q.created_at, wordings: new Map() });
    const group = groups.get(topic);
    group.count += 1;
    const key = questionKey(q.question);
    const wording = group.wordings.get(key);
    if (wording) wording.count += 1;
    else group.wordings.set(key, { question: q.question.trim(), count: 1 });
  }
  const all = [...groups.values()].map((group) => ({
    ...group,
    wordings: [...group.wordings.values()].sort((a, b) => b.count - a.count),
  }));
  return all.sort((a, b) => b.count - a.count || new Date(b.last) - new Date(a.last));
}

function StatTile({ label, value, note }) {
  return (
    <Paper elevation={0} sx={{ ...cardSx, p: 1.5, flex: "1 1 0", minWidth: 0 }}>
      <Typography variant="h5" component="p" sx={{ fontWeight: 600 }}>{value}</Typography>
      <Typography variant="body2" sx={{ color: "#e1bee7" }}>{label}</Typography>
      {note && <Typography variant="caption" sx={mutedText}>{note}</Typography>}
    </Paper>
  );
}

// One uncovered question, with the other ways it was asked
function UncoveredItem({ item, onAddAnswer }) {
  const [open, setOpen] = useState(false);
  const [first, ...others] = item.wordings.map((wording) => wording.question);
  return (
    <QuestionCard question={first} onAddAnswer={() => onAddAnswer([first, ...others])}>
      {open && others.map((question) => (
        <Typography key={question} variant="body2" sx={{ ...mutedText, overflowWrap: "anywhere", mt: 0.5 }}>{question}</Typography>
      ))}
      <Typography variant="caption" component="p" sx={mutedText}>
        {item.count > 1 ? `Asked ${item.count} times · last ` : ""}{new Date(item.last).toLocaleDateString()}
      </Typography>
      {others.length > 0 && (
        <Button size="small" onClick={() => setOpen((o) => !o)} aria-expanded={open} sx={linkSx}>
          {open ? "Show less" : `${others.length} similar`}
        </Button>
      )}
    </QuestionCard>
  );
}

// The "Stats" tab: what visitors asked the owner's bot, and which questions
// its knowledge didn't cover, each with a shortcut to add an answer. `gaps` is
// what FindGaps needs from the page.
export default function StatsPanel({ gaps, onAddAnswer }) {
  const [data, setData] = useState(null); // { days, questions }
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false); // checking questions against changed knowledge, and grouping new ones
  const [asTable, setAsTable] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const stats = await fetchJson("/api/stats");
      setData(stats);
      setError("");
      if (stats.questions.some((q) => q.pending)) {
        setChecking(true);
        setData(await fetchJson("/api/stats", { method: "POST" }));
      }
    } catch (loadError) {
      console.error("Error loading stats:", loadError);
      setError(`Couldn't load your stats: ${loadError.message}`);
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect -- loading data when the tab opens
  }, [load]);

  const handleClear = async () => {
    setConfirmClear(false);
    setLoading(true);
    try {
      await fetchJson("/api/stats", { method: "DELETE" });
      setData((current) => ({ ...current, questions: [] }));
      setError("");
    } catch (clearError) {
      console.error("Error clearing stats:", clearError);
      setError(`Couldn't clear your stats: ${clearError.message}`);
    } finally {
      setLoading(false);
    }
  };

  const questions = data?.questions || [];
  const covered = questions.filter((q) => q.covered).length;
  const resolved = questions.filter((q) => q.resolved).length;
  const uncovered = uncoveredQuestions(questions);

  return (
    <>
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, mb: 2 }}>
        <Typography variant="body2" sx={{ ...mutedText, flexGrow: 1 }}>
          What your bot was asked in the last {data?.days || 30} days, and what its knowledge didn&apos;t cover.
          The built-in sample isn&apos;t counted.
        </Typography>
        {/* These ignore clicks while loading instead of turning off, which would lose keyboard focus */}
        <Tooltip title="Refresh">
          <span>
            <IconButton size="small" onClick={() => !loading && load()} aria-label="Refresh stats" sx={mutedText}>
              {loading ? <CircularProgress size={16} color="inherit" /> : <Refresh fontSize="small" />}
            </IconButton>
          </span>
        </Tooltip>
        {/* Also shown with no questions listed, since older ones may still be saved */}
        <Tooltip title="Clear stats">
          <span>
            <IconButton size="small" onClick={() => !loading && setConfirmClear(true)} disabled={!data} aria-label="Clear stats" sx={mutedText}>
              <DeleteSweep fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Box>

      {error && <Typography role="alert" variant="body2" sx={{ ...errorText, mb: 2 }}>{error}</Typography>}
      {data && questions.length === 0 && (
        <Typography variant="body2" sx={mutedText}>
          No questions yet. Ask your bot something in the preview, and it will show up here.
        </Typography>
      )}

      {questions.length > 0 && (
        <>
          <Box sx={{ display: "flex", gap: 1, mb: 2.5 }}>
            <StatTile label="Questions" value={questions.length} />
            <StatTile label="Answered from knowledge" value={`${Math.round((covered / questions.length) * 100)}%`} />
            <StatTile label="Not covered" value={questions.length - covered} note={resolved ? `${resolved} covered since` : ""} />
          </Box>

          <Box sx={{ display: "flex", alignItems: "baseline", mb: 1 }}>
            <Typography variant="subtitle2" component="h2" sx={{ color: "#b388ff", flexGrow: 1 }}>
              Questions per day
            </Typography>
            <Button size="small" onClick={() => setAsTable((t) => !t)} sx={linkSx}>
              {asTable ? "Show as a chart" : "Show as a table"}
            </Button>
          </Box>
          <Box sx={{ mb: 3 }}><QuestionsPerDay questions={questions} asTable={asTable} /></Box>

          <Typography variant="subtitle2" component="h2" sx={{ color: "#b388ff", mb: 0.5 }}>
            Questions its knowledge didn&apos;t cover
          </Typography>
          {checking && (
            <Typography role="status" variant="caption" component="p" sx={{ ...mutedText, mb: 1 }}>
              Checking these against your knowledge and grouping similar ones...
            </Typography>
          )}
          {uncovered.length === 0 ? (
            <Typography variant="body2" sx={mutedText}>
              {resolved ? "None left. Its knowledge now covers every question." : "None. It had an answer for every question."}
            </Typography>
          ) : (
            <>
              <Typography variant="caption" component="p" sx={{ ...mutedText, mb: 1 }}>
                Add knowledge that answers one, and it leaves this list.
              </Typography>
              {uncovered.slice(0, 15).map((item) => <UncoveredItem key={item.topic} item={item} onAddAnswer={onAddAnswer} />)}
            </>
          )}
        </>
      )}

      <FindGaps {...gaps} onAddAnswer={onAddAnswer} />

      <ConfirmDialog
        open={confirmClear}
        title="Clear your stats?"
        confirmLabel="Clear stats"
        danger
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
      >
        Every question saved for Stats will be deleted. Your chat, bot setup and knowledge stay. This can&apos;t be undone.
      </ConfirmDialog>
    </>
  );
}

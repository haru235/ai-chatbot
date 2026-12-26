"use client";

import { useCallback, useEffect, useState } from "react";
import { Box, Button, CircularProgress, IconButton, Paper, Tooltip, Typography } from "@mui/material";
import { Add, DeleteSweep, Refresh } from "@mui/icons-material";
import { fetchJson } from "@/app/firebase";
import { cardSx, errorText, mutedText } from "@/app/theme";
import { questionKey } from "@/app/utils";
import ConfirmDialog from "./ConfirmDialog";
import FindGaps from "./FindGaps";

const CHART_DAYS = 14;
const BAR_COLOR = "#9575ff"; // checked against the dark panel: contrast and lightness pass
const CHART_HEIGHT = 96;
const LABEL_SPACE = 16; // above the tallest bar, for the number it stands for

// A day as YYYY-MM-DD in the viewer's own time zone
const dayKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dayLabel = (date) => date.toLocaleDateString(undefined, { month: "short", day: "numeric" });

// Questions per day for the last CHART_DAYS days, oldest first
function questionsPerDay(questions) {
  const days = [];
  for (let i = CHART_DAYS - 1; i >= 0; i--) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - i);
    days.push({ key: dayKey(date), date, total: 0, uncovered: 0 });
  }
  const byKey = Object.fromEntries(days.map((day) => [day.key, day]));
  for (const q of questions) {
    const day = byKey[dayKey(q.created_at)];
    if (!day) continue;
    day.total += 1;
    if (!q.covered) day.uncovered += 1;
  }
  return days;
}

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

// A bar per day. Hovering or focusing a day shows its numbers.
function DayChart({ days }) {
  const max = Math.max(1, ...days.map((day) => day.total));
  const describe = (day) =>
    `${dayLabel(day.date)}: ${day.total} question${day.total === 1 ? "" : "s"}${day.uncovered ? `, ${day.uncovered} not covered` : ""}`;
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "flex-end", gap: "2px", height: CHART_HEIGHT, borderBottom: "1px solid rgba(255, 255, 255, 0.15)", position: "relative" }}>
        <Typography variant="caption" sx={{ ...mutedText, position: "absolute", top: 0, left: 0, lineHeight: 1 }}>
          {max}
        </Typography>
        <Box sx={{ position: "absolute", top: LABEL_SPACE, left: 0, right: 0, borderTop: "1px dashed rgba(255, 255, 255, 0.08)" }} />
        {days.map((day) => (
          <Tooltip key={day.key} title={describe(day)} placement="top" disableInteractive>
            <Box
              tabIndex={0}
              role="img"
              aria-label={describe(day)}
              sx={{
                flex: 1,
                height: "100%",
                display: "flex",
                alignItems: "flex-end",
                borderRadius: "4px 4px 0 0",
                "&:hover, &:focus-visible": { bgcolor: "rgba(255, 255, 255, 0.06)" },
                "&:focus-visible": { outline: "2px solid white", outlineOffset: -2 },
              }}
            >
              <Box sx={{
                width: "100%",
                height: day.total ? `${Math.max(4, (day.total / max) * (CHART_HEIGHT - LABEL_SPACE))}px` : 0,
                bgcolor: BAR_COLOR,
                borderRadius: "4px 4px 0 0",
              }} />
            </Box>
          </Tooltip>
        ))}
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", mt: 0.5 }}>
        <Typography variant="caption" sx={mutedText}>{dayLabel(days[0].date)}</Typography>
        <Typography variant="caption" sx={mutedText}>Today</Typography>
      </Box>
    </Box>
  );
}

function DayTable({ days }) {
  return (
    <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", fontSize: 13, "& th, & td": { textAlign: "left", py: 0.25, borderBottom: "1px solid rgba(255, 255, 255, 0.08)" } }}>
      <thead>
        <tr><th>Day</th><th>Questions</th><th>Not covered</th></tr>
      </thead>
      <tbody>
        {[...days].reverse().map((day) => (
          <tr key={day.key}><td>{dayLabel(day.date)}</td><td>{day.total}</td><td>{day.uncovered}</td></tr>
        ))}
      </tbody>
    </Box>
  );
}

// One uncovered question, with the other ways it was asked
function UncoveredItem({ item, onAddAnswer }) {
  const [open, setOpen] = useState(false);
  const [first, ...others] = item.wordings;
  return (
    <Paper elevation={0} sx={{ ...cardSx, p: 1.25, pl: 1.5, mb: 1, display: "flex", alignItems: "center", gap: 1 }}>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{first.question}</Typography>
        {open && others.map((wording) => (
          <Typography key={wording.question} variant="body2" sx={{ ...mutedText, overflowWrap: "anywhere", mt: 0.5 }}>
            {wording.question}
          </Typography>
        ))}
        <Typography variant="caption" component="p" sx={mutedText}>
          {item.count > 1 ? `Asked ${item.count} times · last ` : ""}{new Date(item.last).toLocaleDateString()}
        </Typography>
        {others.length > 0 && (
          <Button size="small" onClick={() => setOpen((o) => !o)} aria-expanded={open} sx={{ color: "#b388ff", p: 0, minWidth: 0 }}>
            {open ? "Show less" : `${others.length} similar`}
          </Button>
        )}
      </Box>
      <Button
        size="small"
        startIcon={<Add />}
        onClick={() => onAddAnswer(item.wordings.map((wording) => wording.question))}
        sx={{ flexShrink: 0, color: "#b388ff" }}
      >
        Add an answer
      </Button>
    </Paper>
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
  const days = questionsPerDay(questions);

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
            <Button size="small" onClick={() => setAsTable((t) => !t)} sx={{ color: "#b388ff", p: 0, minWidth: 0 }}>
              {asTable ? "Show as a chart" : "Show as a table"}
            </Button>
          </Box>
          <Box sx={{ mb: 3 }}>{asTable ? <DayTable days={days} /> : <DayChart days={days} />}</Box>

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

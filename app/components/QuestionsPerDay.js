import { Box, Tooltip, Typography } from "@mui/material";
import { mutedText } from "@/app/theme";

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

// How many questions the bot got on each of the last days, for the Stats tab
export default function QuestionsPerDay({ questions, asTable }) {
  const days = questionsPerDay(questions);
  return asTable ? <DayTable days={days} /> : <DayChart days={days} />;
}

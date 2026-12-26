import { Box, Button, Paper, Typography } from "@mui/material";
import { Add } from "@mui/icons-material";
import { cardSx } from "@/app/theme";

// A question the bot's knowledge doesn't cover, with a shortcut to add an
// answer. `children` go under the question, and `action` after the button.
export default function QuestionCard({ question, onAddAnswer, action, children }) {
  return (
    <Paper elevation={0} sx={{ ...cardSx, p: 1.25, pl: 1.5, mb: 1, display: "flex", alignItems: "center", gap: 0.5 }}>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{question}</Typography>
        {children}
      </Box>
      <Button size="small" startIcon={<Add />} onClick={onAddAnswer} sx={{ flexShrink: 0 }}>
        Add an answer
      </Button>
      {action}
    </Paper>
  );
}

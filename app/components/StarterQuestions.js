import { useState } from "react";
import { Box, Button, TextField, Typography } from "@mui/material";
import { Add } from "@mui/icons-material";
import { LIMITS } from "@/app/limits";
import { fieldSx, mutedText } from "@/app/theme";

const EXAMPLES = ["What are your opening hours?", "Do you ship abroad?", "How do I return something?"];

// The questions offered under the greeting: one box to begin with, and another
// on request. Boxes left empty go away once the setup is saved.
export default function StarterQuestions({ starters, onChange }) {
  const [added, setAdded] = useState(false); // so a box that was asked for gets focus
  const boxes = starters.length ? starters : [""];
  const canAdd = boxes.length < LIMITS.botStarters && boxes.at(-1).trim();

  return (
    <Box role="group" aria-labelledby="starters-heading" sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Box>
        <Typography id="starters-heading" variant="body2">Starter questions</Typography>
        <Typography variant="caption" sx={mutedText}>Buttons under the greeting that visitors can click to ask. Optional.</Typography>
      </Box>
      {boxes.map((text, i) => (
        <TextField
          key={i}
          value={text}
          onChange={(e) => onChange(boxes.map((box, j) => (j === i ? e.target.value : box)))}
          placeholder={EXAMPLES[i]}
          autoFocus={added && i === boxes.length - 1}
          slotProps={{ htmlInput: { maxLength: LIMITS.botStarterChars, "aria-label": `Starter question ${i + 1}` } }}
          size="small"
          sx={fieldSx}
        />
      ))}
      {canAdd && (
        <Button
          size="small"
          startIcon={<Add />}
          onClick={() => {
            setAdded(true);
            onChange([...boxes, ""]);
          }}
          sx={{ alignSelf: "flex-start", color: "#b388ff" }}
        >
          Add another
        </Button>
      )}
    </Box>
  );
}

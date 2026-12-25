"use client";

import { Box, ButtonBase, IconButton, Paper, Tooltip, Typography } from "@mui/material";
import { CheckCircle, Close, RadioButtonUnchecked } from "@mui/icons-material";
import { cardSx, mutedText, successText } from "@/app/theme";

// A short checklist for new accounts, in the order that matters. Each step
// takes the owner to where it's done, and ticks itself once it is. Hidden
// once everything is done, or when the owner closes it.
export default function GettingStarted({ steps, onHide }) {
  const done = steps.filter((step) => step.done).length;
  return (
    <Paper component="section" aria-label="Get started" elevation={0} sx={{ ...cardSx, p: 1.5, mb: 2, flexShrink: 0 }}>
      <Box sx={{ display: "flex", alignItems: "center", mb: 0.5 }}>
        <Typography variant="subtitle2" component="h2" sx={{ color: "#b388ff", flexGrow: 1 }}>
          Get started · {done} of {steps.length} done
        </Typography>
        <Tooltip title="Hide">
          <IconButton size="small" onClick={onHide} aria-label="Hide the get started list" sx={mutedText}>
            <Close fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
      <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
        {steps.map((step) => (
          <li key={step.label}>
            <ButtonBase
              onClick={step.onClick}
              sx={{ width: "100%", justifyContent: "flex-start", gap: 1, py: 0.5, px: 0.5, borderRadius: 1, textAlign: "left" }}
            >
              {step.done
                ? <CheckCircle fontSize="small" sx={successText} titleAccess="Done" />
                : <RadioButtonUnchecked fontSize="small" sx={{ color: "#b388ff" }} titleAccess="Not done yet" />}
              <Typography variant="body2" sx={step.done ? { ...mutedText, textDecoration: "line-through" } : { color: "#e1bee7" }}>
                {step.label}
              </Typography>
            </ButtonBase>
          </li>
        ))}
      </Box>
    </Paper>
  );
}

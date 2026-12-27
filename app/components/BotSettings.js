"use client";

import { Box, Button, FormControlLabel, Switch, TextField, Typography } from "@mui/material";
import { cleanBot, parseColor } from "@/app/bot";
import { LIMITS } from "@/app/limits";
import { fieldSx, mutedText, purpleButtonSx } from "@/app/theme";
import LookSettings from "./LookSettings";
import Notice from "./Notice";
import StarterQuestions from "./StarterQuestions";

// A titled part of the form, with a line above all but the first
function Section({ title, note, children }) {
  return (
    <Box
      role="group"
      aria-label={title}
      sx={{ display: "flex", flexDirection: "column", gap: 2, "& + &": { pt: 2, borderTop: "1px solid rgba(255, 255, 255, 0.1)" } }}
    >
      <Box>
        <Typography variant="subtitle2" component="h2" sx={{ color: "#b388ff" }}>{title}</Typography>
        <Typography variant="caption" component="p" sx={mutedText}>{note}</Typography>
      </Box>
      {children}
    </Box>
  );
}

// The "Your bot" tab: who the bot is and what it does when it doesn't know,
// then what's optional: the words visitors read first, and how its chat looks. Edits stay in the form until saved. Until then the chat
// answers with the saved setup, but the preview already shows the new look.
export default function BotSettings({ form, onChange, saved, saving, notice, onSave }) {
  const changed = JSON.stringify(cleanBot(form)) !== JSON.stringify(saved);
  const setField = (field) => (e) => onChange({ ...form, [field]: e.target.value });
  const counter = (field, max) => `${(form[field] || "").length}/${max}`;

  return (
    <Box sx={{
      display: "flex",
      flexDirection: "column",
      gap: 2,
      pt: 1,
      "& input, & textarea, & button": { scrollMarginBlock: "24px 90px" }, // clear of the Save bar when tabbed to
    }}>
      <Section title="About your bot" note="Who it is and how it answers">
        <TextField
          label="Bot name"
          value={form.name}
          onChange={setField("name")}
          slotProps={{ htmlInput: { maxLength: LIMITS.botNameChars } }}
          size="small"
          sx={fieldSx}
        />
        <TextField
          label="Who is your bot?"
          value={form.identity}
          onChange={setField("identity")}
          placeholder="You are the customer support assistant for Acme Bikes. Be friendly and keep answers short."
          helperText={`Its role, its tone, and anything it should always do · ${counter("identity", LIMITS.botIdentityChars)}`}
          slotProps={{ htmlInput: { maxLength: LIMITS.botIdentityChars }, inputLabel: { shrink: true } }}
          multiline
          minRows={3}
          maxRows={8}
          sx={fieldSx}
        />
        <TextField
          label="When it doesn't know the answer"
          value={form.fallback}
          onChange={setField("fallback")}
          placeholder="Say you're not sure, and suggest emailing support@acmebikes.com."
          helperText={`What to do when its knowledge doesn't cover a question · ${counter("fallback", LIMITS.botFallbackChars)}`}
          slotProps={{ htmlInput: { maxLength: LIMITS.botFallbackChars }, inputLabel: { shrink: true } }}
          multiline
          minRows={2}
          maxRows={6}
          sx={fieldSx}
        />
        <FormControlLabel
          control={
            <Switch
              checked={form.onlyNotes}
              onChange={(e) => onChange({ ...form, onlyNotes: e.target.checked })}
              color="secondary"
            />
          }
          label={
            <Box>
              <Typography variant="body2">Answer only from its knowledge</Typography>
              <Typography variant="caption" sx={mutedText}>
                Off: it may also answer general questions from what it already knows.
              </Typography>
            </Box>
          }
          sx={{ mx: 0, alignItems: "flex-start", "& .MuiSwitch-root": { mt: -0.5, ml: -1 } }}
        />
      </Section>
      <Section title="What visitors see first" note="Optional. Invite visitors to chat, and suggest what to ask.">
        <TextField
          label="Message beside the bubble"
          value={form.teaser}
          onChange={setField("teaser")}
          placeholder="Questions? Ask me anything."
          helperText="Invites visitors to open the chat, once per visit"
          slotProps={{ htmlInput: { maxLength: LIMITS.botTeaserChars }, inputLabel: { shrink: true } }}
          size="small"
          sx={fieldSx}
        />
        <TextField
          label="Greeting"
          value={form.greeting}
          onChange={setField("greeting")}
          helperText={`The first message in the chat · ${counter("greeting", LIMITS.botGreetingChars)}`}
          slotProps={{ htmlInput: { maxLength: LIMITS.botGreetingChars } }}
          size="small"
          sx={fieldSx}
        />
        <StarterQuestions starters={form.starters} onChange={(starters) => onChange({ ...form, starters })} />
      </Section>
      <LookSettings form={form} onChange={onChange} />
      {/* Stays in view at the bottom while the form scrolls */}
      <Box sx={{
        position: "sticky",
        bottom: -1, // covers the last pixel of the form behind it
        zIndex: 1,
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        flexWrap: "wrap",
        py: 1.5,
        bgcolor: "#1a1920",
        borderTop: "1px solid rgba(255, 255, 255, 0.1)",
      }}>
        <Button variant="contained" onClick={onSave} disabled={!changed || saving || !parseColor(form.color)} sx={purpleButtonSx}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {changed && (
          <Button onClick={() => onChange(saved)} disabled={saving} sx={mutedText}>
            Undo changes
          </Button>
        )}
        {/* "Saved" goes away once there's something new to save */}
        {(notice?.error || !changed) && <Notice notice={notice} sx={{ flex: 1, minWidth: 160 }} />}
      </Box>
    </Box>
  );
}

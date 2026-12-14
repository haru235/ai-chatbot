"use client";

import { Autocomplete, Box, Button, FormControlLabel, Switch, TextField, Typography } from "@mui/material";
import { cleanBot } from "@/app/bot";
import { LIMITS } from "@/app/limits";
import { LANGUAGE_OPTIONS, SAME_AS_MESSAGE } from "@/app/languages";
import { errorText, fieldSx, mutedText, purpleButtonSx } from "@/app/theme";

// The "Your bot" tab: who the bot is and what it does when it doesn't know.
// Edits stay in the form until saved; the chat always uses the saved setup.
export default function BotSettings({ form, onChange, saved, saving, notice, onSave, language, onLanguageChange }) {
  const changed = JSON.stringify(cleanBot(form)) !== JSON.stringify(saved);
  const setField = (field) => (e) => onChange({ ...form, [field]: e.target.value });
  const counter = (field, max) => `${(form[field] || "").length}/${max}`;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
      <TextField
        label="Bot name"
        value={form.name}
        onChange={setField("name")}
        slotProps={{ htmlInput: { maxLength: LIMITS.botNameChars } }}
        size="small"
        sx={fieldSx}
      />
      <TextField
        label="Greeting"
        value={form.greeting}
        onChange={setField("greeting")}
        helperText={`The first message visitors see · ${counter("greeting", LIMITS.botGreetingChars)}`}
        slotProps={{ htmlInput: { maxLength: LIMITS.botGreetingChars } }}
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
        sx={{ mx: 0, alignItems: "flex-start", "& .MuiSwitch-root": { mt: -0.5 } }}
      />
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Button variant="contained" onClick={onSave} disabled={!changed || saving} sx={purpleButtonSx}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {changed && (
          <Button onClick={() => onChange(saved)} disabled={saving} sx={{ ...mutedText, textTransform: "none" }}>
            Undo changes
          </Button>
        )}
      </Box>
      {notice && (
        <Typography role={notice.error ? "alert" : "status"} variant="body2" sx={notice.error ? errorText : { color: "#b9f6ca" }}>
          {notice.text}
        </Typography>
      )}
      <Autocomplete
        size="small"
        options={LANGUAGE_OPTIONS}
        disableClearable
        isOptionEqualToValue={(option, value) => option.code === value.code}
        getOptionLabel={(option) => option.name}
        value={language}
        onChange={(_, value) => onLanguageChange(value || SAME_AS_MESSAGE)}
        renderInput={(params) => (
          <TextField {...params} label="Reply language" helperText="For trying it out in this preview" sx={fieldSx} />
        )}
        sx={{ mt: 1 }}
      />
    </Box>
  );
}

"use client";

import { useRef, useState } from "react";
import { Box, Button, ButtonBase, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { ExpandLess, ExpandMore, UploadFile } from "@mui/icons-material";
import { parseColor } from "@/app/bot";
import { errorText, fieldSx, mutedText, outlineColor, toggleSx } from "@/app/theme";
import BotAvatar from "./BotAvatar";

const LOGO_SIZE = 128; // pixels; it's shown at 30, so this stays sharp on any screen

// The middle square of an image file, shrunk to LOGO_SIZE, as a data URL small
// enough to save with the bot's setup. Browsers that can't make WebP use PNG.
async function logoFromFile(file) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = LOGO_SIZE;
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, LOGO_SIZE, LOGO_SIZE);
  image.close();
  return canvas.toDataURL("image/webp", 0.9);
}

// A setting with a few choices: [[value, label]]
function Choice({ label, note, value, choices, onChange }) {
  return (
    <Box>
      <Typography variant="body2" sx={{ mb: 0.75 }}>{label}</Typography>
      <ToggleButtonGroup exclusive fullWidth size="small" value={value} onChange={(_, chosen) => chosen && onChange(chosen)} aria-label={label} sx={toggleSx}>
        {choices.map(([choice, text]) => <ToggleButton key={choice} value={choice}>{text}</ToggleButton>)}
      </ToggleButtonGroup>
      {note && <Typography variant="caption" component="p" sx={{ ...mutedText, mt: 0.5 }}>{note}</Typography>}
    </Box>
  );
}

// The "Look" part of the "Your bot" tab: colors, logo and where the bubble
// is. It opens and closes, to keep the form short. The preview shows changes
// right away; visitors get them once saved.
export default function LookSettings({ form, onChange }) {
  const [logoError, setLogoError] = useState("");
  const logoInput = useRef(null);
  const color = parseColor(form.color);
  const [opened, setOpened] = useState(false);
  const open = opened || !color; // a color to fix is what keeps Save off

  const chooseLogo = async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // so the same file can be chosen again
    if (!file) return;
    setLogoError("");
    try {
      const logo = await logoFromFile(file);
      onChange((current) => ({ ...current, logo }));
    } catch (error) {
      console.error("Error reading the logo:", error);
      setLogoError("That picture couldn't be read. Try a PNG, JPG or WebP file.");
    }
  };

  return (
    <Box component="section" aria-labelledby="look-heading" sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2, borderTop: "1px solid rgba(255, 255, 255, 0.1)" }}>
      <ButtonBase
        onClick={() => setOpened(!open)}
        aria-expanded={open}
        aria-labelledby="look-heading"
        sx={{ font: "inherit", justifyContent: "space-between", textAlign: "left", gap: 1, py: 1, my: -1, borderRadius: 1 }}
      >
        <Box>
          <Typography id="look-heading" variant="subtitle2" component="h2" sx={{ color: "#b388ff" }}>Look</Typography>
          <Typography variant="caption" component="p" sx={mutedText}>
            {open ? "The preview shows changes right away. Save to keep them." : "Colors, logo and corner"}
          </Typography>
        </Box>
        {open ? <ExpandLess sx={mutedText} /> : <ExpandMore sx={mutedText} />}
      </ButtonBase>

      {open && (
        <>
          <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
            <Box
              component="input"
              type="color"
              aria-label="Pick a brand color"
              value={color || "#000000"}
              onChange={(e) => onChange({ ...form, color: e.target.value })}
              sx={{ width: 40, height: 40, flexShrink: 0, p: 0.25, bgcolor: "transparent", border: `1px solid ${outlineColor}`, borderRadius: 1, cursor: "pointer", "&:focus-visible": { outline: "2px solid white" } }}
            />
            <TextField
              label="Brand color"
              value={form.color}
              onChange={(e) => onChange({ ...form, color: e.target.value })}
              error={!color}
              helperText={color ? "For the header, buttons and visitors' messages" : "Enter a color code like #1a73e8"}
              slotProps={{ htmlInput: { maxLength: 7, spellCheck: false } }}
              size="small"
              fullWidth
              sx={fieldSx}
            />
          </Box>

          <Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
              <BotAvatar bot={form} size={40} />
              <Button size="small" startIcon={<UploadFile />} onClick={() => logoInput.current.click()} sx={{ color: "#b388ff" }}>
                {form.logo ? "Change logo" : "Add a logo or photo"}
              </Button>
              {form.logo && (
                <Button size="small" onClick={() => onChange({ ...form, logo: "" })} sx={mutedText}>
                  Remove
                </Button>
              )}
              <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseLogo} aria-label="Logo file" hidden />
            </Box>
            <Typography variant="caption" component="p" role={logoError ? "alert" : undefined} sx={{ ...(logoError ? errorText : mutedText), mt: 0.5 }}>
              {logoError || "Shown in a circle, so square pictures work best. Without one, it's the first letter of the bot's name."}
            </Typography>
          </Box>

          <Choice
            label="Chat window"
            note={form.theme === "auto" ? "Light or dark, as each visitor's device is set" : ""}
            value={form.theme}
            choices={[["light", "Light"], ["dark", "Dark"], ["auto", "Automatic"]]}
            onChange={(theme) => onChange({ ...form, theme })}
          />
          <Choice
            label="Corner of the page"
            value={form.side}
            choices={[["left", "Bottom left"], ["right", "Bottom right"]]}
            onChange={(side) => onChange({ ...form, side })}
          />
        </>
      )}
    </Box>
  );
}

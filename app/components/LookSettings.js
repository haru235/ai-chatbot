"use client";

import { useRef, useState } from "react";
import { Box, Button, TextField, Typography } from "@mui/material";
import { UploadFile } from "@mui/icons-material";
import { parseColor } from "@/app/bot";
import { LIMITS } from "@/app/limits";
import { errorText, fieldSx, mutedText, outlineColor } from "@/app/theme";
import BotAvatar from "./BotAvatar";

const LOGO_SIZE = 128; // pixels; it's shown at 30, so this stays sharp on any screen
const STARTER_EXAMPLES = ["What are your opening hours?", "Do you ship abroad?", "How do I return something?"];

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

// The "Look" part of the "Your bot" tab: brand color, logo and starter
// questions. The preview shows changes right away; visitors get them once saved.
export default function LookSettings({ form, onChange }) {
  const [logoError, setLogoError] = useState("");
  const logoInput = useRef(null);
  const color = parseColor(form.color);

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

  const setStarter = (index, text) =>
    onChange({ ...form, starters: STARTER_EXAMPLES.map((_, i) => (i === index ? text : form.starters[i] || "")) });

  return (
    <Box component="section" aria-labelledby="look-heading" sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2, borderTop: "1px solid rgba(255, 255, 255, 0.1)" }}>
      <Box>
        <Typography id="look-heading" variant="subtitle2" component="h2" sx={{ color: "#b388ff" }}>Look</Typography>
        <Typography variant="caption" sx={mutedText}>The preview shows changes right away. Save to keep them.</Typography>
      </Box>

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

      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        <Box>
          <Typography variant="body2">Starter questions</Typography>
          <Typography variant="caption" sx={mutedText}>Buttons under the greeting that visitors can click to ask. Leave them empty for none.</Typography>
        </Box>
        {STARTER_EXAMPLES.map((example, i) => (
          <TextField
            key={example}
            value={form.starters[i] || ""}
            onChange={(e) => setStarter(i, e.target.value)}
            placeholder={example}
            slotProps={{ htmlInput: { maxLength: LIMITS.botStarterChars, "aria-label": `Starter question ${i + 1}` } }}
            size="small"
            sx={fieldSx}
          />
        ))}
      </Box>
    </Box>
  );
}

"use client";

import { useRef, useState } from "react";
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, TextField,
  Typography,
} from "@mui/material";
import { Check, ContentCopy } from "@mui/icons-material";
import { cleanSites, MAX_SITES } from "@/app/embedSites";
import { LIMITS } from "@/app/limits";
import { errorText, fieldSx, mutedText, purpleButtonSx } from "@/app/theme";
import Notice from "./Notice";

const DEFAULT_VISITOR_LIMIT = 10;

// The code an owner pastes into their site
export function embedCode(id) {
  return `<script src="${window.location.origin}/embed.js" data-bot="${id}" async></script>`;
}

function Heading({ children }) {
  return <Typography variant="subtitle2" component="h3" sx={{ color: "#b388ff", mt: 2.5, mb: 0.75 }}>{children}</Typography>;
}

// "Add to your website": turns the owner's bot on or off for their own site,
// gives the code to paste, and sets which sites may show it and how many of
// the account's daily messages one visitor may use. Opened fresh each time,
// so it starts from the saved settings. onSave(changes) saves and returns
// the new settings, or throws with the reason.
export default function EmbedDialog({ embed, hasSavedBot, stale, onSave, onClose }) {
  const [sitesText, setSitesText] = useState((embed?.sites || []).join("\n"));
  const [limitMode, setLimitMode] = useState(embed?.visitorLimit ? "each" : "all");
  const [limitText, setLimitText] = useState(String(embed?.visitorLimit || DEFAULT_VISITOR_LIMIT));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null); // { text, error }
  const [copied, setCopied] = useState(false);
  const codeBox = useRef(null);

  const enabled = Boolean(embed?.enabled);
  const { sites, invalid } = cleanSites(sitesText);
  const limit = Number(limitText);
  const limitValid = limitMode === "all" || (Number.isInteger(limit) && limit >= 1 && limit <= LIMITS.messagesPerDay);
  const visitorLimit = limitMode === "all" ? null : limit;
  const changed = enabled && (sites.join() !== (embed.sites || []).join() || visitorLimit !== (embed.visitorLimit ?? null));

  const save = async (changes, doneText) => {
    setBusy(true);
    setNotice(null);
    try {
      const saved = await onSave(changes);
      setSitesText(saved.sites.join("\n")); // as the server cleaned them, like "shop.com"
      setNotice({ text: doneText });
    } catch (error) {
      setNotice({ text: error.message, error: true });
    } finally {
      setBusy(false);
    }
  };

  // Selects the code, so it can also be copied by hand
  const selectCode = () => {
    const range = document.createRange();
    range.selectNodeContents(codeBox.current);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  };

  // Copies the code. Where the browser refuses the clipboard, the older way
  // copies the selected code instead.
  const copy = async () => {
    let done = false;
    try {
      await navigator.clipboard.writeText(embedCode(embed.id));
      done = true;
    } catch {
      selectCode();
      done = document.execCommand("copy");
    }
    if (done) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      selectCode();
      setNotice({ text: "Couldn't copy here. The code is selected: press Ctrl+C (⌘C on a Mac) to copy it.", error: true });
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="embed-title">
      <DialogTitle id="embed-title" sx={{ color: "#b388ff" }}>Add your bot to your website</DialogTitle>
      <DialogContent>
        {!enabled ? (
          <>
            <Typography variant="body2" sx={{ mb: 1.5 }}>
              Your visitors get the same chat bubble as in the preview, answering from your bot&apos;s knowledge with its
              saved setup. Anyone on a page with the code can chat with it, without signing in. Their questions show in Stats.
            </Typography>
            <Typography variant="body2" sx={mutedText}>
              {hasSavedBot
                ? "You'll get a line of code to paste into your site. You can turn it off again at any time."
                : "Save your bot's setup under \"Your bot\" first."}
            </Typography>
          </>
        ) : (
          <>
            <Heading>1. Paste this code into your site</Heading>
            <Typography variant="body2" sx={{ ...mutedText, mb: 1 }}>
              Put it just before <code>&lt;/body&gt;</code> on each page that should show the bubble. Website builders
              usually have a &quot;custom code&quot; or &quot;embed&quot; setting for this.
            </Typography>
            <Box sx={{ display: "flex", gap: 1, alignItems: "stretch" }}>
              <Box
                component="pre"
                ref={codeBox}
                onClick={selectCode}
                tabIndex={0}
                aria-label="Code to paste into your site"
                sx={{
                  flex: 1, m: 0, p: 1.25, borderRadius: 1, bgcolor: "#121016", border: "1px solid rgba(255, 255, 255, 0.15)",
                  fontSize: 13, whiteSpace: "pre-wrap", wordBreak: "break-all", fontFamily: "ui-monospace, Consolas, monospace",
                }}
              >
                {embedCode(embed.id)}
              </Box>
              <Button
                variant="contained"
                onClick={copy}
                startIcon={copied ? <Check /> : <ContentCopy />}
                sx={{ ...purpleButtonSx, flexShrink: 0, alignSelf: "center" }}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </Box>
            <Typography variant="caption" component="p" sx={{ ...mutedText, mt: 1 }}>
              Changes you save under &quot;Your bot&quot; show on your site right away. Knowledge changes do too.
            </Typography>

            <Heading>2. Daily messages</Heading>
            <Typography variant="body2" sx={{ ...mutedText, mb: 0.5 }}>
              Your account can send {LIMITS.messagesPerDay} messages a day, shared by your site&apos;s visitors and your
              own previews. The count resets at midnight UTC. Until then, the bubble doesn&apos;t show on pages opened after
              they run out.
            </Typography>
            <RadioGroup value={limitMode} onChange={(e) => setLimitMode(e.target.value)} aria-label="Daily messages per visitor">
              <FormControlLabel value="all" control={<Radio color="secondary" />} label="Any visitor can use all of them" />
              <FormControlLabel
                value="each"
                control={<Radio color="secondary" />}
                label={
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    Each visitor can send up to
                    <TextField
                      value={limitText}
                      onChange={(e) => {
                        setLimitText(e.target.value.replace(/\D/g, ""));
                        setLimitMode("each");
                      }}
                      size="small"
                      error={!limitValid}
                      slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 3, "aria-label": "Messages per visitor per day", style: { width: 44, textAlign: "center" } } }}
                      sx={fieldSx}
                    />
                    a day
                  </Box>
                }
              />
            </RadioGroup>
            {!limitValid && (
              <Typography role="alert" variant="body2" sx={errorText}>
                Enter a number from 1 to {LIMITS.messagesPerDay}.
              </Typography>
            )}

            <Heading>3. Where it can appear</Heading>
            <TextField
              value={sitesText}
              onChange={(e) => setSitesText(e.target.value)}
              placeholder={"yourwebsite.com"}
              multiline
              minRows={2}
              maxRows={5}
              fullWidth
              size="small"
              error={invalid.length > 0}
              helperText={invalid.length
                ? `"${invalid[0]}" isn't a website address. Enter one like example.com.`
                : `One per line, up to ${MAX_SITES}. Subdomains such as www are included. Leave empty to allow any site, but then anyone who copies the code can use your messages.`}
              slotProps={{ htmlInput: { "aria-label": "Websites that can show your bot" } }}
              sx={fieldSx}
            />
          </>
        )}

        {stale && enabled && !notice && (
          <Typography role="alert" variant="body2" sx={{ ...errorText, mt: 2 }}>
            Your site still shows your previous setup. Press Save to update it.
          </Typography>
        )}
        <Notice notice={notice} sx={{ mt: 2 }} />
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
        {enabled && (
          <Button
            onClick={() => save({ enabled: false }, "Turned off. The bubble no longer shows on your site; turn it on again to bring it back with the same code.")}
            disabled={busy}
            sx={{ ...errorText, mr: "auto" }}
          >
            Turn off
          </Button>
        )}
        <Button onClick={onClose} sx={mutedText}>{enabled ? "Close" : "Cancel"}</Button>
        {enabled ? (
          <Button
            variant="contained"
            onClick={() => save({ sites, visitorLimit }, "Saved.")}
            disabled={busy || !(changed || stale) || invalid.length > 0 || !limitValid}
            sx={purpleButtonSx}
          >
            {busy ? "Saving…" : "Save"}
          </Button>
        ) : (
          <Button
            variant="contained"
            onClick={() => save({ enabled: true }, "Turned on. Copy the code above into your site.")}
            disabled={busy || !hasSavedBot}
            sx={purpleButtonSx}
          >
            {busy ? "Turning on…" : "Turn on"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

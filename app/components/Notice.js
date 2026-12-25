import { Typography } from "@mui/material";
import { errorText, successText } from "@/app/theme";

// A short message after an action: { text, error }. Errors are announced to
// screen readers right away, other news politely.
export default function Notice({ notice, sx }) {
  if (!notice) return null;
  return (
    <Typography role={notice.error ? "alert" : "status"} variant="body2" sx={{ ...sx, ...(notice.error ? errorText : successText) }}>
      {notice.text}
    </Typography>
  );
}

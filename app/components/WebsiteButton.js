import { Button } from "@mui/material";
import { Check, Code } from "@mui/icons-material";
import { purpleButtonSx } from "@/app/theme";

// Opens the dialog for putting the bot on the owner's own website. It stands
// out until that's done.
export default function WebsiteButton({ enabled, onClick, sx }) {
  return (
    <Button
      variant={enabled ? "outlined" : "contained"}
      startIcon={enabled ? <Check /> : <Code />}
      onClick={onClick}
      sx={{ whiteSpace: "nowrap", ...(enabled ? {} : purpleButtonSx), ...sx }}
    >
      {enabled ? "On your website" : "Add to your website"}
    </Button>
  );
}

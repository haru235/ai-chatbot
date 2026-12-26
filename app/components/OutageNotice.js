import { Box, Typography } from "@mui/material";

// Tells the owner that no bot can answer, because OpenAI refuses requests for
// lack of budget. `since` is when it last did. hidesBubble is for owners with
// a bot on their website.
export default function OutageNotice({ since, hidesBubble }) {
  const time = new Date(since).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return (
    <Box sx={{ px: { xs: 2, sm: 3 }, py: 1.5, bgcolor: "rgba(255, 183, 77, 0.12)", borderBottom: "1px solid rgba(255, 183, 77, 0.4)" }}>
      <Typography role="status" variant="body2">
        <strong>Bots can&apos;t answer right now.</strong> ConvoCraft&apos;s OpenAI budget is used up (last refused {time}).
        {hidesBubble && " The bubble on your website is hidden, and comes back by itself."}
        {" "}Messages that got no answer don&apos;t count toward your daily limit.
      </Typography>
    </Box>
  );
}

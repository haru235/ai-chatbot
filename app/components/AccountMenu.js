"use client";

import { useState } from "react";
import { Box, Button, Divider, ListItemIcon, Menu, MenuItem } from "@mui/material";
import { ArrowDropDown, DeleteForeverOutlined, Logout, PrivacyTipOutlined } from "@mui/icons-material";
import ConfirmDialog from "./ConfirmDialog";

// The signed-in user's name, with everything about the account in its menu.
// Deleting the account asks for confirmation first.
export default function AccountMenu({ name, onSignOut, onDeleteAccount }) {
  const [anchor, setAnchor] = useState(null); // the element the menu opens from
  const [confirming, setConfirming] = useState(false);
  const choose = (action) => () => {
    setAnchor(null);
    action();
  };

  return (
    <>
      <Button
        onClick={(e) => setAnchor(e.currentTarget)}
        endIcon={<ArrowDropDown />}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        sx={{ bgcolor: "rgba(156, 39, 176, 0.2)", color: "white", borderRadius: 4, px: 1.5 }}
      >
        {/* Just the name on phones, so it fits beside the title */}
        <Box component="span" sx={{ display: { xs: "none", sm: "inline" }, whiteSpace: "pre" }}>Hello, </Box>
        <Box component="span" sx={{ maxWidth: { xs: 130, sm: 260 }, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</Box>
      </Button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <MenuItem onClick={choose(onSignOut)}>
          <ListItemIcon><Logout fontSize="small" /></ListItemIcon>
          Sign out
        </MenuItem>
        {/* In a new tab, so unsaved changes to the bot aren't lost */}
        <MenuItem component="a" href="/privacy" target="_blank" onClick={() => setAnchor(null)}>
          <ListItemIcon><PrivacyTipOutlined fontSize="small" /></ListItemIcon>
          Privacy
        </MenuItem>
        <Divider />
        <MenuItem onClick={choose(() => setConfirming(true))} sx={{ color: "#ff8a80" }}>
          <ListItemIcon><DeleteForeverOutlined fontSize="small" sx={{ color: "#ff8a80" }} /></ListItemIcon>
          Delete my account…
        </MenuItem>
      </Menu>

      <ConfirmDialog
        open={confirming}
        title="Delete your account?"
        confirmLabel="Delete account"
        danger
        onConfirm={() => {
          setConfirming(false);
          onDeleteAccount();
        }}
        onCancel={() => setConfirming(false)}
      >
        Your bot setup, everything in its knowledge, your chat history, your stats and your ConvoCraft sign-in will be deleted.
        Google will ask you to confirm it&apos;s you first. This can&apos;t be undone.
      </ConfirmDialog>
    </>
  );
}

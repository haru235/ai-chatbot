import { useEffect, useRef, useState } from "react";

const CLOSE_MS = 160; // as long as the closing animations in ChatWindow.js and public/embed.js

// Lets the chat animate before it's gone: startClosing() makes `closing` true
// for that long, then calls onClosed. Right away for people who prefer
// reduced motion.
export default function useClosing(onClosed) {
  const [closing, setClosing] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const startClosing = () => {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onClosed();
    setClosing(true);
    timer.current = setTimeout(() => {
      setClosing(false);
      onClosed();
    }, CLOSE_MS);
  };
  return [closing, startClosing];
}

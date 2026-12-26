import { useEffect, useState } from "react";

// The part of the screen left above a phone's on-screen keyboard, as
// { top, height } in pixels, or null while no keyboard is open. The keyboard
// covers the page without resizing it, and the browser slides the page up to
// show the text box, so something full screen has to be fitted to what's left.
// In a frame it's always null: there, public/embed.js fits the frame.
export default function useKeyboardSpace() {
  const [space, setSpace] = useState(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const update = () => {
      // Zooming in also shrinks the visible part, but isn't a keyboard
      const open = Math.abs(view.scale - 1) < 0.01 && view.height < window.innerHeight - 1;
      setSpace(open ? { top: view.offsetTop, height: view.height } : null);
    };
    update();
    view.addEventListener("resize", update);
    view.addEventListener("scroll", update);
    return () => {
      view.removeEventListener("resize", update);
      view.removeEventListener("scroll", update);
    };
  }, []);
  return space;
}

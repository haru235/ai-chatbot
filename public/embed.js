/*
 * ConvoCraft chat bubble. Owners add it to their website with:
 *   <script src="https://<this site>/embed.js" data-bot="<code>" async></script>
 * It adds a frame in a bottom corner, the one the owner chose, that shows their bot's bubble,
 * and grows into the chat when a visitor opens it.
 */
(function () {
  var script = document.currentScript;
  var id = script && script.getAttribute("data-bot");
  if (!id || window.convocraftLoaded) return;
  window.convocraftLoaded = true;

  var origin = new URL(script.src, location.href).origin;
  var frame = document.createElement("iframe");
  frame.src = origin + "/embed/" + encodeURIComponent(id);
  frame.title = "Chat";
  frame.setAttribute("allow", "clipboard-write");
  var base = "position:fixed;border:0;margin:0;padding:0;z-index:2147483000;background:transparent;color-scheme:normal;max-width:100%;max-height:100%;";
  var state = "hidden"; // until the frame says it has a bot to show
  var side = "right"; // or "left", as the frame says

  function layout() {
    var size;
    var gap = side + (state === "open" ? ":16px;" : ":0;");
    if (state === "open" && window.innerWidth < 600) {
      // Full screen, or what a phone's keyboard leaves of it. The keyboard covers
      // the page without resizing it, and the browser slides the page up to show
      // the message box, which would push the top of the chat off the screen.
      // (Zooming in also shrinks the visible part, but isn't a keyboard.)
      var view = window.visualViewport;
      size = view && Math.abs(view.scale - 1) < 0.01 && view.height < window.innerHeight - 1
        ? "left:0;top:" + view.offsetTop + "px;width:100%;height:" + view.height + "px;"
        : "left:0;bottom:0;width:100%;height:100%;";
    } else if (state === "open") {
      size = gap + "bottom:16px;width:400px;height:" + Math.min(640, window.innerHeight - 32) + "px;"
        + "border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,0.3);";
    } else if (state === "closed") {
      size = gap + "bottom:0;width:88px;height:88px;";
    } else {
      size = gap + "bottom:0;width:0;height:0;";
    }
    frame.style.cssText = base + "transform-origin:bottom " + side + ";" + size;
  }

  // The chat grows out of the bubble's corner, and back into it. The whole
  // frame moves, not the chat inside it, so its shadow and rounded corners
  // move along.
  var small = { opacity: 0, transform: "translateY(16px) scale(0.9)" };
  var full = { opacity: 1, transform: "none" };
  var animation = null;
  function animate(from, to, options) {
    if (!frame.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (animation) animation.cancel();
    animation = frame.animate([from, to], options);
  }

  // The bubble's hover text, beside it. The frame says when, as only it sees
  // the mouse over the bubble. Screen readers get it from the button itself.
  // The page seeing the mouse move means it's off the bubble, so that hides
  // the text too, in case the frame missed the mouse leaving.
  var label = document.createElement("div");
  label.setAttribute("aria-hidden", "true");
  function hideLabel() {
    label.remove();
    document.removeEventListener("pointermove", hideLabel);
  }
  function showLabel(text) {
    if (teaser) return; // it's in the same place
    label.textContent = text;
    label.style.cssText = "position:fixed;" + side + ":82px;bottom:44px;transform:translateY(50%);z-index:2147483000;"
      + "box-sizing:border-box;max-width:min(260px,calc(100% - 98px));overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"
      + "padding:6px 10px;border-radius:8px;background:#333;color:#fff;font:13px/1.4 system-ui,sans-serif;pointer-events:none;";
    document.body.appendChild(label);
    document.addEventListener("pointermove", hideLabel);
  }

  // The owner's message beside the bubble, inviting visitors to open the chat.
  // It's on the page, not in the frame, so it covers no more of it than it has
  // to. "all:initial" keeps the site's own button styles out of it, and
  // "outline:revert" keeps the browser's ring around the focused one.
  var teaser = null;
  function hideTeaser() {
    if (teaser) teaser.remove();
    teaser = null;
  }
  function teaserButton(style, onClick) {
    var button = document.createElement("button");
    button.type = "button";
    button.style.cssText = "all:initial;outline:revert;cursor:pointer;color:inherit;border-radius:12px;" + style;
    button.addEventListener("click", onClick);
    teaser.appendChild(button);
    return button;
  }
  function showTeaser(text, dark) {
    hideTeaser();
    hideLabel();
    teaser = document.createElement("div");
    teaser.style.cssText = "all:initial;position:fixed;" + side + ":84px;bottom:44px;transform:translateY(50%);z-index:2147483000;"
      + "box-sizing:border-box;display:flex;align-items:flex-start;max-width:min(260px,calc(100% - 100px));border-radius:12px;"
      + "font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,0.25);"
      + (dark ? "background:#1e1e1e;color:#fff;" : "background:#fff;color:#1f1f1f;");
    teaserButton("font:inherit;padding:10px 0 10px 14px;min-width:0;overflow-wrap:anywhere;", function () {
      hideTeaser();
      frame.contentWindow.postMessage({ convocraft: "open" }, "*");
    }).textContent = text;
    var close = teaserButton("font:18px/20px system-ui,sans-serif;padding:10px 12px;flex-shrink:0;", hideTeaser);
    close.textContent = "\u00d7";
    close.setAttribute("aria-label", "Close message");
    document.body.appendChild(teaser);
    if (teaser.animate) teaser.animate([{ opacity: 0 }, { opacity: 1 }], 200);
  }

  // A link in a reply to a page of this same site: goes there in this tab, or
  // scrolls if it's on this page. "www." or not doesn't matter.
  function followLink(href) {
    var url;
    try { url = new URL(href); } catch { return; }
    var bare = function (host) { return host.replace(/^www\./, ""); };
    if (!/^https?:$/.test(url.protocol) || bare(url.host) !== bare(location.host)) return;
    if (url.pathname !== location.pathname || url.search !== location.search) {
      location.href = location.origin + url.pathname + url.search + url.hash;
    } else if (!url.hash) {
      window.scrollTo(0, 0);
    } else if (url.hash !== location.hash) {
      location.hash = url.hash;
    } else { // already in the address, so setting it again wouldn't scroll
      var target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (target) target.scrollIntoView();
    }
  }

  // Only this script's own frame can change its size. That's checked by which
  // window sent the message, not by its address: if this site later moves to
  // a new domain and redirects the old one, the frame ends up on the new
  // address, and code pasted with the old one keeps working.
  window.addEventListener("message", function (event) {
    if (event.source !== frame.contentWindow) return;
    var next = event.data && event.data.convocraft;
    // The frame says "closed" once this is over; it stays faded out until then
    if (next === "closing" && state === "open") animate(full, small, { duration: 160, easing: "ease-in", fill: "forwards" });
    if (next === "open" || next === "closed" || next === "hidden") {
      // Not when a chat left open on the last page comes back ("hidden" to "open")
      var clicked = state === "closed" && next === "open";
      state = next;
      side = event.data.side === "left" ? "left" : "right";
      layout();
      hideLabel();
      if (state !== "closed") hideTeaser();
      if (animation) animation.cancel();
      if (clicked) animate(small, full, { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    }
    var link = event.data && event.data.convocraftLink;
    if (typeof link === "string") {
      if (window.innerWidth < 600) { // the chat covers the page: close it first
        frame.contentWindow.postMessage({ convocraft: "close" }, "*");
        setTimeout(followLink, 250, link);
      } else followLink(link);
    }
    var text = event.data && event.data.convocraftLabel;
    if (text === "") hideLabel();
    else if (typeof text === "string" && state === "closed") showLabel(text);
    var invite = event.data && event.data.convocraftTeaser;
    if (typeof invite === "string" && state === "closed") showTeaser(invite, event.data.dark === true);
  });
  window.addEventListener("resize", layout);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", layout);
    window.visualViewport.addEventListener("scroll", layout);
  }

  layout();
  if (document.body) document.body.appendChild(frame);
  else document.addEventListener("DOMContentLoaded", function () { document.body.appendChild(frame); });
})();

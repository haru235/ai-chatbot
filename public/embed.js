/*
 * ConvoCraft chat bubble. Owners add it to their website with:
 *   <script src="https://<this site>/embed.js" data-bot="<code>" async></script>
 * It adds a frame in the bottom-right corner that shows their bot's bubble,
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

  function layout() {
    var size;
    if (state === "open" && window.innerWidth < 600) {
      size = "right:0;bottom:0;width:100%;height:100%;";
    } else if (state === "open") {
      size = "right:16px;bottom:16px;width:400px;height:" + Math.min(640, window.innerHeight - 32) + "px;"
        + "border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,0.3);";
    } else if (state === "closed") {
      size = "right:0;bottom:0;width:88px;height:88px;";
    } else {
      size = "right:0;bottom:0;width:0;height:0;";
    }
    frame.style.cssText = base + size;
  }

  // Only this script's own frame can change its size. That's checked by which
  // window sent the message, not by its address: if this site later moves to
  // a new domain and redirects the old one, the frame ends up on the new
  // address, and code pasted with the old one keeps working.
  window.addEventListener("message", function (event) {
    if (event.source !== frame.contentWindow) return;
    var next = event.data && event.data.convocraft;
    if (next === "open" || next === "closed" || next === "hidden") {
      state = next;
      layout();
    }
  });
  window.addEventListener("resize", layout);

  layout();
  if (document.body) document.body.appendChild(frame);
  else document.addEventListener("DOMContentLoaded", function () { document.body.appendChild(frame); });
})();

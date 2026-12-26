import { createServer } from "node:http";

// A made-up customer's website with the chat bubble on it, for the browser
// tests: http://127.0.0.1:<port>/?bot=<code>. It's on another address than the
// app (localhost), as a real one would be.
const [port, app] = process.argv.slice(2);

createServer((req, res) => {
  const bot = new URL(req.url, "http://site").searchParams.get("bot")?.replace(/[^\w-]/g, "") || "";
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(`<!doctype html>
<html lang="en">
  <head><title>Pine Street Cafe</title><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body>
    <h1>Pine Street Cafe</h1>
    <div style="height: 2500px"></div>
    <h2 id="contact">Contact us</h2>
    <script src="${app}/embed.js" data-bot="${bot}" async></script>
  </body>
</html>`);
}).listen(Number(port), "127.0.0.1");

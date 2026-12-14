import axios from "axios";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { UserError } from "@/app/api/errors";

// Fetches a web page that a user asked to add, with limits so an address can't
// tie up the server or reach private networks:
// - web pages only (text/html), at most 2 MB, within 15 seconds
// - at most 3 redirects, each checked like the first address
// - never a private, loopback or link-local address (like 127.0.0.1, 10.x.x.x
//   or 169.254.169.254), checked on the address each connection actually uses

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 3;

// Address ranges that aren't the public internet. BlockList also matches
// IPv4-mapped IPv6 addresses (like ::ffff:127.0.0.1) against the IPv4 ranges.
const blocked = new net.BlockList();
[
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
].forEach(([address, prefix]) => blocked.addSubnet(address, prefix, "ipv4"));
[
  ["::", 128], ["::1", 128], ["64:ff9b::", 96],
  ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["2001:db8::", 32],
].forEach(([address, prefix]) => blocked.addSubnet(address, prefix, "ipv6"));

// True for an IP address on the public internet.
export function isPublicAddress(address) {
  const family = net.isIP(address);
  if (!family) return false;
  return !blocked.check(address, family === 4 ? "ipv4" : "ipv6");
}

const privateAddressError = () =>
  Object.assign(new UserError("That address is on a private network, so it can't be added."), { code: "EPRIVATE" });

// Resolves a host name like the system does, but refuses private addresses.
// The connection uses exactly the address checked here, so a name can't
// resolve to a public address for the check and a private one for the request.
function safeLookup(hostname, options, callback) {
  if (typeof options === "function") [callback, options] = [options, {}];
  if (typeof options === "number") options = { family: options };
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    if (!addresses.length || addresses.some((a) => !isPublicAddress(a.address))) {
      return callback(privateAddressError());
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

const httpAgent = new http.Agent({ lookup: safeLookup });
const httpsAgent = new https.Agent({ lookup: safeLookup });

// Rejects anything but http(s), and IP addresses written straight into the
// address (those connect without a lookup, so safeLookup never sees them).
function checkAddress(protocol, hostname) {
  if (protocol !== "http:" && protocol !== "https:") {
    throw new UserError("Only http:// and https:// addresses can be added.");
  }
  const host = String(hostname || "").replace(/^\[|\]$/g, "");
  if (net.isIP(host) && !isPublicAddress(host)) throw privateAddressError();
}

// The HTML of a public web page, or an error with a message for the user.
export async function fetchWebPage(url) {
  const address = new URL(url);
  checkAddress(address.protocol, address.hostname);

  let response;
  try {
    response = await axios.get(address.href, {
      httpAgent,
      httpsAgent,
      proxy: false,
      timeout: TIMEOUT_MS,
      signal: AbortSignal.timeout(TIMEOUT_MS), // caps the whole download, not just each pause
      maxContentLength: MAX_BYTES,
      maxRedirects: MAX_REDIRECTS,
      beforeRedirect: (options) => checkAddress(options.protocol, options.hostname),
      responseType: "text",
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": "Mozilla/5.0 (compatible; ConvoCraft/1.0)",
      },
    });
  } catch (error) {
    throw new UserError(describeFetchError(error));
  }

  const type = String(response.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
  if (type !== "text/html" && type !== "application/xhtml+xml") {
    throw new UserError(`That address isn't a web page${type ? ` (it's ${type})` : ""}.`);
  }
  return response.data;
}

// A short, plain explanation of why a page couldn't be fetched.
function describeFetchError(error) {
  const code = error.code || error.cause?.code;
  // A refused redirect arrives wrapped as a redirect failure, with our message inside
  if (code === "EPRIVATE" || /private network/.test(error.message)) return privateAddressError().message;
  if (/only http/i.test(error.message)) return error.message;
  if (/maxContentLength/i.test(error.message)) return "That page is too large to add (over 2 MB).";
  if (code === "ECONNABORTED" || code === "ERR_CANCELED" || error.name === "AbortError" || error.name === "TimeoutError") {
    return "The website took too long to respond.";
  }
  if (/max(imum)? ?redirects/i.test(error.message) || code === "ERR_FR_TOO_MANY_REDIRECTS") {
    return "That address redirects too many times.";
  }
  if (error.response) return `The website responded with an error (${error.response.status}).`;
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "That website couldn't be found. Check the address.";
  console.error("Fetching a web page failed:", error);
  return "That website couldn't be reached.";
}

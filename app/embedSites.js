// The websites an owner allows to show their bot. Shared by the page (the
// "Add to your website" dialog) and the server, which turns the list into the
// embed page's frame-ancestors rule, so browsers refuse to show the bot on
// any other site.

export const MAX_SITES = 10;

// A site as typed ("https://www.Example.com/contact", "shop.example.com",
// "localhost:3000") as a host with an optional port, like "example.com", or
// null if it isn't one. "www." is dropped: subdomains are always included.
export function parseSite(value) {
  const site = String(value ?? "").trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "") // the scheme
    .replace(/[/?#].*$/, "") // a path, query or fragment
    .replace(/\.$/, "") // a trailing dot
    .replace(/^(\*|www)\.(?=.+\.)/, ""); // "*.example.com" or "www.example.com": subdomains are always included
  const host = /^(localhost|[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+)(:\d{1,5})?$/;
  return host.test(site) ? site : null;
}

// The valid, distinct sites from a list (or text with one per line, or
// separated by commas or spaces), at most MAX_SITES. `invalid` lists what
// wasn't a site, to tell the owner.
export function cleanSites(input) {
  const items = Array.isArray(input) ? input : String(input ?? "").split(/[\s,]+/);
  const sites = [];
  const invalid = [];
  for (const item of items) {
    if (typeof item !== "string" || !item.trim()) continue;
    const site = parseSite(item);
    if (!site) invalid.push(item.trim());
    else if (!sites.includes(site)) sites.push(site);
  }
  return { sites: sites.slice(0, MAX_SITES), invalid };
}

// The frame-ancestors value for the embed page: the listed sites over http or
// https, with their subdomains (not for localhost or a numeric address), or
// any site when the list is empty.
export function frameAncestors(sites) {
  if (!sites?.length) return "*";
  return sites.flatMap((site) => {
    const sources = [`https://${site}`, `http://${site}`];
    const host = site.replace(/:\d+$/, "");
    if (host !== "localhost" && !/^[\d.]+$/.test(host)) sources.push(`https://*.${site}`, `http://*.${site}`);
    return sources;
  }).join(" ");
}

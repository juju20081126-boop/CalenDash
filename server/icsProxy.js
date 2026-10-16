/**
 * Local relay for calendar feeds: GET /api/ics?url=<ics link>
 *
 * Google, Outlook and iCloud don't send CORS headers on their .ics links, so a
 * page can't fetch them directly. CalenDash's own local server fetches the
 * feed instead and hands the text back to the page. Nothing is stored here.
 *
 * Because this endpoint makes requests on the user's behalf, it is locked down:
 * - The request must carry "X-CalenDash: 1". Other websites can't add that
 *   header to a request aimed at localhost without a CORS preflight, which this
 *   endpoint never approves.
 * - The Host header must be localhost, which defeats DNS-rebinding pages that
 *   would otherwise look same-origin.
 * - Feeds may only come from public internet addresses. The address check runs
 *   inside the socket's DNS lookup (and again on every redirect hop), so a
 *   hostname can't pass the check and then connect somewhere private.
 */
import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";

const MAX_BYTES = 15 * 1024 * 1024;
const TIMEOUT_MS = 20000;
const MAX_REDIRECTS = 5;

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** True when the Host header names this machine (any port). */
export function isLocalHostHeader(host) {
  if (!host) return false;
  const value = host.trim().toLowerCase();
  const name = value.startsWith("[") ? value.slice(0, value.indexOf("]") + 1) : value.split(":")[0];
  return LOCAL_HOSTNAMES.has(name);
}

const blocked = new net.BlockList();
// IPv4: "this network", private, CGNAT, loopback, link-local, test/benchmark,
// multicast and reserved ranges.
for (const [addr, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
]) blocked.addSubnet(addr, prefix, "ipv4");
// IPv6: unspecified, loopback, unique-local, link-local, multicast.
blocked.addAddress("::", "ipv6");
blocked.addAddress("::1", "ipv6");
for (const [addr, prefix] of [["fc00::", 7], ["fe80::", 10], ["ff00::", 8]]) blocked.addSubnet(addr, prefix, "ipv6");

/** True for loopback, private, link-local and other non-public addresses. */
export function isBlockedAddress(address) {
  let ip = String(address).replace(/^\[|\]$/g, "");
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) ip = mapped[1];
  const family = net.isIP(ip);
  if (family === 4) return blocked.check(ip, "ipv4");
  if (family === 6) return blocked.check(ip, "ipv6");
  return true; // not an IP at all: refuse
}

function blockedError() {
  const err = new Error("blocked-address");
  err.code = "EBLOCKED";
  return err;
}

/** dns.lookup replacement used by the socket itself, so the checked IP is the one dialed. */
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true, family: options?.family || 0 }, (err, addresses) => {
    if (err) return callback(err);
    if (!addresses.length || addresses.some((a) => isBlockedAddress(a.address))) return callback(blockedError());
    if (options?.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}

function request(url, signal) {
  return new Promise((resolve, reject) => {
    // Literal IPs skip DNS lookup entirely, so check them here.
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, "")) && isBlockedAddress(url.hostname)) {
      reject(blockedError());
      return;
    }
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.get(url, {
      lookup: safeLookup,
      signal,
      headers: { Accept: "text/calendar, text/plain, */*", "User-Agent": "CalenDash (local calendar sync)" },
    }, resolve);
    req.on("error", reject);
  });
}

async function fetchFeed(start, signal) {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await request(url, signal);
    const status = res.statusCode || 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume();
      const next = new URL(res.headers.location, url);
      if (next.protocol !== "https:" && next.protocol !== "http:") throw new Error("bad-redirect");
      url = next;
      continue;
    }
    return res;
  }
  throw new Error("too-many-redirects");
}

async function readCapped(res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of res) {
    size += chunk.length;
    if (size > MAX_BYTES) {
      res.destroy();
      throw new Error("too-large");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendError(res, status, message) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify({ error: message }));
}

function describe(err) {
  if (err?.code === "EBLOCKED") return [400, "That link points to a private or local network address, which CalenDash won't fetch."];
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return [502, "The calendar server took too long to answer."];
  if (err?.code === "ENOTFOUND") return [502, "Couldn't find that calendar server. Check the link."];
  if (err?.message === "too-large") return [502, "That calendar is too large to sync (over 15 MB)."];
  if (err?.message === "too-many-redirects" || err?.message === "bad-redirect") return [502, "That link redirects too many times or somewhere unexpected."];
  return [502, "Couldn't reach that calendar server. Check your internet connection and the link."];
}

async function handle(req, res) {
  if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
  if (req.headers["x-calendash"] !== "1" || !isLocalHostHeader(req.headers.host)) {
    return sendError(res, 403, "Forbidden");
  }

  const raw = new URL(req.url, "http://localhost").searchParams.get("url") || "";
  let target;
  try {
    target = new URL(raw.trim().replace(/^webcals?:\/\//i, "https://"));
  } catch {
    return sendError(res, 400, "That doesn't look like a link.");
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") {
    return sendError(res, 400, "Calendar links must start with https://, http:// or webcal://");
  }

  let upstream;
  let text;
  try {
    upstream = await fetchFeed(target, AbortSignal.timeout(TIMEOUT_MS));
    const status = upstream.statusCode || 0;
    if (status < 200 || status >= 300) {
      upstream.resume();
      const hint = status === 404 || status === 403 || status === 401 ? " The link may be private, expired or reset." : "";
      return sendError(res, 502, `The calendar server answered ${status}.${hint}`);
    }
    text = await readCapped(upstream);
  } catch (err) {
    const [status, message] = describe(err);
    return sendError(res, status, message);
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(text);
}

export function createIcsHandler() {
  return (req, res) => {
    handle(req, res).catch(() => sendError(res, 500, "Unexpected error while syncing."));
  };
}

export function icsProxy() {
  const handler = createIcsHandler();
  const mount = (server) => {
    server.middlewares.use("/api/ics", handler);
  };
  return {
    name: "calendash-ics-proxy",
    configureServer: mount,
    configurePreviewServer: mount,
  };
}

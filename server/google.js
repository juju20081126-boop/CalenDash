/**
 * Google Calendar connection for CalenDash's local server.
 *
 * - Sign-in uses OAuth 2.0 for installed apps: Authorization Code + PKCE with a
 *   loopback redirect (http://localhost:<port>/api/google/callback).
 * - The refresh token is stored on this computer only, in
 *   .calendash/google-token.json (gitignored). The page never sees it.
 * - The page talks to /api/google/* and this server calls Google with a fresh
 *   access token. Only the user's primary calendar is touched.
 *
 * Credentials (from a Google Cloud "Desktop app" OAuth client) are read from
 * GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env.local, or from a
 * google-oauth.json file (the JSON Google lets you download) in the project
 * folder. They're re-read on demand, so adding them needs no restart.
 */
import fs from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { isLocalHostHeader } from "./icsProxy.js";

const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.events"];
const CAL_SCOPE = "https://www.googleapis.com/auth/calendar.events";
const AUTH_TTL_MS = 10 * 60 * 1000;
const MAX_BODY = 64 * 1024;
const EVENT_ID = /^[a-zA-Z0-9_-]{1,1024}$/;
const LIST_FIELDS = "items(id,status,summary,description,location,start,end,updated,colorId,recurringEventId),nextPageToken";

const DEFAULTS = {
  authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenUrl: "https://oauth2.googleapis.com/token",
  revokeUrl: "https://oauth2.googleapis.com/revoke",
  apiBase: "https://www.googleapis.com/calendar/v3",
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const b64url = (buf) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function page(res, title, message, script = "") {
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  res.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f2f2f1;color:#131313}
main{background:#fff;border-radius:20px;padding:28px 32px;max-width:420px;box-shadow:0 8px 30px rgba(0,0,0,.08)}h1{font-size:19px;margin:0 0 6px}p{margin:0;color:#5f5f66}</style></head>
<body><main><h1>${esc(title)}</h1><p>${esc(message)}</p></main>${script}</body></html>`);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "Request too large.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
}

/** Keep only the fields CalenDash writes, with sane sizes. */
function cleanEvent(body) {
  const out = {};
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : undefined);
  const when = (v) => {
    if (!v || typeof v !== "object") return undefined;
    if (typeof v.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.date)) return { date: v.date };
    if (typeof v.dateTime === "string" && !Number.isNaN(Date.parse(v.dateTime))) {
      return { dateTime: v.dateTime, ...(typeof v.timeZone === "string" ? { timeZone: v.timeZone.slice(0, 64) } : {}) };
    }
    return undefined;
  };
  if (body.summary !== undefined) out.summary = str(body.summary, 500) ?? "";
  if (body.description !== undefined) out.description = str(body.description, 8000) ?? "";
  if (body.location !== undefined) out.location = str(body.location, 500) ?? "";
  if (body.colorId !== undefined && /^(?:[1-9]|1[01])$/.test(String(body.colorId))) out.colorId = String(body.colorId);
  const start = when(body.start);
  const end = when(body.end);
  if (start) out.start = start;
  if (end) out.end = end;
  return out;
}

export function createGoogleHandler(options = {}) {
  const root = options.root || process.cwd();
  const urls = {
    authUrl: options.authUrl || DEFAULTS.authUrl,
    tokenUrl: options.tokenUrl || DEFAULTS.tokenUrl,
    revokeUrl: options.revokeUrl || DEFAULTS.revokeUrl,
    apiBase: options.apiBase || DEFAULTS.apiBase,
  };
  const tokenFile = path.join(options.tokenDir || path.join(root, ".calendash"), "google-token.json");
  const pendingAuth = new Map(); // state -> { verifier, redirectUri, created }

  function credentials() {
    if (options.clientId && options.clientSecret) return { id: options.clientId, secret: options.clientSecret };
    const file = path.join(root, "google-oauth.json");
    if (existsSync(file)) {
      try {
        const json = JSON.parse(readFileSync(file, "utf8"));
        const c = json.installed || json.web || json;
        if (c.client_id && c.client_secret) return { id: c.client_id, secret: c.client_secret };
      } catch { /* malformed file: treat as not configured */ }
    }
    if (options.builtinCredentials) {
      const b = options.builtinCredentials;
      const id = b.id || b.client_id;
      const secret = b.secret || b.client_secret;
      if (id && secret) return { id, secret };
    }
    if (options.builtinClientId && options.builtinClientSecret) {
      return { id: options.builtinClientId, secret: options.builtinClientSecret };
    }
    const builtinCandidates = [
      options.builtinFile,
      path.join(options.appRoot || root, "electron", "google-client.json"),
      path.join(process.cwd(), "electron", "google-client.json"),
    ].filter(Boolean);
    for (const bf of builtinCandidates) {
      if (existsSync(bf)) {
        try {
          const json = JSON.parse(readFileSync(bf, "utf8"));
          const c = json.installed || json.web || json;
          const id = c.client_id || c.id;
          const secret = c.client_secret || c.secret;
          if (id && secret) return { id, secret };
        } catch { /* malformed file */ }
      }
    }
    return null;
  }

  async function readToken() {
    try {
      return JSON.parse(await fs.readFile(tokenFile, "utf8"));
    } catch {
      return null;
    }
  }

  async function writeToken(token) {
    await fs.mkdir(path.dirname(tokenFile), { recursive: true });
    await fs.writeFile(tokenFile, JSON.stringify(token, null, 2), { encoding: "utf8", mode: 0o600 });
  }

  async function forget() {
    await fs.rm(tokenFile, { force: true });
  }

  async function tokenRequest(params) {
    const res = await fetch(urls.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(20000),
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, json };
  }

  async function accessToken() {
    const token = await readToken();
    if (!token?.refresh_token) throw new HttpError(401, "Not connected to Google.");
    if (token.access_token && token.expires_at - 60_000 > Date.now()) return token.access_token;
    const creds = credentials();
    if (!creds) throw new HttpError(503, "Google sign-in isn't set up on this computer.");
    const { ok, json } = await tokenRequest({
      grant_type: "refresh_token",
      refresh_token: token.refresh_token,
      client_id: creds.id,
      client_secret: creds.secret,
    });
    if (!ok) {
      if (json.error === "invalid_grant") {
        await forget();
        throw new HttpError(401, "Google sign-in expired or was revoked. Connect again.");
      }
      throw new HttpError(502, "Couldn't refresh the Google sign-in.");
    }
    await writeToken({ ...token, access_token: json.access_token, expires_at: Date.now() + json.expires_in * 1000 });
    return json.access_token;
  }

  async function google(method, pathAndQuery, body, retried = false) {
    const res = await fetch(`${urls.apiBase}${pathAndQuery}`, {
      method,
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    if (res.status === 401 && !retried) {
      const token = await readToken();
      if (token) await writeToken({ ...token, access_token: null, expires_at: 0 });
      return google(method, pathAndQuery, body, true);
    }
    if (res.status === 204) return null;
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const status = res.status === 404 || res.status === 410 ? res.status : res.status === 429 || res.status === 403 ? 429 : 502;
      throw new HttpError(status, json?.error?.message || `Google answered ${res.status}.`);
    }
    return json;
  }

  async function route(req, res) {
    if (!isLocalHostHeader(req.headers.host)) throw new HttpError(403, "Forbidden");
    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.replace(/^\/+|\/+$/g, "").split("/"); // after /api/google

    // The OAuth redirect is a top-level navigation from Google, so it can't
    // carry our header; it's protected by the one-time `state` + PKCE instead.
    if (parts[0] === "callback" && req.method === "GET") return callback(url, res);

    if (req.headers["x-calendash"] !== "1") throw new HttpError(403, "Forbidden");

    if (parts[0] === "status" && req.method === "GET") {
      const token = await readToken();
      return send(res, 200, { configured: !!credentials(), connected: !!token?.refresh_token, email: token?.email || null });
    }

    if (parts[0] === "auth" && parts[1] === "start" && req.method === "GET") {
      const creds = credentials();
      if (!creds) throw new HttpError(503, "Google sign-in isn't set up on this computer yet.");
      const state = b64url(crypto.randomBytes(24));
      const verifier = b64url(crypto.randomBytes(48));
      const challenge = b64url(crypto.createHash("sha256").update(verifier).digest());
      const parsedHost = new URL(`http://${req.headers.host || "localhost"}`);
      const host = parsedHost.port ? `127.0.0.1:${parsedHost.port}` : "127.0.0.1";
      const redirectUri = `http://${host}/api/google/callback`;
      const now = Date.now();
      for (const [k, v] of pendingAuth) if (now - v.created > AUTH_TTL_MS) pendingAuth.delete(k);
      pendingAuth.set(state, { verifier, redirectUri, created: now });
      const authUrl = new URL(urls.authUrl);
      authUrl.search = new URLSearchParams({
        client_id: creds.id,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: SCOPES.join(" "),
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
        access_type: "offline",
        prompt: "consent",
        include_granted_scopes: "true",
      }).toString();
      return send(res, 200, { url: authUrl.toString() });
    }

    if (parts[0] === "disconnect" && req.method === "POST") {
      const token = await readToken();
      if (token?.refresh_token) {
        await fetch(urls.revokeUrl, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: token.refresh_token }),
          signal: AbortSignal.timeout(10000),
        }).catch(() => {});
      }
      await forget();
      return send(res, 200, { ok: true });
    }

    if (parts[0] === "events") {
      const id = parts[1];
      if (id !== undefined && !EVENT_ID.test(id)) throw new HttpError(400, "Bad event id.");

      if (!id && req.method === "GET") {
        const timeMin = url.searchParams.get("timeMin");
        const timeMax = url.searchParams.get("timeMax");
        if (Number.isNaN(Date.parse(timeMin)) || Number.isNaN(Date.parse(timeMax))) throw new HttpError(400, "Bad time range.");
        const items = [];
        let pageToken = "";
        for (let i = 0; i < 20; i++) {
          const q = new URLSearchParams({
            singleEvents: "true", maxResults: "2500", timeMin, timeMax, fields: LIST_FIELDS,
            ...(pageToken ? { pageToken } : {}),
          });
          const json = await google("GET", `/calendars/primary/events?${q}`);
          items.push(...(json?.items || []));
          pageToken = json?.nextPageToken;
          if (!pageToken) break;
        }
        return send(res, 200, { items });
      }
      if (!id && req.method === "POST") {
        const created = await google("POST", "/calendars/primary/events", cleanEvent(await readJson(req)));
        return send(res, 200, created);
      }
      if (id && req.method === "PATCH") {
        const updated = await google("PATCH", `/calendars/primary/events/${encodeURIComponent(id)}`, cleanEvent(await readJson(req)));
        return send(res, 200, updated);
      }
      if (id && req.method === "DELETE") {
        try {
          await google("DELETE", `/calendars/primary/events/${encodeURIComponent(id)}`);
        } catch (err) {
          if (err.status !== 404 && err.status !== 410) throw err; // already gone is fine
        }
        return send(res, 200, { ok: true });
      }
    }

    throw new HttpError(404, "Not found");
  }

  async function callback(url, res) {
    const done = (ok, title, message) => page(res, title, message,
      `<script>try{if(window.opener){window.opener.postMessage({type:"calendash-google",ok:${ok}},location.origin);${ok ? "setTimeout(function(){window.close()},900)" : ""}}else if(${ok}){var p=document.querySelector("p");if(p)p.textContent="Signed in! You can close this tab and go back to CalenDash.";}}catch(e){}</script>`);

    if (url.searchParams.get("error")) {
      return done(false, "Google Calendar not connected", "Sign-in was cancelled. You can close this window and try again from CalenDash.");
    }
    const state = url.searchParams.get("state") || "";
    const pending = pendingAuth.get(state);
    pendingAuth.delete(state);
    if (!pending || Date.now() - pending.created > AUTH_TTL_MS) {
      return done(false, "Sign-in expired", "Close this window and click “Connect Google Calendar” in CalenDash again.");
    }
    const creds = credentials();
    if (!creds) return done(false, "Not set up", "Google sign-in isn't set up on this computer.");

    const { ok, json } = await tokenRequest({
      grant_type: "authorization_code",
      code: url.searchParams.get("code") || "",
      redirect_uri: pending.redirectUri,
      client_id: creds.id,
      client_secret: creds.secret,
      code_verifier: pending.verifier,
    });
    if (!ok || !json.refresh_token) {
      return done(false, "Couldn't connect", "Google didn't complete the sign-in. Close this window and try again.");
    }
    if (!String(json.scope || "").split(" ").includes(CAL_SCOPE)) {
      return done(false, "Calendar permission needed", "CalenDash needs permission to see and edit your calendar events. Try again and leave that box ticked.");
    }
    let email = null;
    try {
      const payload = JSON.parse(Buffer.from(String(json.id_token).split(".")[1], "base64url").toString("utf8"));
      email = payload.email || null;
    } catch { /* email is only for display */ }

    await writeToken({
      refresh_token: json.refresh_token,
      access_token: json.access_token,
      expires_at: Date.now() + (json.expires_in || 3600) * 1000,
      email,
      connected_at: new Date().toISOString(),
    });
    return done(true, "Google Calendar connected", "Signed in! You can close this tab and go back to CalenDash.");
  }

  return (req, res) => {
    route(req, res).catch((err) => send(res, err.status || 500, { error: err.status ? err.message : "Unexpected error talking to Google." }));
  };
}

export function googleSync(options = {}) {
  const handler = createGoogleHandler(options);
  const mount = (server) => {
    server.middlewares.use("/api/google", handler);
  };
  return { name: "calendash-google", configureServer: mount, configurePreviewServer: mount };
}

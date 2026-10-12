/**
 * A small stand-in for Google's OAuth and Calendar APIs, for testing the
 * two-way sync end to end without a real Google account.
 *
 *   node tests/fake-google-server.mjs [port]
 *
 * Then run CalenDash with:
 *   GOOGLE_CLIENT_ID=test GOOGLE_CLIENT_SECRET=secret
 *   GOOGLE_AUTH_URL=http://localhost:<port>/auth
 *   GOOGLE_TOKEN_URL=http://localhost:<port>/token
 *   GOOGLE_REVOKE_URL=http://localhost:<port>/revoke
 *   GOOGLE_API_BASE=http://localhost:<port>/calendar/v3
 *   GOOGLE_TOKEN_DIR=<a temp folder>
 *
 * "Google-side" edits for tests: GET/POST /_events, PATCH/DELETE /_events/:id
 */
import http from "node:http";
import crypto from "node:crypto";

const port = Number(process.argv[2] || 5199);
const events = new Map();
const codes = new Map(); // code -> code_challenge
let tokenN = 0;
const valid = new Set();

const b64url = (buf) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const stamp = () => new Date(Date.now() + tokenN++).toISOString();

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const text = Buffer.concat(chunks).toString("utf8");
  if ((req.headers["content-type"] || "").includes("x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(text));
  return text ? JSON.parse(text) : {};
}

function newEvent(fields) {
  const id = b64url(crypto.randomBytes(9)).toLowerCase().replace(/[^a-z0-9]/g, "a");
  const ev = { id, status: "confirmed", ...fields, updated: stamp() };
  events.set(id, ev);
  return ev;
}

function newAccess() {
  const t = `at-${++tokenN}`;
  valid.add(t);
  return t;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const parts = url.pathname.split("/").filter(Boolean);

  if (url.pathname === "/auth") {
    const code = b64url(crypto.randomBytes(12));
    codes.set(code, url.searchParams.get("code_challenge"));
    const back = new URL(url.searchParams.get("redirect_uri"));
    back.searchParams.set("code", code);
    back.searchParams.set("state", url.searchParams.get("state"));
    res.writeHead(302, { Location: back.toString() });
    return res.end();
  }
  if (url.pathname === "/token" && req.method === "POST") {
    const p = await body(req);
    if (p.client_id !== "test" || p.client_secret !== "secret") return json(res, 401, { error: "invalid_client" });
    if (p.grant_type === "authorization_code") {
      const challenge = codes.get(p.code);
      codes.delete(p.code);
      const computed = b64url(crypto.createHash("sha256").update(p.code_verifier || "").digest());
      if (!challenge || computed !== challenge) return json(res, 400, { error: "invalid_grant", error_description: "PKCE mismatch" });
      const idToken = ["e30", b64url(Buffer.from(JSON.stringify({ email: "student@example.com" }))), "sig"].join(".");
      return json(res, 200, {
        access_token: newAccess(), expires_in: 3600, refresh_token: "rt-1", id_token: idToken,
        scope: "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/calendar.events",
      });
    }
    if (p.grant_type === "refresh_token" && p.refresh_token === "rt-1") return json(res, 200, { access_token: newAccess(), expires_in: 3600 });
    return json(res, 400, { error: "invalid_grant" });
  }
  if (url.pathname === "/revoke") return json(res, 200, {});

  // Test-only "Google side"
  if (parts[0] === "_events") {
    if (req.method === "GET") return json(res, 200, [...events.values()]);
    if (req.method === "POST") return json(res, 200, newEvent(await body(req)));
    const ev = events.get(parts[1]);
    if (!ev) return json(res, 404, {});
    if (req.method === "PATCH") { Object.assign(ev, await body(req), { updated: stamp() }); return json(res, 200, ev); }
    if (req.method === "DELETE") { events.delete(parts[1]); return json(res, 204); }
  }

  // Calendar API
  if (parts[0] === "calendar" && parts[3] === "primary" && parts[4] === "events") {
    const auth = (req.headers.authorization || "").replace("Bearer ", "");
    if (!valid.has(auth)) return json(res, 401, { error: { message: "Invalid Credentials" } });
    const id = parts[5];
    if (!id && req.method === "GET") return json(res, 200, { items: [...events.values()] });
    if (!id && req.method === "POST") return json(res, 200, newEvent(await body(req)));
    const ev = events.get(id);
    if (!ev) return json(res, 404, { error: { message: "Not Found" } });
    if (req.method === "PATCH") { Object.assign(ev, await body(req), { updated: stamp() }); return json(res, 200, ev); }
    if (req.method === "DELETE") { events.delete(id); return json(res, 204); }
  }
  json(res, 404, { error: { message: "not found" } });
}).listen(port, () => console.log(`fake Google on http://localhost:${port}`));

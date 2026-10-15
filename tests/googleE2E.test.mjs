import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { startServer } from "../electron/server.js";

const b64url = (buf) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Helper to spin up a fake Google server instance for the test
function startFakeGoogle() {
  const events = new Map();
  const codes = new Map();
  let tokenN = 0;
  const valid = new Set();

  const stamp = () => new Date(Date.now() + tokenN++).toISOString();
  function json(res, status, body) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(body === undefined ? "" : JSON.stringify(body));
  }
  async function body(req) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const text = Buffer.concat(chunks).toString("utf8");
    if ((req.headers["content-type"] || "").includes("x-www-form-urlencoded")) {
      return Object.fromEntries(new URLSearchParams(text));
    }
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

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${server.address().port}`);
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
          access_token: newAccess(),
          expires_in: 3600,
          refresh_token: "rt-1",
          id_token: idToken,
          scope: "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/calendar.events",
        });
      }
      if (p.grant_type === "refresh_token" && p.refresh_token === "rt-1") {
        return json(res, 200, { access_token: newAccess(), expires_in: 3600 });
      }
      return json(res, 400, { error: "invalid_grant" });
    }

    if (url.pathname === "/revoke") return json(res, 200, {});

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
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({
        port: server.address().port,
        close: () => new Promise((r) => {
          if (typeof server.closeAllConnections === "function") {
            server.closeAllConnections();
          }
          server.close(r);
        }),
      });
    });
  });
}

test("Google sign-in and sync end to end against fake Google server", async () => {
  const fakeGoogle = await startFakeGoogle();
  const tempTokenDir = await fs.mkdtemp(path.join(os.tmpdir(), "calendash-token-"));
  const tempDist = await fs.mkdtemp(path.join(os.tmpdir(), "calendash-dist-"));
  await fs.writeFile(path.join(tempDist, "index.html"), "<!doctype html><title>CalenDash</title>", "utf8");

  const desktop = await startServer({
    port: 0,
    host: "127.0.0.1",
    distDir: tempDist,
    googleOptions: {
      clientId: "test",
      clientSecret: "secret",
      authUrl: `http://127.0.0.1:${fakeGoogle.port}/auth`,
      tokenUrl: `http://127.0.0.1:${fakeGoogle.port}/token`,
      revokeUrl: `http://127.0.0.1:${fakeGoogle.port}/revoke`,
      apiBase: `http://127.0.0.1:${fakeGoogle.port}/calendar/v3`,
      tokenDir: tempTokenDir,
      root: tempTokenDir,
    },
  });

  try {
    const baseUrl = `http://127.0.0.1:${desktop.port}`;
    const headers = { "X-CalenDash": "1" };

    // 1. Initial status -> configured: true, connected: false
    const statusRes1 = await fetch(`${baseUrl}/api/google/status`, { headers });
    assert.equal(statusRes1.status, 200);
    const status1 = await statusRes1.json();
    assert.equal(status1.configured, true);
    assert.equal(status1.connected, false);

    // 2. Start OAuth flow
    const authStartRes = await fetch(`${baseUrl}/api/google/auth/start`, { headers });
    assert.equal(authStartRes.status, 200);
    const { url: authUrl } = await authStartRes.json();
    assert.ok(authUrl.startsWith(`http://127.0.0.1:${fakeGoogle.port}/auth`));

    // 3. User visits auth URL in browser; fake Google responds with 302 to desktop server callback
    const redirectRes = await fetch(authUrl, { redirect: "manual" });
    assert.equal(redirectRes.status, 302);
    const callbackLocation = redirectRes.headers.get("location");
    assert.ok(callbackLocation.includes("/api/google/callback"));

    // 4. Hit the callback URL on desktop server (simulating browser navigation without opener)
    const callbackRes = await fetch(callbackLocation);
    assert.equal(callbackRes.status, 200);
    const callbackHtml = await callbackRes.text();
    // Must contain the message for no window.opener
    assert.ok(callbackHtml.includes("Signed in! You can close this tab and go back to CalenDash."));

    // 5. Check status endpoint (desktop app polls this every 2 seconds)
    const statusRes2 = await fetch(`${baseUrl}/api/google/status`, { headers });
    assert.equal(statusRes2.status, 200);
    const status2 = await statusRes2.json();
    assert.equal(status2.connected, true);
    assert.equal(status2.email, "student@example.com");

    // 6. Create event
    const createRes = await fetch(`${baseUrl}/api/google/events`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: "Midterm Exam",
        start: { dateTime: "2026-10-20T10:00:00Z" },
        end: { dateTime: "2026-10-20T11:30:00Z" },
      }),
    });
    assert.equal(createRes.status, 200);
    const created = await createRes.json();
    assert.equal(created.summary, "Midterm Exam");
    assert.ok(created.id);

    // 7. Query events
    const listRes = await fetch(`${baseUrl}/api/google/events?timeMin=2026-10-01T00:00:00Z&timeMax=2026-11-01T00:00:00Z`, {
      headers,
    });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.items.length, 1);
    assert.equal(listJson.items[0].summary, "Midterm Exam");

    // 8. Disconnect
    const disconnectRes = await fetch(`${baseUrl}/api/google/disconnect`, {
      method: "POST",
      headers,
    });
    assert.equal(disconnectRes.status, 200);

    // 9. Status after disconnect
    const statusRes3 = await fetch(`${baseUrl}/api/google/status`, { headers });
    assert.equal(statusRes3.status, 200);
    const status3 = await statusRes3.json();
    assert.equal(status3.connected, false);
  } finally {
    await desktop.close();
    await fakeGoogle.close();
    await fs.rm(tempTokenDir, { recursive: true, force: true });
    await fs.rm(tempDist, { recursive: true, force: true });
  }
});

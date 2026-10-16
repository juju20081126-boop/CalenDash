import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import { startServer } from "../electron/server.js";

async function makeTempDist() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "calendash-dist-"));
  await fs.writeFile(path.join(dir, "index.html"), "<!doctype html><title>CalenDash</title>", "utf8");
  await fs.writeFile(path.join(dir, "style.css"), "body { color: red; }", "utf8");
  await fs.writeFile(path.join(dir, "bundle.js"), "console.log('hi');", "utf8");
  return dir;
}

test("serves static files from distDir with proper Content-Type", async () => {
  const distDir = await makeTempDist();
  const running = await startServer({ port: 0, host: "127.0.0.1", distDir });
  try {
    const resCss = await fetch(`http://127.0.0.1:${running.port}/style.css`);
    assert.equal(resCss.status, 200);
    assert.equal(resCss.headers.get("content-type"), "text/css; charset=utf-8");
    assert.equal(await resCss.text(), "body { color: red; }");

    const resJs = await fetch(`http://127.0.0.1:${running.port}/bundle.js`);
    assert.equal(resJs.status, 200);
    assert.equal(resJs.headers.get("content-type"), "text/javascript; charset=utf-8");
    assert.equal(await resJs.text(), "console.log('hi');");
  } finally {
    await running.close();
    await fs.rm(distDir, { recursive: true, force: true });
  }
});

test("falls back to index.html for unknown SPA routes", async () => {
  const distDir = await makeTempDist();
  const running = await startServer({ port: 0, host: "127.0.0.1", distDir });
  try {
    const res = await fetch(`http://127.0.0.1:${running.port}/settings/appearance`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "text/html; charset=utf-8");
    assert.equal(await res.text(), "<!doctype html><title>CalenDash</title>");
  } finally {
    await running.close();
    await fs.rm(distDir, { recursive: true, force: true });
  }
});

test("routes /api/ics and /api/google with prefix stripped", async () => {
  const distDir = await makeTempDist();
  let icsSawUrl = null;
  let googleSawUrl = null;

  const fakeIcsHandler = (req, res) => {
    icsSawUrl = req.url;
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ from: "ics", url: req.url }));
  };

  const fakeGoogleHandler = (req, res) => {
    googleSawUrl = req.url;
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ from: "google", url: req.url }));
  };

  const running = await startServer({
    port: 0,
    host: "127.0.0.1",
    distDir,
    icsHandler: fakeIcsHandler,
    googleHandler: fakeGoogleHandler,
  });

  try {
    const resIcs = await fetch(`http://127.0.0.1:${running.port}/api/ics?url=https://example.com/test.ics`, {
      headers: { "X-CalenDash": "1" },
    });
    assert.equal(resIcs.status, 200);
    assert.equal(icsSawUrl, "?url=https://example.com/test.ics");

    const resGoogle = await fetch(`http://127.0.0.1:${running.port}/api/google/status`, {
      headers: { "X-CalenDash": "1" },
    });
    assert.equal(resGoogle.status, 200);
    assert.equal(googleSawUrl, "/status");
  } finally {
    await running.close();
    await fs.rm(distDir, { recursive: true, force: true });
  }
});

test("routes /api/ai with the prefix stripped", async () => {
  const distDir = await makeTempDist();
  let aiSawUrl = null;
  const fakeAiHandler = (req, res) => {
    aiSawUrl = req.url;
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ from: "ai" }));
  };
  const running = await startServer({ port: 0, host: "127.0.0.1", distDir, aiHandler: fakeAiHandler });
  try {
    const res = await fetch(`http://127.0.0.1:${running.port}/api/ai/chat`, { method: "POST", headers: { "X-CalenDash": "1" }, body: "{}" });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { from: "ai" });
    assert.equal(aiSawUrl, "/chat");
  } finally {
    await running.close();
    await fs.rm(distDir, { recursive: true, force: true });
  }
});

test("rejects requests with non-localhost Host header", async () => {
  const distDir = await makeTempDist();
  const running = await startServer({ port: 0, host: "127.0.0.1", distDir });
  try {
    // node:http allows manually setting Host header
    const status = await new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: running.port,
          path: "/",
          method: "GET",
          headers: { Host: "evil.example.com" },
        },
        (res) => {
          resolve(res.statusCode);
        }
      );
      req.on("error", reject);
      req.end();
    });

    assert.equal(status, 403);
  } finally {
    await running.close();
    await fs.rm(distDir, { recursive: true, force: true });
  }
});

test("reports a clear error when port is in use", async () => {
  const distDir = await makeTempDist();
  const running = await startServer({ port: 0, host: "127.0.0.1", distDir });
  try {
    // Try starting a second server on the exact same port
    await assert.rejects(
      async () => {
        await startServer({ port: running.port, host: "127.0.0.1", distDir });
      },
      (err) => {
        assert.equal(err.code, "EADDRINUSE");
        assert.match(err.message, /Port \d+ is already in use/);
        return true;
      }
    );
  } finally {
    await running.close();
    await fs.rm(distDir, { recursive: true, force: true });
  }
});

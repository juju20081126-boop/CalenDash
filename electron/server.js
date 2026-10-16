/**
 * Desktop HTTP server for CalenDash.
 *
 * Plain Node HTTP server with no Electron imports, so node:test can test it directly.
 * Serves the built web app from dist/ with SPA fallback, and routes /api/ics,
 * /api/google and /api/ai to their respective handlers with the mount prefix stripped.
 */
import http from "node:http";
import fs from "node:fs/promises";
import { existsSync, createReadStream } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createIcsHandler, isLocalHostHeader } from "../server/icsProxy.js";
import { createGoogleHandler } from "../server/google.js";
import { createAiHandler } from "../server/ai.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_PORT = 47321;
export const DEFAULT_HOST = "127.0.0.1";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
};

/**
 * Creates the HTTP request handler / server instance for the desktop app.
 */
export function createDesktopServer(options = {}) {
  const distDir = path.resolve(options.distDir || path.join(__dirname, "../dist"));
  const icsHandler = options.icsHandler || createIcsHandler();
  const googleHandler = options.googleHandler || createGoogleHandler(options.googleOptions || {});
  const aiHandler = options.aiHandler || createAiHandler(options.aiOptions || {});

  const server = http.createServer(async (req, res) => {
    // 1. Host header validation
    if (!isLocalHostHeader(req.headers.host)) {
      res.statusCode = 403;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Forbidden");
      return;
    }

    const rawUrl = req.url || "/";
    const url = new URL(rawUrl, "http://localhost");
    const pathname = url.pathname;

    // 2. API routing (strip mount prefix before dispatching)
    if (pathname === "/api/ics" || pathname.startsWith("/api/ics/")) {
      req.url = req.url.slice("/api/ics".length) || "/";
      return icsHandler(req, res);
    }

    if (pathname === "/api/google" || pathname.startsWith("/api/google/")) {
      req.url = req.url.slice("/api/google".length) || "/";
      return googleHandler(req, res);
    }

    if (pathname === "/api/ai" || pathname.startsWith("/api/ai/")) {
      req.url = req.url.slice("/api/ai".length) || "/";
      return aiHandler(req, res);
    }

    // 3. Static files & SPA fallback
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.statusCode = 405;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Method Not Allowed");
      return;
    }

    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      res.statusCode = 400;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Bad Request");
      return;
    }

    const safePath = path.normalize(decoded).replace(/^(\.\.[/\\])+/, "");
    let targetFile = path.resolve(distDir, `.${safePath}`);

    // Prevent directory traversal outside distDir
    if (!targetFile.startsWith(distDir)) {
      res.statusCode = 403;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Forbidden");
      return;
    }

    let stat = null;
    try {
      const initialStat = await fs.stat(targetFile);
      if (initialStat.isDirectory()) {
        const indexHtml = path.join(targetFile, "index.html");
        if (existsSync(indexHtml)) {
          targetFile = indexHtml;
          stat = await fs.stat(targetFile);
        }
      } else {
        stat = initialStat;
      }
    } catch {
      stat = null;
    }

    // SPA fallback: if file not found, serve dist/index.html
    if (!stat || !stat.isFile()) {
      const fallbackFile = path.join(distDir, "index.html");
      if (existsSync(fallbackFile)) {
        targetFile = fallbackFile;
        try {
          stat = await fs.stat(targetFile);
        } catch {
          stat = null;
        }
      }
    }

    if (!stat || !stat.isFile()) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Not Found");
      return;
    }

    const ext = path.extname(targetFile).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    res.statusCode = 200;
    res.setHeader("Content-Type", contentType);
    if (ext === ".html") {
      res.setHeader("Cache-Control", "no-cache");
    }

    if (req.method === "HEAD") {
      res.end();
      return;
    }

    const stream = createReadStream(targetFile);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Internal Server Error");
      }
    });
    stream.pipe(res);
  });

  // Stop any agent CalenDash started ahead of the next message.
  server.on("close", () => aiHandler.dispose?.());
  return server;
}

/**
 * Starts the desktop HTTP server on the given port and host.
 * Reports a clear, specific error when the port is taken.
 */
export function startServer(options = {}) {
  const port = options.port ?? DEFAULT_PORT;
  const host = options.host ?? DEFAULT_HOST;
  const server = createDesktopServer(options);

  return new Promise((resolve, reject) => {
    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        const friendlyErr = new Error(
          `Port ${port} is already in use. Please close any other instance of CalenDash or the application using this port and try again.`
        );
        friendlyErr.code = "EADDRINUSE";
        friendlyErr.port = port;
        friendlyErr.cause = err;
        reject(friendlyErr);
      } else {
        reject(err);
      }
    });

    server.listen(port, host, () => {
      resolve({
        server,
        port: server.address().port,
        host,
        close: () => new Promise((res, rej) => {
          if (typeof server.closeAllConnections === "function") {
            server.closeAllConnections();
          }
          server.close((err) => (err ? rej(err) : res()));
        }),
      });
    });
  });
}

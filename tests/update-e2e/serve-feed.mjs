/**
 * Serves a local update feed (latest.yml + installer) for the end-to-end update test.
 * It sends the installer slowly so the progress bar is visible, and returns 404 for .blockmap
 * files so electron-updater falls back to one full download.
 * Usage: node tests/update-e2e/serve-feed.mjs <folder> [port=47400] [MB per second=15]
 */
import http from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const [folder, portArg = "47400", rateArg = "15"] = process.argv.slice(2);
if (!folder) {
  console.error("Usage: node tests/update-e2e/serve-feed.mjs <folder> [port] [MB per second]");
  process.exit(1);
}
const bytesPerSecond = Number(rateArg) * 1024 * 1024;
const base = path.resolve(folder);

function resolveFile(name) {
  // latest.yml names the installer "CalenDash-Setup-x.exe"; the built file is "CalenDash Setup x.exe".
  for (const candidate of [name, name.replaceAll("-", " ")]) {
    const file = path.join(base, candidate);
    // path.join resolves "..", so this keeps every request inside the feed folder.
    if (path.dirname(file) === base && existsSync(file)) return file;
  }
  return null;
}

http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname.slice(1));
  const file = name.endsWith(".blockmap") ? null : resolveFile(name);
  console.log(`${req.method} /${name} -> ${file ? "200" : "404"}`);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "Content-Length": statSync(file).size, "Content-Type": "application/octet-stream" });
  const stream = createReadStream(file, { highWaterMark: 256 * 1024 });
  stream.on("data", (chunk) => {
    stream.pause();
    res.write(chunk);
    setTimeout(() => stream.resume(), (chunk.length / bytesPerSecond) * 1000);
  });
  stream.on("end", () => res.end());
}).listen(Number(portArg), "127.0.0.1", () => {
  console.log(`Update feed on http://127.0.0.1:${portArg}/ serving ${base}`);
});

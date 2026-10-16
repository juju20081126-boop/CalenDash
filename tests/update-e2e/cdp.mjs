/**
 * Drives the running desktop app over the Chrome DevTools Protocol (start it with
 * --remote-debugging-port=<port>). Used by the update end-to-end check.
 * CLI: node tests/update-e2e/cdp.mjs <port> "<expression>"
 */
import { writeFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function connectToApp(port, { timeoutMs = 30_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let target = null;
  while (!target) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === "page" && t.url.startsWith("http://127.0.0.1:47321")) || null;
    } catch {
      /* the app is still starting */
    }
    if (!target) {
      if (Date.now() > deadline) throw new Error(`No CalenDash window on debugging port ${port}`);
      await sleep(500);
    }
  }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("Could not connect to the CalenDash window"));
  });
  let nextId = 0;
  const pending = new Map();
  ws.onmessage = (message) => {
    const data = JSON.parse(message.data);
    const waiter = data.id && pending.get(data.id);
    if (!waiter) return;
    pending.delete(data.id);
    if (data.error) waiter.reject(new Error(data.error.message));
    else waiter.resolve(data.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };

  return {
    evaluate,
    async waitFor(expression, waitMs = 60_000) {
      const end = Date.now() + waitMs;
      for (;;) {
        const value = await evaluate(expression);
        if (value) return value;
        if (Date.now() > end) throw new Error(`Timed out waiting for: ${expression}`);
        await sleep(250);
      }
    },
    async screenshot(file) {
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(file, Buffer.from(data, "base64"));
    },
    close() {
      ws.close();
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [port, expression] = process.argv.slice(2);
  const app = await connectToApp(Number(port));
  console.log(JSON.stringify(await app.evaluate(expression), null, 2));
  app.close();
}

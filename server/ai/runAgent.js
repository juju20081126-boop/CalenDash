/**
 * Runs one agent CLI to completion: never through a shell, with the prompt on
 * stdin, a time limit, and the whole process tree killed on timeout or cancel.
 */
import { spawn } from "node:child_process";

const MAX_OUTPUT = 4 * 1024 * 1024;

function killTree(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === "win32") {
    const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    killer.on("error", () => child.kill());
  } else {
    try {
      process.kill(-child.pid, "SIGKILL"); // the whole group (spawned detached)
    } catch {
      child.kill("SIGKILL");
    }
  }
}

/** Resolves { code, stdout, stderr, timedOut, aborted, spawnError }; never rejects. */
export function runAgent({ command, args = [], stdin = "", cwd, timeoutMs = 120000, env = process.env, signal }) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let aborted = false;
    let settled = false;

    const child = spawn(command, args, {
      cwd,
      env,
      shell: false,
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: ["pipe", "pipe", "pipe"],
    });

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve({ stdout, stderr, timedOut, aborted, spawnError: null, ...result });
    };
    const onAbort = () => {
      aborted = true;
      killTree(child);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => { if (stdout.length < MAX_OUTPUT) stdout += d; });
    child.stderr.on("data", (d) => { if (stderr.length < MAX_OUTPUT) stderr += d; });
    child.on("error", (err) => finish({ code: null, spawnError: err.message }));
    child.on("close", (code) => finish({ code }));

    child.stdin.on("error", () => {}); // the agent may exit before reading everything
    child.stdin.end(stdin);
  });
}

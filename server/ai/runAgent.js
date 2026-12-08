/**
 * Runs agent CLIs: never through a shell, with the prompt on stdin, a time
 * limit, and the whole process tree killed on timeout or cancel.
 *
 * startAgent() launches the program now and takes the prompt later, so an
 * agent can finish loading while the user is still typing. stdinAtStart is
 * written at once, for agents that stop waiting for stdin if nothing comes soon.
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

/**
 * Launches the agent and returns { alive, kill(), send(stdin, { timeoutMs, signal }) }.
 * send() resolves { code, stdout, stderr, timedOut, aborted, spawnError } and never rejects.
 */
export function startAgent({ command, args = [], cwd, env = process.env, stdinAtStart = "" }) {
  let stdout = "";
  let stderr = "";
  let exited = false;
  let exitCode = null;
  let spawnError = null;

  const child = spawn(command, args, {
    cwd,
    env,
    shell: false,
    windowsHide: true,
    detached: process.platform !== "win32",
    stdio: ["pipe", "pipe", "pipe"],
  });
  const closed = new Promise((resolve) => {
    child.on("error", (err) => { spawnError = err.message; exited = true; resolve(); });
    child.on("close", (code) => { exitCode = code; exited = true; resolve(); });
  });
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (d) => { if (stdout.length < MAX_OUTPUT) stdout += d; });
  child.stderr.on("data", (d) => { if (stderr.length < MAX_OUTPUT) stderr += d; });
  child.stdin.on("error", () => {}); // the agent may exit before reading everything
  if (stdinAtStart) child.stdin.write(stdinAtStart);

  return {
    get alive() {
      return !exited && child.exitCode === null;
    },
    kill() {
      killTree(child);
    },
    send(stdin = "", { timeoutMs = 120000, signal } = {}) {
      return new Promise((resolve) => {
        let timedOut = false;
        let aborted = false;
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
        closed.then(() => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", onAbort);
          resolve({ code: exitCode, stdout, stderr, timedOut, aborted, spawnError });
        });
        if (!exited) child.stdin.end(stdin);
      });
    },
  };
}

/** Starts the agent and sends the prompt straight away. */
export function runAgent({ command, args = [], stdin = "", cwd, timeoutMs = 120000, env = process.env, signal }) {
  return startAgent({ command, args, cwd, env }).send(stdin, { timeoutMs, signal });
}

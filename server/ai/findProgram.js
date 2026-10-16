/**
 * Finds an installed command-line program without ever going through a shell.
 *
 * Windows: searches PATH with PATHEXT. npm installs global tools as .cmd
 * launchers, which can only run through cmd.exe, so those are read instead and
 * turned into "node <script>". Any other .cmd/.bat is skipped.
 *
 * macOS/Linux: apps opened from Finder or a desktop launcher don't get the
 * terminal's PATH, so the login shell's PATH and the usual install folders are
 * searched too.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const isFile = (p) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

const isExecutable = (p) => {
  if (!isFile(p)) return false;
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
};

/** The script an npm .cmd launcher runs, e.g. ...\node_modules\@openai\codex\bin\codex.js. */
function npmShimScript(cmdFile) {
  let text;
  try {
    text = fs.readFileSync(cmdFile, "utf8");
  } catch {
    return null;
  }
  const match = text.match(/"%_prog%"\s+"%dp0%\\([^"]+)"/);
  if (!match) return null;
  const script = path.join(path.dirname(cmdFile), ...match[1].split("\\"));
  return isFile(script) ? script : null;
}

function findOnWindows(name, env) {
  const dirs = String(env.PATH || env.Path || "").split(";").filter(Boolean);
  const exts = String(env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean);
  for (const dir of dirs) {
    for (const ext of exts) {
      const lower = ext.toLowerCase();
      const file = [path.join(dir, name + lower), path.join(dir, name + ext)].find(isFile);
      if (!file) continue;
      if (lower === ".exe" || lower === ".com") return { command: file, prefixArgs: [] };
      if (lower === ".cmd" || lower === ".bat") {
        const script = npmShimScript(file);
        if (!script) continue;
        const besideShim = path.join(dir, "node.exe");
        const node = isFile(besideShim) ? besideShim : findOnWindows("node", env)?.command;
        if (node && node.toLowerCase().endsWith(".exe")) return { command: node, prefixArgs: [script] };
      }
    }
  }
  return null;
}

function findOnPosix(name, env, loginShellPath, extraDirs) {
  const home = env.HOME || os.homedir();
  const dirs = [
    ...String(env.PATH || "").split(path.delimiter),
    ...String(loginShellPath || "").split(path.delimiter),
    path.join(home, ".local", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    path.join(home, ".npm-global", "bin"),
    path.join(home, ".bun", "bin"),
    ...extraDirs,
  ].filter(Boolean);
  for (const dir of dirs) {
    const file = path.join(dir, name);
    if (isExecutable(file)) return { command: file, prefixArgs: [] };
  }
  return null;
}

/** Returns { command, prefixArgs } to pass to spawn (never a .cmd/.bat), or null. */
export function findProgram(name, { env = process.env, platform = process.platform, extraDirs = [], loginShellPath } = {}) {
  if (platform === "win32") {
    const found = findOnWindows(name, env);
    if (found || !extraDirs.length) return found;
    return findOnWindows(name, { ...env, PATH: extraDirs.join(";") });
  }
  const shellPath = loginShellPath ?? getLoginShellPath();
  return findOnPosix(name, env, shellPath, extraDirs);
}

let cachedShellPath = null;

/** The PATH a terminal would have. Read once; "" when the shell can't tell us. */
export function getLoginShellPath({ shell = process.env.SHELL || "/bin/sh", timeoutMs = 3000, cache = true } = {}) {
  if (cache && cachedShellPath !== null) return cachedShellPath;
  let value;
  try {
    value = execFileSync(shell, ["-ilc", 'printf %s "$PATH"'], { encoding: "utf8", timeout: timeoutMs, stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    value = "";
  }
  if (cache) cachedShellPath = value;
  return value;
}

/**
 * The environment to start an agent with. On macOS and Linux many agents are
 * "#!/usr/bin/env node" scripts, and an app opened from Finder has a bare PATH
 * without node, so the agent's own folder and the terminal's PATH are added.
 */
export function agentEnv({ command, platform = process.platform, env = process.env, loginShellPath } = {}) {
  if (platform === "win32") return env;
  const shellPath = loginShellPath ?? getLoginShellPath();
  const dirs = [path.posix.dirname(command), ...String(shellPath || "").split(":"), ...String(env.PATH || "").split(":")].filter(Boolean);
  return { ...env, PATH: [...new Set(dirs)].join(":") };
}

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

/** The target executable or script an npm .cmd launcher runs. */
function npmShimTarget(cmdFile) {
  let text;
  try {
    text = fs.readFileSync(cmdFile, "utf8");
  } catch {
    return null;
  }
  // Case 1: "%_prog%" "%dp0%\<relative_path>"
  const nodeMatch = text.match(/"%_prog%"\s+"%dp0%\\([^"]+)"/);
  if (nodeMatch) {
    const script = path.join(path.dirname(cmdFile), ...nodeMatch[1].split("\\"));
    return isFile(script) ? { type: "node", target: script } : null;
  }
  // Case 2: Direct binary invocation, e.g. "%dp0%\node_modules\@anthropic-ai\claude-code\bin\claude.exe" %*
  const binMatch = text.match(/"%dp0%\\([^"]+\.(?:exe|com))"/i);
  if (binMatch) {
    const bin = path.join(path.dirname(cmdFile), ...binMatch[1].split("\\"));
    return isFile(bin) ? { type: "bin", target: bin } : null;
  }
  return null;
}

function findOnWindows(name, env, dirsOverride = null) {
  const dirs = dirsOverride || String(env.PATH || env.Path || "").split(";").filter(Boolean);
  const exts = String(env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean);
  for (const dir of dirs) {
    for (const ext of exts) {
      const lower = ext.toLowerCase();
      const file = [path.join(dir, name + lower), path.join(dir, name + ext)].find(isFile);
      if (!file) continue;
      if (lower === ".exe" || lower === ".com") return { command: file, prefixArgs: [] };
      if (lower === ".cmd" || lower === ".bat") {
        const shim = npmShimTarget(file);
        if (!shim) continue;
        if (shim.type === "bin") return { command: shim.target, prefixArgs: [] };
        const besideShim = path.join(dir, "node.exe");
        let node = isFile(besideShim) ? besideShim : findOnWindows("node", env, dirs)?.command;
        if (!node && env === process.env && isFile(process.execPath)) {
          node = process.execPath;
        }
        if (node && node.toLowerCase().endsWith(".exe")) return { command: node, prefixArgs: [shim.target] };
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

function defaultWindowsDirs(env) {
  const home = env.USERPROFILE || env.HOME || os.homedir();
  const appData = env.APPDATA || path.join(home, "AppData", "Roaming");
  const localAppData = env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const programFiles = env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 = env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const dirs = [
    path.join(appData, "npm"),
    path.join(home, ".local", "bin"),
    path.join(localAppData, "agy", "bin"),
    path.join(home, ".bun", "bin"),
    path.join(home, "scoop", "shims"),
    path.join(localAppData, "Programs"),
    path.join(localAppData, "Microsoft", "WinGet", "Links"),
    path.join(programFiles, "nodejs"),
    path.join(programFilesX86, "nodejs"),
    path.join(home, ".volta", "bin"),
    path.join(appData, "fnm", "aliases", "default"),
    path.join(localAppData, "fnm_multishells"),
  ];
  const wingetPkgs = path.join(localAppData, "Microsoft", "WinGet", "Packages");
  try {
    for (const entry of fs.readdirSync(wingetPkgs, { withFileTypes: true })) {
      if (entry.isDirectory()) dirs.push(path.join(wingetPkgs, entry.name));
    }
  } catch {
    /* WinGet packages folder may not exist */
  }
  return dirs.filter(Boolean);
}

/** Returns { command, prefixArgs } to pass to spawn (never a .cmd/.bat), or null. */
export function findProgram(name, { env = process.env, platform = process.platform, extraDirs = [], loginShellPath } = {}) {
  if (platform === "win32") {
    const existing = String(env.PATH || env.Path || "").split(";").filter(Boolean);
    const isCustomEnv = env !== process.env;
    const fallbackDirs = isCustomEnv ? [...extraDirs] : [...defaultWindowsDirs(env), ...extraDirs];
    const seen = new Set(existing);
    const combined = [...existing, ...fallbackDirs.filter((d) => !seen.has(d))];
    // Search existing PATH first, but pass combined dirs so node.exe can still be found if the shim is in PATH
    for (const dir of existing) {
      const hit = findOnWindows(name, env, [dir]);
      if (hit) return hit;
      // If a .cmd shim was in `dir` but needed `node.exe` from fallbackDirs:
      const hitWithFallbackNode = findOnWindows(name, env, [dir, ...combined.filter((d) => d !== dir)]);
      if (hitWithFallbackNode && path.dirname(hitWithFallbackNode.prefixArgs[0] || hitWithFallbackNode.command).startsWith(dir)) {
        return hitWithFallbackNode;
      }
    }
    return findOnWindows(name, env, combined);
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
 * On Windows, if Electron's own executable is used as the Node runtime,
 * ELECTRON_RUN_AS_NODE=1 is set so it runs the script instead of opening a window.
 */
export function agentEnv({ command, platform = process.platform, env = process.env, loginShellPath } = {}) {
  if (platform === "win32") {
    if (command && process.versions?.electron && path.resolve(command) === path.resolve(process.execPath)) {
      return { ...env, ELECTRON_RUN_AS_NODE: "1" };
    }
    return env;
  }
  const shellPath = loginShellPath ?? getLoginShellPath();
  const dirs = [path.posix.dirname(command), ...String(shellPath || "").split(":"), ...String(env.PATH || "").split(":")].filter(Boolean);
  return { ...env, PATH: [...new Set(dirs)].join(":") };
}

import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { findProgram, getLoginShellPath } from "../server/ai/findProgram.js";

/** The exact text npm writes for a global package's .cmd launcher. */
const npmShim = (scriptRel) => `@ECHO off\r
GOTO start\r
:find_dp0\r
SET dp0=%~dp0\r
EXIT /b\r
:start\r
SETLOCAL\r
CALL :find_dp0\r
\r
IF EXIST "%dp0%\\node.exe" (\r
  SET "_prog=%dp0%\\node.exe"\r
) ELSE (\r
  SET "_prog=node"\r
  SET PATHEXT=%PATHEXT:;.JS;=;%\r
)\r
\r
endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\${scriptRel}" %*\r
`;

const roots = [];
after(() => Promise.all(roots.map((r) => fs.rm(r, { recursive: true, force: true }))));

async function tempDir(name) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "calendash-find-"));
  roots.push(root);
  const dir = path.join(root, name);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

async function touch(file, content = "", mode = 0o755) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, content, { mode });
  return file;
}

const winEnv = (...dirs) => ({ PATH: dirs.join(";"), PATHEXT: ".COM;.EXE;.BAT;.CMD;.JS" });

test("on Windows, an npm .cmd launcher is run as node + its script, never through cmd", async () => {
  const npmDir = await tempDir("with space/npm");
  const nodeDir = await tempDir("nodejs");
  await touch(path.join(npmDir, "codex.cmd"), npmShim("node_modules\\@openai\\codex\\bin\\codex.js"));
  const script = await touch(path.join(npmDir, "node_modules", "@openai", "codex", "bin", "codex.js"));
  const node = await touch(path.join(nodeDir, "node.exe"));
  const found = findProgram("codex", { platform: "win32", env: winEnv(npmDir, nodeDir) });
  assert.deepEqual(found, { command: node, prefixArgs: [script] });
});

test("on Windows, an npm .cmd launcher that calls a binary .exe is resolved to the binary directly", async () => {
  const npmDir = await tempDir("npm-claude");
  const bin = await touch(path.join(npmDir, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"));
  const shimText = `@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*\r\n`;
  await touch(path.join(npmDir, "claude.cmd"), shimText);
  const found = findProgram("claude", { platform: "win32", env: winEnv(npmDir) });
  assert.deepEqual(found, { command: bin, prefixArgs: [] });
});

test("on Windows, a node.exe next to the launcher is preferred", async () => {
  const npmDir = await tempDir("npm");
  await touch(path.join(npmDir, "gemini.cmd"), npmShim("node_modules\\@google\\gemini-cli\\bundle\\gemini.js"));
  const script = await touch(path.join(npmDir, "node_modules", "@google", "gemini-cli", "bundle", "gemini.js"));
  const node = await touch(path.join(npmDir, "node.exe"));
  assert.deepEqual(findProgram("gemini", { platform: "win32", env: winEnv(npmDir) }), { command: node, prefixArgs: [script] });
});

test("on Windows, an .exe is found through PATHEXT and a file without an extension is ignored", async () => {
  const shDir = await tempDir("sh");
  const exeDir = await tempDir("agy/bin");
  await touch(path.join(shDir, "agy"), "#!/bin/sh");
  const exe = await touch(path.join(exeDir, "agy.exe"));
  assert.deepEqual(findProgram("agy", { platform: "win32", env: winEnv(shDir, exeDir) }), { command: exe, prefixArgs: [] });
});

test("on Windows, a .cmd that isn't an npm launcher is not used", async () => {
  const dir = await tempDir("bin");
  await touch(path.join(dir, "opencode.cmd"), "@echo off\r\nsomething-else.exe %*\r\n");
  assert.equal(findProgram("opencode", { platform: "win32", env: winEnv(dir) }), null);
});

test("on Windows, an npm launcher whose script is missing is not used", async () => {
  const npmDir = await tempDir("npm");
  await touch(path.join(npmDir, "codex.cmd"), npmShim("node_modules\\@openai\\codex\\bin\\codex.js"));
  await touch(path.join(npmDir, "node.exe"));
  assert.equal(findProgram("codex", { platform: "win32", env: winEnv(npmDir) }), null);
});

test("a program that isn't installed is not found", async () => {
  const dir = await tempDir("empty");
  assert.equal(findProgram("claude", { platform: "win32", env: winEnv(dir) }), null);
  assert.equal(findProgram("claude", { platform: "darwin", env: { PATH: dir, HOME: dir }, loginShellPath: "" }), null);
});

test("on macOS, folders from the login shell's PATH are searched", async () => {
  const appPath = await tempDir("usr/bin");
  const shellOnly = await tempDir("homebrew/bin");
  const bin = await touch(path.join(shellOnly, "claude"), "#!/bin/sh");
  const found = findProgram("claude", { platform: "darwin", env: { PATH: appPath, HOME: appPath }, loginShellPath: shellOnly });
  assert.deepEqual(found, { command: bin, prefixArgs: [] });
});

test("extra folders are searched last", async () => {
  const first = await tempDir("first");
  const extra = await tempDir("extra");
  const inPath = await touch(path.join(first, "opencode"), "#!/bin/sh");
  await touch(path.join(extra, "opencode"), "#!/bin/sh");
  const onlyExtra = await touch(path.join(extra, "agy"), "#!/bin/sh");
  const opts = { platform: "linux", env: { PATH: first, HOME: first }, loginShellPath: "", extraDirs: [extra] };
  assert.deepEqual(findProgram("opencode", opts), { command: inPath, prefixArgs: [] });
  assert.deepEqual(findProgram("agy", opts), { command: onlyExtra, prefixArgs: [] });
});

test("getLoginShellPath returns an empty string when the shell can't run", () => {
  assert.equal(getLoginShellPath({ shell: path.join(os.tmpdir(), "no-such-shell-calendash"), timeoutMs: 1000, cache: false }), "");
});

test("agents started on macOS get the terminal's PATH, so '#!/usr/bin/env node' scripts can find node", async () => {
  const { agentEnv } = await import("../server/ai/findProgram.js");
  const env = agentEnv({ command: "/opt/homebrew/bin/codex", platform: "darwin", env: { PATH: "/usr/bin:/bin", HOME: "/Users/x" }, loginShellPath: "/opt/homebrew/bin:/Users/x/.nvm/versions/node/v24/bin" });
  const dirs = env.PATH.split(":");
  assert.equal(dirs[0], "/opt/homebrew/bin", "the agent's own folder comes first");
  assert.ok(dirs.includes("/Users/x/.nvm/versions/node/v24/bin"), "the login shell's PATH is included");
  assert.ok(dirs.includes("/usr/bin"), "the app's PATH is kept");
  assert.equal(env.HOME, "/Users/x", "everything else is passed through");
});

test("on Windows the environment is passed through unchanged", async () => {
  const { agentEnv } = await import("../server/ai/findProgram.js");
  const env = { PATH: "C:\\Windows", USERPROFILE: "C:\\Users\\x" };
  assert.equal(agentEnv({ command: "C:\\node.exe", platform: "win32", env }), env);
});

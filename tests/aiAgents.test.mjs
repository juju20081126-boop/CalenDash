import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAiHandler } from "../server/ai.js";
import { AGENTS, answerSchema, parseAnswer, parseModelLines } from "../server/ai/agents.js";

const FAKE = fileURLToPath(new URL("./fake-agent.mjs", import.meta.url));
const TOOLS = [
  { type: "function", function: { name: "add_task", description: "Add a task", parameters: { type: "object", properties: { title: { type: "string" } }, required: ["title"] } } },
  { type: "function", function: { name: "delete_task", description: "Delete a task", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } } },
];

/** A test adapter that drives tests/fake-agent.mjs through the real runner. */
const fakeAdapter = {
  id: "fake",
  label: "Fake Agent",
  program: "fake-agent",
  readOnlyNote: true,
  listModels: (run) => run(["models"]).then((r) => parseModelLines(r.stdout)),
  buildRun: ({ model }) => ({ args: ["--model", model || "default", "&", "a b"] }),
};
const ghostAdapter = { ...fakeAdapter, id: "ghost", label: "Ghost", program: "ghost-agent" };
const find = (name) => (name === "fake-agent" ? { command: process.execPath, prefixArgs: [FAKE] } : null);

let recordFile;
afterEach(() => {
  delete process.env.FAKE_AGENT_MODE;
  delete process.env.FAKE_AGENT_RECORD;
  if (recordFile) fs.rmSync(recordFile, { force: true });
});

function setMode(mode) {
  process.env.FAKE_AGENT_MODE = mode;
  recordFile = path.join(os.tmpdir(), `calendash-fake-agent-${process.pid}-${Date.now()}.json`);
  process.env.FAKE_AGENT_RECORD = recordFile;
}
const readRecord = () => JSON.parse(fs.readFileSync(recordFile, "utf8"));

async function withRelay(options, fn) {
  const server = await new Promise((resolve) => {
    const s = http.createServer(createAiHandler({ agents: [fakeAdapter, ghostAdapter], find, ...options })).listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
}

const call = (base, p, body) => fetch(`${base}${p}`, {
  method: body ? "POST" : "GET",
  headers: { "Content-Type": "application/json", "X-CalenDash": "1" },
  body: body ? JSON.stringify(body) : undefined,
});
const chat = (base, extra = {}) => call(base, "/chat", {
  source: { kind: "agent", agent: "fake", model: "m1" },
  system: "You are Copilot.",
  messages: [{ role: "user", content: "add Lab" }],
  tools: TOOLS,
  ...extra,
});

test("the prompt goes in through stdin, arguments are passed without a shell, and the temp folder is removed", async () => {
  setMode("json");
  const big = "x".repeat(100 * 1024);
  await withRelay({}, async (base) => {
    const res = await chat(base, { messages: [{ role: "user", content: `add Lab ${big}` }] });
    assert.equal(res.status, 200);
  });
  const rec = readRecord();
  assert.deepEqual(rec.argv, ["--model", "m1", "&", "a b"]);
  assert.ok(rec.stdin.includes(big), "the whole prompt arrives on stdin");
  assert.ok(rec.stdin.includes("You are Copilot."));
  assert.ok(rec.stdin.includes("add_task"), "the prompt lists the allowed actions");
  assert.ok(!rec.argv.join(" ").includes("add Lab"), "the prompt is never an argument");
  assert.ok(rec.files.includes("answer-schema.json"), "the answer schema is written into the agent's folder");
  assert.equal(fs.existsSync(rec.cwd), false, "the temp folder is deleted afterwards");
});

test("an answer wrapped in color codes and prose is read, and invalid actions are dropped", async () => {
  setMode("json");
  await withRelay({}, async (base) => {
    const res = await chat(base);
    assert.deepEqual(await res.json(), { text: "Added.", toolCalls: [{ id: "agent-0", name: "add_task", arguments: '{"title":"Lab"}' }] });
  });
});

test("an answer inside an agent's own JSON wrapper is read", async () => {
  setMode("wrapped");
  await withRelay({}, async (base) => {
    const body = await (await chat(base)).json();
    assert.equal(body.text, "Added.");
    assert.equal(body.toolCalls.length, 1);
  });
});

test("an answer that isn't JSON is shown as text with no proposed changes", async () => {
  setMode("text");
  await withRelay({}, async (base) => {
    assert.deepEqual(await (await chat(base)).json(), { text: "I can't do JSON today.", toolCalls: [] });
  });
});

test("an agent that exits with an error reports its first error line", async () => {
  setMode("fail");
  await withRelay({}, async (base) => {
    const res = await chat(base);
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error, "Fake Agent stopped with an error: boom: not logged in");
  });
});

test("an agent that hangs is stopped at the time limit", async () => {
  setMode("hang");
  await withRelay({ agentTimeoutMs: 800 }, async (base) => {
    const res = await chat(base);
    assert.equal(res.status, 504);
    assert.match((await res.json()).error, /Fake Agent didn't answer/);
  });
  const { pid } = readRecord();
  await new Promise((r) => setTimeout(r, 300));
  assert.throws(() => process.kill(pid, 0), "the agent process is gone");
});

test("GET /detect lists installed and missing agents", async () => {
  await withRelay({}, async (base) => {
    const { agents } = await (await call(base, "/detect")).json();
    assert.deepEqual(agents, [
      { id: "fake", label: "Fake Agent", found: true, version: "fake-agent 1.2.3", readOnlyNote: true },
      { id: "ghost", label: "Ghost", found: false, version: null, readOnlyNote: true },
    ]);
  });
});

test("GET /models lists an agent's models, and refuses unknown or missing agents", async () => {
  await withRelay({}, async (base) => {
    assert.deepEqual(await (await call(base, "/models?agent=fake")).json(), {
      models: [{ id: "fast-1", label: "Fast One" }, { id: "smart-2", label: "Smart Two" }],
    });
    assert.equal((await call(base, "/models?agent=nope")).status, 400);
    assert.equal((await call(base, "/models?agent=ghost")).status, 400);
  });
});

test("a chat with an agent that isn't installed is refused", async () => {
  await withRelay({}, async (base) => {
    const res = await call(base, "/chat", { source: { kind: "agent", agent: "ghost" }, system: "s", messages: [], tools: TOOLS });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /isn't installed/);
  });
});

test("the answer schema is strict: every field required, nothing extra", () => {
  const schema = answerSchema(["add_task", "delete_task"]);
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, ["reply", "actions"]);
  const item = schema.properties.actions.items;
  assert.equal(item.additionalProperties, false);
  assert.deepEqual(item.required, ["tool", "args_json"]);
  assert.deepEqual(item.properties.tool.enum, ["add_task", "delete_task"]);
});

test("parseAnswer finds the answer object and ignores braces inside strings", () => {
  const text = 'note {not json} then {"reply":"Use {braces} fine","actions":[]} trailing }';
  assert.deepEqual(parseAnswer(text, ["add_task"]), { reply: "Use {braces} fine", actions: [] });
  assert.equal(parseAnswer("no json here", ["add_task"]), null);
});

test("every real agent runs in its read-only mode and never gets the prompt as an argument", () => {
  const readOnlyFlags = {
    claude: ["--tools", ""],
    codex: ["--sandbox", "read-only"],
    gemini: ["--approval-mode", "plan"],
    agy: ["--mode", "plan"],
    opencode: ["--agent", "plan"],
  };
  assert.deepEqual(AGENTS.map((a) => a.id), Object.keys(readOnlyFlags));
  for (const agent of AGENTS) {
    const { args } = agent.buildRun({ model: "", schemaPath: "/tmp/s.json", schemaJson: "{}", cwd: "/tmp/x" });
    const [flag, value] = readOnlyFlags[agent.id];
    const at = args.indexOf(flag);
    assert.ok(at >= 0 && args[at + 1] === value, `${agent.id} uses ${flag} ${JSON.stringify(value)}`);
    assert.equal(args.includes("--dangerously-skip-permissions"), false, agent.id);
    assert.equal(args.includes("--yolo"), false, agent.id);
  }
});

test("an agent's real error is shown, not a warning printed before it", async () => {
  setMode("fail-noisy");
  await withRelay({}, async (base) => {
    const { error } = await (await chat(base)).json();
    assert.match(error, /^Fake Agent stopped with an error: Error authenticating: IneligibleTierError/);
  });
});

test("an error the agent prints as JSON on stdout is shown", async () => {
  setMode("fail-json");
  await withRelay({}, async (base) => {
    const { error } = await (await chat(base)).json();
    assert.equal(error, "Fake Agent stopped with an error: Unexpected server error. Check server logs for details.");
  });
});

test("an agent can wrap the prompt in its own stdin format", async () => {
  setMode("json");
  const wrapping = { ...fakeAdapter, id: "wrap", stdin: (prompt) => `${JSON.stringify({ event: "user", message: { role: "user", content: prompt } })}\n` };
  await withRelay({ agents: [wrapping] }, async (base) => {
    await call(base, "/chat", { source: { kind: "agent", agent: "wrap" }, system: "You are Copilot.", messages: [{ role: "user", content: "hi" }], tools: TOOLS });
  });
  const line = JSON.parse(readRecord().stdin.trim());
  assert.equal(line.event, "user");
  assert.match(line.message.content, /You are Copilot\./);
});

test("Antigravity gets its prompt as one stream-json message on stdin", () => {
  const agy = AGENTS.find((a) => a.id === "agy");
  const { args } = agy.buildRun({ model: "", schemaPath: "/tmp/s.json", schemaJson: "{}", cwd: "/tmp/x" });
  assert.equal(args[0], "-p=");
  assert.deepEqual(args.slice(args.indexOf("--input-format"), args.indexOf("--input-format") + 2), ["--input-format", "stream-json"]);
  assert.deepEqual(args.slice(args.indexOf("--output-format"), args.indexOf("--output-format") + 2), ["--output-format", "stream-json"]);
  assert.deepEqual(JSON.parse(agy.stdin("hello")), { event: "user", message: { role: "user", content: "hello" } });
});

test("the page waits longer than the server lets an agent run, so the agent's own error reaches the page", async () => {
  const { AGENT_TIMEOUT_MS } = await import("../server/ai.js");
  const { chatTimeoutMs } = await import("../src/utils/aiSource.js");
  assert.ok(AGENT_TIMEOUT_MS >= 180000, "slow default models get at least 3 minutes");
  assert.ok(chatTimeoutMs({ kind: "agent" }) > AGENT_TIMEOUT_MS);
});

test("Antigravity's note says it can still run sandboxed commands", () => {
  const agy = AGENTS.find((a) => a.id === "agy");
  assert.equal(typeof agy.readOnlyNote, "string");
  assert.match(agy.readOnlyNote, /command/i);
  assert.equal(AGENTS.find((a) => a.id === "claude").readOnlyNote, false);
});

test("fast mode lowers thinking effort and starts Claude Code without your customizations", () => {
  const run = (id, opts = {}) => AGENTS.find((a) => a.id === id).buildRun({ model: "", schemaPath: "/tmp/s.json", schemaJson: "{}", cwd: "/tmp/x", ...opts }).args;
  const pair = (args, flag) => args.slice(args.indexOf(flag), args.indexOf(flag) + 2);

  assert.deepEqual(pair(run("claude", { fast: true }), "--effort"), ["--effort", "low"]);
  assert.ok(run("claude", { fast: true }).includes("--safe-mode"));
  assert.ok(!run("claude", { fast: true }).includes("--bare"), "--bare would drop the user's Claude sign-in");
  assert.deepEqual(pair(run("codex", { fast: true }), "-c"), ["-c", 'model_reasoning_effort="low"']);
  assert.deepEqual(pair(run("agy", { fast: true }), "--effort"), ["--effort", "low"]);
  assert.ok(!run("agy", { fast: true, model: "gemini-3.8-flash-high" }).includes("--effort"), "an Antigravity model id already carries its effort");

  for (const id of ["claude", "codex", "agy"]) {
    const slow = run(id);
    assert.ok(!slow.includes("--effort") && !slow.includes("--safe-mode") && !slow.includes('model_reasoning_effort="low"'), `${id} without fast mode is unchanged`);
  }
});

test("old agent folders left behind (e.g. locked by a hook) are swept, recent ones are kept", async () => {
  const { sweepStaleAgentDirs } = await import("../server/ai.js");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "calendash-sweep-"));
  try {
    const old = path.join(root, "calendash-agent-old");
    const recent = path.join(root, "calendash-agent-new");
    const other = path.join(root, "someone-elses-folder");
    for (const d of [old, recent, other]) fs.mkdirSync(path.join(d, ".remember"), { recursive: true });
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000);
    fs.utimesSync(old, twoHoursAgo, twoHoursAgo);
    fs.utimesSync(other, twoHoursAgo, twoHoursAgo);
    await sweepStaleAgentDirs({ dir: root, olderThanMs: 3600 * 1000 });
    assert.equal(fs.existsSync(old), false);
    assert.equal(fs.existsSync(recent), true);
    assert.equal(fs.existsSync(other), true, "only CalenDash's own folders are touched");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the app starts agents in fast mode", async () => {
  setMode("json");
  let seen = null;
  const spy = { ...fakeAdapter, id: "spy", buildRun: (opts) => { seen = opts; return fakeAdapter.buildRun(opts); } };
  await withRelay({ agents: [spy] }, async (base) => {
    await call(base, "/chat", { source: { kind: "agent", agent: "spy" }, system: "s", messages: [{ role: "user", content: "hi" }], tools: TOOLS });
  });
  assert.equal(seen?.fast, true);
});

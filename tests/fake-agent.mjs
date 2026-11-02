/**
 * A stand-in for an AI agent CLI, for testing server/ai/runAgent.js and the
 * agent chat route without a real agent.
 *
 *   FAKE_AGENT_MODE    json | wrapped | text | hang | fail | fail-noisy | fail-json | models
 *   FAKE_AGENT_RECORD  file to write { argv, stdin, cwd, pid, files } into
 *   FAKE_AGENT_STDIN_WAIT_MS  give up on stdin if nothing arrives in this many ms, like Claude Code (3 s)
 *   FAKE_AGENT_LINGER_MS      after giving up, keep running this long before failing, like a real exit
 */
import fs from "node:fs";

const argv = process.argv.slice(2);
const mode = process.env.FAKE_AGENT_MODE || "json";
const startedAt = Date.now();

// FAKE_AGENT_PIDFILE: append "<pid>" when the process starts (to check warm processes get stopped).
if (process.env.FAKE_AGENT_PIDFILE && !argv.includes("--version")) fs.appendFileSync(process.env.FAKE_AGENT_PIDFILE, `${process.pid}\n`);
// FAKE_AGENT_DIE_ONCE: if this file exists, delete it and exit at once (a warm process that died early).
if (process.env.FAKE_AGENT_DIE_ONCE && fs.existsSync(process.env.FAKE_AGENT_DIE_ONCE)) {
  fs.rmSync(process.env.FAKE_AGENT_DIE_ONCE);
  process.exit(0);
}

if (argv.includes("--version")) {
  console.log("fake-agent 1.2.3");
  process.exit(0);
}
if (argv[0] === "models") {
  console.log("Fetching available models...\nfast-1\tFast One\nsmart-2\tSmart Two");
  process.exit(0);
}

let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { stdin += chunk; });
process.stdin.on("end", () => {
  if (process.env.FAKE_AGENT_RECORD) {
    fs.writeFileSync(process.env.FAKE_AGENT_RECORD, JSON.stringify({
      argv, stdin, cwd: process.cwd(), pid: process.pid, files: fs.readdirSync(process.cwd()), startedAt,
    }));
  }
  const answer = {
    reply: "Added.",
    actions: [
      { tool: "add_task", args_json: '{"title":"Lab"}' },
      { tool: "rm_rf", args_json: "{}" },
      { tool: "add_task", args_json: "not json" },
    ],
  };
  if (mode === "json") {
    process.stdout.write(`\x1b[32mThinking...\x1b[0m\nHere you go:\n\`\`\`json\n${JSON.stringify(answer)}\n\`\`\`\n`);
  } else if (mode === "wrapped") {
    process.stdout.write(JSON.stringify({ type: "result", result: "done", structured_output: answer }));
  } else if (mode === "text") {
    process.stdout.write("I can't do JSON today.\n");
  } else if (mode === "fail") {
    process.stderr.write("boom: not logged in\nmore detail\n");
    process.exit(2);
  } else if (mode === "fail-noisy") {
    process.stderr.write("Warning: True color (24-bit) support not detected.\nError authenticating: IneligibleTierError: This client is no longer supported.\n    at setup (bundle.js:1:1)\n");
    process.exit(1);
  } else if (mode === "fail-json") {
    process.stdout.write(JSON.stringify({ type: "error", error: { name: "UnknownError", data: { message: "Unexpected server error. Check server logs for details." } } }) + "\n");
    process.exit(1);
  } else if (mode === "hang") {
    setInterval(() => {}, 1000);
  }
});

// Claude Code in --print mode (2.1.300 to at least 2.1.316) stops waiting for stdin when no data arrives within
// 3 s; any first data cancels that limit. After giving up it ignores stdin and fails with this error.
const stdinWaitMs = Number(process.env.FAKE_AGENT_STDIN_WAIT_MS || 0);
if (stdinWaitMs > 0) {
  const giveUp = setTimeout(() => {
    process.stdin.removeAllListeners("data");
    process.stdin.removeAllListeners("end");
    process.stdin.pause();
    process.stderr.write("Warning: no stdin data received in 3s, proceeding without it.\n");
    setTimeout(() => {
      process.stderr.write("Error: Input must be provided either through stdin or as a prompt argument when using --print\n");
      process.exit(1);
    }, Number(process.env.FAKE_AGENT_LINGER_MS || 0));
  }, stdinWaitMs);
  process.stdin.once("data", () => clearTimeout(giveUp));
}

/**
 * Yes/no questions for the setup scripts. Answers can be typed, or piped in
 * one per line (for example `printf "y\nn\n" | npm run setup`).
 */
import readline from "node:readline";

const bold = "\x1b[1m";
const dim = "\x1b[2m";
const reset = "\x1b[0m";

export function createPrompt({ input = process.stdin, output = process.stdout } = {}) {
  // Typed answers get readline's line editing; piped ones are read as plain lines.
  const typed = Boolean(input.isTTY && output.isTTY);
  const rl = readline.createInterface({ input, output, terminal: typed });

  // Piped answers arrive all at once, so each line waits here until a question takes it.
  const lines = [];
  let waiting = null;
  let isClosed = false;
  const take = (line) => {
    const resolve = waiting;
    waiting = null;
    resolve(line);
  };
  rl.on("line", (line) => {
    if (waiting) take(line);
    else lines.push(line);
  });
  rl.on("close", () => {
    isClosed = true;
    if (waiting) take(null);
  });
  const nextLine = () => {
    if (lines.length) return Promise.resolve(lines.shift());
    if (isClosed) return Promise.resolve(null);
    return new Promise((resolve) => { waiting = resolve; });
  };

  return {
    async askYesNo(question, defaultValue = true) {
      const suffix = defaultValue ? " [Y/n]: " : " [y/N]: ";
      const text = `${bold}${question}${reset}${dim}${suffix}${reset}`;
      if (typed && !isClosed) {
        rl.setPrompt(text);
        rl.prompt();
      } else {
        output.write(text);
      }
      const raw = await nextLine();
      // Typed answers are already on screen; show piped ones (and none at all) after the question.
      if (!typed || raw === null) output.write(`${raw ?? ""}\n`);
      const ans = (raw ?? "").trim().toLowerCase();
      if (ans === "") return defaultValue;
      return ans === "y" || ans === "yes";
    },
    close() {
      rl.close();
    },
  };
}

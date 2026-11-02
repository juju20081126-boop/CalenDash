import { test } from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { createPrompt } from "../scripts/prompt.mjs";

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** A prompt reading answers that were piped in all at once, like `printf "y\nn\n" | npm run setup`. */
function piped(text) {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = "";
  output.setEncoding("utf8");
  output.on("data", (d) => { shown += d; });
  input.end(text);
  return { prompt: createPrompt({ input, output }), shown: () => shown.replace(ANSI, "") };
}

test("answers piped in all at once each go to their own question", async () => {
  const { prompt } = piped("y\nn\nyes\nNO\n");
  const answers = [
    await prompt.askYesNo("Accept?", false),
    await prompt.askYesNo("Install?", true),
    await prompt.askYesNo("Build?", false),
    await prompt.askYesNo("Shortcut?", true),
  ];
  prompt.close();
  assert.deepEqual(answers, [true, false, true, false]);
});

test("an empty piped answer, and every question after the answers run out, use the default", async () => {
  const { prompt } = piped("\nn\n");
  assert.equal(await prompt.askYesNo("A?", true), true);
  assert.equal(await prompt.askYesNo("B?", true), false);
  assert.equal(await prompt.askYesNo("C?", true), true);
  assert.equal(await prompt.askYesNo("D?", false), false);
  prompt.close();
});

test("each piped answer is shown after its question", async () => {
  const { prompt, shown } = piped("y\nn\n");
  await prompt.askYesNo("Accept?", false);
  await prompt.askYesNo("Install?", true);
  await prompt.askYesNo("Build?", true);
  prompt.close();
  assert.equal(shown(), "Accept? [y/N]: y\nInstall? [Y/n]: n\nBuild? [Y/n]: \n");
});

test("answers typed one at a time still work", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  output.resume();
  const prompt = createPrompt({ input, output });
  const first = prompt.askYesNo("A?", true);
  input.write("n\n");
  assert.equal(await first, false);
  const second = prompt.askYesNo("B?", false);
  setTimeout(() => input.write("y\n"), 20);
  assert.equal(await second, true);
  prompt.close();
});

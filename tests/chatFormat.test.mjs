import { test } from "node:test";
import assert from "node:assert/strict";
import { parseReply, parseInline } from "../src/utils/chatFormat.js";

test("plain text is one span", () => {
  assert.deepEqual(parseInline("Nothing due today."), [{ text: "Nothing due today." }]);
});

test("bold, italic and code", () => {
  assert.deepEqual(parseInline("Due **Friday** at *noon*, see `lab.pdf`"), [
    { text: "Due " }, { text: "Friday", bold: true }, { text: " at " }, { text: "noon", italic: true },
    { text: ", see " }, { text: "lab.pdf", code: true },
  ]);
  assert.deepEqual(parseInline("__Essay__ and _quiz_"), [{ text: "Essay", bold: true }, { text: " and " }, { text: "quiz", italic: true }]);
});

test("ordinary text that looks like markdown stays as typed", () => {
  assert.deepEqual(parseInline("2 * 3 * 4 = 24"), [{ text: "2 * 3 * 4 = 24" }]);
  assert.deepEqual(parseInline("open snake_case_name.txt"), [{ text: "open snake_case_name.txt" }]);
});

test("unclosed markers stay as typed", () => {
  assert.deepEqual(parseInline("**almost bold"), [{ text: "**almost bold" }]);
  assert.deepEqual(parseInline("a `tick"), [{ text: "a `tick" }]);
});

test("HTML in a reply stays text", () => {
  const html = "<b>hi</b> <img src=x onerror=alert(1)>";
  assert.deepEqual(parseInline(html), [{ text: html }]);
});

test("paragraphs and dash lists", () => {
  assert.deepEqual(parseReply("You have 2 tasks:\n- Essay, due Fri\n- Lab\n\nGood luck!"), [
    { type: "paragraph", lines: [[{ text: "You have 2 tasks:" }]] },
    { type: "list", ordered: false, start: 1, items: [[{ text: "Essay, due Fri" }], [{ text: "Lab" }]] },
    { type: "paragraph", lines: [[{ text: "Good luck!" }]] },
  ]);
});

test("consecutive lines stay in one paragraph", () => {
  assert.deepEqual(parseReply("Line one\nLine two"), [{ type: "paragraph", lines: [[{ text: "Line one" }], [{ text: "Line two" }]] }]);
});

test("* and • start list items too, and numbered lists keep their first number", () => {
  assert.deepEqual(parseReply("* One\n• Two"), [{ type: "list", ordered: false, start: 1, items: [[{ text: "One" }], [{ text: "Two" }]] }]);
  assert.deepEqual(parseReply("3. Read\n4) Write"), [{ type: "list", ordered: true, start: 3, items: [[{ text: "Read" }], [{ text: "Write" }]] }]);
});

test("headings and code blocks", () => {
  assert.deepEqual(parseReply("## Today\nNothing due."), [
    { type: "heading", spans: [{ text: "Today" }] },
    { type: "paragraph", lines: [[{ text: "Nothing due." }]] },
  ]);
  assert.deepEqual(parseReply("```js\nconst a = **1**;\n```"), [{ type: "code", text: "const a = **1**;" }]);
});

test("empty text gives no blocks", () => {
  assert.deepEqual(parseReply(""), []);
  assert.deepEqual(parseReply("  \n "), []);
});

test("an unclosed ** or __ stays as typed even when a closed italic follows", () => {
  assert.deepEqual(parseInline("**Important: you have *two* tasks"), [
    { text: "**Important: you have " }, { text: "two", italic: true }, { text: " tasks" },
  ]);
  assert.deepEqual(parseInline("__Important: you have _two_ tasks"), [
    { text: "__Important: you have " }, { text: "two", italic: true }, { text: " tasks" },
  ]);
});

test("runs of * or _ stay as typed", () => {
  assert.deepEqual(parseInline("Name: _____"), [{ text: "Name: _____" }]);
  assert.deepEqual(parseInline("Rated *****"), [{ text: "Rated *****" }]);
  assert.deepEqual(parseInline("********"), [{ text: "********" }]);
});

test("***bold italic*** is bold, with no * left over", () => {
  assert.deepEqual(parseInline("***bold italic***"), [{ text: "bold italic", bold: true }]);
  assert.deepEqual(parseInline("Due ***Friday***!"), [{ text: "Due " }, { text: "Friday", bold: true }, { text: "!" }]);
});

test("an empty code block is still a code block", () => {
  assert.deepEqual(parseReply("```\n```"), [{ type: "code", text: "" }]);
});

test("a blank line between numbered items makes two lists that keep their numbers", () => {
  assert.deepEqual(parseReply("1. Read\n\n2. Write"), [
    { type: "list", ordered: true, start: 1, items: [[{ text: "Read" }]] },
    { type: "list", ordered: true, start: 2, items: [[{ text: "Write" }]] },
  ]);
});

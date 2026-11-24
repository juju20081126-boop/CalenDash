/* Turns Dash's replies into blocks and spans for ChatReply. It handles just the
   few things the AI is told to use (bold, dash lists), plus italic, headings and
   code in case it uses them anyway. Anything else stays as typed. */

const WORD = /[\p{L}\p{N}]/u;

// Longest markers first, so ** is tried before *. ***x*** (bold italic) shows as bold.
const MARKS = [
  { marker: "***", key: "bold" },
  { marker: "**", key: "bold" },
  { marker: "__", key: "bold" },
  { marker: "*", key: "italic" },
  { marker: "_", key: "italic" },
];

/**
 * For each index in the line, the first index from there on that isn't * or _.
 * Worked out once per line, so a long run of them stays quick.
 */
function nextOther(text) {
  const next = [];
  next[text.length] = text.length;
  for (let k = text.length - 1; k >= 0; k--) next[k] = text[k] === "*" || text[k] === "_" ? next[k + 1] : k;
  return next;
}

/**
 * Where the marker opened at `from` closes, or -1. The text inside can't start or end
 * with a space, or be only * and _, so the close comes after the first character that
 * isn't one of them (and a run like "_____" stays as typed).
 */
function findClose(text, marker, from, italic, next) {
  const start = from + marker.length;
  for (let j = text.indexOf(marker, next[start] + 1); j !== -1; j = text.indexOf(marker, j + 1)) {
    const inner = text.slice(start, j);
    if (inner !== inner.trim()) continue;
    // Italic markers inside a word are just characters, as in snake_case_name.
    if (italic && WORD.test(text[j + marker.length] || "")) continue;
    return j;
  }
  return -1;
}

/** The span that starts at `i`, with the index after it, or null if nothing starts there. */
function spanAt(text, i, next) {
  if (text[i] === "`") {
    const j = text.indexOf("`", i + 1);
    return j > i + 1 ? { span: { text: text.slice(i + 1, j), code: true }, end: j + 1 } : null;
  }
  for (const { marker, key } of MARKS) {
    if (!text.startsWith(marker, i)) continue;
    const italic = key === "italic";
    // A doubled marker that didn't close as bold never opens italic.
    if (italic && (text[i + 1] === marker || text[i - 1] === marker)) continue;
    if (italic && i > 0 && WORD.test(text[i - 1])) continue;
    const j = findClose(text, marker, i, italic, next);
    if (j !== -1) return { span: { text: text.slice(i + marker.length, j), [key]: true }, end: j + marker.length };
  }
  return null;
}

/** One line of text as spans: plain, bold, italic or code. Adjacent plain text is one span. */
export function parseInline(text) {
  const next = nextOther(text);
  const spans = [];
  let plain = "";
  let i = 0;
  while (i < text.length) {
    const hit = spanAt(text, i, next);
    if (!hit) {
      plain += text[i++];
      continue;
    }
    if (plain) spans.push({ text: plain });
    plain = "";
    spans.push(hit.span);
    i = hit.end;
  }
  if (plain) spans.push({ text: plain });
  return spans;
}

const HEADING = /^#{1,6}\s+(\S.*)$/;
const BULLET = /^[-*•]\s+(\S.*)$/;
const NUMBERED = /^(\d+)[.)]\s+(\S.*)$/;

/**
 * A reply as blocks: paragraphs, headings, lists and code. Blank lines separate
 * paragraphs, and a list ends at a blank or ordinary line.
 */
export function parseReply(text) {
  const blocks = [];
  let paragraph = null;
  let list = null;
  const lines = text.split(/\r?\n/);

  for (let n = 0; n < lines.length; n++) {
    const line = lines[n].trim();

    if (line.startsWith("```")) {
      const body = [];
      // An unclosed block runs to the end.
      for (n++; n < lines.length && !lines[n].trim().startsWith("```"); n++) body.push(lines[n]);
      blocks.push({ type: "code", text: body.join("\n") });
      paragraph = list = null;
      continue;
    }

    const heading = line.match(HEADING);
    const bullet = line.match(BULLET);
    const numbered = line.match(NUMBERED);

    if (bullet || numbered) {
      const ordered = !!numbered;
      if (!list || list.ordered !== ordered) {
        list = { type: "list", ordered, start: ordered ? Number(numbered[1]) : 1, items: [] };
        blocks.push(list);
      }
      list.items.push(parseInline(numbered ? numbered[2] : bullet[1]));
      paragraph = null;
    } else if (heading) {
      blocks.push({ type: "heading", spans: parseInline(heading[1]) });
      paragraph = list = null;
    } else if (line) {
      if (!paragraph) {
        paragraph = { type: "paragraph", lines: [] };
        blocks.push(paragraph);
      }
      paragraph.lines.push(parseInline(line));
      list = null;
    } else {
      paragraph = list = null;
    }
  }
  return blocks;
}

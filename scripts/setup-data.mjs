/**
 * Seeds src/data/*.json from the committed *.example.json files.
 *
 * The app imports src/data/*.json directly, but those files are gitignored so
 * that personal data never lands in the repo. Without this step a fresh clone
 * fails to build with "Could not resolve '../data/tasks.json'".
 *
 * Existing files are never overwritten, so your own data is safe.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "src", "data");

// The example data is authored in this month; dates are shifted to "now" so a
// first run shows a populated calendar instead of an empty one.
const BASE_YEAR = 2026;
const BASE_MONTH = 9;

const now = new Date();
const targetYear = now.getFullYear();
const targetMonth = now.getMonth() + 1;

const daysInMonth = (y, m) => new Date(y, m, 0).getDate();

function shiftDatePrefix(value) {
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})/, (whole, y, m, d) => {
    if (Number(y) !== BASE_YEAR || Number(m) !== BASE_MONTH) return whole;
    const day = Math.min(Number(d), daysInMonth(targetYear, targetMonth));
    const mm = String(targetMonth).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    return `${targetYear}-${mm}-${dd}`;
  });
}

function shift(node) {
  if (typeof node === "string") return shiftDatePrefix(node);
  if (Array.isArray(node)) return node.map(shift);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) => [shiftDatePrefix(k), shift(v)])
    );
  }
  return node;
}

let created = 0;
let skipped = 0;

for (const file of readdirSync(dataDir).filter((f) => f.endsWith(".example.json"))) {
  const target = join(dataDir, file.replace(".example.json", ".json"));
  if (existsSync(target)) {
    skipped++;
    continue;
  }
  const parsed = JSON.parse(readFileSync(join(dataDir, file), "utf8"));
  writeFileSync(target, JSON.stringify(shift(parsed), null, 2) + "\n", "utf8");
  created++;
  console.log(`  seeded src/data/${file.replace(".example.json", ".json")}`);
}

if (created > 0) console.log(`CalenDash: seeded ${created} data file(s) from examples.`);
if (created === 0 && skipped > 0) console.log("CalenDash: data files already present, nothing to seed.");

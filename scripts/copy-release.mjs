/**
 * Copies one published release from this repo into the old releases repo, where apps
 * installed before 2.1.0 look for updates. Run by .github/workflows/copy-release.yml:
 *
 *   node scripts/copy-release.mjs v2.1.0
 *
 * The copy is uploaded as a draft and published only once every file is there with the
 * same name and size, so an older install is never offered half a release.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const OLD_REPO = "juju20081126-boop/CalenDash-releases";
/** Older Windows installs read this file to find an update. */
const UPDATE_FILE = "latest.yml";

const describe = (assets) => assets.map((a) => `${a.name} (${a.size} bytes)`).sort();

function expectSameFiles(wanted, found, what) {
  const [want, got] = [describe(wanted), describe(found)];
  const missing = want.filter((line) => !got.includes(line));
  const extra = got.filter((line) => !want.includes(line));
  if (!missing.length && !extra.length) return;
  const lines = [`${what} doesn't match the release.`];
  if (missing.length) lines.push(`Missing or different: ${missing.join(", ")}`);
  if (extra.length) lines.push(`Not expected: ${extra.join(", ")}`);
  throw new Error(lines.join("\n"));
}

/**
 * gh(args, token) runs the GitHub CLI and resolves with what it prints; it rejects when gh fails.
 * Resolves with "copied", "already there" or "skipped".
 */
export async function copyRelease({ tag, from, to, gh, workDir, sourceToken, destToken, log = console.log }) {
  // Also keeps a hand-typed tag from being read as a gh option.
  if (!/^v\d[\w.-]*$/.test(String(tag))) throw new Error(`"${tag}" isn't a release tag. Expected something like v2.1.0.`);

  const release = JSON.parse(await gh(["release", "view", tag, "--repo", from, "--json", "name,body,isDraft,isPrerelease,assets"], sourceToken));
  if (release.isDraft) throw new Error(`${tag} is still a draft in ${from}. Publish it first.`);
  const skip = (why) => {
    log(`${why} Not copied.`);
    return "skipped";
  };
  if (release.isPrerelease) return skip(`${tag} is a pre-release.`);
  if (!release.assets.some((a) => a.name === UPDATE_FILE)) return skip(`${tag} has no ${UPDATE_FILE}, so older installs couldn't read it.`);

  const copies = JSON.parse(await gh(["release", "list", "--repo", to, "--json", "tagName,isDraft", "--limit", "100"], destToken));
  const existing = copies.find((r) => r.tagName === tag);
  if (existing && !existing.isDraft) {
    log(`${to} already has ${tag}. Nothing to do.`);
    return "already there";
  }

  const filesDir = path.join(workDir, "files");
  fs.mkdirSync(filesDir, { recursive: true });
  await gh(["release", "download", tag, "--repo", from, "--dir", filesDir], sourceToken);
  const files = fs.readdirSync(filesDir).map((name) => ({ name, size: fs.statSync(path.join(filesDir, name)).size }));
  expectSameFiles(release.assets, files, `The download of ${tag}`);

  // A draft left by a run that failed is reused: --clobber replaces the files it already holds.
  if (!existing) {
    const notes = path.join(workDir, "notes.md");
    fs.writeFileSync(notes, release.body || "");
    await gh(["release", "create", tag, "--repo", to, "--draft", "--title", release.name || tag.replace(/^v/, ""), "--notes-file", notes], destToken);
  }
  await gh(["release", "upload", tag, ...files.map((f) => path.join(filesDir, f.name)), "--repo", to, "--clobber"], destToken);

  const copy = JSON.parse(await gh(["release", "view", tag, "--repo", to, "--json", "assets"], destToken));
  expectSameFiles(release.assets, copy.assets, `The draft copy of ${tag} in ${to}`);

  await gh(["release", "edit", tag, "--repo", to, "--draft=false"], destToken);
  log(`Copied ${tag} to ${to}: ${files.length} files.`);
  return "copied";
}

const run = promisify(execFile);
const runGh = async (args, token) => (await run("gh", args, { env: { ...process.env, GH_TOKEN: token }, maxBuffer: 16 * 1024 * 1024 })).stdout;

/** Where the build uploads a release: build.publish in package.json. */
function buildRepo() {
  const { owner, repo } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).build.publish;
  return `${owner}/${repo}`;
}

/** The command line. Resolves with the exit code. */
export async function main([tag], env, { gh = runGh, log = console.log, error = console.error } = {}) {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "copy-release-"));
  try {
    if (!tag) throw new Error("Usage: node scripts/copy-release.mjs <tag>");
    if (!env.DEST_TOKEN) throw new Error(`The RELEASES_TOKEN secret is missing. It needs Contents read and write on ${OLD_REPO}.`);
    await copyRelease({ tag, from: buildRepo(), to: OLD_REPO, gh, workDir, sourceToken: env.SOURCE_TOKEN, destToken: env.DEST_TOKEN, log });
    return 0;
  } catch (err) {
    error(`::error::${String(err.stderr || err.message).trim()}`);
    return 1;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), process.env);
}

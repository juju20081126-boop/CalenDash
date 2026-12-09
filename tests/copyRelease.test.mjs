import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { copyRelease, main } from "../scripts/copy-release.mjs";

const FROM = "someone/app";
const TO = "someone/app-releases";

const FILES = [
  { name: "CalenDash-Setup-2.1.0.exe", size: 40 },
  { name: "CalenDash-Setup-2.1.0.exe.blockmap", size: 7 },
  { name: "CalenDash-2.1.0-universal.dmg", size: 60 },
  { name: "CalenDash-2.1.0-universal.dmg.blockmap", size: 9 },
  { name: "latest.yml", size: 5 },
  { name: "latest-mac.yml", size: 6 },
];

const release = (extra = {}) => ({ name: "2.1.0", body: "Dash chat and fixes.", isDraft: false, isPrerelease: false, assets: FILES, ...extra });
const sorted = (assets) => assets.map((a) => `${a.name} ${a.size}`).sort();
const failure = (stderr) => Object.assign(new Error("gh failed"), { stderr });

/**
 * Stands in for the gh CLI. Both repos' releases live in memory, and downloaded files are
 * real files of each asset's size. `download` and `upload` can shrink or drop a file.
 */
function fakeGitHub({ from = FROM, to = TO, source = release(), copies = {}, download = (file) => file, upload = (file) => file } = {}) {
  const repos = { [from]: { "v2.1.0": source }, [to]: structuredClone(copies) };
  const calls = [];
  const gh = async (args, token) => {
    const [noun, action, ...rest] = args;
    const option = (name) => args[args.indexOf(name) + 1];
    const repo = option("--repo");
    calls.push({ action, repo, token });
    const releases = repos[repo];
    if (noun !== "release" || !releases) throw new Error(`fake gh: unexpected ${args.join(" ")}`);
    if (action === "list") return JSON.stringify(Object.entries(releases).map(([tagName, r]) => ({ tagName, isDraft: r.isDraft })));

    const tag = rest[0];
    const found = releases[tag];
    if (action === "create") {
      if (found) throw failure(`a release with the same tag name already exists: ${tag}`);
      releases[tag] = { name: option("--title"), body: fs.readFileSync(option("--notes-file"), "utf8"), isDraft: args.includes("--draft"), isPrerelease: false, assets: [] };
      return "";
    }
    if (!found) throw failure("release not found");
    switch (action) {
      case "view":
        return JSON.stringify(found);
      case "download":
        for (const asset of found.assets) {
          const file = download(asset);
          if (file) fs.writeFileSync(path.join(option("--dir"), file.name), "x".repeat(file.size));
        }
        return "";
      case "upload":
        for (const filePath of rest.slice(1, rest.indexOf("--repo"))) {
          const file = upload({ name: path.basename(filePath), size: fs.statSync(filePath).size });
          if (file) found.assets = [...found.assets.filter((a) => a.name !== file.name), file];
        }
        return "";
      case "edit":
        if (args.includes("--draft=false")) found.isDraft = false;
        return "";
      default:
        throw new Error(`fake gh: unexpected ${args.join(" ")}`);
    }
  };
  return { gh, calls, copies: repos[to] };
}

function copy(t, github, tag = "v2.1.0") {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "copy-release-test-"));
  t.after(() => fs.rmSync(workDir, { recursive: true, force: true }));
  return copyRelease({ tag, from: FROM, to: TO, gh: github.gh, workDir, sourceToken: "read-token", destToken: "write-token", log: () => {} });
}

const callsTo = (github, repo) => github.calls.filter((c) => c.repo === repo);

test("copies a published release and publishes the copy", async (t) => {
  const github = fakeGitHub();
  assert.equal(await copy(t, github), "copied");
  const made = github.copies["v2.1.0"];
  assert.deepEqual({ name: made.name, body: made.body, isDraft: made.isDraft }, { name: "2.1.0", body: "Dash chat and fixes.", isDraft: false });
  assert.deepEqual(sorted(made.assets), sorted(FILES));
});

test("leaves the copy a draft when a file is missing", async (t) => {
  const github = fakeGitHub({ upload: (file) => (file.name === "latest.yml" ? null : file) });
  await assert.rejects(copy(t, github), /latest\.yml/);
  assert.equal(github.copies["v2.1.0"].isDraft, true);
});

test("leaves the copy a draft when a file is a different size", async (t) => {
  const github = fakeGitHub({ upload: (file) => (file.name.endsWith(".exe") ? { ...file, size: file.size - 1 } : file) });
  await assert.rejects(copy(t, github), /CalenDash-Setup-2\.1\.0\.exe/);
  assert.equal(github.copies["v2.1.0"].isDraft, true);
});

test("does nothing when the old repo already has that release", async (t) => {
  const github = fakeGitHub({ copies: { "v2.1.0": release() } });
  assert.equal(await copy(t, github), "already there");
  assert.deepEqual(github.calls.map((c) => c.action), ["view", "list"]);
});

test("finishes a copy that an earlier run left as a draft", async (t) => {
  const github = fakeGitHub({ copies: { "v2.1.0": release({ isDraft: true, assets: [FILES[0]] }) } });
  assert.equal(await copy(t, github), "copied");
  assert.equal(github.calls.some((c) => c.action === "create"), false);
  assert.equal(github.copies["v2.1.0"].isDraft, false);
  assert.deepEqual(sorted(github.copies["v2.1.0"].assets), sorted(FILES));
});

test("skips a pre-release", async (t) => {
  const github = fakeGitHub({ source: release({ isPrerelease: true }) });
  assert.equal(await copy(t, github), "skipped");
  assert.deepEqual(callsTo(github, TO), []);
});

test("skips a release that has no latest.yml", async (t) => {
  const github = fakeGitHub({ source: release({ assets: FILES.filter((f) => f.name !== "latest.yml") }) });
  assert.equal(await copy(t, github), "skipped");
  assert.deepEqual(callsTo(github, TO), []);
});

test("refuses a release that is still a draft here", async (t) => {
  const github = fakeGitHub({ source: release({ isDraft: true }) });
  await assert.rejects(copy(t, github), /draft/);
  assert.deepEqual(callsTo(github, TO), []);
});

test("stops when a download comes back short", async (t) => {
  const github = fakeGitHub({ download: (file) => (file.name.endsWith(".dmg") ? { ...file, size: file.size - 1 } : file) });
  await assert.rejects(copy(t, github), /download/i);
  assert.deepEqual(github.copies, {});
});

test("refuses a tag that isn't a version", async (t) => {
  const github = fakeGitHub();
  await assert.rejects(copy(t, github, "--repo=someone/else"), /release tag/);
  assert.deepEqual(github.calls, []);
});

test("uses the write token only for the old repo", async (t) => {
  const github = fakeGitHub();
  await copy(t, github);
  assert.deepEqual([...new Set(callsTo(github, FROM).map((c) => c.token))], ["read-token"]);
  assert.deepEqual([...new Set(callsTo(github, TO).map((c) => c.token))], ["write-token"]);
});

/* ── The command line ── */

const { owner, repo } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).build.publish;
const BUILD_REPO = `${owner}/${repo}`;
// Apps installed from 2.0.0 or 2.0.1 look for updates here.
const OLD_REPO = "juju20081126-boop/CalenDash-releases";
const TOKENS = { SOURCE_TOKEN: "read-token", DEST_TOKEN: "write-token" };

function quietly(gh) {
  const errors = [];
  return { errors, deps: { gh, log: () => {}, error: (line) => errors.push(line) } };
}

test("from the command line, it copies what the build published into the old releases repo", async () => {
  const github = fakeGitHub({ from: BUILD_REPO, to: OLD_REPO });
  const { deps } = quietly(github.gh);
  assert.equal(await main(["v2.1.0"], TOKENS, deps), 0);
  assert.equal(github.copies["v2.1.0"].isDraft, false);
  assert.deepEqual(sorted(github.copies["v2.1.0"].assets), sorted(FILES));
});

test("without the write token it names the missing secret and touches nothing", async () => {
  const github = fakeGitHub({ from: BUILD_REPO, to: OLD_REPO });
  const { errors, deps } = quietly(github.gh);
  assert.equal(await main(["v2.1.0"], { SOURCE_TOKEN: "read-token" }, deps), 1);
  assert.match(errors.join("\n"), /RELEASES_TOKEN/);
  assert.deepEqual(github.calls, []);
});

test("when gh fails it exits 1 and shows gh's own message", async () => {
  const { errors, deps } = quietly(async () => {
    throw failure("HTTP 401: Bad credentials\n");
  });
  assert.equal(await main(["v2.1.0"], TOKENS, deps), 1);
  assert.match(errors.join("\n"), /HTTP 401: Bad credentials/);
});

// The workflow runs the file with node. If that ever did nothing, the run would still be green.
test("run with node and no tag, it says how to use it and exits 1", () => {
  const script = fileURLToPath(new URL("../scripts/copy-release.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Usage: node scripts\/copy-release\.mjs <tag>/);
});

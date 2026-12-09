import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as version from "../src/utils/version.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// Where electron-builder uploads a release, and so where the installed app looks for updates.
const { owner, repo } = JSON.parse(read("package.json")).build.publish;
const buildRepo = `${owner}/${repo}`;
// Apps installed from 2.0.0 or 2.0.1 look for updates here. Nothing newer may depend on it.
const OLD_REPO = "juju20081126-boop/CalenDash-releases";

test("the app links to releases in the repo the build publishes to", () => {
  assert.equal(version.LATEST_RELEASE_URL, `https://github.com/${buildRepo}/releases/latest`);
  assert.equal(version.LATEST_RELEASE_API, `https://api.github.com/repos/${buildRepo}/releases/latest`);
});

test("new releases are not built into the old releases repo", () => {
  assert.notEqual(buildRepo, OLD_REPO);
});

test("no app code keeps its own copy of the old release address", () => {
  const stale = /CalenDash-releases\/releases|repos\/[\w-]+\/CalenDash-releases/;
  const files = ["src", "electron"].flatMap((dir) =>
    fs.readdirSync(path.join(root, dir), { recursive: true }).map((file) => path.join(dir, file)),
  );
  const offenders = files.filter((file) => /\.(js|jsx|cjs|mjs)$/.test(file) && stale.test(read(file)));
  assert.deepEqual(offenders, []);
});

test("the download page offers releases from the repo the build publishes to", () => {
  const page = read("site/index.html");
  // The page's script fills the Download buttons from this repo's newest release.
  assert.equal(page.match(/var REPO = "([^"]+)";/)?.[1], buildRepo);
  // The links the buttons keep when that lookup fails.
  const fallbacks = [...page.matchAll(/https:\/\/github\.com\/([\w-]+\/[\w-]+)\/releases/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(fallbacks)], [buildRepo]);
});

test("release.yml needs nothing from the old releases repo", () => {
  assert.doesNotMatch(read(".github/workflows/release.yml"), /CalenDash-releases|RELEASES_TOKEN/);
});

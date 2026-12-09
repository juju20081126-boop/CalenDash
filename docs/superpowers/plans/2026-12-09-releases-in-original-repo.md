# Releases in the Original Repo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From 2.1.0, build releases into `juju20081126-boop/CalenDash`, have the app check there for updates, and copy each published release to `CalenDash-releases` for older installs.

**Architecture:** The release repo is named once for the app (`src/utils/version.js`) and once for the build (`package.json`); a test keeps the two equal. `release.yml` uploads with GitHub's built-in token. A new workflow runs `scripts/copy-release.mjs`, which copies a published release into the old repo as a draft and publishes it only after a file check. The download page switches in a second, stacked pull request that waits until 2.1.0 is published.

**Tech Stack:** Node 22 test runner, electron-builder 26, GitHub Actions, the `gh` CLI.

**Spec:** `docs/superpowers/specs/2026-12-09-releases-in-original-repo-design.md`

## Global Constraints

- Release repo: `juju20081126-boop/CalenDash`. Old repo: `juju20081126-boop/CalenDash-releases`.
- Version: `2.1.0`. Edit `package.json` and `package-lock.json` by hand. Never run `npm version` (it makes a `v*` tag). Never create or push a `v*` tag.
- Work on `claude/releases-in-original-repo`. Never push to `master`. Never merge.
- Don't touch `TERMS_OF_SERVICE.md`, `src/components/TermsStep.jsx` or `scripts/install.mjs` (PR #15 owns them), or `electron/updater.js`.
- `site/index.html` and the README's download links change only in Task 5.
- No new dependencies. Stage files by name. Short comments, plain English.
- `npm test` and `npm run lint` stay clean after every task.

## Review Focus

Cases the spec implies but doesn't list. Each one has a test in Task 2.

1. A failed copy is run again and finds its own draft in the old repo: it finishes that draft.
2. A release with no `latest.yml` (notes only, like v1.2.0): not copied, so older installs never land on a release they can't read.
3. A download that comes back short: it stops before anything is created in the old repo.
4. A run by hand for a tag that is still a draft here: it refuses.
5. The token that can write is only ever used with the old repo.

---

## File Structure

| File | Change |
|---|---|
| `src/utils/version.js` | Add the release repo and its two addresses |
| `src/components/ReleaseLinkBanner.jsx`, `src/components/SettingsPage.jsx` | Use them |
| `package.json`, `package-lock.json` | `build.publish.repo`; the version |
| `.github/workflows/release.yml` | Draft and upload in this repo, built-in token |
| `scripts/copy-release.mjs` | New: the copy steps |
| `.github/workflows/copy-release.yml` | New: runs the script |
| `.github/workflows/sync-site.yml` | Comment only |
| `README.md`, `PROJECT_HANDOFF.md` | New shipping steps; no "private" |
| `tests/releaseRepo.test.mjs`, `tests/copyRelease.test.mjs` | New |
| `site/index.html` | Task 5 only |

---

### Task 1: The app and the build use the original repo

**Files:**
- Create: `tests/releaseRepo.test.mjs`
- Modify: `src/utils/version.js`, `src/components/ReleaseLinkBanner.jsx:6,100`, `src/components/SettingsPage.jsx:206,214`, `package.json:61`, `.github/workflows/release.yml`

**Interfaces:**
- Produces, from `src/utils/version.js`: `RELEASES_REPO`, `LATEST_RELEASE_URL`, `LATEST_RELEASE_API` (strings).

- [ ] **Step 1: Write the failing test**

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { RELEASES_REPO, LATEST_RELEASE_URL, LATEST_RELEASE_API } from "../src/utils/version.js";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("releases are published in the original repo", () => {
  assert.equal(RELEASES_REPO, "juju20081126-boop/CalenDash");
  assert.equal(LATEST_RELEASE_URL, "https://github.com/juju20081126-boop/CalenDash/releases/latest");
  assert.equal(LATEST_RELEASE_API, "https://api.github.com/repos/juju20081126-boop/CalenDash/releases/latest");
});

test("the build publishes to the repo the app checks", () => {
  const { provider, owner, repo, releaseType } = JSON.parse(read("package.json")).build.publish;
  assert.deepEqual({ provider, releaseType }, { provider: "github", releaseType: "draft" });
  assert.equal(`${owner}/${repo}`, RELEASES_REPO);
});

test("the Mac banner and the Settings link use that one address", () => {
  for (const file of ["src/components/ReleaseLinkBanner.jsx", "src/components/SettingsPage.jsx"]) {
    assert.doesNotMatch(read(file), /CalenDash-releases/, file);
    assert.match(read(file), /LATEST_RELEASE_(URL|API)/, file);
  }
});

test("release.yml builds into this repo with the built-in token", () => {
  const workflow = read(".github/workflows/release.yml");
  assert.doesNotMatch(workflow, /CalenDash-releases|RELEASES_TOKEN/);
  assert.match(workflow, /GH_TOKEN: \$\{\{ github\.token \}\}/);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test tests/releaseRepo.test.mjs`
Expected: all four fail (`RELEASES_REPO` is undefined; the build names `CalenDash-releases`).

- [ ] **Step 3: Add the three exports to `src/utils/version.js`**

`RELEASES_REPO = "juju20081126-boop/CalenDash"`; the other two are built from it. One comment: keep in step with `build.publish` in `package.json`.

- [ ] **Step 4: Use them in the banner and Settings**

`ReleaseLinkBanner.jsx`: drop `DEFAULT_LATEST_RELEASE_API`; use `LATEST_RELEASE_API` for the lookup and `LATEST_RELEASE_URL` as the fallback link. `SettingsPage.jsx`: drop `RELEASES_URL`; use `LATEST_RELEASE_URL`. The two test overrides (`window.__CALENDASH_RELEASE_API__`, `localStorage "calendash-release-api"`) stay.

- [ ] **Step 5: `package.json`: `build.publish.repo` becomes `"CalenDash"`**

- [ ] **Step 6: Rewrite the upload side of `release.yml`**

- Remove `env.RELEASES_REPO` and the missing-token check.
- `draft` and `release` each get `permissions: contents: write`; the workflow default stays `contents: read`.
- `draft`: `GH_TOKEN: ${{ github.token }}`, and `gh release view` / `gh release create` use `--repo "$GITHUB_REPOSITORY"`.
- `release`: checkout with `persist-credentials: false`; the upload step's `GH_TOKEN` is `${{ github.token }}`.
- The comment says releases are published here and copied to the old repo by `copy-release.yml` (without the old repo's name, so the test stays simple).

- [ ] **Step 7: Run the tests**

Run: `node --test tests/releaseRepo.test.mjs`, then `npm test` and `npm run lint`
Expected: 4 of 4; everything else still passes; lint prints nothing.

- [ ] **Step 8: Commit** (`tests/releaseRepo.test.mjs`, the three `src` files, `package.json`, `release.yml`)

---

### Task 2: Copy each release to the old repo

**Files:**
- Create: `scripts/copy-release.mjs`, `.github/workflows/copy-release.yml`, `tests/copyRelease.test.mjs`

**Interfaces:**
- Consumes: `RELEASES_REPO` (Task 1).
- Produces, from `scripts/copy-release.mjs`:

```js
export const SOURCE_REPO = "juju20081126-boop/CalenDash";
export const DEST_REPO = "juju20081126-boop/CalenDash-releases";
// gh(args: string[], token: string) => Promise<string>   stdout of the gh CLI; rejects when gh fails
export async function copyRelease({ tag, gh, workDir, sourceToken, destToken, log = console.log })
// resolves "copied" | "already there" | "skipped"; rejects with an Error when the copy must not be published
```

- The `gh` calls it makes, in this order (the fake in the tests matches these shapes):

| # | Arguments | Token |
|---|---|---|
| 1 | `release view <tag> --repo SOURCE_REPO --json name,body,isDraft,isPrerelease,assets` | source |
| 2 | `release list --repo DEST_REPO --json tagName,isDraft --limit 100` | dest |
| 3 | `release download <tag> --repo SOURCE_REPO --dir <workDir>/files` | source |
| 4 | `release create <tag> --repo DEST_REPO --draft --title <name> --notes-file <workDir>/notes.md` | dest |
| 5 | `release upload <tag> <file>... --repo DEST_REPO --clobber` | dest |
| 6 | `release view <tag> --repo DEST_REPO --json assets` | dest |
| 7 | `release edit <tag> --repo DEST_REPO --draft=false` | dest |

- [ ] **Step 1: Write the failing tests**

`tests/copyRelease.test.mjs` has a `fakeGitHub({ source, dest, download, upload })`: a stand-in for `gh` that keeps both repos' releases in memory, answers the seven calls above, writes real files of each asset's size on download, and records `{ action, repo, token }` per call. `download` and `upload` are per-file hooks that can shrink or drop a file. The source release is `v2.1.0`, named `2.1.0`, body `Dash chat and fixes.`, with six files: `CalenDash-Setup-2.1.0.exe`, its `.blockmap`, `CalenDash-2.1.0-universal.dmg`, its `.blockmap`, `latest.yml`, `latest-mac.yml`.

| Test | Asserts |
|---|---|
| copies a published release and publishes the copy | resolves `"copied"`; the old repo's `v2.1.0` has `isDraft: false`, the same name and body, and the same six names and sizes |
| leaves the copy a draft when a file is missing | `upload` drops `latest.yml`; rejects with `/latest\.yml/`; `isDraft` is still `true` |
| leaves the copy a draft when a file is a different size | `upload` shrinks the `.exe` by a byte; rejects; `isDraft` is still `true` |
| does nothing when the old repo already has that release | resolves `"already there"`; the only call to the old repo is `list`; no `download` |
| finishes a copy that an earlier run left as a draft | old repo starts with a draft holding one file; resolves `"copied"`; no `create` call; six files, published |
| skips a pre-release | resolves `"skipped"`; no call names the old repo |
| skips a release that has no latest.yml | same |
| refuses a release that is still a draft here | rejects with `/draft/`; no call names the old repo |
| stops when a download comes back short | `download` shrinks the `.dmg`; rejects with `/download/i`; the old repo has no `v2.1.0` |
| uses the write token only for the old repo | after a copy, every call's token is `"read-token"` for `SOURCE_REPO` and `"write-token"` for `DEST_REPO` |
| the copy starts from the repo the app checks | `SOURCE_REPO === RELEASES_REPO`; `DEST_REPO === "juju20081126-boop/CalenDash-releases"` |

- [ ] **Step 2: Run them and see them fail**

Run: `node --test tests/copyRelease.test.mjs`
Expected: fails to import `../scripts/copy-release.mjs`.

- [ ] **Step 3: Write `scripts/copy-release.mjs`**

`copyRelease` in order: read the source release; refuse a draft; skip a pre-release or one without `latest.yml`; look for the tag in the old repo and stop if it is published there; download and compare names and sizes on disk with the source; create the draft unless one exists; upload; read the copy back and compare names and sizes with the source; publish. Every mismatch throws an Error that lists what was expected and what was found.

Run as a program (`node scripts/copy-release.mjs <tag>`), it reads `SOURCE_TOKEN` and `DEST_TOKEN`, uses a fresh temp folder, and calls the real `gh` through `execFile` with `GH_TOKEN` set per call. A missing `DEST_TOKEN` fails with: `The RELEASES_TOKEN secret is missing. It needs Contents read and write on juju20081126-boop/CalenDash-releases.` Errors print as `::error::…` and exit 1.

- [ ] **Step 4: Run the tests**

Run: `node --test tests/copyRelease.test.mjs`
Expected: 11 of 11.

- [ ] **Step 5: Write `.github/workflows/copy-release.yml`**

Name `Copy release`. Triggers: `release: types: [published]`, and `workflow_dispatch` with a required `tag` input. `permissions: contents: read`. One job on `ubuntu-latest`: checkout (`persist-credentials: false`), Node 22, then `node scripts/copy-release.mjs "$TAG"` with `SOURCE_TOKEN: ${{ github.token }}`, `DEST_TOKEN: ${{ secrets.RELEASES_TOKEN }}` and `TAG: ${{ github.event.release.tag_name || inputs.tag }}` (the tag reaches the shell through `env`, never pasted into the script).

- [ ] **Step 6: `npm test`, `npm run lint`, then commit** (the three new files)

---

### Task 3: Version 2.1.0 and the docs

**Files:**
- Modify: `package.json:4`, `package-lock.json:3,9`, `README.md:49-51`, `PROJECT_HANDOFF.md` (Repos row, GitHub secrets row, "Shipping an update", Timeline), `.github/workflows/sync-site.yml:3-4`

- [ ] **Step 1: Version `2.1.0`** in `package.json` and both places in `package-lock.json`, by hand.

Check: `node -p "[require('./package.json').version, require('./package-lock.json').version, require('./package-lock.json').packages[''].version].join()"` prints `2.1.0,2.1.0,2.1.0`, and `git tag --list "v2.1*"` prints nothing.

- [ ] **Step 2: README "Shipping an update (maintainers)"**

The draft is built on this repo's Releases page; publishing it makes installed apps offer it; a copy goes to CalenDash-releases for apps installed before 2.1.0. No "private". Lines 33-34 (the download links) are not touched.

- [ ] **Step 3: `PROJECT_HANDOFF.md`**

- Repos row: the code repo holds the code and, from 2.1.0, the releases, and is public; CalenDash-releases keeps the 2.0.x releases, a copy of each newer one, the download page and the Terms.
- GitHub secrets row: `RELEASES_TOKEN` still expires; releases build without it, but the copy and the site sync stop until it is renewed.
- "Shipping an update": step 3 names this repo; a new step 5 says `copy-release.yml` copies the release, to check its run is green, and how to run it by hand; one line that every release published here must be one `release.yml` built, because the app reads `latest.yml` from the newest one.
- Timeline: a `Dec 9` line (both repos public; the open pull requests merged; releases move here from 2.1.0, with the spec's path).
- "Version" and "Latest release" stay 2.0.1 until Task 5.

- [ ] **Step 4: `sync-site.yml` comment** no longer says the code stays private.

- [ ] **Step 5: `npm test`, `npm run lint`, then commit** (version as one commit, docs as another)

---

### Task 4: Prove it and open the pull request

- [ ] **Step 1: Full checks**

Run: `npm test` (expect 0 failures), `npm run lint` (expect no output).

- [ ] **Step 2: The built app checks the original repo**

Run: `npm run build && npx electron-builder --win nsis --publish never --config.directories.output="<scratchpad>/release-check"`
Then read `<scratchpad>/release-check/win-unpacked/resources/app-update.yml`.
Expected: `owner: juju20081126-boop`, `repo: CalenDash`, `provider: github`. It must be the `nsis` target: `--dir` alone doesn't write this file. Delete the scratch build afterwards (it holds local data).

- [ ] **Step 3: Both workflow files parse**

Run a one-off `node -e` that loads `release.yml` and `copy-release.yml` with `js-yaml` (already in `node_modules`) and prints each one's triggers, jobs and job permissions.

- [ ] **Step 4: Read the whole diff against `master`** for leftovers (`git grep -n "CalenDash-releases"` should show only the copy script and workflow, `sync-site.yml`, the docs, `TermsStep.jsx`, `TERMS_OF_SERVICE.md` and `site/index.html`).

- [ ] **Step 5: Push the branch and open the pull request**

The description carries the spec's "What only a real release can show" steps for Justin, and says what was and wasn't verified. Then check GitHub shows no workflow-file error for the branch and that CI passes.

---

### Task 5: The second pull request (draft, for after 2.1.0 is published)

**Files:**
- Modify: `tests/releaseRepo.test.mjs`, `site/index.html:561,566,724,725,806`, `README.md:33-34`, `PROJECT_HANDOFF.md:4,36`

Branch `claude/download-page-original-repo`, cut from `claude/releases-in-original-repo`. The pull request is a **draft** based on that branch, titled so it can't be merged early by mistake.

- [ ] **Step 1: Add the failing test**

```js
test("the download page reads the same repo", () => {
  const page = read("site/index.html");
  assert.match(page, /var REPO = "juju20081126-boop\/CalenDash";/);
  assert.doesNotMatch(page, /CalenDash-releases\/releases/);
});
```

Run: `node --test tests/releaseRepo.test.mjs` — expect this one to fail.

- [ ] **Step 2: `site/index.html`**

`REPO` becomes `juju20081126-boop/CalenDash`; the two default button links, "All Releases" and "GitHub" point at the original repo. The "Terms & Privacy" link (line 723) stays.

- [ ] **Step 3: README download links and the handoff's "Version" and "Latest release" lines** name 2.1.0 in this repo's Releases, with no date (this merges only after it is published).

- [ ] **Step 4: `npm test`, `npm run lint`, commit, push, open the draft pull request**

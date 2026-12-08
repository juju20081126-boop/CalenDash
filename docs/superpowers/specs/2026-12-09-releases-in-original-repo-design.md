# CalenDash: Releases in the Original Repo — Design

**Date:** 2026-12-09
**Status:** Draft for review
**Ships in:** 2.1.0 (branch `claude/releases-in-original-repo`)

## Goal

Put the installers on the Releases page of the original repo, `juju20081126-boop/CalenDash`, and
have the app look there for updates. Both repos are public now, so the installers no longer need
a repo of their own. People who installed 2.0.0 or 2.0.1 must still be offered updates.

Justin asked for this on Dec 9 ("merge the exe starter into the release of the original github")
and chose "the newest app": a new release built from `master`, not a copy of 2.0.1.

## Today

- Pushing a `v*` tag runs `release.yml`. It builds the Windows and Mac installers into a draft
  release in `CalenDash-releases`, using the `RELEASES_TOKEN` secret.
- `build.publish` in `package.json` names `CalenDash-releases`. The build writes that address
  into the app, and that is where the installed app looks for updates.
- The Mac banner, the Settings link, the README and the download page point there too.
- The original repo's Releases page has three old entries, v1.0.0 to v1.2.0 (the browser
  version). None has any files, and v1.2.0 is marked "Latest".
- 2.0.0 and 2.0.1 have 9 installer downloads in total (4 Windows, 5 Mac).

## Approaches

1. **Publish in the original repo and copy each release to the old one. (Chosen.)** New installs
   update from the original repo. A small workflow copies every published release into
   `CalenDash-releases`, so 2.0.x installs are still offered updates. Cost: one more workflow.
2. **Publish in the original repo only.** The simplest, but 2.0.x installs would never hear of
   an update again. Those people would have to reinstall by hand.
3. **Keep publishing in `CalenDash-releases` and copy into the original repo.** Updates don't
   change at all, but every app, old and new, depends on the second repo for good.

Why 1: the installers end up where Justin wants them, nobody is left behind, and the second repo
can fade out later (when nobody runs 2.0.x any more, delete the copy workflow).

## Design

### Building a release

- `build.publish.repo` in `package.json` becomes `CalenDash`. Apps built from then on check the
  original repo. `electron/updater.js` doesn't change: it uses the address the build wrote.
- `release.yml` creates the draft and uploads the files in this repo, with GitHub's built-in
  token instead of `RELEASES_TOKEN`. Only its two jobs get write access, and the checkout
  doesn't keep the token.
- The version becomes `2.1.0` in `package.json` and `package-lock.json`.

### Copying to the old repo

A new workflow, `copy-release.yml`, runs when a release here is published (pre-releases are
skipped). It can also be run by hand with a tag, to retry.

1. Download the release's files.
2. Upload them to a **draft** with the same tag in `CalenDash-releases`.
3. Check that every file arrived with the same name and size.
4. Only then publish the copy.

If a step fails, the copy stays a hidden draft and the run goes red. If the old repo already has
a published release with that tag, it does nothing.

The steps live in `scripts/copy-release.mjs`, so tests can run them against a fake GitHub.

It uses `RELEASES_TOKEN`. Today an expired token stops releases from building. After this
change it only stops this copy and the site sync, until the token is renewed.

### In the app

One constant for the release repo in `src/utils/version.js`, used by the Mac banner
(`ReleaseLinkBanner.jsx`) and the Settings link (`SettingsPage.jsx`).

### Docs

The README, `PROJECT_HANDOFF.md` and the comments in the two workflows stop saying the code repo
is private. "Shipping an update" gets the new steps.

### A second, small pull request, for after 2.1.0 is published

It switches the download page (`site/index.html`), the README's download links and the handoff's
"Latest release" row to the original repo.

It has to wait. Merging a change to `site/` updates the public download page right away, and
until 2.1.0 is published the original repo's newest release is v1.2.0, which has no files. The
Download buttons would lead nowhere. Nothing breaks while it waits: the page keeps serving the
copy in `CalenDash-releases`, which has the same files.

## Decisions

Justin's: installers on the original repo's Releases page; a new release rather than a copy of
2.0.1; older installs keep getting updates.

Claude's calls, say if any should change:

- The built-in GitHub token for building, so no new secret is needed.
- Copy every release automatically, not just the first one, so a 2.0.x install goes straight to
  the newest version.
- Two pull requests, in the order above.
- Version `2.1.0`: the Dash chat and the new license are more than a patch, and `LICENSE`
  already says "2.0.1 and earlier" were MIT.

## Not changing

- The download page's address (`https://juju20081126-boop.github.io/CalenDash-releases/`) and
  `sync-site.yml` copying the page and the Terms there.
- The Terms link in the app and the issues link in the Terms. Both still work, and PR #15 (the
  Dash rename) is editing those files.
- The old v1.x entries, the 2.0.0 and 2.0.1 files in `CalenDash-releases`, and the Mac build
  (still unsigned, banner only).
- No new check that the tag matches `package.json`. As today, the handoff says they must match.

## Done when

Each item is shown with command output, not just claimed.

1. `npm test`, `npm run lint` and `npm run build` pass, including new tests:
   - the app's release repo and `build.publish` name the same repo, and `release.yml` names no
     other one;
   - the copy script, against a fake GitHub: it publishes when every file matches; it doesn't
     publish when a file is missing or a different size; it does nothing when the old repo
     already has that release published.
2. A local Windows build's `resources/app-update.yml` says `repo: CalenDash`.
3. Both workflow files parse, and GitHub shows no workflow-file error on the branch.
4. The pull request lists the checks below for Justin.

## What only a real release can show

The two workflows first run for real on the 2.1.0 tag, and only Justin pushes tags. If the build
fails, nothing reaches users: it only ever makes a draft.

1. If 2.1.0 should carry the Dash wording in the Terms, merge PR #15 first.
2. Merge this pull request. Then, on `master`: `git tag v2.1.0 && git push origin v2.1.0`.
3. Wait for the **Release** run. The original repo's Releases page shows a **draft** 2.1.0 with
   6 files. Users can't see drafts.
4. Install `CalenDash-Setup-2.1.0.exe` from the draft and check the app. In Settings, "Couldn't
   check for updates" is expected until the draft is published.
5. Publish the draft. The **Copy release** run should go green and `CalenDash-releases` should
   show 2.1.0 with the same 6 files. Claude can compare the two repos from here.
6. Optional: a computer still on 2.0.x should offer 2.1.0 the next time CalenDash starts.
7. Merge the second pull request.

## Risks

- **The copy fails.** Older installs wouldn't see the update until it's rerun. They can't get a
  half-copied one, because the copy is published only after the file check.
- **The built-in token can write to this repo** while the files upload. That is the usual setup
  for this build tool, and it is limited as described above.

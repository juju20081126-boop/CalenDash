/**
 * Version and Terms utility helpers.
 */
export const TERMS_VERSION = "2026-11-02";
export const TERMS_KEY = "calendash-terms-accepted";

// Where releases are published. Keep in step with build.publish in package.json.
const RELEASES_REPO = "juju20081126-boop/CalenDash";
export const LATEST_RELEASE_URL = `https://github.com/${RELEASES_REPO}/releases/latest`;
export const LATEST_RELEASE_API = `https://api.github.com/repos/${RELEASES_REPO}/releases/latest`;

/**
 * Returns true if latestTag is strictly newer than currentVersion according to semver.
 */
export function isNewerVersion(latestTag, currentVersion) {
  if (!latestTag || !currentVersion) return false;
  const parse = (v) => String(v).replace(/^v/, "").trim().split(".").map((n) => parseInt(n, 10) || 0);
  const lParts = parse(latestTag);
  const cParts = parse(currentVersion);
  for (let i = 0; i < Math.max(lParts.length, cParts.length); i++) {
    const l = lParts[i] || 0;
    const c = cParts[i] || 0;
    if (l > c) return true;
    if (l < c) return false;
  }
  return false;
}

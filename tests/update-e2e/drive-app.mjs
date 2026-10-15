/**
 * Clicks through an in-app update in the running desktop app and screenshots each step.
 * Usage: node tests/update-e2e/drive-app.mjs <debug port> <expected new version> <screenshot folder>
 */
import path from "node:path";
import process from "node:process";
import { connectToApp } from "./cdp.mjs";

const [port, version, outDir] = process.argv.slice(2);
const banner = "(document.querySelector('.update-banner')?.innerText || '')";
const clickButton = (label) =>
  `[...document.querySelectorAll('.update-banner button')].find((b) => b.innerText.trim() === ${JSON.stringify(label)}).click()`;

const app = await connectToApp(Number(port), { timeoutMs: 60_000 });
// The banner sits at the top of the page's scroll area; bring it into view before each screenshot.
const showBanner = () => app.evaluate("document.querySelector('.update-banner')?.scrollIntoView({ block: 'center' }), true");

await app.waitFor(`${banner}.includes(${JSON.stringify(`CalenDash ${version} is available`)})`, 60_000);
await showBanner();
await app.screenshot(path.join(outDir, "update-1-available.png"));
console.log("Banner: available");

await app.evaluate(`${clickButton("Update")}, true`);
const seen = await app.waitFor(
  `(() => { const bar = document.querySelector('.update-banner [role=progressbar]');
            const v = bar ? Number(bar.getAttribute('aria-valuenow')) : -1;
            return v >= 15 && v <= 85 ? v : 0; })()`,
  120_000,
);
await showBanner();
await app.screenshot(path.join(outDir, "update-2-downloading.png"));
console.log(`Banner: downloading, progress bar at ${seen}%`);

await app.waitFor(`${banner}.includes('Ready to install')`, 300_000);
await showBanner();
await app.screenshot(path.join(outDir, "update-3-ready.png"));
console.log("Banner: ready to install");

// Clicked after a short delay so this call returns before the app quits.
await app.evaluate(`setTimeout(() => ${clickButton("Restart to update")}, 200), true`);
app.close();
console.log("Clicked Restart to update");

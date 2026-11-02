#!/usr/bin/env node
/**
 * CalenDash Interactive Setup & Installer
 * Cross-platform installer for macOS, Windows, and Linux.
 */
import readline from "node:readline";
import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

// Color helpers
const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  magenta: "\x1b[35m",
  blue: "\x1b[34m",
};

function banner() {
  console.log(`
${c.cyan}${c.bold}====================================================
           CalenDash Setup & Installer
    Local-First Academic Planner & Calendar
====================================================${c.reset}
`);
}

function createPrompt() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let isClosed = false;
  rl.on("close", () => {
    isClosed = true;
  });

  return {
    async askYesNo(question, defaultValue = true) {
      if (isClosed) return defaultValue;
      const suffix = defaultValue ? " [Y/n]: " : " [y/N]: ";
      return new Promise((resolve) => {
        let settled = false;
        const onClose = () => {
          if (!settled) {
            settled = true;
            resolve(defaultValue);
          }
        };
        rl.once("close", onClose);
        rl.question(`${c.bold}${question}${c.reset}${c.dim}${suffix}${c.reset}`, (raw) => {
          if (!settled) {
            settled = true;
            rl.removeListener("close", onClose);
            const ans = raw.trim().toLowerCase();
            if (ans === "") {
              resolve(defaultValue);
            } else {
              resolve(ans === "y" || ans === "yes");
            }
          }
        });
      });
    },
    close() {
      rl.close();
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const autoYes = args.includes("--yes") || args.includes("-y");
  const noLaunch = args.includes("--no-launch");

  banner();

  // ----------------------------------------------------
  // 1. Terms of Service & Privacy Notice
  // ----------------------------------------------------
  console.log(`${c.yellow}${c.bold}TERMS OF SERVICE & PRIVACY SUMMARY${c.reset}`);
  console.log(`${c.dim}Please review the CalenDash Terms of Service (TERMS_OF_SERVICE.md):${c.reset}`);
  console.log(`
  1. ${c.bold}100% Local-First:${c.reset} Your data is stored exclusively on your device.
     There are no central servers, no user accounts, and no data harvesting.
  2. ${c.bold}Third-Party Sync:${c.reset} Calendar feeds (Google, Apple, Outlook) and OAuth
     tokens stay strictly on your local machine.
  3. ${c.bold}Optional AI Copilot:${c.reset} Uses your own AI (an API key, a local model, or an
     AI tool on your computer). No calendar changes are ever made without your explicit
     confirmation.
  4. ${c.bold}License & Liability:${c.reset} Free to use, with all rights reserved, and provided
     without warranties. You maintain ownership and responsibility for your data.
`);

  const prompt = createPrompt();
  let agreed = autoYes;

  if (!agreed) {
    agreed = await prompt.askYesNo("Do you accept the Terms of Service to continue?", false);
  }

  if (!agreed) {
    prompt.close();
    console.log(`\n${c.red}Installation cancelled.${c.reset} You must accept the Terms of Service to use CalenDash.\n`);
    process.exit(1);
  }
  console.log(`\n${c.green}✓ Terms of Service accepted.${c.reset}\n`);

  // ----------------------------------------------------
  // 2. Component Selection (Ask what to install)
  // ----------------------------------------------------
  console.log(`${c.cyan}${c.bold}CHOOSE COMPONENTS TO INSTALL${c.reset}`);
  console.log(`${c.dim}Customize your installation below:${c.reset}\n`);

  const hasNodeModules = fs.existsSync(path.join(projectRoot, "node_modules"));
  let installDeps = true;
  let seedData = true;
  let buildApp = true;
  let createShortcut = true;
  let launchNow = !noLaunch;

  if (!autoYes) {
    installDeps = await prompt.askYesNo(
      `1. Install/Update dependencies (React, Vite, ical.js, Framer Motion)?${hasNodeModules ? " (Already installed)" : ""}`,
      !hasNodeModules
    );

    seedData = await prompt.askYesNo(
      "2. Initialize starter planner data (classes, template tasks, schedule)?",
      true
    );

    buildApp = await prompt.askYesNo(
      "3. Build production bundle (recommended for fast, instant loading)?",
      true
    );

    const platformLabel = process.platform === "win32" ? "Windows .lnk" : process.platform === "darwin" ? "macOS .command" : "Linux .desktop";
    createShortcut = await prompt.askYesNo(
      `4. Create a Desktop shortcut launcher (${platformLabel})?`,
      true
    );

    launchNow = await prompt.askYesNo(
      "5. Launch CalenDash in your browser immediately after setup?",
      !noLaunch
    );

    // ----------------------------------------------------
    // 3. Confirmation
    // ----------------------------------------------------
    console.log(`\n${c.bold}Installation Summary:${c.reset}`);
    console.log(`  • Install dependencies:     ${installDeps ? c.green + "Yes" : c.dim + "Skip"}${c.reset}`);
    console.log(`  • Initialize starter data:   ${seedData ? c.green + "Yes" : c.dim + "Skip"}${c.reset}`);
    console.log(`  • Build production app:     ${buildApp ? c.green + "Yes" : c.dim + "Skip"}${c.reset}`);
    console.log(`  • Create Desktop shortcut:  ${createShortcut ? c.green + "Yes" : c.dim + "Skip"}${c.reset}`);
    console.log(`  • Launch after setup:       ${launchNow ? c.green + "Yes" : c.dim + "Skip"}${c.reset}\n`);

    const proceed = await prompt.askYesNo("Proceed with installation with these settings?", true);
    if (!proceed) {
      prompt.close();
      console.log(`\n${c.yellow}Setup aborted by user.${c.reset}\n`);
      process.exit(0);
    }
  }

  prompt.close();

  // ----------------------------------------------------
  // 4. Execution
  // ----------------------------------------------------
  console.log(`\n${c.cyan}${c.bold}Starting installation...${c.reset}\n`);

  // Step 1: Dependencies
  if (installDeps) {
    console.log(`${c.blue}→ [1/4] Installing dependencies via npm...${c.reset}`);
    try {
      execSync("npm install", { cwd: projectRoot, stdio: "inherit" });
      console.log(`${c.green}✓ Dependencies installed successfully.${c.reset}\n`);
    } catch (err) {
      console.error(`${c.red}✗ npm install failed: ${err.message}${c.reset}\n`);
      process.exit(1);
    }
  } else {
    console.log(`${c.dim}→ [1/4] Skipped dependency installation.${c.reset}\n`);
  }

  // Step 2: Seed data
  if (seedData) {
    console.log(`${c.blue}→ [2/4] Setting up planner data files...${c.reset}`);
    try {
      execSync("node scripts/setup-data.mjs", { cwd: projectRoot, stdio: "inherit" });
      console.log(`${c.green}✓ Starter planner data initialized.${c.reset}\n`);
    } catch (err) {
      console.warn(`${c.yellow}⚠ Could not seed starter data: ${err.message}${c.reset}\n`);
    }
  } else {
    console.log(`${c.dim}→ [2/4] Skipped data initialization.${c.reset}\n`);
  }

  // Step 3: Build
  if (buildApp) {
    console.log(`${c.blue}→ [3/4] Building production application...${c.reset}`);
    try {
      execSync("npm run build", { cwd: projectRoot, stdio: "inherit" });
      console.log(`${c.green}✓ Production build ready in dist/.${c.reset}\n`);
    } catch (err) {
      console.log(`${c.yellow}⚠ Production build failed. You can still run CalenDash in development mode with npm run dev.${c.reset}\n`);
    }
  } else {
    console.log(`${c.dim}→ [3/4] Skipped production build.${c.reset}\n`);
  }

  // Step 4: Desktop Shortcut
  if (createShortcut) {
    console.log(`${c.blue}→ [4/4] Creating Desktop shortcut...${c.reset}`);
    try {
      if (process.platform === "win32") {
        // Windows: execute create-shortcut.ps1
        const psScript = path.join(projectRoot, "create-shortcut.ps1");
        execSync(`powershell -ExecutionPolicy Bypass -File "${psScript}"`, { cwd: projectRoot, stdio: "inherit" });
      } else if (process.platform === "darwin") {
        // macOS: create desktop .command launcher
        const desktop = path.join(os.homedir(), "Desktop");
        const launcherPath = path.join(desktop, "CalenDash.command");
        const startScript = path.join(projectRoot, "start.command");

        const content = `#!/usr/bin/env bash
# CalenDash Desktop Launcher
cd "${projectRoot}"
exec "${startScript}"
`;
        fs.writeFileSync(launcherPath, content, { mode: 0o755 });
        try {
          fs.chmodSync(path.join(projectRoot, "start.command"), 0o755);
          fs.chmodSync(path.join(projectRoot, "start.sh"), 0o755);
        } catch {}

        console.log(`${c.green}✓ macOS Desktop shortcut created at: ${launcherPath}${c.reset}`);
      } else {
        // Linux: create .desktop file
        const desktop = path.join(os.homedir(), "Desktop");
        const desktopFile = path.join(desktop, "CalenDash.desktop");
        const startScript = path.join(projectRoot, "start.sh");
        const content = `[Desktop Entry]
Name=CalenDash
Comment=Local-First Academic Planner
Exec="${startScript}"
Terminal=true
Type=Application
Categories=Office;Calendar;
`;
        if (fs.existsSync(desktop)) {
          fs.writeFileSync(desktopFile, content, { mode: 0o755 });
          console.log(`${c.green}✓ Desktop shortcut created at: ${desktopFile}${c.reset}`);
        } else {
          console.log(`${c.yellow}⚠ No Desktop folder at ${desktop}, so no shortcut was created. Run ./start.sh to launch.${c.reset}`);
        }
      }
    } catch (err) {
      console.log(`${c.yellow}⚠ Could not create shortcut automatically: ${err.message}${c.reset}`);
    }
    console.log("");
  } else {
    console.log(`${c.dim}→ [4/4] Skipped shortcut creation.${c.reset}\n`);
  }

  // ----------------------------------------------------
  // Finished!
  // ----------------------------------------------------
  console.log(`${c.green}${c.bold}====================================================
           Setup Completed Successfully!
====================================================${c.reset}`);
  console.log(`
${c.bold}How to start CalenDash anytime:${c.reset}
  • ${c.cyan}Windows:${c.reset} Double-click ${c.bold}start.bat${c.reset} or your Desktop icon
  • ${c.cyan}macOS:${c.reset}   Double-click ${c.bold}start.command${c.reset} or your Desktop icon
  • ${c.cyan}Linux:${c.reset}   Run ${c.bold}./start.sh${c.reset}
`);

  if (launchNow) {
    console.log(`${c.cyan}Launching CalenDash now...${c.reset}\n`);
    if (process.platform === "win32") {
      spawn("cmd.exe", ["/c", path.join(projectRoot, "start.bat")], {
        cwd: projectRoot,
        detached: true,
        stdio: "ignore",
      }).unref();
    } else {
      spawn("/usr/bin/env", ["bash", path.join(projectRoot, "start.sh")], {
        cwd: projectRoot,
        detached: true,
        stdio: "ignore",
      }).unref();
    }
  }
}

main().catch((err) => {
  console.error(`\n${c.red}An error occurred during installation: ${err.message}${c.reset}\n`);
  process.exit(1);
});

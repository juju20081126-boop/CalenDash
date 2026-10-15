/** What the update banner and Settings show for each update state (see electron/updateState.js). */

export function bannerView(state) {
  switch (state?.status) {
    case "available":
      return { text: `CalenDash ${state.version} is available`, version: state.version, action: "download", label: "Update" };
    case "downloading":
      return { text: `Downloading ${state.version}`, version: state.version, progress: state.percent };
    case "ready":
      return { text: "Ready to install", version: state.version, action: "install", label: "Restart to update" };
    case "installing":
      return { text: "Restarting to install…", version: state.version };
    case "error":
      // Check errors stay in Settings; only a failed download interrupts the page.
      return state.during === "download"
        ? { text: state.message, version: state.version, action: "download", label: "Try again" }
        : null;
    default:
      return null;
  }
}

export function statusView(state) {
  switch (state?.status) {
    case "checking":
      return { text: "Checking for updates…" };
    case "up-to-date":
      return { text: "You're up to date." };
    case "available":
      return { text: `CalenDash ${state.version} is available.`, action: "download", label: "Update" };
    case "downloading":
      return { text: `Downloading ${state.version}… ${state.percent}%`, progress: state.percent };
    case "ready":
      return { text: `CalenDash ${state.version} is ready to install.`, action: "install", label: "Restart to update" };
    case "installing":
      return { text: `Restarting to install CalenDash ${state.version}…` };
    case "error":
      return state.during === "download"
        ? { text: state.message, action: "download", label: "Try again" }
        : { text: state.message };
    default:
      return { text: "" };
  }
}

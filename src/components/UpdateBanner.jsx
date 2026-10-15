import { useState } from "react";
import { LuSparkles, LuX } from "react-icons/lu";
import { Button, IconButton, ProgressBar } from "./ui.jsx";
import { useUpdates } from "../hooks/useUpdates.js";
import { bannerView } from "../utils/updateView.js";
import ReleaseLinkBanner from "./ReleaseLinkBanner.jsx";

const DISMISS_KEY_PREFIX = "calendash-dismissed-update-";

function isDismissed(version) {
  try {
    return !!localStorage.getItem(DISMISS_KEY_PREFIX + version);
  } catch {
    return false;
  }
}

/** Windows desktop app: update in place. Everywhere else: link to the download page. */
export default function UpdateBanner() {
  const updates = useUpdates();
  return updates.supported ? <UpdaterBanner updates={updates} /> : <ReleaseLinkBanner />;
}

function UpdaterBanner({ updates }) {
  const [hidden, setHidden] = useState(null);
  const view = bannerView(updates.state);
  if (!view || hidden === view.version || isDismissed(view.version)) return null;

  // Hiding is per version; a download keeps running while the banner is hidden.
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY_PREFIX + view.version, "1");
    } catch {
      /* ignore */
    }
    setHidden(view.version);
  };
  const act = view.action === "install" ? updates.install : updates.download;

  return (
    <div className="update-banner-wrap">
      <div className="update-banner" role="status" aria-live="polite">
        <div className="update-banner-text">
          <LuSparkles aria-hidden="true" style={{ color: "var(--accent)" }} />
          <span>{view.text}</span>
          {view.progress != null && <ProgressBar value={view.progress} label={`Downloading ${view.version}`} />}
          {view.progress != null && <span className="update-banner-percent">{view.progress}%</span>}
        </div>
        <div className="update-banner-actions">
          {view.action && <Button size="sm" variant="primary" onClick={act}>{view.label}</Button>}
          <IconButton label="Hide update banner" className="icon-btn-sm" onClick={dismiss}>
            <LuX />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

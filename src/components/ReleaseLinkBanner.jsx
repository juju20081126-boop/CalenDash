import { useEffect, useState } from "react";
import { LuSparkles, LuX } from "react-icons/lu";
import { Button, IconButton } from "./ui.jsx";
import { isNewerVersion } from "../utils/version.js";

const DEFAULT_LATEST_RELEASE_API = "https://api.github.com/repos/juju20081126-boop/CalenDash-releases/releases/latest";
const DISMISS_KEY_PREFIX = "calendash-dismissed-update-";

/** Mac (and dev builds): says a new release exists and links to the download page. */
export default function ReleaseLinkBanner({ overrideVersion, overrideRelease }) {
  const isDesktop = typeof window !== "undefined" && !!window.calendashDesktop?.isDesktop;
  const currentVersion = overrideVersion || (typeof window !== "undefined" ? window.calendashDesktop?.version : null);

  const [updateInfo, setUpdateInfo] = useState(() => {
    if (!overrideRelease || !currentVersion) return null;
    if (isNewerVersion(overrideRelease.tag_name, currentVersion)) {
      try {
        const dismissed = localStorage.getItem(DISMISS_KEY_PREFIX + overrideRelease.tag_name);
        if (!dismissed) return overrideRelease;
      } catch {
        /* ignore */
      }
    }
    return null;
  });

  useEffect(() => {
    // Desktop only
    if (!isDesktop && !overrideVersion) return;
    if (!currentVersion) return;

    let active = true;

    if (overrideRelease) {
      const timer = setTimeout(() => {
        if (!active) return;
        if (isNewerVersion(overrideRelease.tag_name, currentVersion)) {
          try {
            const dismissed = localStorage.getItem(DISMISS_KEY_PREFIX + overrideRelease.tag_name);
            if (!dismissed) {
              setUpdateInfo(overrideRelease);
            }
          } catch {
            /* ignore */
          }
        }
      }, 0);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }

    let apiUrl = DEFAULT_LATEST_RELEASE_API;
    try {
      apiUrl =
        (typeof window !== "undefined" && window.__CALENDASH_RELEASE_API__) ||
        localStorage.getItem("calendash-release-api") ||
        DEFAULT_LATEST_RELEASE_API;
    } catch {
      /* ignore */
    }
    fetch(apiUrl, { signal: AbortSignal.timeout(6000) })
      .then((res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (!active || !data?.tag_name) return;
        if (isNewerVersion(data.tag_name, currentVersion)) {
          try {
            const dismissed = localStorage.getItem(DISMISS_KEY_PREFIX + data.tag_name);
            if (!dismissed) {
              setUpdateInfo(data);
            }
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => {
        // Fail silently when offline or unreachable
      });

    return () => { active = false; };
  }, [isDesktop, currentVersion, overrideVersion, overrideRelease]);

  if (!updateInfo) return null;

  const onDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY_PREFIX + updateInfo.tag_name, "1");
    } catch {
      /* ignore */
    }
    setUpdateInfo(null);
  };

  const onDownload = () => {
    const downloadUrl = updateInfo.html_url || "https://github.com/juju20081126-boop/CalenDash-releases/releases/latest";
    if (typeof window !== "undefined" && window.calendashDesktop?.openExternal) {
      window.calendashDesktop.openExternal(downloadUrl);
    } else {
      window.open(downloadUrl, "_blank");
    }
  };

  return (
    <div className="update-banner-wrap">
      <div className="update-banner" role="status" aria-live="polite">
        <div className="update-banner-text">
          <LuSparkles aria-hidden="true" style={{ color: "var(--accent)" }} />
          <span>A new version ({updateInfo.tag_name}) is available</span>
        </div>
        <div className="update-banner-actions">
          <Button size="sm" variant="primary" onClick={onDownload}>
            Download
          </Button>
          <IconButton label="Dismiss update banner" className="icon-btn-sm" onClick={onDismiss}>
            <LuX />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

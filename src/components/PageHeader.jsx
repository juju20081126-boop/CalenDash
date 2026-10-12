import { formatDistanceToNow } from "date-fns";
import { LuChevronRight, LuRefreshCw, LuSun, LuMoon, LuPlus, LuMenu } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { IconButton } from "./ui.jsx";
import { BlurSwap } from "./Reveal.jsx";
import { PAGE_META } from "../navigation.jsx";

function syncLabel(calendars, syncing, google, googleLast) {
  if (syncing.size > 0 || google.syncing) return "Syncing calendars…";
  const failed = calendars.filter((c) => c.error);
  if (google.connected && google.error) return `Google Calendar: ${google.error} Click to retry.`;
  if (failed.length) return `${failed.length} calendar${failed.length > 1 ? "s" : ""} failed to sync. Click to retry.`;
  const last = [...calendars.map((c) => c.lastSyncedAt), google.connected ? googleLast : null].filter(Boolean).sort().pop();
  return last ? `Synced ${formatDistanceToNow(new Date(last), { addSuffix: true })}. Click to sync now.` : "Sync calendars";
}

export default function PageHeader({ page, dark, onToggleTheme, onNew, onOpenMenu }) {
  const { profile, calendars, syncing, syncAll, google, syncGoogle, googleSync } = useData();
  const meta = PAGE_META[page];
  const first = (profile.name || "").split(" ")[0] || "Home";
  const hasError = calendars.some((c) => c.error) || (google.connected && !!google.error);
  const busy = syncing.size > 0 || google.syncing;

  return (
    <header className="page-header">
      <div className="crumbs">
        <IconButton label="Open menu" className="menu-btn" onClick={onOpenMenu}><LuMenu /></IconButton>
        <span className="crumb-root">{first}</span>
        <LuChevronRight className="crumb-sep" aria-hidden="true" />
        <span className="crumb-current">
          <BlurSwap id={page} className="crumb-swap">
            {meta?.icon}
            {meta?.label}
          </BlurSwap>
        </span>
      </div>
      <div className="header-actions">
        {(calendars.length > 0 || google.connected) && (
          <IconButton
            label={syncLabel(calendars, syncing, google, googleSync?.lastSyncedAt)}
            badge={hasError && !busy}
            onClick={() => { syncAll(); syncGoogle(); }}
            className={busy ? "is-spinning" : ""}
          >
            <LuRefreshCw />
          </IconButton>
        )}
        <IconButton label={dark ? "Light mode (D)" : "Dark mode (D)"} onClick={onToggleTheme}>
          <BlurSwap id={dark ? "sun" : "moon"}>{dark ? <LuSun /> : <LuMoon />}</BlurSwap>
        </IconButton>
        <IconButton label="New (N)" onClick={onNew}><LuPlus /></IconButton>
      </div>
    </header>
  );
}

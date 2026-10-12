import { formatDistanceToNow } from "date-fns";
import { LuChevronRight, LuRefreshCw, LuSun, LuMoon, LuPlus, LuMenu } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { IconButton } from "./ui.jsx";
import { PAGE_META } from "../navigation.jsx";

function syncLabel(calendars, syncing) {
  if (syncing.size > 0) return "Syncing calendars…";
  const failed = calendars.filter((c) => c.error);
  if (failed.length) return `${failed.length} calendar${failed.length > 1 ? "s" : ""} failed to sync. Click to retry.`;
  const last = calendars.map((c) => c.lastSyncedAt).filter(Boolean).sort().pop();
  return last ? `Synced ${formatDistanceToNow(new Date(last), { addSuffix: true })}. Click to sync now.` : "Sync calendars";
}

export default function PageHeader({ page, dark, onToggleTheme, onNew, onOpenMenu }) {
  const { profile, calendars, syncing, syncAll } = useData();
  const meta = PAGE_META[page];
  const first = (profile.name || "").split(" ")[0] || "Home";
  const hasError = calendars.some((c) => c.error);

  return (
    <header className="page-header">
      <div className="crumbs">
        <IconButton label="Open menu" className="menu-btn" onClick={onOpenMenu}><LuMenu /></IconButton>
        <span className="crumb-root">{first}</span>
        <LuChevronRight className="crumb-sep" aria-hidden="true" />
        <span className="crumb-current">
          {meta?.icon}
          {meta?.label}
        </span>
      </div>
      <div className="header-actions">
        {calendars.length > 0 && (
          <IconButton
            label={syncLabel(calendars, syncing)}
            badge={hasError && syncing.size === 0}
            onClick={() => syncAll()}
            className={syncing.size > 0 ? "is-spinning" : ""}
          >
            <LuRefreshCw />
          </IconButton>
        )}
        <IconButton label={dark ? "Light mode (D)" : "Dark mode (D)"} onClick={onToggleTheme}>
          {dark ? <LuSun /> : <LuMoon />}
        </IconButton>
        <IconButton label="New (N)" onClick={onNew}><LuPlus /></IconButton>
      </div>
    </header>
  );
}

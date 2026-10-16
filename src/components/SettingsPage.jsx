import { useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { LuRefreshCw, LuTrash2, LuDownload, LuUpload, LuCalendarPlus, LuCircleCheck, LuCopy, LuUnplug } from "react-icons/lu";
import { useData } from "../store/useData.js";
import { Button, Field, Switch, IconButton, EmptyState, Segmented, ConfirmButton, ProgressBar } from "./ui.jsx";
import { useUpdates } from "../hooks/useUpdates.js";
import { statusView } from "../utils/updateView.js";
import { Reveal, Unfold } from "./Reveal.jsx";
import CalendarConnectForm from "./CalendarConnectForm.jsx";

function Section({ title, desc, children }) {
  return (
    <section className="card settings-section">
      <div className="settings-head">
        <h2 className="settings-title">{title}</h2>
        {desc && <p className="settings-desc">{desc}</p>}
      </div>
      {children}
    </section>
  );
}

function CalendarRow({ cal }) {
  const { syncing, syncCalendar, patchCalendar, removeCalendar } = useData();
  const busy = syncing.has(cal.id);
  return (
    <Unfold as="li" innerClassName="cal-row">
      <span className="cal-dot" style={{ background: cal.color }} />
      <div className="cal-row-text">
        <input
          className="cal-row-name"
          value={cal.name}
          aria-label="Calendar name"
          onChange={(e) => patchCalendar(cal.id, { name: e.target.value })}
        />
        <span className={`cal-row-status ${cal.error ? "is-error" : ""}`}>
          {busy
            ? "Syncing…"
            : cal.error
              ? cal.error
              : cal.lastSyncedAt
                ? `Synced ${formatDistanceToNow(new Date(cal.lastSyncedAt), { addSuffix: true })} · ${cal.eventCount ?? 0} events`
                : "Not synced yet"}
        </span>
      </div>
      <Switch checked={cal.visible !== false} onChange={(v) => patchCalendar(cal.id, { visible: v })} label={`Show ${cal.name}`} />
      <IconButton label="Sync now" className={`icon-btn-sm ${busy ? "is-spinning" : ""}`} onClick={() => syncCalendar(cal.id)}>
        <LuRefreshCw />
      </IconButton>
      <ConfirmButton iconOnly label="Remove calendar" confirmLabel="Remove" icon={<LuTrash2 />} onConfirm={() => removeCalendar(cal.id)} />
    </Unfold>
  );
}

const GOOGLE_SETUP = [
  <>Open <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">Google Cloud Console</a> and create a project (name it “CalenDash”).</>,
  <>Turn on the <a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer">Google Calendar API</a> for that project.</>,
  <>Under <b>Google Auth Platform</b>: in <b>Branding</b> enter the app name and your email; in <b>Audience</b> choose <b>External</b> and click <b>Publish app</b> (otherwise sign-ins expire every 7 days); in <b>Data access</b> add the scope <code>…/auth/calendar.events</code>.</>,
  <>In <b>Clients</b>, create a client of type <b>Desktop app</b> and click <b>Download JSON</b>.</>,
  <>Rename the file to <code>google-oauth.json</code>, put it in the CalenDash folder, then press <b>Check again</b>.</>,
];

function GoogleSection() {
  const {
    google, connectGoogle, disconnectGoogle, cancelGoogleConnect, syncGoogle, refreshGoogleStatus,
    copyExistingToGoogle, unlinkedCount, googleSync, calendars, removeCalendar,
  } = useData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  if (!google.checked) return null;

  const isDesktop = typeof window !== "undefined" && !!window.calendashDesktop?.isDesktop;
  const appDataDir = typeof window !== "undefined" ? window.calendashDesktop?.appDataDir : null;

  // Same Google calendar also added by its iCal link? Then every event shows twice.
  const duplicate = google.connected && google.email
    ? calendars.find((c) => /calendar\.google\.com\/calendar\/ical\//i.test(c.url)
        && decodeURIComponent(c.url).toLowerCase().includes(`/ical/${google.email.toLowerCase()}/`))
    : null;

  const connect = async () => {
    setBusy(true);
    setNote("");
    try {
      const ok = await connectGoogle();
      if (!ok) setNote("Google sign-in was closed before it finished.");
    } catch (err) {
      setNote(err.message);
    } finally {
      setBusy(false);
    }
  };

  const byokContent = (
    <>
      <p className="google-setup-lead">
        {isDesktop
          ? "You can use your own Google Cloud key instead of the built-in key:"
          : "One-time setup (about 10 minutes). Google requires every app that signs people in to have its own key:"}
      </p>
      <ol className="guide-steps">
        {GOOGLE_SETUP.slice(0, 4).map((step, i) => <li key={i}>{step}</li>)}
        <li>
          Rename the file to <code>google-oauth.json</code>, put it in {isDesktop ? (
            <>
              your CalenDash app data folder:
              <pre style={{ margin: "6px 0", padding: "6px 10px", background: "var(--bg-muted)", borderRadius: 6, fontSize: 12, userSelect: "all", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
                {appDataDir || "%APPDATA%\\CalenDash"}
              </pre>
            </>
          ) : "the CalenDash folder"}, then press <b>Check again</b>.
        </li>
      </ol>
      <div className="data-actions">
        <Button variant="secondary" icon={<LuRefreshCw />} onClick={refreshGoogleStatus}>Check again</Button>
      </div>
    </>
  );

  return (
    <Section
      title="Google Calendar"
      desc="Two-way sync with your main Google calendar. Its events show up here and can be edited; events you add or change in CalenDash go to Google within seconds. Changes made in Google arrive every couple of minutes."
    >
      <Reveal show={!google.configured} gap={16} innerClassName="google-setup">
        {byokContent}
      </Reveal>

      <Reveal show={google.configured && !google.connected} gap={16} innerClassName="data-actions">
        {google.waitingBrowser ? (
          <div className="data-actions" style={{ alignItems: "center" }}>
            <span style={{ fontSize: 14, color: "var(--text-dim)" }}>Finish signing in in your browser…</span>
            <Button variant="secondary" onClick={cancelGoogleConnect}>Cancel</Button>
          </div>
        ) : (
          <Button variant="primary" icon={<LuCalendarPlus />} onClick={connect} disabled={busy} morph>
            {busy ? "Waiting for Google…" : "Connect Google Calendar"}
          </Button>
        )}
        {google.error && <span className="form-error">{google.error}</span>}
      </Reveal>

      {isDesktop && google.configured && (
        <details className="settings-advanced" style={{ marginTop: 16 }}>
          <summary style={{ cursor: "pointer", fontSize: 13, color: "var(--text-dim)" }}>
            Advanced: Use your own Google Cloud key
          </summary>
          <div style={{ marginTop: 12 }}>
            {byokContent}
          </div>
        </details>
      )}

      <Reveal show={google.connected} gap={16} innerClassName="settings-stack">
          <div className="cal-list">
            <div className="cal-row">
              <LuCircleCheck className="google-ok" aria-hidden="true" />
              <div className="cal-row-text">
                <span className="cal-row-name-static">{google.email || "Google Calendar"}</span>
                <span className={`cal-row-status ${google.error ? "is-error" : ""}`}>
                  {google.syncing
                    ? "Syncing…"
                    : google.error
                      ? google.error
                      : googleSync.lastSyncedAt
                        ? `Synced ${formatDistanceToNow(new Date(googleSync.lastSyncedAt), { addSuffix: true })} · main calendar`
                        : "Connected · first sync starting"}
                </span>
              </div>
              <IconButton label="Sync now" className={`icon-btn-sm ${google.syncing ? "is-spinning" : ""}`} onClick={() => syncGoogle()}>
                <LuRefreshCw />
              </IconButton>
              <ConfirmButton iconOnly label="Disconnect Google Calendar" confirmLabel="Disconnect" icon={<LuUnplug />} onConfirm={disconnectGoogle} />
            </div>
          </div>

          <Reveal show={!!duplicate} gap={16} innerClassName="google-note">
              <span>“{duplicate?.name}” below is this same Google calendar added by its iCal link, so its events would show twice.</span>
              <Button variant="secondary" size="sm" onClick={() => duplicate && removeCalendar(duplicate.id)}>Remove the iCal copy</Button>
          </Reveal>

          <Reveal show={unlinkedCount > 0} gap={16} innerClassName="google-note">
              <span>
                You have <strong>{unlinkedCount}</strong> event{unlinkedCount === 1 ? "" : "s"} from before you connected.
                They stay in CalenDash only, unless you copy them to Google.
              </span>
              <ConfirmButton
                variant="secondary"
                label="Copy to Google"
                confirmLabel={`Copy ${unlinkedCount} event${unlinkedCount === 1 ? "" : "s"}`}
                icon={<LuCopy />}
                onConfirm={copyExistingToGoogle}
              />
          </Reveal>
          <p className="settings-fine">Disconnecting removes Google events from CalenDash. They stay in Google.</p>
      </Reveal>
      <Reveal show={!!note} gap={16}>
        <div className="form-note" role="status">{note}</div>
      </Reveal>
    </Section>
  );
}

const RELEASES_URL = "https://github.com/juju20081126-boop/CalenDash-releases/releases/latest";

function AboutSection() {
  const updates = useUpdates();
  const desktop = typeof window !== "undefined" ? window.calendashDesktop : null;
  const title = desktop?.version ? `CalenDash ${desktop.version}` : "CalenDash";

  if (!updates.supported) {
    const openReleases = () => (desktop?.openExternal ? desktop.openExternal(RELEASES_URL) : window.open(RELEASES_URL, "_blank", "noopener"));
    return (
      <Section title="About & updates" desc={title}>
        <div className="data-actions">
          <Button variant="secondary" icon={<LuDownload />} onClick={openReleases}>Download the latest version</Button>
        </div>
      </Section>
    );
  }

  const status = updates.state?.status;
  const view = statusView(updates.state);
  const busy = status === "checking" || status === "downloading" || status === "ready" || status === "installing";
  return (
    <Section title="About & updates" desc={title}>
      <div className="data-actions">
        <Button variant="secondary" icon={<LuRefreshCw />} onClick={updates.check} disabled={busy}>Check for updates</Button>
        {view.action && (
          <Button variant="primary" onClick={view.action === "install" ? updates.install : updates.download}>{view.label}</Button>
        )}
      </div>
      {view.text && (
        <div className="update-status" role="status">
          <span>{view.text}</span>
          {view.progress != null && <ProgressBar value={view.progress} label="Update download" />}
        </div>
      )}
    </Section>
  );
}

export default function SettingsPage({ themeMode, onThemeMode }) {
  const {
    profile, updateProfile, calendars, prefs, setPref, exportData, importData, eraseAll,
    importedSummary, removeImported,
  } = useData();
  const [removedMsg, setRemovedMsg] = useState("");
  const fileRef = useRef(null);
  const [restoreMsg, setRestoreMsg] = useState("");
  const [adding, setAdding] = useState(calendars.length === 0);

  const onRestore = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setRestoreMsg(importData(ev.target.result) ? "Backup restored." : "That file isn't a CalenDash backup.");
    reader.readAsText(file);
  };

  return (
    <div className="page settings">
      <div className="page-title-row">
        <h1 className="page-title">Settings</h1>
      </div>

      <Section title="Profile" desc="Shown in your greeting and sidebar. Stays on this computer.">
        <div className="field-row">
          <Field label="Name">
            {(id) => <input id={id} className="input" value={profile.name} onChange={(e) => updateProfile({ name: e.target.value })} />}
          </Field>
          <Field label="School or workplace" hint="Optional">
            {(id) => <input id={id} className="input" value={profile.school} onChange={(e) => updateProfile({ school: e.target.value })} />}
          </Field>
        </div>
      </Section>

      <GoogleSection />

      <Section
        title="Connected calendars"
        desc="Bring in events from Google Calendar, Outlook or Apple Calendar with their private iCal link. They refresh automatically every 30 minutes."
      >
        <Reveal show={calendars.length > 0} gap={16}>
          <ul className="cal-list">
            <AnimatePresence initial={false}>
              {calendars.map((c) => <CalendarRow key={c.id} cal={c} />)}
            </AnimatePresence>
          </ul>
        </Reveal>
        <Reveal show={calendars.length === 0 && !adding} gap={16}>
          <EmptyState icon={<LuCalendarPlus />} title="No calendars connected" />
        </Reveal>
        <Reveal show={adding} gap={16} innerClassName="connect-wrap">
          <CalendarConnectForm onConnected={() => setAdding(false)} />
        </Reveal>
        <Reveal show={!adding} gap={16}>
          <Button variant="secondary" icon={<LuCalendarPlus />} onClick={() => setAdding(true)}>Add a calendar</Button>
        </Reveal>
        <div className="pref-list">
          <label className="pref">
            <span>
              <span className="pref-title">Show my events</span>
              <span className="pref-desc">Events you create in CalenDash</span>
            </span>
            <Switch checked={prefs.showLocal} onChange={(v) => setPref("showLocal", v)} label="Show my events" />
          </label>
          <label className="pref">
            <span>
              <span className="pref-title">Show task deadlines</span>
              <span className="pref-desc">Tasks appear in the all-day row on their due date</span>
            </span>
            <Switch checked={prefs.showTasks} onChange={(v) => setPref("showTasks", v)} label="Show task deadlines" />
          </label>
        </div>
      </Section>

      <Section title="Appearance">
        <Segmented
          label="Theme"
          options={[["system", "System"], ["light", "Light"], ["dark", "Dark"]]}
          value={themeMode}
          onChange={onThemeMode}
        />
      </Section>

      <Reveal show={importedSummary.total > 0}>
        <Section
          title="Old imported data"
          desc="An older version of CalenDash copied these in once (for example from a ManageBac export) and they never update. Remove them, then connect your school calendar's live iCal link above instead. Your notes and anything you added yourself are kept."
        >
          <ul className="import-list">
            {[
              [importedSummary.tasks, "task"],
              [importedSummary.events, "event"],
              [importedSummary.todos, "auto-created to-do"],
              [importedSummary.classes, "class", "classes"],
              [importedSummary.emails, "email summary", "email summaries"],
            ].filter(([n]) => n > 0).map(([n, one, many]) => (
              <li key={one}><strong>{n}</strong> {n === 1 ? one : many || `${one}s`}</li>
            ))}
          </ul>
          <div className="data-actions">
            <Button variant="secondary" icon={<LuDownload />} onClick={exportData}>Download backup first</Button>
            <span className="spacer" />
            <ConfirmButton
              label="Remove old data"
              confirmLabel={`Remove ${importedSummary.total} items`}
              icon={<LuTrash2 />}
              onConfirm={() => {
                const n = importedSummary.total;
                removeImported();
                setRemovedMsg(`Removed ${n} old items.`);
              }}
            />
          </div>
        </Section>
      </Reveal>
      <Reveal show={!!removedMsg && importedSummary.total === 0}>
        <div className="form-note settings-note" role="status">{removedMsg}</div>
      </Reveal>

      <Section
        title="Your data"
        desc="CalenDash has no account and no server. Everything is saved in this browser on this computer. Download a backup to move it to another computer."
      >
        <div className="data-actions">
          <Button variant="secondary" icon={<LuDownload />} onClick={exportData}>Download backup</Button>
          <Button variant="secondary" icon={<LuUpload />} onClick={() => fileRef.current?.click()}>Restore backup</Button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={onRestore} />
          <span className="spacer" />
          <ConfirmButton label="Erase everything" confirmLabel="Erase all data" icon={<LuTrash2 />} onConfirm={eraseAll} />
        </div>
        <Reveal show={!!restoreMsg} gap={16}>
          <div className="form-note" role="status">{restoreMsg}</div>
        </Reveal>
      </Section>

      <AboutSection />
    </div>
  );
}

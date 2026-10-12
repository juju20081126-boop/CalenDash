import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LuLink, LuChevronDown } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { Button, Field, ColorPicker, Segmented } from "./ui.jsx";
import { Reveal } from "./Reveal.jsx";
import { PALETTE } from "../utils/colors.js";
import { SPRING } from "../utils/motion.js";

const GUIDES = {
  google: {
    label: "Google",
    steps: [
      "Open Google Calendar on a computer (calendar.google.com).",
      "Click the gear icon, then Settings.",
      "Under “Settings for my calendars”, pick the calendar you want.",
      "Scroll to “Integrate calendar” and copy “Secret address in iCal format”.",
    ],
  },
  outlook: {
    label: "Outlook",
    steps: [
      "Open Outlook on the web (outlook.com or Microsoft 365).",
      "Go to Settings → Calendar → Shared calendars.",
      "Under “Publish a calendar”, choose a calendar and “Can view all details”, then Publish.",
      "Copy the ICS link.",
    ],
  },
  apple: {
    label: "Apple",
    steps: [
      "On iPhone: open Calendar → Calendars → tap ⓘ next to a calendar.",
      "Turn on “Public Calendar” and tap “Share Link…” to copy it.",
      "On Mac: right-click the calendar → Share Calendar → Public Calendar.",
      "The link starts with webcal://. Paste it as is.",
    ],
  },
};

function LinkGuide() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("google");
  return (
    <div className={`guide ${open ? "is-open" : ""}`}>
      <button type="button" className="guide-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        Where do I find my calendar link?
        <LuChevronDown />
      </button>
      <Reveal show={open} innerClassName="guide-body">
          <Segmented
            size="sm"
            label="Calendar app"
            options={Object.entries(GUIDES).map(([key, g]) => [key, g.label])}
            value={tab}
            onChange={setTab}
          />
          <motion.div className="guide-steps-wrap" layout="size" transition={SPRING}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.ol
                key={tab}
                className="guide-steps"
                initial={{ opacity: 0, y: 8, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
                exit={{ opacity: 0, y: -4, filter: "blur(6px)" }}
                transition={SPRING}
              >
                {GUIDES[tab].steps.map((s) => <li key={s}>{s}</li>)}
              </motion.ol>
            </AnimatePresence>
          </motion.div>
          <p className="guide-note">
            Treat this link like a password: anyone who has it can see the calendar. CalenDash keeps it on
            this computer only. Synced calendars are read-only here; events you add in CalenDash stay in CalenDash.
          </p>
      </Reveal>
    </div>
  );
}

export default function CalendarConnectForm({ onConnected, submitLabel = "Connect calendar" }) {
  const { connectCalendar, calendars } = useData();
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[(calendars.length + 1) % PALETTE.length]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!url.trim() || busy) return;
    setBusy(true);
    setError("");
    const result = await connectCalendar({ url, name, color });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setUrl("");
    setName("");
    setColor(PALETTE[(calendars.length + 2) % PALETTE.length]);
    onConnected?.(result.calendar);
  };

  return (
    <form className="connect" onSubmit={submit}>
      <Field label="Calendar link (iCal / .ics)">
        {(id) => (
          <div className="input-icon">
            <LuLink aria-hidden="true" />
            <input
              id={id}
              className="input"
              placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
              value={url}
              onChange={(e) => { setUrl(e.target.value); setError(""); }}
              spellCheck={false}
              autoComplete="off"
            />
          </div>
        )}
      </Field>
      <div className="field-row">
        <Field label="Name" hint="Optional. We'll use the calendar's own name.">
          {(id) => <input id={id} className="input" placeholder="School, Family, Work…" value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
      </div>
      <Field label="Color">
        <ColorPicker value={color} onChange={setColor} />
      </Field>
      <Reveal show={!!error} gap={14}>
        <div className="form-error" role="alert">{error}</div>
      </Reveal>
      <div className="connect-actions">
        <Button type="submit" variant="primary" disabled={!url.trim() || busy}>
          {busy ? "Checking link…" : submitLabel}
        </Button>
      </div>
      <LinkGuide />
    </form>
  );
}

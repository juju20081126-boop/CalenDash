import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LuArrowRight, LuCheck, LuSparkles, LuFileText } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { Button, Field, Logo } from "./ui.jsx";
import CalendarConnectForm from "./CalendarConnectForm.jsx";
import { SPRING } from "../utils/motion.js";

// Forward slides in from the right and leaves to the left; Back reverses it,
// so each step returns the way it left.
const slide = {
  variants: {
    enter: (dir) => ({ opacity: 0, x: 28 * dir, filter: "blur(6px)" }),
    center: { opacity: 1, x: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } },
    leave: (dir) => ({ opacity: 0, x: -28 * dir, filter: "blur(6px)" }),
  },
  initial: "enter",
  animate: "center",
  exit: "leave",
  transition: SPRING,
};

export default function Onboarding() {
  const { profile, tasks, events, notes, todos, calendars, completeOnboarding } = useData();
  const hasExisting = tasks.length > 0 || Object.keys(events).length > 0 || notes.length > 0 || todos.length > 0;
  const [[step, dir], setStepDir] = useState([0, 1]);
  const setStep = (next) => setStepDir([next, next >= step ? 1 : -1]);
  const [name, setName] = useState(profile.name || "");
  const [school, setSchool] = useState(profile.school || "");
  const [sample, setSample] = useState(false);

  const steps = hasExisting ? 2 : 3;
  const finish = () => completeOnboarding({ name, school, sample: !hasExisting && sample });

  return (
    <div className="onboard">
      <div className="onboard-card">
        <div className="onboard-top">
          <Logo size={44} />
          <div className="onboard-steps" aria-label={`Step ${step + 1} of ${steps}`}>
            {Array.from({ length: steps }, (_, i) => (
              <span key={i} className={`onboard-step ${i <= step ? "is-done" : ""}`} />
            ))}
          </div>
        </div>

        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          {step === 0 && (
            <motion.form
              key="you"
              {...slide} custom={dir}
              className="onboard-body"
              onSubmit={(e) => { e.preventDefault(); if (name.trim()) setStep(1); }}
            >
              <h1 className="onboard-title">Welcome to CalenDash</h1>
              <p className="onboard-sub">
                Your classes, tasks and calendars in one calm place. It runs on your computer, so there&apos;s no
                account to create and your data never leaves this machine.
              </p>
              {hasExisting && (
                <div className="onboard-note"><LuCheck /> We found your existing CalenDash data. It will be kept.</div>
              )}
              <Field label="What should we call you?">
                {(id) => <input id={id} className="input input-lg" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />}
              </Field>
              <Field label="School or workplace" hint="Optional">
                {(id) => <input id={id} className="input" placeholder="e.g. Lincoln High School" value={school} onChange={(e) => setSchool(e.target.value)} />}
              </Field>
              <div className="onboard-actions">
                <span className="spacer" />
                <Button type="submit" variant="primary" disabled={!name.trim()} iconEnd={<LuArrowRight />}>Continue</Button>
              </div>
            </motion.form>
          )}

          {step === 1 && (
            <motion.div key="cal" {...slide} custom={dir} className="onboard-body">
              <h1 className="onboard-title">Bring in your calendars</h1>
              <p className="onboard-sub">
                Paste the private iCal link from Google Calendar, Outlook or Apple Calendar and your events show up here.
                You can add more later in Settings.
              </p>
              {calendars.length > 0 && (
                <ul className="onboard-cals">
                  {calendars.map((c) => (
                    <li key={c.id}>
                      <span className="cal-dot" style={{ background: c.color }} />
                      <span className="onboard-cal-name">{c.name}</span>
                      <span className="onboard-cal-meta"><LuCheck /> {c.eventCount} events</span>
                    </li>
                  ))}
                </ul>
              )}
              <CalendarConnectForm submitLabel={calendars.length ? "Connect another" : "Connect calendar"} />
              <div className="onboard-actions">
                <Button variant="ghost" onClick={() => setStep(0)}>Back</Button>
                <span className="spacer" />
                {hasExisting ? (
                  <Button variant="primary" iconEnd={<LuArrowRight />} onClick={finish}>
                    {calendars.length ? "Open CalenDash" : "Skip for now"}
                  </Button>
                ) : (
                  <Button variant="primary" iconEnd={<LuArrowRight />} onClick={() => setStep(2)}>
                    {calendars.length ? "Continue" : "Skip for now"}
                  </Button>
                )}
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="start" {...slide} custom={dir} className="onboard-body">
              <h1 className="onboard-title">How do you want to start?</h1>
              <p className="onboard-sub">Sample data is handy for a quick look around. You can erase it anytime in Settings.</p>
              <div className="choice-grid" role="radiogroup">
                <button
                  role="radio"
                  aria-checked={!sample}
                  className={`choice ${!sample ? "is-selected" : ""}`}
                  onClick={() => setSample(false)}
                >
                  <span className="choice-icon"><LuFileText /></span>
                  <span className="choice-title">Start empty</span>
                  <span className="choice-desc">A clean planner. Add your classes, tasks and events as you go.</span>
                </button>
                <button
                  role="radio"
                  aria-checked={sample}
                  className={`choice ${sample ? "is-selected" : ""}`}
                  onClick={() => setSample(true)}
                >
                  <span className="choice-icon"><LuSparkles /></span>
                  <span className="choice-title">Explore with sample data</span>
                  <span className="choice-desc">Example classes, assignments and events for this month.</span>
                </button>
              </div>
              <div className="onboard-actions">
                <Button variant="ghost" onClick={() => setStep(1)}>Back</Button>
                <span className="spacer" />
                <Button variant="primary" iconEnd={<LuArrowRight />} onClick={finish}>Open CalenDash</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="onboard-foot">Everything is stored locally in this browser. No sign-up, no tracking.</p>
    </div>
  );
}

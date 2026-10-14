import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { format } from "date-fns";
import { SPRING } from "../utils/motion.js";

const PLAYED_KEY = "calendash-intro-played";
// The tile settles in about 0.45s and rests briefly; then the app takes over (~1.25s in all).
const HOLD_MS = 850;
const HOLD_REDUCED_MS = 450;

function shouldPlay() {
  try {
    return !sessionStorage.getItem(PLAYED_KEY);
  } catch {
    return false; // storage blocked: skip the intro rather than replay it on every load
  }
}

/**
 * Plays once per launch (per browser tab, so refreshing doesn't replay it):
 * today's date materializes as a calendar tile, then the view pulls back into
 * the app. The app loads underneath the whole time, so it adds no waiting, and
 * any click, tap or key ends it straight away.
 */
export default function LaunchIntro() {
  const [show, setShow] = useState(shouldPlay);
  const [today] = useState(() => new Date());
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!show) return undefined;
    try { sessionStorage.setItem(PLAYED_KEY, "1"); } catch { /* private mode */ }
    // The app waits a little closer and softer, then settles as the tile pulls back (see .frame in app.css).
    const root = document.documentElement;
    root.setAttribute("data-intro", "");
    const end = () => setShow(false);
    const timer = setTimeout(end, reduce ? HOLD_REDUCED_MS : HOLD_MS);
    window.addEventListener("pointerdown", end);
    window.addEventListener("keydown", end);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", end);
      window.removeEventListener("keydown", end);
      root.removeAttribute("data-intro");
    };
  }, [show, reduce]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="intro"
          aria-hidden="true"
          initial={false}
          // Stop catching clicks the moment it starts leaving, so the app is usable right away.
          exit={{ opacity: 0, pointerEvents: "none" }}
          transition={reduce ? { duration: 0.25 } : SPRING}
        >
          <motion.div
            className="intro-tile"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.88, filter: "blur(12px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: "blur(6px)" }}
            transition={SPRING}
          >
            <span className="intro-dow">{format(today, "EEE")}</span>
            <span className="intro-day">{format(today, "d")}</span>
          </motion.div>
          <motion.div
            className="intro-caption"
            initial={{ opacity: 0, y: reduce ? 0 : 6 }}
            animate={{ opacity: 1, y: 0, transition: { ...SPRING, delay: 0.12 } }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
          >
            {format(today, "EEEE, MMMM d")}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

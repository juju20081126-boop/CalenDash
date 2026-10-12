import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LuPencil, LuCheck } from "react-icons/lu";
import { SPRING_MORPH, SPRING_SNAPPY, BLUR_SWAP } from "../utils/motion.js";

// The pill splitting and merging overshoots a touch, like the reference video.
const spring = SPRING_MORPH;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const toInt = (s) => {
  const n = parseInt(String(s).replace(/\D/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Collapsed: one pill reading "1 Hr. 30 Min. ✎".
 * Editing: the pill splits into [1  Hr.] [30  Min.] [✓].
 */
export default function DurationInput({ value, onChange, label = "Duration" }) {
  const [editing, setEditing] = useState(false);
  const [hours, setHours] = useState(String(Math.floor(value / 60)));
  const [mins, setMins] = useState(String(value % 60));
  const hoursRef = useRef(null);

  useEffect(() => {
    if (editing) {
      hoursRef.current?.focus();
      hoursRef.current?.select();
    }
  }, [editing]);

  const open = () => {
    setHours(String(Math.floor(value / 60)));
    setMins(String(value % 60));
    setEditing(true);
  };

  const commit = () => {
    const total = clamp(clamp(toInt(hours), 0, 23) * 60 + clamp(toInt(mins), 0, 59), 5, 24 * 60);
    onChange(total);
    setEditing(false);
  };

  const onKeyDown = (setter, max) => (e) => {
    if (e.key === "Enter") { e.preventDefault(); commit(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setEditing(false); }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setter((v) => String(clamp(toInt(v) + (e.key === "ArrowUp" ? 1 : -1), 0, max)));
    }
  };

  const h = Math.floor(value / 60);
  const m = value % 60;

  return (
    <motion.div
      layout
      transition={spring}
      className={`dur ${editing ? "is-editing" : ""}`}
      role="group"
      aria-label={label}
      onClick={editing ? undefined : open}
    >
      <motion.label layout transition={spring} className="dur-seg">
        {editing ? (
          <input
            ref={hoursRef}
            className="dur-num"
            inputMode="numeric"
            aria-label="Hours"
            value={hours}
            maxLength={2}
            onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))}
            onKeyDown={onKeyDown(setHours, 23)}
          />
        ) : (
          <motion.span layout="position" transition={spring} className="dur-num">{h}</motion.span>
        )}
        <motion.span layout="position" transition={spring} className="dur-unit">Hr.</motion.span>
      </motion.label>

      <motion.label layout transition={spring} className="dur-seg">
        {editing ? (
          <input
            className="dur-num"
            inputMode="numeric"
            aria-label="Minutes"
            value={mins}
            maxLength={2}
            onChange={(e) => setMins(e.target.value.replace(/\D/g, ""))}
            onKeyDown={onKeyDown(setMins, 59)}
          />
        ) : (
          <motion.span layout="position" transition={spring} className="dur-num">{m}</motion.span>
        )}
        <motion.span layout="position" transition={spring} className="dur-unit">Min.</motion.span>
      </motion.label>

      <motion.button
        layout
        transition={spring}
        type="button"
        className="dur-seg dur-action"
        aria-label={editing ? "Save duration" : "Edit duration"}
        onClick={(e) => { e.stopPropagation(); if (editing) commit(); else open(); }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={editing ? "check" : "pencil"}
            {...BLUR_SWAP}
            transition={SPRING_SNAPPY}
            className="dur-icon"
          >
            {editing ? <LuCheck /> : <LuPencil />}
          </motion.span>
        </AnimatePresence>
      </motion.button>
    </motion.div>
  );
}

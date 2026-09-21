import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { IoPlay, IoPause, IoRefresh, IoClose, IoTime } from "react-icons/io5";
import { useData } from "../store/dataStore.jsx";

const MODES = [
  { key: "pomodoro", label: "Pomodoro", secs: 1500 },
  { key: "short", label: "Short Break", secs: 300 },
  { key: "long", label: "Long Break", secs: 900 },
];

const overlay = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

export default function FocusMode({ onClose }) {
  const { focusMode, setFocusMode } = useData();
  const [mode, setMode] = useState(focusMode.mode || "pomodoro");
  const [seconds, setSeconds] = useState(
    focusMode.active ? (focusMode.seconds ?? 1500) : (MODES.find((m) => m.key === (focusMode.mode || "pomodoro"))?.secs ?? 1500)
  );
  const [running, setRunning] = useState(focusMode.active || false);
  const intervalRef = useRef(null);
  const latestRef = useRef({ mode: focusMode.mode || "pomodoro", seconds: focusMode.active ? (focusMode.seconds ?? 1500) : 1500, running: focusMode.active || false });

  const currentMode = MODES.find((m) => m.key === mode) || MODES[0];

  useEffect(() => { latestRef.current = { mode, seconds, running }; });

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setSeconds((s) => (s <= 1 ? 0 : s - 1));
      }, 1000);
    }
    return () => clearInterval(intervalRef.current);
  }, [running]);

  useEffect(() => {
    if (running && seconds <= 0) {
      setRunning(false);
    }
  }, [seconds, running]);

  useEffect(() => {
    setFocusMode({ active: running, mode, seconds });
  }, [running, mode, setFocusMode]);

  useEffect(() => {
    return () => setFocusMode(latestRef.current);
  }, [setFocusMode]);

  const handleModeChange = useCallback((key) => {
    setRunning(false);
    const m = MODES.find((x) => x.key === key);
    if (m) {
      setMode(key);
      setSeconds(m.secs);
    }
  }, []);

  const toggleRunning = useCallback(() => {
    if (seconds <= 0) {
      const m = MODES.find((x) => x.key === mode) || MODES[0];
      setSeconds(m.secs);
    }
    setRunning((r) => !r);
  }, [seconds, mode]);

  const reset = useCallback(() => {
    setRunning(false);
    const m = MODES.find((x) => x.key === mode) || MODES[0];
    setSeconds(m.secs);
  }, [mode]);

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const totalSecs = currentMode.secs;
  const prog = totalSecs > 0 ? 1 - seconds / totalSecs : 0;

  return (
    <motion.div
      className="focus-overlay"
      variants={overlay}
      initial="hidden"
      animate="visible"
      exit="hidden"
      onClick={onClose}
    >
      <motion.div
        className="focus-panel"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.85, opacity: 0 }}
      >
        <motion.button whileTap={{ scale: 0.88 }} className="focus-close" onClick={onClose}>
          <IoClose />
        </motion.button>

        <div className="focus-icon"><IoTime /></div>
        <h2 className="focus-title">Focus Mode</h2>

        <div className="focus-mode-row">
          {MODES.map((m) => (
            <motion.button
              key={m.key}
              whileTap={{ scale: 0.94 }}
              className={`focus-mode-btn ${mode === m.key ? "active" : ""}`}
              onClick={() => handleModeChange(m.key)}
            >
              {m.label}
            </motion.button>
          ))}
        </div>

        <div className="focus-timer-wrap">
          <svg className="focus-ring" viewBox="0 0 200 200">
            <circle cx="100" cy="100" r="88" fill="none" stroke="var(--border)" strokeWidth="6" />
            <motion.circle
              cx="100" cy="100" r="88" fill="none"
              stroke="var(--primary)" strokeWidth="6" strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 88}
              strokeDashoffset={2 * Math.PI * 88 * (1 - prog)}
              transform="rotate(-90, 100, 100)"
              style={{ transition: "stroke-dashoffset 1s linear" }}
            />
          </svg>
          <div className="focus-time">
            {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
          </div>
        </div>

        <div className="focus-actions">
          <motion.button
            whileTap={{ scale: 0.88 }}
            className="focus-action-btn primary"
            onClick={toggleRunning}
          >
            {running ? <IoPause /> : <IoPlay />}
            {running ? "Pause" : seconds <= 0 ? "Restart" : "Start"}
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.88 }}
            className="focus-action-btn"
            onClick={reset}
          >
            <IoRefresh /> Reset
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

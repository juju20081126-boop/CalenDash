import { useState, useRef } from "react";
import { motion } from "framer-motion";
import { IoChevronBack, IoSearch, IoDownload, IoCloudUpload, IoHelpCircle } from "react-icons/io5";
import { useData } from "../store/dataStore.jsx";
import profile from "../data/profile.json";

const LABELS = {
  calendar: "Calendar",
  tasks: "Tasks",
  gmail: "Gmail",
  classes: "Classes",
  todos: "Todos",
  notes: "Notes",
};

export default function Topbar({ dark, onToggleTheme, showBack, onBack, viewLabel, showShortcuts, onToggleShortcuts }) {
  const { exportData, importData } = useData();
  const [search, setSearch] = useState("");
  const fileRef = useRef(null);

  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const ok = importData(ev.target.result);
      if (!ok) alert("Invalid backup file.");
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <nav className="topbar">
      <div className="topbar-left">
        {showBack ? (
          <motion.button
            whileTap={{ scale: 0.92 }}
            transition={{ type: "spring", stiffness: 400, damping: 17 }}
            className="topbar-back"
            onClick={onBack}
          >
            <IoChevronBack />
          </motion.button>
        ) : (
          <motion.span
            className="school-badge"
            animate={{ rotate: [0, -5, 5, -5, 0] }}
            transition={{ duration: 0.6, delay: 0.5 }}
          >
            {profile.schoolBadge}
          </motion.span>
        )}
        <div>
          <div className="topbar-name">
            {showBack ? LABELS[viewLabel] || viewLabel : profile.name}
          </div>
          <div className="topbar-sub">
            {showBack ? "Tap back to return home" : `Grade ${profile.grade} · Daily Planner`}
          </div>
        </div>
      </div>
      <div className="topbar-right">
        <motion.button
          whileTap={{ scale: 0.88 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="topbar-icon-btn"
          onClick={onToggleShortcuts}
          title="Keyboard shortcuts (?)"
        >
          <IoHelpCircle />
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.88 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="topbar-icon-btn"
          onClick={exportData}
          title="Backup data"
        >
          <IoDownload />
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.88 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="topbar-icon-btn"
          onClick={() => fileRef.current?.click()}
          title="Restore data"
        >
          <IoCloudUpload />
        </motion.button>
        <input ref={fileRef} type="file" accept=".json" onChange={handleImport} style={{ display: "none" }} />
        <motion.button
          whileTap={{ scale: 0.88 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="theme-btn"
          onClick={onToggleTheme}
          title="Toggle theme"
          animate={{ rotate: dark ? 180 : 0 }}
        >
          {dark ? "☀️" : "🌙"}
        </motion.button>
        <div className="live-badge">
          <span className="live-dot" />
          Connected
        </div>
        <a className="open-btn" href={profile.links.home} target="_blank" rel="noreferrer">
          Open {profile.sourceName} ↗
        </a>
      </div>
    </nav>
  );
}

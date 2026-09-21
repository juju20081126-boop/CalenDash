import { useState, useCallback, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "./hooks/useTheme.js";
import { DataProvider, useData } from "./store/dataStore.jsx";
import Topbar from "./components/Topbar.jsx";
import ShortcutBar from "./components/ShortcutBar.jsx";
import HomePage from "./components/HomePage.jsx";
import DetailPage from "./components/DetailPage.jsx";
import Footer from "./components/Footer.jsx";
import ChatBot from "./components/ChatBot.jsx";
import FocusMode from "./components/FocusMode.jsx";
import QuickAdd from "./components/QuickAdd.jsx";
import "./App.css";

const pageTween = {
  duration: 0.18, ease: "easeOut",
};

const NAV_KEYS = {
  "1": "overview",
  "2": "tasks",
  "3": "gmail",
  "4": "calendar",
  "5": "classes",
  "6": "todos",
  "7": "notes",
};

const NOTIF_CHECKED_KEY = "calendash-notif-checked";

const SHORTCUTS = [
  { group: "Navigation",
    items: [
      { key: "1–7", desc: "Jump to section" },
      { key: "B", desc: "Back to home" },
      { key: "Esc", desc: "Close overlay / go back" },
    ]
  },
  { group: "Actions",
    items: [
      { key: "N", desc: "New task (Quick Add)" },
      { key: "F", desc: "Focus Mode" },
      { key: "T", desc: "Scroll to today's tasks" },
    ]
  },
  { group: "Tools",
    items: [
      { key: "/", desc: "Focus search bar" },
      { key: "D", desc: "Toggle dark mode" },
      { key: "?", desc: "Toggle this panel" },
    ]
  },
];

function ReminderCheck() {
  const data = useData();
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "denied") return;
    const today = new Date().toDateString();
    if (localStorage.getItem(NOTIF_CHECKED_KEY) === today) return;
    localStorage.setItem(NOTIF_CHECKED_KEY, today);
    if (Notification.permission === "default") Notification.requestPermission();
    if (Notification.permission !== "granted") return;
    const now = new Date();
    const dayEnd = new Date(now);
    dayEnd.setHours(23, 59, 59);
    const soon = (data.tasks || []).filter((t) => {
      const d = new Date(t.due);
      return d >= now && d <= dayEnd;
    });
    if (soon.length > 0) {
      new Notification(`CalenDash: ${soon.length} task${soon.length > 1 ? "s" : ""} due today`, {
        body: soon.map((t) => `${t.title} (${t.class?.split(" (")[0] || ""})`).join("\n"),
      });
    }
  }, [data]);
  return null;
}

export default function App() {
  const [view, setView] = useState("home");
  const [viewFilter, setViewFilter] = useState(null);
  const { dark, toggle: toggleTheme } = useTheme();
  const [activeSection, setActiveSection] = useState("overview");
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showFocus, setShowFocus] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const tasksRef = useRef(null);

  useEffect(() => {
    function handleKey(e) {
      const tag = e.target.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable;

      if (e.metaKey || e.ctrlKey) return;
      if (e.key === "?") {
        setShowShortcuts((s) => !s);
        return;
      }
      if (e.key === "Escape") {
        if (showFocus) { setShowFocus(false); return; }
        if (showQuickAdd) { setShowQuickAdd(false); return; }
        if (showShortcuts) { setShowShortcuts(false); return; }
        if (view !== "home") { setView("home"); setViewFilter(null); return; }
      }
      if (inInput) return;

      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setShowQuickAdd((s) => !s);
        return;
      }
      if (e.key === "f" || e.key === "F") {
        setShowFocus((s) => !s);
        return;
      }
      if (e.key === "d" || e.key === "D") {
        toggleTheme();
        return;
      }
      if (e.key === "b" || e.key === "B") {
        if (view !== "home") { setView("home"); setViewFilter(null); return; }
      }
      if (e.key === "t" || e.key === "T") {
        setView("home");
        setViewFilter(null);
        setActiveSection("tasks");
        return;
      }
      if (e.key === "/") {
        const search = document.querySelector(".search-input");
        if (search) { search.focus(); return; }
      }
      if (NAV_KEYS[e.key]) {
        const target = NAV_KEYS[e.key];
        setViewFilter(null);
        if (target === "overview") {
          setView("home");
        } else {
          setView(target);
        }
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [view, showFocus, showQuickAdd, showShortcuts, toggleTheme]);

  const handleNavigate = useCallback((target, filter) => {
    if (target === "overview") {
      setView("home");
      setViewFilter(null);
      return;
    }
    setView(target);
    setViewFilter(filter || null);
  }, []);

  const handleBack = useCallback(() => {
    setView("home");
    setViewFilter(null);
  }, []);

  return (
    <DataProvider>
    <ReminderCheck />
    <div className="app-layout">
      <Topbar
        dark={dark}
        onToggleTheme={toggleTheme}
        showBack={view !== "home"}
        onBack={handleBack}
        viewLabel={view}
        showShortcuts={showShortcuts}
        onToggleShortcuts={() => setShowShortcuts((s) => !s)}
      />
      {view === "home" && (
        <ShortcutBar active={activeSection} onNavigate={handleNavigate} />
      )}
      <main className="main-content">
        <div className="page-wrap">
          <AnimatePresence mode="wait">
            {view === "home" ? (
              <motion.div
                key="home"
                initial={{ opacity: 0, x: -40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={pageTween}
              >
                <HomePage onNavigate={handleNavigate} />
                <Footer />
              </motion.div>
            ) : (
              <motion.div
                key={view}
                initial={{ opacity: 0, x: 60 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 60 }}
                transition={pageTween}
              >
                <DetailPage view={view} viewFilter={viewFilter} onBack={handleBack} />
                <Footer />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
      <ChatBot />

      <AnimatePresence>
        {showFocus && <FocusMode onClose={() => setShowFocus(false)} />}
        {showQuickAdd && <QuickAdd onClose={() => setShowQuickAdd(false)} />}
      </AnimatePresence>

      {showShortcuts && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="shortcuts-overlay"
          onClick={() => setShowShortcuts(false)}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="shortcuts-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>⌨️ Keyboard Shortcuts</h2>
            {SHORTCUTS.map((group) => (
              <div key={group.group} className="shortcuts-group">
                <div className="shortcuts-group-title">{group.group}</div>
                <div className="shortcuts-list">
                  {group.items.map((item) => (
                    <span key={item.key}><kbd>{item.key}</kbd> {item.desc}</span>
                  ))}
                </div>
              </div>
            ))}
          </motion.div>
        </motion.div>
      )}
    </div>
    </DataProvider>
  );
}

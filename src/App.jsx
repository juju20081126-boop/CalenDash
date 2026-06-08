import { useState, useCallback, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "./hooks/useTheme.js";
import { DataProvider, useData } from "./store/dataStore.jsx";
import Topbar from "./components/Topbar.jsx";
import ShortcutBar from "./components/ShortcutBar.jsx";
import HomePage from "./components/HomePage.jsx";
import DetailPage from "./components/DetailPage.jsx";
import Footer from "./components/Footer.jsx";
import ChatBot from "./components/ChatBot.jsx";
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
};

const NOTIF_CHECKED_KEY = "calendash-notif-checked";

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
  }, []);
  return null;
}

export default function App() {
  const [view, setView] = useState("home");
  const { dark, toggle: toggleTheme } = useTheme();
  const [activeSection, setActiveSection] = useState("overview");
  const [showShortcuts, setShowShortcuts] = useState(false);

  useEffect(() => {
    function handleKey(e) {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "Escape" && view !== "home") {
        setView("home");
        return;
      }
      if (e.key === "?") {
        setShowShortcuts((s) => !s);
        return;
      }
      if (NAV_KEYS[e.key]) {
        const target = NAV_KEYS[e.key];
        if (target === "overview") {
          setView("home");
        } else {
          setView(target);
        }
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [view]);

  const handleNavigate = useCallback((target) => {
    if (target === "overview") {
      setView("home");
      return;
    }
    setView(target);
  }, []);

  const handleBack = useCallback(() => {
    setView("home");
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
                <DetailPage view={view} onBack={handleBack} />
                <Footer />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
      <ChatBot />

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
            <h2>Keyboard Shortcuts</h2>
            <div className="shortcuts-list">
              <span><kbd>1</kbd> Overview</span>
              <span><kbd>2</kbd> Tasks</span>
              <span><kbd>3</kbd> Gmail</span>
              <span><kbd>4</kbd> Calendar</span>
              <span><kbd>5</kbd> Classes</span>
              <span><kbd>6</kbd> Todos</span>
              <span><kbd>Esc</kbd> Back to home</span>
              <span><kbd>?</kbd> Toggle this panel</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
    </DataProvider>
  );
}

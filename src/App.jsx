import { useState, useCallback, useEffect, useRef, lazy, Suspense } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { SPRING } from "./utils/motion.js";
import { dueLaterToday, msUntilTomorrow } from "./utils/dueToday.js";
import { rangeDirection } from "./utils/calendarNav.js";
import { useTheme } from "./hooks/useTheme.js";
import { DataProvider } from "./store/dataStore.jsx";
import { useData } from "./store/useData.js";
import Sidebar from "./components/Sidebar.jsx";
import { NAV } from "./navigation.jsx";
import PageHeader from "./components/PageHeader.jsx";
import EditorModal from "./components/EditorModal.jsx";
import EventDetails from "./components/EventDetails.jsx";
import { Modal } from "./components/ui.jsx";
import LaunchIntro from "./components/LaunchIntro.jsx";
import UpdateBanner from "./components/UpdateBanner.jsx";
import SaveWarning from "./components/SaveWarning.jsx";
import { TERMS_VERSION, TERMS_KEY } from "./utils/version.js";
export { TERMS_VERSION };
import "./App.css";
import "./styles/app.css";

// Pages and panels load on demand so the first screen comes up quickly.
const loaders = {
  terms: () => import("./components/TermsStep.jsx"),
  onboarding: () => import("./components/Onboarding.jsx"),
  overview: () => import("./components/OverviewPage.jsx"),
  schedule: () => import("./components/SchedulePage.jsx"),
  tasks: () => import("./components/TasksPage.jsx"),
  todos: () => import("./components/TodosPage.jsx"),
  notes: () => import("./components/NotesPage.jsx"),
  classes: () => import("./components/ClassesPage.jsx"),
  copilot: () => import("./components/CopilotPage.jsx"),
  settings: () => import("./components/SettingsPage.jsx"),
  chat: () => import("./components/ChatBot.jsx"),
  focus: () => import("./components/FocusMode.jsx"),
};
const TermsStep = lazy(loaders.terms);
const Onboarding = lazy(loaders.onboarding);
const OverviewPage = lazy(loaders.overview);
const SchedulePage = lazy(loaders.schedule);
const TasksPage = lazy(loaders.tasks);
const TodosPage = lazy(loaders.todos);
const NotesPage = lazy(loaders.notes);
const ClassesPage = lazy(loaders.classes);
const CopilotPage = lazy(loaders.copilot);
const SettingsPage = lazy(loaders.settings);
const ChatBot = lazy(loaders.chat);
const FocusMode = lazy(loaders.focus);

/** Once the first screen is up, fetch the rest in the background so switching pages stays instant. */
function usePreloadAll() {
  useEffect(() => {
    const preload = () => Object.values(loaders).forEach((load) => load().catch(() => {}));
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(preload, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(preload, 1000);
    return () => clearTimeout(id);
  }, []);
}

const NOTIF_CHECKED_KEY = "calendash-notif-checked";
const PAGE_KEY = "calendash-page";
const COLLAPSED_KEY = "calendash-sidebar-collapsed";

const KEY_TO_PAGE = { ...Object.fromEntries(NAV.map((n) => [n.key, n.id])), "8": "settings" };
const PAGES = new Set([...NAV.map((n) => n.id), "settings"]);
// Pages that fill the height and scroll inside themselves.
const FIXED_PAGES = new Set(["schedule", "copilot"]);

const SHORTCUTS = [
  { group: "Go to", items: [["1–7", "Overview, Schedule, Tasks, To-dos, Notes, Classes, Dash"], ["8", "Settings"]] },
  { group: "Create", items: [["N", "New event, task or to-do"]] },
  { group: "Schedule", items: [["T", "Jump to today"], ["← →", "Previous / next"]] },
  { group: "Other", items: [["F", "Focus timer"], ["D", "Toggle dark mode"], ["?", "Show shortcuts"], ["Esc", "Close"]] },
];

function readLocal(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function writeLocal(key, value) {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}

function ReminderCheck() {
  const { tasks } = useData();
  const tasksRef = useRef(tasks);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);

  // Today's date. It moves on just after midnight, and when the window comes back into view (a sleeping
  // computer can delay the timer), so an app left open overnight still gets the next day's notice.
  const [day, setDay] = useState(() => new Date().toDateString());
  useEffect(() => {
    const refresh = () => setDay(new Date().toDateString());
    const timer = setTimeout(refresh, msUntilTomorrow());
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [day]);

  const asked = useRef(false);
  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission === "denied") return;
    const show = () => {
      // The day is marked only once a notice could be shown, so asking for permission doesn't use it up.
      if (Notification.permission !== "granted" || readLocal(NOTIF_CHECKED_KEY, "") === day) return;
      writeLocal(NOTIF_CHECKED_KEY, day);
      const soon = dueLaterToday(tasksRef.current);
      if (soon.length > 0) {
        new Notification(`CalenDash: ${soon.length} task${soon.length > 1 ? "s" : ""} due today`, {
          body: soon.map((t) => (t.class ? `${t.title} (${t.class})` : t.title)).join("\n"),
        });
      }
    };
    if (Notification.permission === "granted") show();
    else if (!asked.current) {
      asked.current = true; // ask once per run of the app
      Promise.resolve(Notification.requestPermission()).then(show, () => {});
    }
  }, [day]);
  return null;
}

function Shell({ theme }) {
  const [page, setPageState] = useState(() => {
    const saved = readLocal(PAGE_KEY, "overview");
    return PAGES.has(saved) ? saved : "overview";
  });
  const [pageOpts, setPageOpts] = useState(null);
  const [collapsed, setCollapsed] = useState(() => readLocal(COLLAPSED_KEY, "0") === "1");
  const [menuOpen, setMenuOpen] = useState(false);
  const [editor, setEditor] = useState(null);
  const [details, setDetails] = useState(null);
  const [showFocus, setShowFocus] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [anchor, setAnchor] = useState(() => new Date());
  const [view, setView] = useState(() => readLocal("calendash-view", "week"));
  // The Copilot page's empty space; the chat draws itself there while it exists.
  const [copilotSlot, setCopilotSlot] = useState(null);
  const schedulePager = useRef(null);
  usePreloadAll();

  const navigate = useCallback((next, opts = null) => {
    setPageState(next);
    setPageOpts(opts);
    setMenuOpen(false);
    writeLocal(PAGE_KEY, next);
  }, []);

  const changeView = useCallback((v) => {
    setView(v);
    writeLocal("calendash-view", v);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      writeLocal(COLLAPSED_KEY, c ? "0" : "1");
      return !c;
    });
  }, []);

  const openNew = useCallback((req = {}) => setEditor({ kind: "event", ...req }), []);
  const editTask = useCallback((task) => setEditor({ kind: "task", task }), []);

  const openItem = useCallback((item) => {
    if (item.source === "local") setEditor({ kind: "event", item });
    else if (item.source === "task") setEditor({ kind: "task", task: item.task });
    else setDetails(item);
  }, []);

  const openDay = useCallback((date) => {
    setAnchor(date);
    changeView("day");
    navigate("schedule");
  }, [changeView, navigate]);

  const overlayOpen = !!editor || !!details || showShortcuts || showFocus;
  const toggleTheme = theme.toggle;

  useEffect(() => {
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
      if (e.key === "Escape") {
        if (showFocus) setShowFocus(false);
        else if (menuOpen) setMenuOpen(false);
        return;
      }
      // Modal marks the page while any dialog is open, so dialogs App doesn't track
      // (like Dash's AI settings) block the shortcuts too.
      if (typing || overlayOpen || document.documentElement.hasAttribute("data-recessed")) return;

      if (e.key === "?") { setShowShortcuts(true); return; }
      const k = e.key.toLowerCase();
      if (k === "n") { e.preventDefault(); openNew({ kind: page === "tasks" ? "task" : page === "todos" ? "todo" : "event" }); return; }
      if (k === "f") { setShowFocus(true); return; }
      if (k === "d") { toggleTheme(); return; }
      if (k === "t") {
        const now = new Date();
        if (page === "schedule") schedulePager.current?.nudge(rangeDirection(anchor, now, view));
        setAnchor(now);
        navigate("schedule");
        return;
      }
      if (page === "schedule" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        // Same slide as the on-screen arrows.
        schedulePager.current?.page(e.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (KEY_TO_PAGE[e.key]) {
        // Copilot focuses its message box on arrival; this keeps the "7" from landing in it.
        e.preventDefault();
        navigate(KEY_TO_PAGE[e.key]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, view, anchor, overlayOpen, showFocus, menuOpen, navigate, openNew, toggleTheme]);

  let content;
  switch (page) {
    case "schedule":
      content = <SchedulePage anchor={anchor} setAnchor={setAnchor} view={view} setView={changeView} onNew={openNew} onOpen={openItem} pagerRef={schedulePager} />;
      break;
    case "tasks":
      content = <TasksPage key={pageOpts?.filter || "all"} defaultFilter={pageOpts?.filter} onEditTask={editTask} onNew={openNew} />;
      break;
    case "todos":
      content = <TodosPage key={pageOpts?.filter || "all"} defaultFilter={pageOpts?.filter} />;
      break;
    case "notes":
      content = <div className="page legacy-page notes-wrap"><NotesPage /></div>;
      break;
    case "classes":
      content = <ClassesPage onNavigate={navigate} />;
      break;
    case "copilot":
      content = <CopilotPage onSlot={setCopilotSlot} />;
      break;
    case "settings":
      content = <SettingsPage themeMode={theme.mode} onThemeMode={theme.setMode} />;
      break;
    default:
      content = <OverviewPage onNavigate={navigate} onOpenDay={openDay} onEditTask={editTask} onNew={() => openNew()} />;
  }

  return (
    <div className={`app ${menuOpen ? "menu-open" : ""}`}>
      <ReminderCheck />
      <div className="frame">
        <Sidebar
          page={page}
          onNavigate={navigate}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapsed}
          onFocus={() => { setMenuOpen(false); setShowFocus(true); }}
          onShortcuts={() => { setMenuOpen(false); setShowShortcuts(true); }}
        />
        <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />
        <main className="main">
          <div className="main-card">
            <PageHeader
              page={page}
              dark={theme.dark}
              onToggleTheme={theme.toggle}
              onNew={() => openNew({ kind: page === "tasks" ? "task" : page === "todos" ? "todo" : "event" })}
              onOpenMenu={() => setMenuOpen(true)}
            />
            <div className={`main-scroll ${FIXED_PAGES.has(page) ? "is-fixed" : ""}`}>
              <SaveWarning />
              <UpdateBanner />
              {/* No exit animation: the new page is usable the instant you pick it.
                  Suspense sits outside so a page that is still loading fades in once it's here. */}
              <Suspense fallback={null}>
                <motion.div
                  key={page}
                  className="page-motion"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING}
                >
                  {content}
                </motion.div>
              </Suspense>
            </div>
          </div>
        </main>
      </div>

      <Suspense fallback={null}>
        <ChatBot onPage={page === "copilot"} slot={copilotSlot} />
      </Suspense>

      <EditorModal request={editor} onClose={() => setEditor(null)} />
      <EventDetails item={details} onClose={() => setDetails(null)} />

      <AnimatePresence>
        {showFocus && (
          <Suspense key="focus" fallback={null}>
            <FocusMode onClose={() => setShowFocus(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      <Modal open={showShortcuts} onClose={() => setShowShortcuts(false)} title="Keyboard shortcuts" width={440}>
        <div className="shortcuts">
          {SHORTCUTS.map((g) => (
            <div key={g.group} className="shortcuts-group">
              <div className="shortcuts-title">{g.group}</div>
              {g.items.map(([k, d]) => (
                <div key={k} className="shortcut"><kbd>{k}</kbd><span>{d}</span></div>
              ))}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

function Root() {
  const theme = useTheme();
  const { profile } = useData();
  const [termsAccepted, setTermsAccepted] = useState(() => {
    try {
      return localStorage.getItem(TERMS_KEY) === TERMS_VERSION;
    } catch {
      return false;
    }
  });

  const onAcceptTerms = () => {
    try {
      localStorage.setItem(TERMS_KEY, TERMS_VERSION);
    } catch {
      /* ignore */
    }
    setTermsAccepted(true);
  };

  if (!termsAccepted) {
    return (
      <Suspense fallback={null}>
        <TermsStep onAgree={onAcceptTerms} />
      </Suspense>
    );
  }

  if (!profile.onboarded) return <Suspense fallback={null}><Onboarding /></Suspense>;
  return <Shell theme={theme} />;
}

export default function App() {
  // reducedMotion="user": when the OS asks for less motion, movement is
  // dropped and only opacity changes remain.
  return (
    <MotionConfig reducedMotion="user">
      <DataProvider>
        <Root />
      </DataProvider>
      <LaunchIntro />
    </MotionConfig>
  );
}

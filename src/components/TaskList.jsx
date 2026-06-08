import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { startOfDay } from "date-fns";
import { IoChevronForward, IoSearch, IoList, IoGrid } from "react-icons/io5";
import { useData } from "../store/dataStore.jsx";
import { IoAlertCircle, IoTime, IoCheckmarkCircle, IoEllipse } from "react-icons/io5";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "overdue", label: "Overdue" },
  { key: "soon", label: "Due Soon" },
  { key: "completed", label: "Completed" },
];

const SORTS = [
  { key: "due-asc", label: "Date ↑" },
  { key: "due-desc", label: "Date ↓" },
  { key: "class", label: "Class A-Z" },
  { key: "status", label: "Status" },
];

const STATUS_META = {
  Submitted:      { icon: <IoCheckmarkCircle />, cls: "submitted" },
  "Not Assessed Yet": { icon: <IoEllipse />, cls: "pending" },
  Pending:        { icon: <IoTime />, cls: "pending" },
};

const cardEntrance = (i) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.15, ease: "easeOut", delay: i * 0.03 },
});

const accentSpring = {
  type: "spring", stiffness: 200, damping: 20,
};

const filterSpring = {
  type: "spring", stiffness: 400, damping: 30,
};

const BOARD_COLS = [
  { key: "Pending", label: "Pending", icon: <IoTime />, cls: "col-pending" },
  { key: "Submitted", label: "Submitted", icon: <IoCheckmarkCircle />, cls: "col-submitted" },
  { key: "Not Assessed Yet", label: "Not Assessed", icon: <IoEllipse />, cls: "col-na" },
];

function BoardView({ filtered, STATUS_META }) {
  const grouped = useMemo(() => {
    const map = { Pending: [], Submitted: [], "Not Assessed Yet": [] };
    filtered.forEach((t) => {
      const key = t.status === "Submitted" ? "Submitted" : t.status === "Not Assessed Yet" ? "Not Assessed Yet" : "Pending";
      if (map[key]) map[key].push(t);
    });
    return map;
  }, [filtered]);

  return (
    <div className="board-grid">
      {BOARD_COLS.map((col) => {
        const items = grouped[col.key] || [];
        return (
          <motion.div
            key={col.key}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className={`board-col ${col.cls}`}
          >
            <div className="board-col-header">
              {col.icon}
              <span>{col.label}</span>
              <span className="board-col-count">{items.length}</span>
            </div>
            <div className="board-col-body">
              <AnimatePresence mode="popLayout">
                {items.map((task) => {
                  const meta = STATUS_META[task.status] || STATUS_META.Pending;
                  return (
                    <motion.div
                      key={task.id}
                      layout
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      whileHover={{ y: -2 }}
                      className="board-card"
                    >
                      <div className="board-card-accent" style={{ background: task.classColor }} />
                      <div className="board-card-body">
                        <div className="board-card-title">{task.title}</div>
                        <div className="board-card-class" style={{ color: task.classColor }}>{task.class}</div>
                        <div className="board-card-foot">
                          <span className="board-card-due">
                            {new Date(task.due).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </span>
                          <span className={`task-status ${meta.cls}`}>
                            {meta.icon}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              {items.length === 0 && (
                <div className="board-empty">No tasks</div>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

export default function TaskList({ defaultFilter }) {
  const { tasks } = useData();
  const [filter, setFilter] = useState(defaultFilter || "all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("due-asc");
  const [boardView, setBoardView] = useState(false);
  useEffect(() => { setFilter(defaultFilter || "all"); }, [defaultFilter]);

  const filtered = useMemo(() => {
    const now = startOfDay(new Date());
    let list = tasks;
    switch (filter) {
      case "today":
        list = list.filter((t) => {
          const d = new Date(t.due);
          return d.toDateString() === now.toDateString();
        });
        break;
      case "week": {
        const end = new Date(now);
        end.setDate(end.getDate() + 7);
        list = list.filter((t) => {
          const d = new Date(t.due);
          return d >= now && d <= end;
        });
        break;
      }
      case "overdue":
        list = list.filter((t) => t.overdue);
        break;
      case "completed":
        list = list.filter((t) => {
          if (!t.status) return false;
          const s = t.status.toLowerCase();
          return !s.startsWith("not") && (s.includes("submitted") || s === "assessed" || s === "done" || s === "complete");
        });
        break;
      case "soon":
        list = list.filter((t) => t.soon);
        break;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((t) =>
        t.title.toLowerCase().includes(q) ||
        (t.class || "").toLowerCase().includes(q) ||
        (t.subtype || "").toLowerCase().includes(q)
      );
    }
    list = [...list].sort((a, b) => {
      switch (sort) {
        case "due-asc": return new Date(a.due) - new Date(b.due);
        case "due-desc": return new Date(b.due) - new Date(a.due);
        case "class": return (a.class || "").localeCompare(b.class || "");
        case "status": return (a.status || "").localeCompare(b.status || "");
        default: return 0;
      }
    });
    return list;
  }, [filter, search, sort, tasks]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="section" id="tasks"
    >
      <h2 className="section-title">Upcoming Tasks</h2>
      <div className="search-sort-row">
        <div className="search-wrap">
          <IoSearch className="search-icon" />
          <input className="search-input" placeholder="Search tasks..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value)}>
          {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <motion.button
          whileTap={{ scale: 0.88 }}
          className="board-toggle-btn"
          onClick={() => setBoardView((b) => !b)}
          title={boardView ? "List view" : "Board view"}
        >
          {boardView ? <IoList /> : <IoGrid />}
        </motion.button>
      </div>
      <div className="filter-bar">
        <LayoutGroup>
          {FILTERS.map((f, fi) => (
            <motion.button
              key={f.key}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.12, ease: "easeOut", delay: fi * 0.04 }}
              whileTap={{ scale: 0.92 }}
              className={`filter-btn ${filter === f.key ? "active" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {filter === f.key && (
                <motion.div
                  layoutId="pill"
                  className="filter-pill"
                  transition={filterSpring}
                />
              )}
              <span className="filter-lbl">{f.label}</span>
            </motion.button>
          ))}
        </LayoutGroup>
      </div>
      {boardView ? (
        <BoardView filtered={filtered} STATUS_META={STATUS_META} />
      ) : (
        <div className="task-list">
          <AnimatePresence mode="popLayout">
            {filtered.map((task, i) => {
              const meta = STATUS_META[task.status] || STATUS_META.Pending;
              return (
                <motion.div
                  key={task.id}
                  layout
                  {...cardEntrance(i)}
                  exit={{ opacity: 0, x: 40, scale: 0.95, transition: { duration: 0.12 } }}
                  whileHover={{ y: -3 }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  className={`task-card ${task.overdue ? "overdue" : ""} ${task.soon ? "soon" : ""}`}
                >
                  <motion.div
                    className="task-accent"
                    initial={{ height: 0 }}
                    animate={{ height: "100%" }}
                    transition={{ ...accentSpring, delay: i * 0.03 + 0.05 }}
                    style={{ background: task.classColor }}
                  />
                  <div className="task-body">
                    <div className="task-title">{task.title}</div>
                    <div className="task-meta">
                      <span className="task-class" style={{ color: task.classColor }}>{task.class}</span>
                      <span className="task-type">{task.subtype}</span>
                    </div>
                    <div className="task-foot">
                      <span className="task-due">
                        {new Date(task.due).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <motion.span
                        className={`task-status ${meta.cls}`}
                        animate={{ scale: [1, 1.15, 1] }}
                        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                      >
                        {meta.icon} {task.status}
                      </motion.span>
                    </div>
                  </div>
                  <motion.div
                    className="task-arrow"
                    initial={{ opacity: 0, x: -4 }}
                    whileHover={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.15 }}
                  >
                    <IoChevronForward />
                  </motion.div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          {filtered.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="empty-state"
            >
              No tasks in this filter
            </motion.div>
          )}
        </div>
      )}
    </motion.section>
  );
}

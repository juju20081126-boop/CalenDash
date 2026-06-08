import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { startOfDay, format } from "date-fns";
import { IoAdd, IoSearch, IoChevronUp, IoChevronDown } from "react-icons/io5";
import { useData } from "../store/dataStore.jsx";
import TodoItem from "./TodoItem.jsx";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "done", label: "Done" },
];

const SORTS = [
  { key: "date-asc", label: "Date ↑" },
  { key: "date-desc", label: "Date ↓" },
  { key: "alpha", label: "A-Z" },
];

export default function TodosSection({ defaultFilter }) {
  const { todos, addTodo, toggleTodo, deleteTodo, reorderTodos } = useData();
  const [filter, setFilter] = useState(defaultFilter || "all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("date-asc");
  const [newText, setNewText] = useState("");
  useEffect(() => { setFilter(defaultFilter || "all"); }, [defaultFilter]);

  const filtered = useMemo(() => {
    const now = startOfDay(new Date());
    const weekEnd = new Date(now);
    weekEnd.setDate(weekEnd.getDate() + 7);
    let list = todos || [];
    switch (filter) {
      case "today":
        list = list.filter((t) => {
          const d = new Date(t.date + "T00:00:00");
          return d.toDateString() === now.toDateString();
        });
        break;
      case "week":
        list = list.filter((t) => {
          const d = new Date(t.date + "T00:00:00");
          return d >= now && d <= weekEnd;
        });
        break;
      case "done":
        list = list.filter((t) => t.done);
        break;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((t) => t.text.toLowerCase().includes(q));
    }
    list = [...list].sort((a, b) => {
      switch (sort) {
        case "date-asc": return (a.date || "").localeCompare(b.date || "");
        case "date-desc": return (b.date || "").localeCompare(a.date || "");
        case "alpha": return (a.text || "").localeCompare(b.text || "");
        default: return 0;
      }
    });
    return list;
  }, [filter, search, sort, todos]);

  const handleAdd = (e) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    const dateKey = format(new Date(), "yyyy-MM-dd");
    addTodo(dateKey, text);
    setNewText("");
  };

  const moveTodo = (idx, dir) => {
    const to = idx + dir;
    if (to < 0 || to >= filtered.length) return;
    const fromIdx = (todos || []).indexOf(filtered[idx]);
    const toIdx = (todos || []).indexOf(filtered[to]);
    if (fromIdx === -1 || toIdx === -1) return;
    reorderTodos(fromIdx, toIdx);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="section"
    >
      <h2 className="section-title">My Todos</h2>

      <form className="todos-add-form" onSubmit={handleAdd}>
        <input
          className="todos-add-input"
          placeholder="Add a new todo..."
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
        />
        <motion.button
          whileTap={{ scale: 0.92 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="todos-add-btn"
          type="submit"
          disabled={!newText.trim()}
        >
          <IoAdd />
        </motion.button>
      </form>

      <div className="search-sort-row">
        <div className="search-wrap">
          <IoSearch className="search-icon" />
          <input className="search-input" placeholder="Search todos..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value)}>
          {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </div>

      <div className="filter-bar">
        {FILTERS.map((f) => (
          <motion.button
            key={f.key}
            whileTap={{ scale: 0.92 }}
            className={`filter-btn ${filter === f.key ? "active" : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </motion.button>
        ))}
      </div>

      <div className="todos-list">
        <AnimatePresence mode="popLayout">
          {filtered.length === 0 ? (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="empty-state"
            >
              {filter === "all" ? "No todos yet. Add one above!" : "No todos in this filter"}
            </motion.p>
          ) : (
            filtered.map((todo, i) => (
              <motion.div
                key={todo.id}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.15, ease: "easeOut", delay: i * 0.03 }}
                exit={{ opacity: 0, x: 80, scale: 0.92, transition: { duration: 0.12 } }}
                className="todo-row"
              >
                <div className="todo-reorder">
                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    className="todo-move-btn"
                    onClick={() => moveTodo(i, -1)}
                    disabled={i === 0}
                  >
                    <IoChevronUp />
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    className="todo-move-btn"
                    onClick={() => moveTodo(i, 1)}
                    disabled={i === filtered.length - 1}
                  >
                    <IoChevronDown />
                  </motion.button>
                </div>
                <TodoItem
                  todo={todo}
                  onToggle={toggleTodo}
                  onDelete={deleteTodo}
                />
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}

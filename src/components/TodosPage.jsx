import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { format, startOfDay, addDays, isToday, isTomorrow, isYesterday } from "date-fns";
import { LuSearch, LuPlus, LuCheck, LuTrash2, LuChevronUp, LuChevronDown, LuSquareCheckBig } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { SPRING_SNAPPY, BLUR_SWAP, haptic } from "../utils/motion.js";
import { Button, Chip, EmptyState, IconButton } from "./ui.jsx";
import { Unfold } from "./Reveal.jsx";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "done", label: "Done" },
];

const SORTS = [
  { key: "date-asc", label: "Date ↑" },
  { key: "date-desc", label: "Date ↓" },
  { key: "alpha", label: "A–Z" },
  { key: "manual", label: "My order" },
];

function dayLabel(dateKey) {
  if (!dateKey) return "";
  const d = new Date(`${dateKey}T00:00:00`);
  if (isToday(d)) return "Today";
  if (isTomorrow(d)) return "Tomorrow";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "EEE, MMM d");
}

export default function TodosPage({ defaultFilter }) {
  const { todos, addTodo, toggleTodo, deleteTodo, reorderTodos } = useData();
  const [filter, setFilter] = useState(defaultFilter || "all");
  const [sort, setSort] = useState("date-asc");
  const [search, setSearch] = useState("");
  const [text, setText] = useState("");
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));

  const list = useMemo(() => {
    const today0 = startOfDay(new Date());
    const weekEnd = addDays(today0, 7);
    let out = todos || [];
    if (filter === "today") out = out.filter((t) => isToday(new Date(`${t.date}T00:00:00`)));
    if (filter === "week") out = out.filter((t) => { const d = new Date(`${t.date}T00:00:00`); return d >= today0 && d < weekEnd; });
    if (filter === "done") out = out.filter((t) => t.done);
    const q = search.trim().toLowerCase();
    if (q) out = out.filter((t) => (t.text || "").toLowerCase().includes(q));
    if (sort === "manual") return out;
    return [...out].sort((a, b) => {
      if (sort === "alpha") return (a.text || "").localeCompare(b.text || "");
      const c = (a.date || "").localeCompare(b.date || "");
      return sort === "date-desc" ? -c : c;
    });
  }, [todos, filter, search, sort]);

  const add = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    addTodo(date, t);
    setText("");
  };

  const move = (idx, dir) => {
    const target = list[idx + dir];
    if (!target) return;
    const from = todos.indexOf(list[idx]);
    const to = todos.indexOf(target);
    if (from !== -1 && to !== -1) reorderTodos(from, to);
  };

  const pending = (todos || []).filter((t) => !t.done).length;

  return (
    <div className="page todos">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">To-dos</h1>
          <p className="page-sub">{pending} to do · {(todos || []).length - pending} done</p>
        </div>
      </div>

      <form className="card todo-add" onSubmit={add}>
        <LuPlus className="todo-add-icon" aria-hidden="true" />
        <input
          className="todo-add-input"
          placeholder="Add a to-do and press Enter"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="New to-do"
        />
        <input className="input input-sm todo-add-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        <Button type="submit" variant="primary" size="sm" disabled={!text.trim()}>Add</Button>
      </form>

      <div className="toolbar">
        <div className="chips">
          {FILTERS.map((f) => <Chip key={f.key} active={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</Chip>)}
        </div>
        <div className="toolbar-right">
          <select className="input input-sm" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <div className="input-icon input-sm">
            <LuSearch aria-hidden="true" />
            <input className="input input-sm" placeholder="Search to-dos" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search to-dos" />
          </div>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card">
          <EmptyState icon={<LuSquareCheckBig />} title={(todos || []).length ? "Nothing here" : "No to-dos yet"}>
            {(todos || []).length ? "No to-dos match these filters." : "Quick things to get done. Add one above."}
          </EmptyState>
        </div>
      ) : (
        // Keyed by the view: switching filters swaps the list at once, while
        // adding, finishing or deleting within a view unfolds.
        <ul className="card task-list" key={`${filter}|${search}|${sort}`}>
          <AnimatePresence initial={false}>
            {list.map((t, i) => (
              <Unfold
                key={t.id}
                as="li"
                layout="position"
                innerClassName={`task-row todo-row2 ${t.done ? "is-done" : ""}`}
              >
                <button
                  className="check"
                  role="checkbox"
                  aria-checked={t.done}
                  aria-label={t.done ? `Mark "${t.text}" not done` : `Mark "${t.text}" done`}
                  onClick={() => { if (!t.done) haptic(); toggleTodo(t.id); }}
                  style={{ "--c": "var(--teal)" }}
                >
                  {t.done && <motion.span className="check-mark" initial={BLUR_SWAP.initial} animate={BLUR_SWAP.animate} transition={SPRING_SNAPPY}><LuCheck /></motion.span>}
                </button>
                <div className="task-main">
                  <span className="task-name">{t.text}</span>
                  <span className="task-meta"><span className="task-due">{dayLabel(t.date)}</span></span>
                </div>
                <div className="row-actions">
                  {sort === "manual" && (
                    <>
                      <IconButton label="Move up" className="icon-btn-sm icon-btn-plain" disabled={i === 0} onClick={() => move(i, -1)}><LuChevronUp /></IconButton>
                      <IconButton label="Move down" className="icon-btn-sm icon-btn-plain" disabled={i === list.length - 1} onClick={() => move(i, 1)}><LuChevronDown /></IconButton>
                    </>
                  )}
                  <IconButton label="Delete" className="icon-btn-sm icon-btn-plain" onClick={() => deleteTodo(t.id)}><LuTrash2 /></IconButton>
                </div>
              </Unfold>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

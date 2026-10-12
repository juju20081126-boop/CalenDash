import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  format, startOfDay, addDays, isToday, isTomorrow, differenceInCalendarDays,
} from "date-fns";
import { LuSearch, LuPlus, LuCheck, LuExternalLink, LuClipboardList } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { SPRING_SNAPPY, BLUR_SWAP, haptic } from "../utils/motion.js";
import { isTaskDone } from "../utils/events.js";
import { Button, Chip, EmptyState } from "./ui.jsx";
import { Unfold } from "./Reveal.jsx";
import { tintStyle } from "../utils/colors.js";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "overdue", label: "Overdue" },
  { key: "completed", label: "Completed" },
];

function dueText(task) {
  if (!task.due) return "No due date";
  const d = new Date(task.due);
  const hhmm = task.due.slice(11, 16);
  const time = hhmm && hhmm !== "23:59" ? ` · ${format(d, "h:mm a")}` : "";
  if (isToday(d)) return `Today${time}`;
  if (isTomorrow(d)) return `Tomorrow${time}`;
  return `${format(d, "EEE, MMM d")}${time}`;
}

function relative(task, today0) {
  if (!task.due || isTaskDone(task)) return "";
  const days = differenceInCalendarDays(new Date(task.due), today0);
  if (task.overdue) return days === 0 ? "Late" : `${-days} day${days === -1 ? "" : "s"} late`;
  if (days === 0) return "";
  return `in ${days} day${days === 1 ? "" : "s"}`;
}

function groupOf(task, today0) {
  if (isTaskDone(task)) return "Completed";
  if (!task.due) return "No due date";
  if (task.overdue) return "Overdue";
  const d = startOfDay(new Date(task.due));
  const diff = differenceInCalendarDays(d, today0);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff < 7) return "This week";
  return "Later";
}

const GROUP_ORDER = ["Overdue", "Today", "Tomorrow", "This week", "Later", "No due date", "Completed"];

function TaskRow({ task, onToggle, onEdit, today0 }) {
  const done = isTaskDone(task);
  const rel = relative(task, today0);
  return (
    <Unfold as="li" innerClassName={`task-row ${done ? "is-done" : ""} ${task.overdue ? "is-overdue" : ""}`}>
      <button
        className="check"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
        onClick={() => { if (!done) haptic(); onToggle(task.id); }}
        style={{ "--c": task.classColor || "var(--ink-3)" }}
      >
        {done && <motion.span className="check-mark" initial={BLUR_SWAP.initial} animate={BLUR_SWAP.animate} transition={SPRING_SNAPPY}><LuCheck /></motion.span>}
      </button>
      <button className="task-main" onClick={() => onEdit(task)}>
        <span className="task-name">{task.title}</span>
        <span className="task-meta">
          {task.class && <span className="pill" style={tintStyle(task.classColor || "#9a9aa2")}>{task.class}</span>}
          <span className="task-due">{dueText(task)}</span>
          {rel && <span className={`task-rel ${task.overdue ? "is-late" : ""}`}>{rel}</span>}
        </span>
      </button>
      {task.link && (
        <a className="icon-btn icon-btn-sm icon-btn-plain" href={task.link} target="_blank" rel="noreferrer" aria-label="Open link" title="Open link">
          <LuExternalLink />
        </a>
      )}
    </Unfold>
  );
}

export default function TasksPage({ defaultFilter, onEditTask, onNew }) {
  const { tasks, classes, toggleTaskDone } = useData();
  const [filter, setFilter] = useState(defaultFilter || "all");
  const [search, setSearch] = useState("");
  const [cls, setCls] = useState("");
  const today0 = startOfDay(new Date());

  const groups = (() => {
    const q = search.trim().toLowerCase();
    const weekEnd = addDays(today0, 7);
    const list = tasks.filter((t) => {
      if (q && !`${t.title} ${t.class || ""}`.toLowerCase().includes(q)) return false;
      if (cls && t.class !== cls) return false;
      const done = isTaskDone(t);
      const due = t.due ? new Date(t.due) : null;
      switch (filter) {
        case "today": return !done && due && isToday(due);
        case "week": return !done && due && due >= today0 && due < weekEnd;
        case "overdue": return t.overdue;
        case "completed": return done;
        default: return true;
      }
    });
    list.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
    const map = new Map();
    for (const t of list) {
      const g = groupOf(t, today0);
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(t);
    }
    return GROUP_ORDER.filter((g) => map.has(g)).map((g) => [g, map.get(g)]);
  })();

  const openCount = tasks.filter((t) => !isTaskDone(t)).length;

  return (
    <div className="page tasks">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="page-sub">{openCount} open · {tasks.length - openCount} done</p>
        </div>
        <Button variant="primary" size="sm" icon={<LuPlus />} onClick={() => onNew({ kind: "task" })}>New task</Button>
      </div>

      <div className="toolbar">
        <div className="chips">
          {FILTERS.map((f) => (
            <Chip key={f.key} active={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</Chip>
          ))}
        </div>
        <div className="toolbar-right">
          {classes.length > 0 && (
            <select className="input input-sm" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Filter by class">
              <option value="">All classes</option>
              {classes.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          )}
          <div className="input-icon input-sm">
            <LuSearch aria-hidden="true" />
            <input className="input input-sm" placeholder="Search tasks" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search tasks" />
          </div>
        </div>
      </div>

      {/* A different filter or search swaps the whole list at once; only
          changes within one view (finishing a task, adding one) unfold. */}
      {groups.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<LuClipboardList />}
            title={tasks.length === 0 ? "No tasks yet" : "Nothing here"}
            action={tasks.length === 0 && <Button variant="primary" size="sm" icon={<LuPlus />} onClick={() => onNew({ kind: "task" })}>Add your first task</Button>}
          >
            {tasks.length === 0 ? "Track assignments, exams and anything with a deadline." : "No tasks match these filters."}
          </EmptyState>
        </div>
      ) : (
        <div key={`${filter}|${search}|${cls}`}>
          <AnimatePresence initial={false}>
            {groups.map(([name, list]) => (
              <Unfold key={name} as="section" innerClassName="task-group">
                <h2 className={`task-group-title ${name === "Overdue" ? "is-late" : ""}`}>
                  {name} <span className="task-group-count">{list.length}</span>
                </h2>
                <ul className="card task-list">
                  <AnimatePresence initial={false}>
                    {list.map((t) => (
                      <TaskRow key={t.id} task={t} today0={today0} onToggle={toggleTaskDone} onEdit={onEditTask} />
                    ))}
                  </AnimatePresence>
                </ul>
              </Unfold>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, addMonths,
  isSameMonth, isToday, startOfDay, differenceInCalendarDays,
} from "date-fns";
import {
  LuChevronRight, LuChevronLeft, LuClipboardList, LuCalendarClock, LuTriangleAlert,
  LuNotebookPen, LuTarget, LuCalendarDays, LuSquareCheckBig, LuPlus,
} from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { useCalendarItems } from "../hooks/useCalendarItems.js";
import { isTaskDone } from "../utils/events.js";
import { formatMinutes, minutesOfDay } from "../utils/time.js";
import { Button } from "./ui.jsx";
import { tintStyle } from "../utils/colors.js";
import { SPRING } from "../utils/motion.js";

const rise = (i) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { ...SPRING, delay: 0.025 * i },
});

// Pressed state for cards Motion is already animating (CSS :active would be
// overridden by Motion's inline transform). Fires on pointer-down.
const PRESS = { scale: 0.98, transition: { type: "spring", bounce: 0, visualDuration: 0.12 } };

function greeting(now) {
  const h = now.getHours();
  if (h < 5) return "Good evening";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function ProgressCard({ icon, color, title, link, onLink, label, value, pct, i }) {
  return (
    <motion.section className="card stat" {...rise(i)}>
      <div className="stat-head">
        <span className="stat-icon" style={{ background: color }}>{icon}</span>
        <span className="stat-title">{title}</span>
        <button className="stat-link" onClick={onLink}>{link}</button>
      </div>
      <div className="stat-row">
        <span className="stat-label">{label}</span>
        <span className="stat-value">{value}</span>
      </div>
      <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={title}>
        <motion.span
          className="meter-fill"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
          transition={{ ...SPRING, visualDuration: 0.6, delay: 0.1 + i * 0.04 }}
        />
      </div>
    </motion.section>
  );
}

function Tile({ color, icon, count, label, onClick, i }) {
  return (
    <motion.button className="tile" style={tintStyle(color)} onClick={onClick} {...rise(i)} whileTap={PRESS}>
      <span className="tile-icon">{icon}</span>
      <span className="tile-text">
        <span className="tile-count">{count}</span>
        <span className="tile-label">{label}</span>
      </span>
      <LuChevronRight className="tile-arrow" />
    </motion.button>
  );
}

export function MiniMonth({ byDate, onPick, selected }) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const days = useMemo(() => {
    const out = [];
    let d = startOfWeek(month, { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    while (d <= end) { out.push(d); d = addDays(d, 1); }
    return out;
  }, [month]);

  return (
    <div className="card minical">
      <div className="minical-head">
        <span className="minical-title">{format(month, "MMMM yyyy")}</span>
        <span className="minical-nav">
          <button aria-label="Previous month" onClick={() => setMonth((m) => addMonths(m, -1))}><LuChevronLeft /></button>
          <button aria-label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}><LuChevronRight /></button>
        </span>
      </div>
      <div className="minical-grid" role="grid">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <span key={d} className="minical-dow">{d}</span>)}
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const items = byDate.get(key) || [];
          const colors = [...new Set(items.map((it) => it.color))].slice(0, 3);
          const inMonth = isSameMonth(day, month);
          const isSel = selected && format(selected, "yyyy-MM-dd") === key;
          return (
            <button
              key={key}
              className={`minical-day ${inMonth ? "" : "is-out"} ${isToday(day) ? "is-today" : ""} ${isSel ? "is-selected" : ""}`}
              onClick={() => onPick(day)}
              aria-label={`${format(day, "EEEE, MMMM d")}${items.length ? `, ${items.length} items` : ""}`}
            >
              <span>{format(day, "d")}</span>
              {inMonth && colors.length > 0 && (
                <span className="minical-dots">
                  {colors.map((c) => <i key={c} style={{ background: c }} />)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DeadlineCard({ item, onClick, i }) {
  const days = item.days;
  const urgency = Math.max(0.06, Math.min(1, 1 - days / 14));
  return (
    <motion.button className="card deadline" onClick={onClick} {...rise(i)} whileTap={PRESS}>
      <div className="deadline-head">
        <span className="ring" style={{ borderColor: item.color }} />
        <span className="deadline-title">{item.title}</span>
        <span className="pill" style={tintStyle(item.color)}>{item.tag}</span>
      </div>
      <div className="deadline-date">
        <span className="deadline-day">{format(item.date, "d")}</span>
        <span className="deadline-month">{format(item.date, "MMMM")}</span>
        {item.time && <span className="deadline-time">{item.time}</span>}
      </div>
      <div className="stat-row deadline-row">
        <span className="stat-label">{item.kind === "task" ? "Days left" : "Days until"}</span>
        <span className="stat-value">{days === 0 ? "Today" : `${days} Day${days === 1 ? "" : "s"}`}</span>
      </div>
      <div className="meter meter-thin">
        <motion.span
          className="meter-fill"
          style={{ background: item.color }}
          initial={{ width: 0 }}
          animate={{ width: `${urgency * 100}%` }}
          transition={{ ...SPRING, visualDuration: 0.6, delay: 0.15 + i * 0.04 }}
        />
      </div>
    </motion.button>
  );
}

export default function OverviewPage({ onNavigate, onOpenDay, onEditTask, onNew }) {
  const { profile, tasks, todos, notes, calendars } = useData();
  const { items, byDate } = useCalendarItems();
  const now = new Date();
  const today0 = startOfDay(now);
  const todayKey = format(now, "yyyy-MM-dd");
  const weekEnd = addDays(today0, 7);

  const doneTasks = tasks.filter(isTaskDone).length;
  const taskPct = tasks.length ? (doneTasks / tasks.length) * 100 : 0;
  const overdue = tasks.filter((t) => t.overdue);
  const dueThisWeek = tasks.filter((t) => !isTaskDone(t) && t.due && new Date(t.due) >= today0 && new Date(t.due) < weekEnd);
  const eventsThisWeek = items.filter((it) => it.source !== "task" && it.date >= todayKey && it.date < format(weekEnd, "yyyy-MM-dd"));
  const todayTodos = (todos || []).filter((t) => t.date === todayKey);
  const todayTodosDone = todayTodos.filter((t) => t.done).length;
  const noteCount = (notes || []).filter((n) => n.folder !== "recentlyDeleted").length;

  // Next timed event today (or the next one after today).
  const nowMin = minutesOfDay(now);
  const todayTimed = (byDate.get(todayKey) || []).filter((it) => !it.allDay && it.source !== "task").sort((a, b) => a.start - b.start);
  const current = todayTimed.find((it) => it.start <= nowMin && it.end > nowMin);
  const upcomingToday = todayTimed.find((it) => it.start > nowMin);
  const nextLater = !upcomingToday && items
    .filter((it) => !it.allDay && it.source !== "task" && it.date > todayKey)
    .sort((a, b) => (a.date === b.date ? a.start - b.start : a.date < b.date ? -1 : 1))[0];
  const pastToday = todayTimed.filter((it) => it.end <= nowMin).length;

  let nextLabel = "Nothing scheduled";
  let nextValue = "Free";
  let nextPct = todayTimed.length ? (pastToday / todayTimed.length) * 100 : 0;
  if (current) {
    nextLabel = current.title;
    nextValue = `Now · ends ${formatMinutes(current.end)}`;
  } else if (upcomingToday) {
    const mins = upcomingToday.start - nowMin;
    nextLabel = upcomingToday.title;
    nextValue = mins < 60 ? `in ${mins} min` : `at ${formatMinutes(upcomingToday.start)}`;
  } else if (nextLater) {
    const d = new Date(`${nextLater.date}T00:00:00`);
    nextLabel = nextLater.title;
    nextValue = differenceInCalendarDays(d, today0) === 1 ? `Tomorrow ${formatMinutes(nextLater.start)}` : format(d, "EEE MMM d");
    nextPct = 100;
  }

  const upcoming = (() => {
    const list = [];
    for (const t of tasks) {
      if (isTaskDone(t) || !t.due) continue;
      const d = new Date(t.due);
      if (d < today0) continue;
      const hhmm = t.due.slice(11, 16);
      list.push({
        key: `t-${t.id}`, kind: "task", title: t.title, date: d, color: t.classColor || "#9a9aa2",
        tag: t.class || "Task", task: t, time: hhmm && hhmm !== "23:59" ? format(d, "h:mm a") : "",
      });
    }
    for (const it of items) {
      if (it.source === "task" || it.date < todayKey) continue;
      const d = new Date(`${it.date}T00:00:00`);
      if (it.date === todayKey && !it.allDay && it.end <= nowMin) continue;
      list.push({
        key: it.key, kind: "event", title: it.title, date: d, color: it.color,
        tag: it.source === "ics" ? it.calendarName : "Event", time: it.allDay ? "" : formatMinutes(it.start),
        sortMin: it.start ?? 0,
      });
    }
    list.sort((a, b) => a.date - b.date || (a.sortMin ?? 0) - (b.sortMin ?? 0));
    const seen = new Set();
    const out = [];
    for (const it of list) {
      const k = it.title.toLowerCase();
      if (seen.has(k)) continue; // recurring events show once
      seen.add(k);
      out.push({ ...it, days: differenceInCalendarDays(it.date, today0) });
      if (out.length === 4) break;
    }
    return out;
  })();

  const first = (profile.name || "").split(" ")[0];
  const hasAnything = tasks.length || items.length || calendars.length;

  return (
    <div className="page overview">
      <motion.div className="greet" {...rise(0)}>
        <h1 className="greet-title">{greeting(now)}{first ? `, ${first}` : ""} <span className="wave" aria-hidden="true">👋</span></h1>
        <p className="greet-sub">Here&apos;s a look at your day, {format(now, "EEEE, MMMM d")}.</p>
      </motion.div>

      <div className="stat-grid">
        <ProgressCard
          i={1}
          icon={<LuTarget />}
          color="var(--yellow)"
          title="Task progress"
          link="Manage tasks"
          onLink={() => onNavigate("tasks")}
          label="Completed"
          value={tasks.length ? `${Math.round(taskPct)}%` : "No tasks"}
          pct={taskPct}
        />
        <ProgressCard
          i={2}
          icon={<LuCalendarClock />}
          color="var(--purple)"
          title="Up next"
          link="Open schedule"
          onLink={() => onNavigate("schedule")}
          label={nextLabel}
          value={nextValue}
          pct={nextPct}
        />
        <ProgressCard
          i={3}
          icon={<LuSquareCheckBig />}
          color="var(--teal)"
          title="Today's to-dos"
          link="Open to-dos"
          onLink={() => onNavigate("todos")}
          label="Done"
          value={`${todayTodosDone} / ${todayTodos.length}`}
          pct={todayTodos.length ? (todayTodosDone / todayTodos.length) * 100 : 0}
        />
      </div>

      <h2 className="section-heading">At a glance</h2>
      <div className="tile-grid">
        <Tile i={4} color="#8e6ff0" icon={<LuClipboardList />} count={dueThisWeek.length} label="Due this week" onClick={() => onNavigate("tasks", { filter: "week" })} />
        <Tile i={5} color="#f08b5b" icon={<LuCalendarDays />} count={eventsThisWeek.length} label="Events this week" onClick={() => onNavigate("schedule")} />
        <Tile i={6} color="#e5b53a" icon={<LuTriangleAlert />} count={overdue.length} label="Overdue" onClick={() => onNavigate("tasks", { filter: "overdue" })} />
        <Tile i={7} color="#4fcaa0" icon={<LuNotebookPen />} count={noteCount} label="Notes" onClick={() => onNavigate("notes")} />
      </div>

      <h2 className="section-heading">Schedule</h2>
      <div className="schedule-strip">
        <MiniMonth byDate={byDate} onPick={onOpenDay} />
        <div className="deadline-grid">
          {upcoming.map((it, i) => (
            <DeadlineCard
              key={it.key}
              item={it}
              i={8 + i}
              onClick={() => (it.task ? onEditTask(it.task) : onOpenDay(it.date))}
            />
          ))}
          {upcoming.length === 0 && (
            <div className="card deadline-empty">
              <div className="empty-title">{hasAnything ? "Nothing coming up" : "Your schedule is empty"}</div>
              <div className="empty-text">Add a task or event, or connect a calendar in Settings.</div>
              <div className="deadline-empty-actions">
                <Button variant="primary" size="sm" icon={<LuPlus />} onClick={onNew}>Add</Button>
                <Button variant="secondary" size="sm" onClick={() => onNavigate("settings")}>Connect calendar</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

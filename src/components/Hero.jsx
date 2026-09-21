import { motion } from "framer-motion";
import { useData } from "../store/dataStore.jsx";
import profile from "../data/profile.json";

export default function Hero() {
  const { tasks, todos } = useData();
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
  });
  const timeStr = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  const totalTasks = tasks.length;
  const doneTasks = tasks.filter((t) => {
    if (!t.status) return false;
    const s = t.status.toLowerCase();
    return !s.startsWith("not") && (s.includes("submitted") || s === "assessed" || s === "done" || s === "complete");
  }).length;
  const taskPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  const overdueCount = tasks.filter((t) => t.overdue).length;
  const todoTotal = (todos || []).length;
  const todoDone = (todos || []).filter((t) => t.done).length;
  const todoPct = todoTotal > 0 ? Math.round((todoDone / todoTotal) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="hero"
      id="overview"
    >
      <div className="hero-orbs">
        <div className="hero-orb hero-orb-1" />
        <div className="hero-orb hero-orb-2" />
        <div className="hero-orb hero-orb-3" />
      </div>
      <div className="hero-label">Daily Academic Planner</div>
      <div className="hero-name">
        {`Good day, ${profile.firstName}`.split(" ").map((word, i) => (
          <motion.span
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: "easeOut", delay: 0.2 + i * 0.1 }}
            style={{ display: "inline-block" }}
          >{word}{i < 2 ? "\u00A0" : ""}</motion.span>
        ))}
      </div>
      <div className="hero-date">{dateStr} &nbsp;·&nbsp; {timeStr}</div>
      <div className="hero-prog-row">
        <div className="hero-prog">
          <span className="hero-prog-lbl">Tasks {overdueCount > 0 && <span className="hero-overdue-badge">{overdueCount} overdue</span>}</span>
          <div className="pb-bg">
            <motion.div
              className="pb-fill"
              initial={{ width: 0 }}
              animate={{ width: `${taskPct}%` }}
              transition={{ duration: 0.3, ease: "easeOut", delay: 0.15 }}
            />
          </div>
          <span className="pb-cnt">{doneTasks}/{totalTasks}</span>
        </div>
        <div className="hero-prog">
          <span className="hero-prog-lbl">Todos</span>
          <div className="pb-bg">
            <motion.div
              className="pb-fill pb-fill-todo"
              initial={{ width: 0 }}
              animate={{ width: `${todoPct}%` }}
              transition={{ duration: 0.3, ease: "easeOut", delay: 0.25 }}
            />
          </div>
          <span className="pb-cnt">{todoDone}/{todoTotal}</span>
        </div>
      </div>
    </motion.div>
  );
}

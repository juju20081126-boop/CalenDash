import { motion } from "framer-motion";
import { IoPencil, IoAlbums, IoCheckmarkCircle, IoAlertCircle, IoCalendar, IoCheckbox } from "react-icons/io5";
import AnimatedCounter from "./AnimatedCounter.jsx";
import GlassSurface from "./GlassSurface.jsx";
import { useData } from "../store/dataStore.jsx";

const springIn = (i) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.18, ease: "easeOut", delay: 0.06 + i * 0.05 },
});

export default function StatsRow() {
  const { tasks, classes, events, todos } = useData();
  const openTasks = tasks.length;
  const enrolledClasses = classes.length;
  const overdueCount = tasks.filter((t) => t.overdue).length;
  const doneTasks = tasks.filter((t) => {
    if (!t.status) return false;
    const s = t.status.toLowerCase();
    return !s.startsWith("not") && (s.includes("submitted") || s === "assessed" || s === "done" || s === "complete");
  }).length;
  const pct = openTasks > 0 ? Math.round((doneTasks / openTasks) * 100) : 0;
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const eventCount = Object.entries(events)
    .filter(([k]) => k.startsWith(monthPrefix))
    .reduce((sum, [, v]) => sum + v.length, 0);
  const todoTotal = (todos || []).length;
  const todoDone = (todos || []).filter((t) => t.done).length;

  const CARD = [
    { icon: <IoPencil />, label: "Open Tasks",       value: openTasks,      suffix: "", color: "#007aff" },
    { icon: <IoAlertCircle />, label: "Overdue",      value: overdueCount,  suffix: "", color: "#ff3b30" },
    { icon: <IoCheckmarkCircle />, label: "Completed", value: doneTasks,    suffix: `/${openTasks}`, color: "#34c759" },
    { icon: <IoCheckbox />, label: "Todos Done",     value: todoDone,      suffix: `/${todoTotal}`, color: "#5856d6" },
    { icon: <IoCalendar />, label: "Events/Mo",      value: eventCount,    suffix: "", color: "#ff9500" },
    { icon: <IoAlbums />, label: "Classes",          value: enrolledClasses, suffix: "", color: "#af52de" },
  ];

  return (
    <div className="stats-row">
      {CARD.map((c, i) => (
        <motion.div key={c.label} {...springIn(i)} className="stat-card-glass">
          <GlassSurface blur={8} displacement={20} cornerRadius={14} padding="18px">
            <div className="stat-card-inner">
              <div className="stat-icon" style={{ background: `${c.color}20`, color: c.color }}>
                {c.icon}
              </div>
              <div className="stat-body">
                <div className="stat-val" style={{ color: c.color }}>
                  <AnimatedCounter to={c.value} suffix={c.suffix} />
                  {c.suffix}
                </div>
                <div className="stat-lbl">{c.label}</div>
              </div>
              <div className="stat-bar" style={{ background: `${c.color}15` }}>
                <motion.div
                  className="stat-bar-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, (c.value / 30) * 100)}%` }}
                  transition={{ duration: 0.3, ease: "easeOut", delay: 0.3 + i * 0.05 }}
                  style={{ background: c.color }}
                />
              </div>
            </div>
          </GlassSurface>
        </motion.div>
      ))}
    </div>
  );
}

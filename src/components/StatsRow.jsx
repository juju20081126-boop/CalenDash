import { motion } from "framer-motion";
import { IoPencil, IoAlbums, IoCheckmarkCircle, IoAlertCircle, IoCalendar, IoCheckbox } from "react-icons/io5";
import AnimatedCounter from "./AnimatedCounter.jsx";
import LiquidGlassLayer from "./LiquidGlassLayer.jsx";
import { useData } from "../store/dataStore.jsx";

const springIn = (i) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.18, ease: "easeOut", delay: 0.06 + i * 0.05 },
});

export default function StatsRow({ onNavigate }) {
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
    { icon: <IoPencil />, label: "Open Tasks",       value: openTasks,      suffix: "", color: "#007aff",  nav: "tasks",    filter: "all" },
    { icon: <IoAlertCircle />, label: "Overdue",      value: overdueCount,  suffix: "", color: "#ff3b30", nav: "tasks",    filter: "overdue" },
    { icon: <IoCheckmarkCircle />, label: "Completed", value: doneTasks,    suffix: `/${openTasks}`, color: "#34c759", nav: "tasks",    filter: "completed" },
    { icon: <IoCheckbox />, label: "Todos Done",     value: todoDone,      suffix: `/${todoTotal}`, color: "#5856d6", nav: "todos",    filter: "done" },
    { icon: <IoCalendar />, label: "Events/Mo",      value: eventCount,    suffix: "", color: "#ff9500", nav: "calendar" },
    { icon: <IoAlbums />, label: "Classes",          value: enrolledClasses, suffix: "", color: "#af52de", nav: "classes" },
  ];

  return (
    <div className="stats-row">
      {CARD.map((c, i) => (
        <motion.button
          key={c.label}
          {...springIn(i)}
          className="stat-card-glass"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          onClick={() => onNavigate?.(c.nav, c.filter)}
          style={{ border: "none", cursor: "pointer", padding: 0, textAlign: "left", fontFamily: "inherit" }}
        >
          <LiquidGlassLayer
            displacementScale={35}
            blurAmount={0.10}
            saturation={130}
            aberrationIntensity={1.5}
            cornerRadius={14}
          >
            <div className="stat-card-glass-content">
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
          </LiquidGlassLayer>
        </motion.button>
      ))}
    </div>
  );
}

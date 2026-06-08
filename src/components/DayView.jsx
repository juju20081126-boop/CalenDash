import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { IoClose, IoSunny, IoTime } from "react-icons/io5";

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6);

const overlay = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

const panel = {
  hidden: { scale: 0.92, opacity: 0, y: 20 },
  visible: { scale: 1, opacity: 1, y: 0 },
};

export default function DayView({ date, events, tasks, onClose }) {
  const dateStr = format(date, "yyyy-MM-dd");
  const dayEvents = events.filter((e) => format(e.date, "yyyy-MM-dd") === dateStr);
  const dayTasks = (tasks || []).filter((t) => {
    const d = new Date(t.due);
    return format(d, "yyyy-MM-dd") === dateStr;
  });

  const getEventHour = (time) => {
    if (!time) return -1;
    const match = time.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (!match) return -1;
    let h = parseInt(match[1]);
    const m = match[3].toUpperCase();
    if (m === "PM" && h !== 12) h += 12;
    if (m === "AM" && h === 12) h = 0;
    return h + (parseInt(match[2]) / 60);
  };

  const positioned = dayEvents.filter((e) => getEventHour(e.time) >= 0);
  const headerEvents = dayEvents.filter((e) => getEventHour(e.time) < 0);

  return (
    <motion.div className="dayview-overlay" variants={overlay} initial="hidden" animate="visible" exit="hidden" onClick={onClose}>
      <motion.div className="dayview-panel" variants={panel} onClick={(e) => e.stopPropagation()}>
        <div className="dayview-header">
          <div>
            <h2 className="dayview-title">{format(date, "EEEE, MMMM d")}</h2>
            <span className="dayview-sub">{dayEvents.length + dayTasks.length} items</span>
          </div>
          <motion.button whileTap={{ scale: 0.88 }} className="dayview-close" onClick={onClose}>
            <IoClose />
          </motion.button>
        </div>

        {headerEvents.length > 0 && (
          <div className="dayview-header-section">
            <div className="dayview-section-title"><IoSunny /> All Day</div>
            <div className="dayview-header-events">
              {headerEvents.map((ev, i) => (
                <span key={i} className="dayview-header-ev" style={{ background: ev.color + "18", color: ev.color }}>
                  {ev.title}
                </span>
              ))}
            </div>
          </div>
        )}

        {dayTasks.length > 0 && (
          <div className="dayview-header-section">
            <div className="dayview-section-title"><IoTime /> Tasks Due</div>
            <div className="dayview-task-list">
              {dayTasks.map((t) => (
                <div key={t.id} className="dayview-task-item" style={{ borderLeftColor: t.classColor }}>
                  <span className="dayview-task-title">{t.title}</span>
                  <span className="dayview-task-class" style={{ color: t.classColor }}>{t.class}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="dayview-timeline">
          {HOURS.map((h) => {
            const hourStr = h > 12 ? `${h - 12} PM` : h === 12 ? "12 PM" : `${h} AM`;
            const hourEvents = positioned.filter((e) => {
              const eh = getEventHour(e.time);
              return eh >= h && eh < h + 1;
            });
            return (
              <div key={h} className="dayview-hour">
                <span className="dayview-hour-lbl">{hourStr}</span>
                <div className="dayview-hour-line">
                  {hourEvents.map((ev, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="dayview-hour-ev"
                      style={{ background: ev.color + "18", borderLeftColor: ev.color }}
                    >
                      <span className="dayview-hour-ev-title">{ev.title}</span>
                      <span className="dayview-hour-ev-time">{ev.time}</span>
                    </motion.div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}

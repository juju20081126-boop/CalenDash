import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const slideTween = {
  duration: 0.15, ease: "easeOut",
};

const cellTap = { type: "spring", stiffness: 400, damping: 17 };

export default function CalendarGrid({ days, currentDate, direction, events, tasks, selectedDate, onSelect, viewMode }) {
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const key = viewMode === "week" ? format(days[0], "yyyy-MM-dd") : format(currentDate, "yyyy-MM");

  return (
    <div className={`cal-grid ${viewMode === "week" ? "cal-grid-week" : ""}`}>
      <div className="cal-grid-header">
        {DAY_LABELS.map((d) => (
          <span key={d} className="cal-grid-lbl">{d}</span>
        ))}
      </div>
      <div className="cal-grid-body-wrap">
        <AnimatePresence mode="wait">
          <motion.div
            key={key}
            initial={{ opacity: 0, x: direction > 0 ? 40 : -40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction > 0 ? -40 : 40 }}
            transition={slideTween}
            className="cal-grid-body"
          >
            {days.map((day) => {
              const dateStr = format(day, "yyyy-MM-dd");
              const isOther = viewMode === "month" && format(day, "M") !== format(currentDate, "M");
              const isToday = dateStr === todayStr;
              const isSel = selectedDate && dateStr === format(selectedDate, "yyyy-MM-dd");
              const dayEvents = events.filter((e) => format(e.date, "yyyy-MM-dd") === dateStr);
              const dayTasks = (tasks || []).filter((t) => {
                const d = new Date(t.due);
                return format(d, "yyyy-MM-dd") === dateStr;
              });
              const totalItems = dayEvents.length + dayTasks.length;
              return (
                <motion.button
                  key={dateStr}
                  whileTap={{ scale: 0.92 }}
                  transition={cellTap}
                  onClick={() => onSelect(day)}
                  className={`cal-cell ${isOther ? "cal-cell-other" : ""} ${isToday ? "cal-cell-today" : ""} ${isSel ? "cal-cell-sel" : ""}`}
                >
                  <span className={`cal-cell-num ${isToday ? "num-today" : ""}`}>
                    {format(day, "d")}
                  </span>
                  {!isOther && totalItems > 0 && (
                    <div className="cal-cell-dots">
                      {dayEvents.slice(0, viewMode === "week" ? 6 : 3).map((ev, i) => (
                        <motion.span
                          key={i}
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", stiffness: 400, damping: 25, delay: i * 0.03 }}
                          className="cal-cell-dot"
                          style={{ background: ev.color }}
                        />
                      ))}
                      {dayTasks.slice(0, viewMode === "week" ? 4 : 2).map((t) => (
                        <motion.span
                          key={t.id}
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", stiffness: 400, damping: 25 }}
                          className="cal-cell-dot task-dot"
                          style={{ background: t.classColor }}
                        />
                      ))}
                      {totalItems > (viewMode === "week" ? 10 : 5) && (
                        <span className="cal-cell-more">+{totalItems - (viewMode === "week" ? 10 : 5)}</span>
                      )}
                    </div>
                  )}
                  {viewMode === "week" && !isOther && totalItems > 0 && (
                    <div className="cal-cell-ev-labels">
                      {dayEvents.slice(0, 2).map((ev, i) => (
                        <span key={i} className="cal-cell-ev-label" style={{ color: ev.color }}>
                          {ev.title.slice(0, 20)}
                        </span>
                      ))}
                      {dayTasks.slice(0, 1).map((t) => (
                        <span key={t.id} className="cal-cell-ev-label task-label" style={{ color: t.classColor }}>
                          {t.title.slice(0, 20)}
                        </span>
                      ))}
                    </div>
                  )}
                </motion.button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

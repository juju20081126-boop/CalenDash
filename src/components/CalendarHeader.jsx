import { motion } from "framer-motion";
import { IoChevronBack, IoChevronForward, IoCalendar, IoCalendarOutline } from "react-icons/io5";

export default function CalendarHeader({ label, onPrev, onNext, onToday, viewMode, onToggleView }) {
  return (
    <div className="cal-header">
      <div className="cal-header-left">
        <motion.h1
          key={label}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12, ease: "easeOut" }}
          className="cal-title"
        >
          {label}
        </motion.h1>
        <motion.button
          whileTap={{ scale: 0.92 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="btn-today"
          onClick={onToday}
        >
          Today
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.92 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className={`btn-view ${viewMode === "week" ? "active" : ""}`}
          onClick={onToggleView}
          title={viewMode === "month" ? "Switch to week view" : "Switch to month view"}
        >
          {viewMode === "month" ? <IoCalendarOutline /> : <IoCalendar />}
          {viewMode === "month" ? "Week" : "Month"}
        </motion.button>
      </div>
      <div className="cal-nav">
        <motion.button
          whileTap={{ scale: 0.85 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="btn-icon"
          onClick={onPrev}
        >
          <IoChevronBack />
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.85 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="btn-icon"
          onClick={onNext}
        >
          <IoChevronForward />
        </motion.button>
      </div>
    </div>
  );
}

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { IoChevronBack } from "react-icons/io5";
import CalendarHeader from "./CalendarHeader.jsx";
import CalendarGrid from "./CalendarGrid.jsx";
import TodoPanel from "./TodoPanel.jsx";
import TaskList from "./TaskList.jsx";
import GmailSection from "./GmailSection.jsx";
import ClassesSection from "./ClassesSection.jsx";
import TodosSection from "./TodosSection.jsx";
import NotesSection from "./NotesSection.jsx";
import NotesPage from "./NotesPage.jsx";
import DayView from "./DayView.jsx";
import QuickAdd from "./QuickAdd.jsx";
import { useCalendar } from "../hooks/useCalendar.js";
import { useData } from "../store/dataStore.jsx";

const SECTION_LABELS = {
  calendar: "Calendar",
  tasks: "Tasks",
  gmail: "Gmail",
  classes: "Classes",
  todos: "Todos",
  notes: "Notes",
};

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.04 },
  },
};

const childItem = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.15, ease: "easeOut" } },
};

export default function DetailPage({ view, viewFilter, onBack }) {
  const { events, tasks } = useData();
  const calendar = useCalendar();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [dayViewDate, setDayViewDate] = useState(null);
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  const eventList = useMemo(
    () =>
      Object.entries(events || {}).flatMap(([dateStr, items]) =>
        (items || []).map((item) => ({ ...item, date: new Date(dateStr) }))
      ),
    [events]
  );

  const handleDaySelect = (day) => {
    setSelectedDate(day);
    setDayViewDate(day);
  };

  return (
    <motion.div
      key={view}
      initial={{ opacity: 0, x: 60 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -60 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="detail-page"
    >
      <div className="detail-header">
        <motion.button
          whileTap={{ scale: 0.92 }}
          transition={{ type: "spring", stiffness: 400, damping: 17 }}
          className="detail-back"
          onClick={onBack}
        >
          <IoChevronBack />
          Home
        </motion.button>
        <motion.h1
          className="detail-title"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 24 }}
        >
          {SECTION_LABELS[view]}
        </motion.h1>
      </div>

      <motion.div
        className="detail-body"
        variants={container}
        initial="hidden"
        animate="show"
      >
        {view === "calendar" && (
          <>
            <motion.div key="cal" variants={childItem} className="calendar-section">
              <div className="calendar-col">
                <CalendarHeader
                  label={calendar.label}
                  onPrev={calendar.prev}
                  onNext={calendar.next}
                  onToday={calendar.goToday}
                  viewMode={calendar.viewMode}
                  onToggleView={calendar.toggleView}
                />
                <CalendarGrid
                  days={calendar.days}
                  currentDate={calendar.currentDate}
                  direction={calendar.direction}
                  events={eventList}
                  tasks={tasks}
                  selectedDate={selectedDate}
                  onSelect={handleDaySelect}
                  viewMode={calendar.viewMode}
                />
              </div>
              <TodoPanel selectedDate={selectedDate} events={eventList} />
            </motion.div>
            <motion.div key="notes" variants={childItem}>
              <NotesSection />
            </motion.div>
          </>
        )}
        {view === "tasks" && (
          <motion.div key="tasks" variants={childItem}>
            <TaskList defaultFilter={viewFilter} />
          </motion.div>
        )}
        {view === "gmail" && (
          <motion.div key="gmail" variants={childItem}>
            <GmailSection />
          </motion.div>
        )}
        {view === "classes" && (
          <motion.div key="classes" variants={childItem}>
            <ClassesSection />
          </motion.div>
        )}
        {view === "todos" && (
          <motion.div key="todos" variants={childItem}>
            <TodosSection defaultFilter={viewFilter} />
          </motion.div>
        )}
        {view === "notes" && (
          <motion.div key="notes" variants={childItem}>
            <NotesPage />
          </motion.div>
        )}
      </motion.div>

      <AnimatePresence>
        {dayViewDate && (
          <DayView
            date={dayViewDate}
            events={eventList}
            tasks={tasks}
            onClose={() => setDayViewDate(null)}
          />
        )}
        {showQuickAdd && <QuickAdd onClose={() => setShowQuickAdd(false)} />}
      </AnimatePresence>
    </motion.div>
  );
}

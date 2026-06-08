import { useState } from "react";
import { motion } from "framer-motion";
import { IoClose, IoAdd, IoCalendar, IoList, IoCheckbox } from "react-icons/io5";
import { useData } from "../store/dataStore.jsx";

const TABS = [
  { key: "task", label: "Task", icon: <IoList /> },
  { key: "event", label: "Event", icon: <IoCalendar /> },
  { key: "todo", label: "Todo", icon: <IoCheckbox /> },
];

const CLASSES = [
  "Physics HL", "Chemistry HL", "Math AA HL",
  "Chinese A Lit HL", "Economics HL", "English A LangLit SL",
];

export default function QuickAdd({ onClose }) {
  const { addTask, addEvent, addTodo } = useData();
  const [tab, setTab] = useState("task");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(new Date().toISOString().split("T")[0]);
  const [dueTime, setDueTime] = useState("");
  const [className, setClassName] = useState(CLASSES[0]);
  const [color, setColor] = useState("#007aff");
  const [eventTime, setEventTime] = useState("");

  const handleSubmit = () => {
    if (!title.trim()) return;
    switch (tab) {
      case "task":
        addTask({
          title: title.trim(),
          due: dueTime ? `${dueDate}T${dueTime}:00` : `${dueDate}T23:59:00`,
          class: className,
          classColor: color,
          status: "Pending",
          subtype: "Assignment",
        });
        break;
      case "event":
        addEvent(dueDate, { title: title.trim(), time: eventTime || "All day", color });
        break;
      case "todo":
        addTodo(dueDate, title.trim());
        break;
    }
    setTitle("");
    onClose();
  };

  return (
    <motion.div
      className="quickadd-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="quickadd-panel"
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="quickadd-header">
          <h2 className="quickadd-title"><IoAdd /> Quick Add</h2>
          <motion.button whileTap={{ scale: 0.88 }} className="quickadd-close" onClick={onClose}>
            <IoClose />
          </motion.button>
        </div>

        <div className="quickadd-tabs">
          {TABS.map((t) => (
            <motion.button
              key={t.key}
              whileTap={{ scale: 0.94 }}
              className={`quickadd-tab ${tab === t.key ? "active" : ""}`}
              onClick={() => setTab(t.key)}
            >
              {t.icon} {t.label}
            </motion.button>
          ))}
        </div>

        <div className="quickadd-form">
          <input
            className="quickadd-input"
            placeholder={
              tab === "task" ? "Task title..." :
              tab === "event" ? "Event title..." : "Todo text..."
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            onKeyDown={(e) => { if (e.key === "Enter") handleSubmit(); }}
          />

          {tab === "task" && (
            <>
              <label className="quickadd-lbl">Class</label>
              <select className="quickadd-select" value={className} onChange={(e) => setClassName(e.target.value)}>
                {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <div className="quickadd-row">
                <div>
                  <label className="quickadd-lbl">Due Date</label>
                  <input className="quickadd-input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
                <div>
                  <label className="quickadd-lbl">Time</label>
                  <input className="quickadd-input" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
                </div>
              </div>
            </>
          )}

          {tab === "event" && (
            <>
              <div className="quickadd-row">
                <div>
                  <label className="quickadd-lbl">Date</label>
                  <input className="quickadd-input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
                <div>
                  <label className="quickadd-lbl">Time</label>
                  <input className="quickadd-input" type="text" placeholder="e.g. 2:30 PM" value={eventTime} onChange={(e) => setEventTime(e.target.value)} />
                </div>
              </div>
              <label className="quickadd-lbl">Color</label>
              <div className="quickadd-colors">
                {["#007aff", "#34c759", "#ff9500", "#ff3b30", "#5856d6", "#5ac8fa"].map((c) => (
                  <motion.button
                    key={c}
                    whileTap={{ scale: 0.88 }}
                    className={`quickadd-color ${color === c ? "active" : ""}`}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
            </>
          )}

          {tab === "todo" && (
            <label className="quickadd-lbl">Date</label>
          )}
          {tab === "todo" && (
            <input className="quickadd-input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          )}

          <motion.button
            whileTap={{ scale: 0.94 }}
            className="quickadd-submit"
            disabled={!title.trim()}
            onClick={handleSubmit}
          >
            <IoAdd /> Add {tab}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

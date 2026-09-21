import { motion } from "framer-motion";
import { IoHome, IoList, IoMail, IoCalendar, IoBook, IoCheckbox, IoDocumentText } from "react-icons/io5";
import profile from "../data/profile.json";

const LINKS = [
  { id: "overview", label: "Overview", icon: <IoHome />, key: "1" },
  { id: "tasks", label: "Tasks", icon: <IoList />, key: "2" },
  { id: "gmail", label: "Gmail", icon: <IoMail />, key: "3" },
  { id: "calendar", label: "Calendar", icon: <IoCalendar />, key: "4" },
  { id: "classes", label: "Classes", icon: <IoBook />, key: "5" },
  { id: "todos", label: "Todos", icon: <IoCheckbox />, key: "6" },
  { id: "notes", label: "Notes", icon: <IoDocumentText />, key: "7" },
];

const springTap = { type: "spring", stiffness: 400, damping: 17 };

export default function ShortcutBar({ active, onNavigate }) {
  return (
    <div className="shortcut-bar">
      {LINKS.map((link) => (
        <motion.button
          key={link.id}
          whileTap={{ scale: 0.94 }}
          transition={springTap}
          className={`sc-btn ${active === link.id ? "active" : ""}`}
          onClick={() => onNavigate(link.id)}
        >
          {link.icon}
          {link.label}
          <kbd className="sc-kbd">{link.key}</kbd>
        </motion.button>
      ))}
      <div className="sc-sep" />
      <a className="sc-btn gmail-btn" href={profile.links.mail} target="_blank" rel="noreferrer">
        <svg width="14" height="14" viewBox="0 0 24 24"><path d="M22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6z" fill="#fff"/><path d="M2 6l10 7 10-7" stroke="#EA4335" strokeWidth="2" fill="none"/></svg>
        Gmail Inbox
      </a>
      <a className="sc-btn" href={profile.links.tasks} target="_blank" rel="noreferrer">↗ {profile.sourceName} Tasks</a>
      <a className="sc-btn" href={profile.links.calendar} target="_blank" rel="noreferrer">↗ {profile.sourceName} Calendar</a>
    </div>
  );
}

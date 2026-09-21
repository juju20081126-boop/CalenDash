import { motion } from "framer-motion";
import { format } from "date-fns";
import LiquidGlassLayer from "./LiquidGlassLayer.jsx";
import {
  IoCalendar, IoPencil, IoMail, IoAlbums, IoChevronForward, IoCheckbox, IoDocumentText,
} from "react-icons/io5";
import Hero from "./Hero.jsx";
import StatsRow from "./StatsRow.jsx";
import { useData } from "../store/dataStore.jsx";

const springCard = (i) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.18, ease: "easeOut", delay: 0.1 + i * 0.05 },
});

function SectionCard({ icon, title, desc, badge, onClick, accent, children }) {
  return (
    <motion.button
      whileHover={{ scale: 1.01, boxShadow: `0 0 0 1px ${accent}30, 0 4px 20px ${accent}15` }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 400, damping: 17 }}
      className="home-card-glass"
      onClick={onClick}
      style={{ "--accent": accent }}
    >
      <LiquidGlassLayer
        displacementScale={45}
        blurAmount={0.12}
        saturation={130}
        aberrationIntensity={2}
        cornerRadius={14}
      >
        <div className="home-card-glass-content">
          <div className="home-card-head">
            <motion.span
              className="home-card-icon"
              style={{ background: `${accent}18`, color: accent }}
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            >
              {icon}
            </motion.span>
            <span className="home-card-title">{title}</span>
            {badge != null && <span className="home-card-badge">{badge}</span>}
            <IoChevronForward className="home-card-arrow" />
          </div>
          {children && <div className="home-card-body">{children}</div>}
          <div className="home-card-desc">{desc}</div>
        </div>
      </LiquidGlassLayer>
    </motion.button>
  );
}

export default function HomePage({ onNavigate }) {
  const { tasks, events, gmail, classes, todos, notes } = useData();
  const now = new Date();
  const monthLabel = format(now, "MMMM yyyy");
  const monthPrefix = format(now, "yyyy-MM");
  const eventCount = Object.entries(events)
    .filter(([k]) => k.startsWith(monthPrefix))
    .reduce((sum, [, v]) => sum + v.length, 0);
  const taskCount = tasks.length;
  const overdueCount = tasks.filter((t) => t.overdue).length;
  const gmailCount = gmail.length;
  const classCount = classes.length;
  const todoCount = (todos || []).length;
  const todoDone = (todos || []).filter((t) => t.done).length;
  const notesCount = (notes || []).filter((n) => n.folder === "notes").length;

  return (
    <div className="home-page">
      <Hero />
      <StatsRow onNavigate={onNavigate} />

      <div className="home-grid">
        <SectionCard
          icon={<IoCalendar />}
          title="Calendar"
          desc={`${eventCount} events this month`}
          badge={monthLabel}
          accent="#007aff"
          onClick={() => onNavigate("calendar")}
        >
          <div className="home-preview-cal">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <span key={d} className="preview-lbl">{d[0]}</span>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          icon={<IoPencil />}
          title="Tasks"
          desc={`${taskCount} total · ${overdueCount} overdue`}
          badge={`${taskCount}`}
          accent="#34c759"
          onClick={() => onNavigate("tasks")}
        >
          <div className="home-preview-tasks">
            {tasks.slice(0, 3).map((t) => (
              <div key={t.id} className="preview-task">
                <span className="preview-task-dot" style={{ background: t.classColor }} />
                <span className="preview-task-title">{t.title}</span>
                {t.overdue && <span className="preview-task-badge">!</span>}
              </div>
            ))}
            {taskCount > 3 && <div className="preview-more">+{taskCount - 3} more</div>}
          </div>
        </SectionCard>

        <SectionCard
          icon={<IoMail />}
          title="Gmail"
          desc={`${gmailCount} academic emails`}
          badge="Latest"
          accent="#ff9500"
          onClick={() => onNavigate("gmail")}
        >
          {gmail.length > 0 && (
            <div className="home-preview-gmail">
              <div className="preview-gmail-from">{gmail[0].from}</div>
              <div className="preview-gmail-sub">{gmail[0].subject}</div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          icon={<IoAlbums />}
          title="Classes"
          desc={`${classCount} enrolled`}
          badge={`${classCount}`}
          accent="#af52de"
          onClick={() => onNavigate("classes")}
        >
          <div className="home-preview-classes">
            {classes.slice(0, 6).map((c, i) => (
              <span key={i} className="preview-chip" style={{ "--dot": c.color }}>
                {c.name}
              </span>
            ))}
            {classCount > 6 && <span className="preview-more">+{classCount - 6}</span>}
          </div>
        </SectionCard>

        <SectionCard
          icon={<IoCheckbox />}
          title="Todos"
          desc={`${todoDone} done · ${todoCount - todoDone} pending`}
          badge={`${todoCount}`}
          accent="#5856d6"
          onClick={() => onNavigate("todos")}
        >
          <div className="home-preview-todos">
            {(todos || []).slice(0, 3).map((t) => (
              <div key={t.id} className={`preview-todo ${t.done ? "done" : ""}`}>
                <span className="preview-todo-dot" style={{ background: t.done ? "var(--success)" : "var(--separator)" }} />
                <span className="preview-todo-text">{t.text}</span>
              </div>
            ))}
            {todoCount > 3 && <div className="preview-more">+{todoCount - 3} more</div>}
          </div>
        </SectionCard>

        <SectionCard
          icon={<IoDocumentText />}
          title="Notes"
          desc={`${notesCount} notes`}
          badge={notesCount > 0 ? `${notesCount}` : "0"}
          accent="#ff2d55"
          onClick={() => onNavigate("notes")}
        >
          {notesCount > 0 && (
            <div className="home-preview-notes">
              {(notes || []).filter((n) => n.folder === "notes").slice(0, 3).map((n) => (
                <div key={n.id} className="preview-note">
                  <span className="preview-note-title">{n.title || "Untitled"}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LuPlus, LuTrash2, LuBookOpen, LuExternalLink } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { isTaskDone } from "../utils/events.js";
import { Button, ColorPicker, EmptyState, ConfirmButton } from "./ui.jsx";
import { Reveal } from "./Reveal.jsx";
import { PALETTE, tintStyle } from "../utils/colors.js";
import { SPRING } from "../utils/motion.js";

function ClassCard({ cls, index, openTasks, onOpenTasks, i }) {
  const { updateClass, deleteClass } = useData();
  const [editingColor, setEditingColor] = useState(false);
  const [name, setName] = useState(cls.name);

  const commitName = () => {
    const next = name.trim();
    if (next && next !== cls.name) updateClass(index, { name: next });
    else setName(cls.name);
  };

  return (
    <motion.div
      className="card class-card"
      style={tintStyle(cls.color)}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRING, delay: i * 0.025 }}
    >
      <div className="class-card-top">
        <button
          className="class-swatch"
          style={{ background: cls.color }}
          aria-label="Change color"
          onClick={() => setEditingColor((v) => !v)}
        />
        <input
          className="class-name"
          value={name}
          aria-label="Class name"
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        />
        {cls.url && (
          <a className="icon-btn icon-btn-sm icon-btn-plain" href={cls.url} target="_blank" rel="noreferrer" aria-label="Open class page" title="Open class page">
            <LuExternalLink />
          </a>
        )}
        <ConfirmButton iconOnly plain label="Delete class" confirmLabel="Delete" cancelLabel="Keep" icon={<LuTrash2 />} onConfirm={() => deleteClass(index)} />
      </div>
      <Reveal show={editingColor} gap={12}>
        <ColorPicker value={cls.color} onChange={(c) => { updateClass(index, { color: c }); setEditingColor(false); }} />
      </Reveal>
      <button className="class-tasks" onClick={onOpenTasks}>
        <span className="class-tasks-count">{openTasks}</span> open task{openTasks === 1 ? "" : "s"}
      </button>
    </motion.div>
  );
}

export default function ClassesPage({ onNavigate }) {
  const { classes, tasks, addClass } = useData();
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[classes.length % PALETTE.length]);

  const add = (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n || classes.some((c) => c.name.toLowerCase() === n.toLowerCase())) return;
    addClass({ name: n, color });
    setName("");
    setColor(PALETTE[(classes.length + 1) % PALETTE.length]);
  };

  const duplicate = name.trim() && classes.some((c) => c.name.toLowerCase() === name.trim().toLowerCase());

  return (
    <div className="page classes">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Classes</h1>
          <p className="page-sub">Group tasks by class and give each one a color.</p>
        </div>
      </div>

      <form className="card class-add" onSubmit={add}>
        <input
          className="input"
          placeholder="Add a class, e.g. AP Biology"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="New class name"
        />
        <ColorPicker value={color} onChange={setColor} />
        <Button type="submit" variant="primary" size="sm" icon={<LuPlus />} disabled={!name.trim() || duplicate}>Add</Button>
        <AnimatePresence initial={false}>
          {duplicate && (
            <motion.span
              key="dup"
              className="form-error"
              initial={{ opacity: 0, filter: "blur(4px)" }}
              animate={{ opacity: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
              exit={{ opacity: 0, filter: "blur(4px)" }}
              transition={SPRING}
            >
              You already have that class.
            </motion.span>
          )}
        </AnimatePresence>
      </form>

      {classes.length === 0 ? (
        <div className="card">
          <EmptyState icon={<LuBookOpen />} title="No classes yet">
            Add the classes you&apos;re taking. Tasks can then be grouped and colored by class.
          </EmptyState>
        </div>
      ) : (
        <div className="class-grid">
          {classes.map((c, i) => (
            <ClassCard
              key={`${c.name}-${i}`}
              cls={c}
              index={i}
              i={i}
              openTasks={tasks.filter((t) => t.class === c.name && !isTaskDone(t)).length}
              onOpenTasks={() => onNavigate("tasks")}
            />
          ))}
        </div>
      )}
    </div>
  );
}

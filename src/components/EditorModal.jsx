import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { LuTrash2 } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { Modal, Button, Field, ColorPicker, Switch, Segmented } from "./ui.jsx";
import { Reveal } from "./Reveal.jsx";
import { SPRING } from "../utils/motion.js";
import { PALETTE } from "../utils/colors.js";
import DurationInput from "./DurationInput.jsx";
import { formatMinutes, toTimeInput, fromTimeInput } from "../utils/time.js";
import { DEFAULT_DURATION } from "../utils/events.js";

const KINDS = [
  { key: "event", label: "Event" },
  { key: "task", label: "Task" },
  { key: "todo", label: "To-do" },
];

// A field trading places with another: the new one sharpens in from slightly
// below while the old one lifts and blurs away.
const BLUR_SWAP_SOFT = {
  initial: { opacity: 0, y: 8, filter: "blur(6px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } },
  exit: { opacity: 0, y: -4, filter: "blur(6px)" },
};

function nextHour() {
  const now = new Date();
  return Math.min(23 * 60, (now.getHours() + 1) * 60);
}

/**
 * request: {
 *   kind: "event" | "task" | "todo",
 *   date?: Date, start?: minutes,
 *   item?: local event item (editing), task?: task (editing)
 * }
 */
export default function EditorModal({ request, onClose }) {
  return (
    <Modal open={!!request} onClose={onClose} title={titleFor(request)} width={480}>
      {request && <EditorForm key={keyFor(request)} request={request} onClose={onClose} />}
    </Modal>
  );
}

function titleFor(request) {
  if (!request) return "";
  if (request.item) return "Edit event";
  if (request.task) return "Edit task";
  return "Add to your planner";
}

function keyFor(request) {
  return request.item?.key || (request.task ? `task-${request.task.id}` : `new-${request.kind}`);
}

function EditorForm({ request, onClose }) {
  const { addEvent, updateEvent, deleteEvent, addTask, updateTask, deleteTask, addTodo, classes, google } = useData();
  const editingEvent = request.item;
  const editingTask = request.task;
  const isEditing = !!(editingEvent || editingTask);

  const [kind, setKind] = useState(request.kind || "event");
  const [title, setTitle] = useState(editingEvent?.title || editingTask?.title || "");
  const [date, setDate] = useState(() => {
    if (editingEvent) return editingEvent.dateKey || editingEvent.date;
    if (editingTask?.due) return editingTask.due.slice(0, 10);
    return format(request.date || new Date(), "yyyy-MM-dd");
  });

  // Event fields
  const [allDay, setAllDay] = useState(editingEvent ? editingEvent.allDay : false);
  const [start, setStart] = useState(editingEvent?.start ?? request.start ?? nextHour());
  const [duration, setDuration] = useState(editingEvent?.duration || DEFAULT_DURATION);
  const [color, setColor] = useState(editingEvent?.color || PALETTE[0]);
  const [location, setLocation] = useState(editingEvent?.location || "");
  const [notes, setNotes] = useState(editingEvent?.notes || "");

  // Task fields
  const [className, setClassName] = useState(editingTask?.class || classes[0]?.name || "");
  const [dueTime, setDueTime] = useState(() => {
    if (!editingTask?.due) return "";
    const t = editingTask.due.slice(11, 16);
    return t === "23:59" ? "" : t;
  });

  const canSave = title.trim().length > 0 && !!date;

  const save = () => {
    if (!canSave) return;
    const name = title.trim();
    if (kind === "event") {
      const payload = {
        title: name,
        time: allDay ? "All day" : formatMinutes(start),
        duration: allDay ? undefined : duration,
        color,
        location: location.trim(),
        notes: notes.trim(),
      };
      if (editingEvent) updateEvent(editingEvent.dateKey, editingEvent.index, date, { ...payload, uid: editingEvent.uid });
      else addEvent(date, payload);
    } else if (kind === "task") {
      const cls = classes.find((c) => c.name === className);
      const payload = {
        title: name,
        due: `${date}T${dueTime || "23:59"}:00`,
        class: cls?.name || "",
        classColor: cls?.color || "#9a9aa2",
      };
      if (editingTask) updateTask(editingTask.id, payload);
      else addTask({ ...payload, type: "", subtype: "Task", status: "" });
    } else {
      addTodo(date, name);
    }
    onClose();
  };

  const remove = () => {
    if (editingEvent) deleteEvent(editingEvent.dateKey, editingEvent.index, editingEvent.uid);
    if (editingTask) deleteTask(editingTask.id);
    onClose();
  };

  return (
    <form
      className="editor"
      onSubmit={(e) => { e.preventDefault(); save(); }}
    >
      {!isEditing && (
        <Segmented label="What to add" options={KINDS.map((k) => [k.key, k.label])} value={kind} onChange={setKind} />
      )}

      <Field label={kind === "todo" ? "To-do" : "Title"}>
        {(id) => (
          <input
            id={id}
            className="input input-lg"
            placeholder={kind === "event" ? "Study group, practice, dentist…" : kind === "task" ? "Essay draft, problem set…" : "Something to get done"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
        )}
      </Field>

      <div className="field-row">
        <Field label={kind === "task" ? "Due date" : "Date"}>
          {(id) => <input id={id} className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />}
        </Field>
        {/* The second slot swaps in place, so the date field never jumps. */}
        <div className="field-slot">
          <AnimatePresence mode="popLayout" initial={false}>
            {kind === "task" && (
              <motion.div key="due" className="field-slot-item" {...BLUR_SWAP_SOFT} transition={SPRING}>
                {/* Same height as the date field beside it, so swapping it in doesn't jolt the window. */}
                <Field label="Due time (optional)">
                  {(id) => <input id={id} className="input" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />}
                </Field>
              </motion.div>
            )}
            {kind === "event" && !allDay && (
              <motion.div key="starts" className="field-slot-item" {...BLUR_SWAP_SOFT} transition={SPRING}>
                <Field label="Starts">
                  {(id) => (
                    <input
                      id={id}
                      className="input"
                      type="time"
                      value={toTimeInput(start)}
                      onChange={(e) => { const v = fromTimeInput(e.target.value); if (v != null) setStart(v); }}
                    />
                  )}
                </Field>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <Reveal show={kind === "event"} gap={16} innerClassName="editor-group">
        <div className="field-row field-row-center">
          <div className="field">
            <span className="field-label">Duration</span>
            <div className={`editor-dur ${allDay ? "is-disabled" : ""}`}>
              <DurationInput value={duration} onChange={setDuration} />
            </div>
          </div>
          <label className="inline-switch">
            <span>All day</span>
            <Switch checked={allDay} onChange={setAllDay} label="All day" />
          </label>
        </div>
        <Reveal show={!allDay} gap={16} pull={8}>
          <div className="field-hint">Ends at {formatMinutes(Math.min(start + duration, 1439))}</div>
        </Reveal>
        <Field label="Color">
          <ColorPicker value={color} onChange={setColor} />
        </Field>
        <div className="field-row">
          <Field label="Location">
            {(id) => <input id={id} className="input" placeholder="Optional" value={location} onChange={(e) => setLocation(e.target.value)} />}
          </Field>
        </div>
        <Field label="Notes">
          {(id) => <textarea id={id} className="input textarea" rows={2} placeholder="Optional" value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
      </Reveal>

      <Reveal show={kind === "event" && google.connected && (!editingEvent || !!editingEvent.googleId)} gap={16} pull={6}>
        <div className="field-hint editor-google">
          <span className="editor-google-dot" aria-hidden="true" />
          {editingEvent ? "Changes sync to" : "Will be added to"} Google Calendar{google.email ? ` (${google.email})` : ""}
        </div>
      </Reveal>

      <Reveal show={kind === "task"} gap={16}>
        <Field label="Class" hint={classes.length === 0 ? "Add classes in the Classes page to group tasks." : undefined}>
          {(id) => (
            <select id={id} className="input" value={className} onChange={(e) => setClassName(e.target.value)}>
              <option value="">No class</option>
              {classes.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          )}
        </Field>
      </Reveal>

      <div className="editor-actions">
        {isEditing && (
          <Button type="button" variant="ghost-danger" icon={<LuTrash2 />} onClick={remove}>Delete</Button>
        )}
        <span className="spacer" />
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!canSave} morph>
          {isEditing ? "Save" : `Add ${KINDS.find((k) => k.key === kind).label.toLowerCase()}`}
        </Button>
      </div>
    </form>
  );
}

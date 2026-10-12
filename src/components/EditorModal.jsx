import { useState } from "react";
import { format } from "date-fns";
import { LuTrash2 } from "react-icons/lu";
import { useData } from "../store/dataStore.jsx";
import { Modal, Button, Field, ColorPicker, Switch } from "./ui.jsx";
import { PALETTE } from "../utils/colors.js";
import DurationInput from "./DurationInput.jsx";
import { formatMinutes, toTimeInput, fromTimeInput } from "../utils/time.js";
import { DEFAULT_DURATION } from "../utils/events.js";

const KINDS = [
  { key: "event", label: "Event" },
  { key: "task", label: "Task" },
  { key: "todo", label: "To-do" },
];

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
  const { addEvent, updateEvent, deleteEvent, addTask, updateTask, deleteTask, addTodo, classes } = useData();
  const editingEvent = request.item;
  const editingTask = request.task;
  const isEditing = !!(editingEvent || editingTask);

  const [kind, setKind] = useState(request.kind || "event");
  const [title, setTitle] = useState(editingEvent?.title || editingTask?.title || "");
  const [date, setDate] = useState(() => {
    if (editingEvent) return editingEvent.date;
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
      if (editingEvent) updateEvent(editingEvent.dateKey, editingEvent.index, date, payload);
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
    if (editingEvent) deleteEvent(editingEvent.dateKey, editingEvent.index);
    if (editingTask) deleteTask(editingTask.id);
    onClose();
  };

  return (
    <form
      className="editor"
      onSubmit={(e) => { e.preventDefault(); save(); }}
    >
      {!isEditing && (
        <div className="segmented" role="tablist" aria-label="What to add">
          {KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              role="tab"
              aria-selected={kind === k.key}
              className={`segmented-btn ${kind === k.key ? "is-active" : ""}`}
              onClick={() => setKind(k.key)}
            >
              {k.label}
            </button>
          ))}
        </div>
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
        {kind === "task" && (
          <Field label="Due time" hint="Optional">
            {(id) => <input id={id} className="input" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />}
          </Field>
        )}
        {kind === "event" && !allDay && (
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
        )}
      </div>

      {kind === "event" && (
        <>
          <div className="field-row field-row-center">
            <div className="field">
              <span className="field-label">Duration</span>
              <div className={allDay ? "is-disabled" : ""}>
                <DurationInput value={duration} onChange={setDuration} />
              </div>
            </div>
            <label className="inline-switch">
              <span>All day</span>
              <Switch checked={allDay} onChange={setAllDay} label="All day" />
            </label>
          </div>
          {!allDay && (
            <div className="field-hint editor-ends">Ends at {formatMinutes(Math.min(start + duration, 1439))}</div>
          )}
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
        </>
      )}

      {kind === "task" && (
        <Field label="Class" hint={classes.length === 0 ? "Add classes in the Classes page to group tasks." : undefined}>
          {(id) => (
            <select id={id} className="input" value={className} onChange={(e) => setClassName(e.target.value)}>
              <option value="">No class</option>
              {classes.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          )}
        </Field>
      )}

      <div className="editor-actions">
        {isEditing && (
          <Button type="button" variant="ghost-danger" icon={<LuTrash2 />} onClick={remove}>Delete</Button>
        )}
        <span className="spacer" />
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!canSave}>
          {isEditing ? "Save" : `Add ${KINDS.find((k) => k.key === kind).label.toLowerCase()}`}
        </Button>
      </div>
    </form>
  );
}

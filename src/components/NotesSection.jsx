import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { useData } from "../store/dataStore.jsx";
import { IoAdd, IoTrash, IoCreate } from "react-icons/io5";

export default function NotesSection() {
  const { notes, addNote, deleteNote, updateNote } = useData();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(null);
  const [editText, setEditText] = useState("");

  const handleAdd = () => {
    if (!text.trim()) return;
    addNote(new Date().toISOString().split("T")[0], text.trim());
    setText("");
  };

  const sorted = [...(notes || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return (
    <section className="notes-section">
      <h2 className="section-title">Notes</h2>

      <div className="notes-add-row">
        <input
          className="notes-input"
          placeholder="Write a note..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); }}
        />
        <motion.button
          whileTap={{ scale: 0.88 }}
          className="notes-add-btn"
          disabled={!text.trim()}
          onClick={handleAdd}
        >
          <IoAdd />
        </motion.button>
      </div>

      <div className="notes-list">
        <AnimatePresence mode="popLayout">
          {sorted.length === 0 ? (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="empty-state"
            >
              No notes yet
            </motion.p>
          ) : (
            sorted.map((note) => (
              <motion.div
                key={note.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -8 }}
                transition={{ duration: 0.12, ease: "easeIn" }}
                whileHover={{ y: -2 }}
                className="note-card"
              >
                <div className="note-head">
                  <span className="note-date">{format(new Date(note.createdAt), "MMM d, h:mm a")}</span>
                  <div className="note-actions">
                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      className="note-action-btn"
                      onClick={() => {
                        setEditing(note.id);
                        setEditText(note.text);
                      }}
                    >
                      <IoCreate />
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      className="note-action-btn delete"
                      onClick={() => deleteNote(note.id)}
                    >
                      <IoTrash />
                    </motion.button>
                  </div>
                </div>
                {editing === note.id ? (
                  <div className="note-edit-row">
                    <input
                      className="notes-input"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          updateNote(note.id, editText.trim());
                          setEditing(null);
                        }
                        if (e.key === "Escape") setEditing(null);
                      }}
                    />
                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      className="notes-save-btn"
                      onClick={() => {
                        updateNote(note.id, editText.trim());
                        setEditing(null);
                      }}
                    >
                      Save
                    </motion.button>
                  </div>
                ) : (
                  <p className="note-text">{note.text}</p>
                )}
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

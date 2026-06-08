import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { IoAdd } from "react-icons/io5";

const backdropSpring = { type: "spring", stiffness: 300, damping: 30 };
const sheetSpring = {
  type: "spring",
  stiffness: 350,
  damping: 32,
  mass: 1.1,
};

export default function AddTodoForm({ onAdd }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setText("");
    setOpen(false);
  };

  return (
    <>
      <motion.button
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: "spring", stiffness: 400, damping: 17 }}
        className="btn-add-task"
        onClick={() => setOpen(true)}
      >
        <IoAdd />
        <span>New Task</span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={backdropSpring}
              className="sheet-backdrop"
              onClick={() => setOpen(false)}
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={sheetSpring}
              className="sheet"
            >
              <div className="sheet-grabber" />
              <form onSubmit={handleSubmit} className="sheet-form">
                <h2 className="sheet-title">New Task</h2>
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="What do you need to do?"
                  className="sheet-input"
                  autoFocus
                />
                <div className="sheet-actions">
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 400, damping: 17 }}
                    type="button"
                    className="sheet-btn sheet-btn-cancel"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 400, damping: 17 }}
                    type="submit"
                    className="sheet-btn sheet-btn-done"
                    disabled={!text.trim()}
                  >
                    Add Task
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

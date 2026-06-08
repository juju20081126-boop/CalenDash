import { motion } from "framer-motion";
import { IoTrashOutline } from "react-icons/io5";

const springItem = {
  type: "spring",
  stiffness: 280,
  damping: 25,
};

const springToggle = {
  type: "spring",
  stiffness: 500,
  damping: 22,
};

export default function TodoItem({ todo, onToggle, onDelete }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 80, scale: 0.92 }}
      transition={springItem}
      className={`todo-item ${todo.done ? "todo-done" : ""}`}
    >
      <button className="ios-toggle-wrap" onClick={() => onToggle(todo.id)}>
        <motion.div
          className={`ios-toggle ${todo.done ? "ios-toggle-on" : "ios-toggle-off"}`}
          animate={todo.done ? { backgroundColor: "var(--success)" } : { backgroundColor: "#e9e9ea" }}
          transition={{ type: "spring", stiffness: 400, damping: 20 }}
        >
          <motion.div
            className="ios-toggle-thumb"
            animate={{ x: todo.done ? 20 : 0 }}
            transition={springToggle}
          />
        </motion.div>
      </button>
      <span className="todo-text">{todo.text}</span>
      <motion.button
        whileHover={{ scale: 1.12 }}
        whileTap={{ scale: 0.85 }}
        transition={{ type: "spring", stiffness: 400, damping: 17 }}
        className="btn-delete"
        onClick={() => onDelete(todo.id)}
      >
        <IoTrashOutline />
      </motion.button>
    </motion.div>
  );
}

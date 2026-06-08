import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { useData } from "../store/dataStore.jsx";
import TodoItem from "./TodoItem.jsx";
import AddTodoForm from "./AddTodoForm.jsx";

export default function TodoPanel({ selectedDate, events }) {
  const { todos, addTodo, toggleTodo, deleteTodo } = useData();

  const dateKey = format(selectedDate, "yyyy-MM-dd");
  const dayEvents = events.filter(
    (e) => format(e.date, "yyyy-MM-dd") === dateKey
  );
  const dayTodos = (todos || []).filter((t) => t.date === dateKey);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="todo-panel"
    >
      <motion.div
        key={dateKey}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
               transition={{ duration: 0.12, ease: "easeOut" }}
        className="todo-header"
      >
        <h2 className="todo-date">{format(selectedDate, "EEE, MMM d")}</h2>
        <span className="todo-count">{dayEvents.length + dayTodos.length} items</span>
      </motion.div>

      {dayEvents.length > 0 && (
        <div className="panel-events">
          {dayEvents.map((ev, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, ease: "easeOut", delay: i * 0.03 }}
              className="panel-event"
              style={{ background: ev.color + "0d" }}
            >
              <div className="panel-ev-row">
                <span className="panel-ev-dot" style={{ background: ev.color }} />
                <span className="panel-ev-title">{ev.title}</span>
              </div>
              <div className="panel-ev-time">{ev.time}</div>
            </motion.div>
          ))}
        </div>
      )}

      <AddTodoForm onAdd={(text) => addTodo(dateKey, text)} />

      <div className="todo-list">
        <AnimatePresence mode="popLayout">
          {dayTodos.length === 0 ? (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
               className="todo-empty"
            >
              {dayEvents.length === 0 ? "No tasks for this day" : "No personal todos"}
            </motion.p>
          ) : (
            dayTodos.map((todo, i) => (
              <motion.div
                key={todo.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.15, ease: "easeOut",
                  delay: i * 0.03,
                }}
              >
                <TodoItem
                  todo={todo}
                  onToggle={toggleTodo}
                  onDelete={deleteTodo}
                />
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

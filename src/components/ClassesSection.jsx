import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { IoSearch } from "react-icons/io5";
import { useData } from "../store/dataStore.jsx";

const springItem = (i) => ({
  initial: { opacity: 0, scale: 0.92 },
  animate: { opacity: 1, scale: 1 },
  transition: { duration: 0.15, ease: "easeOut", delay: i * 0.03 },
});

export default function ClassesSection() {
  const { classes } = useData();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    if (!search.trim()) return classes;
    const q = search.toLowerCase();
    return classes.filter((c) => (c.name || "").toLowerCase().includes(q));
  }, [search, classes]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="section" id="classes"
    >
      <h2 className="section-title">Classes</h2>
      <div className="search-wrap" style={{ marginBottom: 14 }}>
        <IoSearch className="search-icon" />
        <input className="search-input" placeholder="Search classes..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="class-grid">
        {filtered.map((c, i) => (
          <motion.a
            key={i}
            {...springItem(i)}
            href={c.url}
            target="_blank"
            rel="noreferrer"
            className="class-chip"
            style={{ "--dot": c.color }}
            whileHover={{ scale: 1.04, y: -2 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: "spring", stiffness: 300, damping: 18 }}
          >
            {c.name}
          </motion.a>
        ))}
        {filtered.length === 0 && (
          <p className="empty-state">{search.trim() ? "No classes match your search" : "No classes yet"}</p>
        )}
      </div>
    </motion.section>
  );
}

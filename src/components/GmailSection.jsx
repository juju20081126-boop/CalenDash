import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { IoSearch } from "react-icons/io5";
import { useData } from "../store/dataStore.jsx";

const springItem = (i) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.15, ease: "easeOut", delay: i * 0.04 },
});

function parseSender(raw) {
  const m = raw.match(/^"?([^"<]+)"?\s*</);
  return m ? m[1].trim() : raw.split("<")[0].trim() || raw;
}

const ACCENT = {
  overdue: "#ff3b30",
  soon: "#ff9500",
};

export default function GmailSection() {
  const { gmail } = useData();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    if (!search.trim()) return gmail;
    const q = search.toLowerCase();
    return gmail.filter((m) =>
      (m.from || "").toLowerCase().includes(q) ||
      (m.subject || "").toLowerCase().includes(q) ||
      (m.snippet || "").toLowerCase().includes(q)
    );
  }, [search, gmail]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="section" id="gmail"
    >
      <h2 className="section-title">From Gmail</h2>
      <div className="search-wrap" style={{ marginBottom: 14 }}>
        <IoSearch className="search-icon" />
        <input className="search-input" placeholder="Search emails..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="gmail-list">
        {filtered.map((m, i) => (
          <motion.div
            key={i}
            {...springItem(i)}
            className="gmail-card"
            whileHover={{ x: 3 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
          >
            <div className="gmail-accent" style={{ background: ACCENT[m.badgeType] || "var(--primary)" }} />
            <div className="gmail-body">
              <div className="gmail-from">{parseSender(m.from)}</div>
              <div className="gmail-sub">{m.subject}</div>
              <div className="gmail-snip">{m.snippet}</div>
              <div className={`gmail-badge ${m.badgeType}`}>{m.badge}</div>
            </div>
          </motion.div>
        ))}
        {filtered.length === 0 && (
          <p className="empty-state">{search.trim() ? "No emails match your search" : "No emails yet"}</p>
        )}
      </div>
    </motion.section>
  );
}

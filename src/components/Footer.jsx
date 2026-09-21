import { motion } from "framer-motion";
import profile from "../data/profile.json";

export default function Footer() {
  return (
    <motion.footer
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, ease: "easeOut", delay: 0.2 }}
      className="footer"
    >
      <p>CalenDash — Daily Academic Planner</p>
      <p className="footer-sub">
        Built with React + Framer Motion &nbsp;·&nbsp; Data from {profile.sourceName}
      </p>
    </motion.footer>
  );
}

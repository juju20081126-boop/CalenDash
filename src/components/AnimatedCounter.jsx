import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { useEffect } from "react";

export default function AnimatedCounter({ from = 0, to }) {
  const count = useMotionValue(from);
  const rounded = useTransform(count, (v) => Math.round(v));

  useEffect(() => {
    const controls = animate(count, to, {
      type: "spring",
      stiffness: 100,
      damping: 20,
      delay: 0.2,
    });
    return controls.stop;
  }, [count, to]);

  return <motion.span>{rounded}</motion.span>;
}

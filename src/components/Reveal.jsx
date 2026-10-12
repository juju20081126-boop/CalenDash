import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { SPRING, SPRING_SNAPPY, UNFOLD, UNFOLD_CONTENT, BLUR_SWAP } from "../utils/motion.js";

const FADE = { hidden: { opacity: 0 }, shown: { opacity: 1 }, gone: { opacity: 0 } };

/**
 * One block that unfolds when it mounts and folds away when it unmounts (inside
 * an AnimatePresence). Everything after it slides rather than jumps.
 *
 * `gap`: the flex/grid gap of the parent, if any. While closed, the block
 * cancels it with a negative margin so opening doesn't start with a jump.
 * `pull`: how far to tuck the open block up under the one before it.
 * `as`: the element to render ("div", "li", "section").
 */
export function Unfold({ as = "div", gap = 0, pull = 0, className = "", innerClassName = "", children, ...rest }) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  const margins = gap || pull;
  const closed = margins ? { marginTop: -gap } : {};
  const open = margins ? { marginTop: -pull } : {};
  const variants = reduce
    ? { hidden: { ...FADE.hidden, ...open }, shown: { ...FADE.shown, ...open }, gone: FADE.gone }
    : {
        hidden: { ...UNFOLD.hidden, ...closed },
        shown: { ...UNFOLD.shown, ...open },
        gone: { ...UNFOLD.gone, ...closed },
      };
  return (
    <Tag
      className={`unfold ${className}`}
      variants={variants}
      initial="hidden"
      animate="shown"
      exit="gone"
      transition={SPRING}
      {...rest}
    >
      <motion.div className={`unfold-inner ${innerClassName}`} variants={reduce ? undefined : UNFOLD_CONTENT} transition={SPRING}>
        {children}
      </motion.div>
    </Tag>
  );
}

/** Shows or hides a block with the unfold motion. */
export function Reveal({ show, children, ...rest }) {
  return (
    <AnimatePresence initial={false}>
      {show && <Unfold {...rest}>{children}</Unfold>}
    </AnimatePresence>
  );
}

/**
 * Swaps one thing for another in the same spot through a blur (the pencil
 * turning into a check). `id` decides when it counts as a different thing.
 */
export function BlurSwap({ id, className = "", layout, children }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={id} layout={layout} className={`blur-swap ${className}`} {...BLUR_SWAP} transition={SPRING_SNAPPY}>
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

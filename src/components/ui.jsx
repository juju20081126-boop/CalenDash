import { useEffect, useId, useRef, useState } from "react";
import { motion, AnimatePresence, useDragControls } from "framer-motion";
import { LuX, LuCheck } from "react-icons/lu";
import { PALETTE } from "../utils/colors.js";
import { SPRING, SPRING_SNAPPY, SPRING_SHEET, SPRING_MORPH, project } from "../utils/motion.js";
import { useMediaQuery } from "../hooks/useMediaQuery.js";
import { BlurSwap } from "./Reveal.jsx";

// Where the last press happened, so a window can grow out of the thing that
// opened it instead of appearing from nowhere.
let lastPress = null;
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", (e) => {
    lastPress = { x: e.clientX, y: e.clientY, t: performance.now() };
  }, true);
}

// While any window is open the app behind it recedes slightly.
let openModals = 0;
function setRecessed(delta) {
  openModals = Math.max(0, openModals + delta);
  document.documentElement.toggleAttribute("data-recessed", openModals > 0);
}

/**
 * `morph`: for a button whose label changes in place. The new label sharpens
 * out of a blur and the button springs to its new width.
 */
export function Button({ variant = "secondary", size = "md", icon, iconEnd, children, className = "", morph, ...rest }) {
  if (morph) {
    return (
      <motion.button
        layout
        transition={SPRING_MORPH}
        // Motion owns this button's transform, so the press is set here rather than in CSS.
        whileTap={rest.disabled ? undefined : { scale: 0.97, transition: { type: "spring", bounce: 0, visualDuration: 0.1 } }}
        className={`btn btn-${variant} btn-${size} is-morph ${className}`}
        {...rest}
      >
        {icon}
        {children && <BlurSwap id={String(children)} layout="position">{children}</BlurSwap>}
        {iconEnd}
      </motion.button>
    );
  }
  return (
    <button className={`btn btn-${variant} btn-${size} ${className}`} {...rest}>
      {icon}
      {children && <span>{children}</span>}
      {iconEnd}
    </button>
  );
}

export function IconButton({ label, children, className = "", badge, ...rest }) {
  return (
    <button className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      {children}
      {badge ? <span className="icon-btn-badge" /> : null}
    </button>
  );
}

/**
 * Two-step destructive button: the first click turns it into
 * [Confirm][Cancel] (sharpening out of a blur, like the duration pill
 * splitting), the second click confirms.
 */
export function ConfirmButton({ label, confirmLabel, cancelLabel = "Cancel", onConfirm, icon, variant = "ghost-danger", iconOnly, plain }) {
  const [armed, setArmed] = useState(false);
  return (
    <span className="confirm-wrap">
      <AnimatePresence mode="popLayout" initial={false}>
        {armed ? (
          <motion.span key="armed" className="confirm" {...BLUR_SWAP_WIDE} transition={SPRING_MORPH}>
            <Button variant="danger" size="sm" onClick={() => { setArmed(false); onConfirm(); }}>{confirmLabel}</Button>
            <Button variant="secondary" size="sm" onClick={() => setArmed(false)}>{cancelLabel}</Button>
          </motion.span>
        ) : (
          <motion.span key="idle" className="confirm" {...BLUR_SWAP_WIDE} transition={SPRING_MORPH}>
            {iconOnly
              ? <IconButton label={label} className={`icon-btn-sm ${plain ? "icon-btn-plain" : ""}`} onClick={() => setArmed(true)}>{icon}</IconButton>
              : <Button variant={variant} size="sm" icon={icon} onClick={() => setArmed(true)}>{label}</Button>}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

// Grows out of (and back into) the right edge, where the button sits.
const BLUR_SWAP_WIDE = {
  initial: { opacity: 0, scaleX: 0.6, filter: "blur(4px)" },
  animate: { opacity: 1, scaleX: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } },
  exit: { opacity: 0, scaleX: 0.6, filter: "blur(4px)" },
  style: { originX: 1 },
};

export function Chip({ active, color, children, ...rest }) {
  return (
    <button className={`chip ${active ? "is-active" : ""}`} aria-pressed={!!active} {...rest}>
      {active && !color && <LuCheck className="chip-check" />}
      {color && <span className="chip-dot" style={{ background: color }} />}
      {children}
    </button>
  );
}

export function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? "is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <motion.span className="switch-thumb" layout transition={SPRING_MORPH} />
    </button>
  );
}

/**
 * Segmented control. The selected pill slides between options (one shared
 * element), so the eye can follow the change.
 */
export function Segmented({ options, value, onChange, label, size }) {
  const group = useId();
  return (
    <div className={`segmented ${size === "sm" ? "segmented-sm" : ""}`} role="tablist" aria-label={label}>
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
          className={`segmented-btn ${value === key ? "is-active" : ""}`}
          onClick={() => onChange(key)}
        >
          {value === key && <motion.span layoutId={`seg-${group}`} className="segmented-pill" transition={SPRING_SNAPPY} />}
          <span className="segmented-text">{text}</span>
        </button>
      ))}
    </div>
  );
}

export function ColorPicker({ value, onChange, colors = PALETTE }) {
  return (
    <div className="color-picker" role="radiogroup" aria-label="Color">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          className={`color-swatch ${value === c ? "is-selected" : ""}`}
          style={{ background: c }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  );
}

export function Field({ label, hint, children }) {
  const id = useId();
  return (
    <div className="field">
      {label && <label className="field-label" htmlFor={id}>{label}</label>}
      {typeof children === "function" ? children(id) : children}
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, width = 460, footer }) {
  const asSheet = useMediaQuery("(max-width: 760px)");

  useEffect(() => {
    if (!open) return undefined;
    // Bubble phase, so inputs inside the modal (e.g. the duration editor) can
    // claim Escape for themselves first.
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    setRecessed(1);
    return () => {
      window.removeEventListener("keydown", onKey);
      setRecessed(-1);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={`modal-backdrop ${asSheet ? "is-sheet" : ""}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={SPRING}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          {asSheet ? (
            <SheetPanel title={title} onClose={onClose} footer={footer}>{children}</SheetPanel>
          ) : (
            <DialogPanel title={title} onClose={onClose} width={width} footer={footer}>{children}</DialogPanel>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ModalHead({ title, onClose, onPointerDown }) {
  return (
    <div className="modal-head" onPointerDown={onPointerDown}>
      <h2 className="modal-title">{title}</h2>
      <IconButton label="Close" className="icon-btn-plain" onClick={onClose}><LuX /></IconButton>
    </div>
  );
}

/** Desktop dialog: grows out of what was pressed, and returns there on close. */
function DialogPanel({ title, onClose, width, footer, children }) {
  const [from] = useState(() => {
    const recent = lastPress && performance.now() - lastPress.t < 1000;
    if (!recent) return { x: 0, y: 16 };
    const clamp = (v) => Math.max(-120, Math.min(120, v));
    return {
      x: clamp((lastPress.x - window.innerWidth / 2) * 0.3),
      y: clamp((lastPress.y - window.innerHeight / 2) * 0.3),
    };
  });
  const hidden = { opacity: 0, scale: 0.94, x: from.x, y: from.y, filter: "blur(6px)" };

  return (
    <motion.div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ maxWidth: width }}
      initial={hidden}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0, filter: "blur(0px)" }}
      exit={hidden}
      transition={SPRING}
    >
      <ModalHead title={title} onClose={onClose} />
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-foot">{footer}</div>}
    </motion.div>
  );
}

/**
 * Phone sheet: rises from the bottom edge and leaves the same way. Drag the
 * top bar down to dismiss. The release velocity is projected forward, so a
 * quick flick closes it even if it only moved a little.
 */
function SheetPanel({ title, onClose, footer, children }) {
  const controls = useDragControls();
  const ref = useRef(null);

  const onDragEnd = (_, info) => {
    const height = ref.current?.offsetHeight || 400;
    const landing = info.offset.y + project(info.velocity.y);
    if (landing > height * 0.4) onClose();
  };

  return (
    <motion.div
      ref={ref}
      className="modal modal-sheet"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={SPRING_SHEET}
      drag="y"
      dragListener={false}
      dragControls={controls}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.06, bottom: 1 }}
      dragTransition={{ bounceStiffness: 500, bounceDamping: 40 }}
      onDragEnd={onDragEnd}
    >
      <div className="sheet-grab" onPointerDown={(e) => controls.start(e)} aria-hidden="true"><span /></div>
      <ModalHead title={title} onClose={onClose} onPointerDown={(e) => { if (!e.target.closest("button")) controls.start(e); }} />
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-foot">{footer}</div>}
    </motion.div>
  );
}

export function EmptyState({ icon, title, children, action }) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <div className="empty-title">{title}</div>
      {children && <div className="empty-text">{children}</div>}
      {action}
    </div>
  );
}

export function Avatar({ name, size = 36 }) {
  const initials = (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">
      {initials}
    </span>
  );
}

export function Logo({ size = 40 }) {
  return (
    // Same calendar-page-and-dash as the app icon (public/favicon.svg); flips with the theme.
    <svg width={size} height={size} viewBox="-5 -5 110 110" aria-hidden="true" className="logo">
      <rect width="100" height="100" rx="28" fill="var(--ink)" />
      <rect x="21" y="25" width="58" height="54" rx="10" fill="var(--card)" />
      <path d="M31 25 H69 A10 10 0 0 1 79 35 V40 H21 V35 A10 10 0 0 1 31 25 Z" fill="var(--ink)" fillOpacity="0.2" />
      <rect x="33" y="18" width="7" height="15" rx="3.5" fill="var(--card)" stroke="var(--ink)" strokeWidth="2.5" />
      <rect x="60" y="18" width="7" height="15" rx="3.5" fill="var(--card)" stroke="var(--ink)" strokeWidth="2.5" />
      <rect x="33" y="54" width="34" height="10" rx="5" fill="var(--ink)" />
    </svg>
  );
}

export function ProgressBar({ value, label }) {
  const v = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return (
    <div className="update-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}>
      <span className="update-progress-fill" style={{ width: `${v}%` }} />
    </div>
  );
}

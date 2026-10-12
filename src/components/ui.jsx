import { useEffect, useId } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LuX, LuCheck } from "react-icons/lu";
import { PALETTE } from "../utils/colors.js";

export function Button({ variant = "secondary", size = "md", icon, iconEnd, children, className = "", ...rest }) {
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
      <motion.span className="switch-thumb" layout transition={{ type: "spring", stiffness: 600, damping: 34 }} />
    </button>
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
  useEffect(() => {
    if (!open) return undefined;
    // Bubble phase, so inputs inside the modal (e.g. the duration editor) can
    // claim Escape for themselves first.
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            style={{ maxWidth: width }}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
          >
            <div className="modal-head">
              <h2 className="modal-title">{title}</h2>
              <IconButton label="Close" className="icon-btn-plain" onClick={onClose}><LuX /></IconButton>
            </div>
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-foot">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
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
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="logo">
      <rect x="2" y="2" width="36" height="36" rx="12" fill="var(--ink)" />
      <rect x="12" y="15" width="3.2" height="10" rx="1.6" fill="var(--card)" />
      <rect x="18.4" y="12" width="3.2" height="16" rx="1.6" fill="var(--card)" />
      <rect x="24.8" y="15" width="3.2" height="10" rx="1.6" fill="var(--card)" />
    </svg>
  );
}

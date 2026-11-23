import { useEffect, useId, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LuChevronDown, LuCheck } from "react-icons/lu";
import { isSourceReady, sourceName, pickerLabel, modelChoices } from "../utils/aiSource.js";
import { SPRING_SNAPPY } from "../utils/motion.js";

async function getJson(path) {
  const res = await fetch(path, { headers: { "X-CalenDash": "1" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Error ${res.status}`);
  return body;
}

/** Where this source's model list is kept (and fetched from), or "" when it has none. */
function listKey(source) {
  if (!isSourceReady(source)) return "";
  if (source.kind === "agent") return `agent:${source.agent}`;
  if (source.kind === "ollama") return "ollama";
  return "";
}

function fetchModels(kind, agent) {
  if (kind === "agent") {
    return getJson(`/api/ai/models?agent=${encodeURIComponent(agent)}`).then((d) => d.models || []);
  }
  return getJson("/api/ai/detect").then((d) =>
    (d.ollama?.models || []).filter((m) => m.tools).map((m) => ({ id: m.name, label: m.name })));
}

/** The menu's rows (the model rows and "Switch AI…"), top to bottom. */
function menuItems(menu) {
  return Array.from(menu?.querySelectorAll("[role^='menuitem']") || []);
}

/** Is this row the model in use? An API key has just the one row. */
function isInUse(source, row) {
  if (source.kind === "agent") return row.id === source.agentModel;
  if (source.kind === "ollama") return row.id === source.ollamaModel;
  return true;
}

/**
 * The model button inside the message box, with its menu. Not set up yet,
 * the button opens the AI settings instead. Calls onPick(id) / onOpenSettings().
 */
export default function ModelPicker({ source, onPick, onOpenSettings }) {
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState({}); // model lists by key, filled in when a fetch ends
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();

  const ready = isSourceReady(source);
  const { kind, agent } = source;
  const key = listKey(source);
  const loaded = key in lists;
  const models = lists[key] || [];

  useEffect(() => {
    if (!key || loaded) return undefined;
    let live = true;
    fetchModels(kind, agent)
      .then((list) => live && setLists((l) => ({ ...l, [key]: list })))
      .catch(() => live && setLists((l) => ({ ...l, [key]: [] })));
    return () => { live = false; };
  }, [key, loaded, kind, agent]);

  const rows = modelChoices(source, models);

  // A new menu starts with the model in use under the cursor.
  useEffect(() => {
    if (!open) return;
    const list = menuItems(menuRef.current);
    (list.find((el) => el.getAttribute("aria-checked") === "true") || list[0])?.focus();
  }, [open]);

  // A press anywhere else closes it.
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const closeToButton = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const pick = (id) => {
    closeToButton();
    onPick(id);
  };

  const switchAi = () => {
    closeToButton();
    onOpenSettings();
  };

  const onButtonClick = () => {
    if (!ready) onOpenSettings();
    else setOpen((o) => !o);
  };

  const onKeyDown = (e) => {
    if (!ready) return;
    if (!open) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    // Keys stay in the menu, so letters don't trigger the app's shortcuts.
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      closeToButton();
    } else if (e.key === "Tab") {
      // Close, then let Tab carry on from the button.
      closeToButton();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const list = menuItems(menuRef.current);
      const at = list.indexOf(document.activeElement);
      const step = e.key === "ArrowDown" ? 1 : -1;
      list[(at + step + list.length) % list.length]?.focus();
    }
  };

  const label = pickerLabel(source, models);

  return (
    <div className="model-picker" ref={rootRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        ref={buttonRef}
        className="model-picker-btn"
        title={label}
        aria-haspopup={ready ? "menu" : undefined}
        aria-expanded={ready ? open : undefined}
        aria-controls={open ? menuId : undefined}
        onClick={onButtonClick}
      >
        <span className="model-picker-label">{label}</span>
        <LuChevronDown aria-hidden="true" />
      </button>
      <AnimatePresence>
        {ready && open && (
          <motion.div
            id={menuId}
            ref={menuRef}
            role="menu"
            aria-label={sourceName(source)}
            className="model-menu"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={SPRING_SNAPPY}
          >
            <div className="model-menu-title" aria-hidden="true">{sourceName(source)}</div>
            {rows.map((row) => {
              const picked = isInUse(source, row);
              return (
                <button
                  key={row.id || "default"}
                  type="button"
                  role="menuitemradio"
                  aria-checked={picked}
                  tabIndex={-1}
                  className="model-menu-item"
                  onClick={() => pick(row.id)}
                >
                  <span className="model-menu-label">{row.label}</span>
                  {picked && <LuCheck aria-hidden="true" />}
                </button>
              );
            })}
            <div className="model-menu-sep" role="separator" />
            <button type="button" role="menuitem" tabIndex={-1} className="model-menu-item" onClick={switchAi}>
              <span className="model-menu-label">Switch AI…</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

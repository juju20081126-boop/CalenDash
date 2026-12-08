import { useLayoutEffect } from "react";
import { motion } from "framer-motion";
import { LuArrowUp } from "react-icons/lu";
import { isSendKey } from "../utils/chatKeys.js";
import { SPRING_SNAPPY } from "../utils/motion.js";
import ModelPicker from "./ModelPicker.jsx";

// The text area grows with what's typed, up to this height, then scrolls.
const MAX_HEIGHT_PX = 200;

/** The message box: the text area, the model picker and the send button. */
export default function ChatComposer({ value, onChange, onSend, busy, placeholder, inputRef, source, onPickModel, onOpenSettings }) {
  const canSend = !busy && !!value.trim();

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [value, inputRef]);

  const onKeyDown = (e) => {
    if (!isSendKey({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing })) return;
    e.preventDefault();
    if (canSend) onSend();
  };

  // A click on the box's empty space is a click on the text.
  const focusText = (e) => {
    if (!e.target.closest("button, textarea, [role='menu']")) inputRef.current?.focus();
  };

  return (
    <div className="chat-composer" onClick={focusText}>
      <textarea
        ref={inputRef}
        className="chat-composer-input"
        rows={1}
        placeholder={placeholder}
        aria-label="Message Dash"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="chat-composer-row">
        <ModelPicker source={source} onPick={onPickModel} onOpenSettings={onOpenSettings} />
        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          transition={SPRING_SNAPPY}
          className="chat-send"
          aria-label="Send"
          onClick={() => onSend()}
          disabled={!canSend}
        >
          <LuArrowUp />
        </motion.button>
      </div>
    </div>
  );
}

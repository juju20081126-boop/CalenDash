import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import LiquidGlass from "liquid-glass-react";
import {
  IoChatbubbleEllipses, IoClose, IoSend, IoSparkles,
  IoSettings, IoKey, IoPerson, IoTrashOutline,
  IoCalendar, IoPencil, IoMail, IoAlbums, IoHelpCircle,
} from "react-icons/io5";
import { processQuery, askAI, getApiKey, setApiKey, clearApiKey, getProvider } from "../utils/chatEngine.js";
import { useData } from "../store/dataStore.jsx";

const QUICK_CHIPS = [
  "What's due today?",
  "What's overdue?",
  "What's due this week?",
  "Show my classes",
  "Give me a summary",
];

const TYPE_META = {
  tasks:   { icon: <IoPencil />,     label: "Tasks",   color: "#34c759" },
  events:  { icon: <IoCalendar />,   label: "Events",  color: "#007aff" },
  classes: { icon: <IoAlbums />,     label: "Classes", color: "#af52de" },
  gmail:   { icon: <IoMail />,       label: "Gmail",   color: "#ff9500" },
  summary: { icon: <IoSparkles />,   label: "Summary", color: "#5856d6" },
  help:    { icon: <IoHelpCircle />, label: "Help",    color: "#8e8e93" },
  unknown: { icon: <IoSparkles />,   label: null,      color: "#8e8e93" },
};

function formatTime(d) {
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

function renderBubbleText(text) {
  return text.split("\n").map((line, j) => {
    const trimmed = line.trim();
    if (/^\d+[.)]/.test(trimmed)) {
      return (
        <div key={j} className="chat-line chat-line-num">
          <span className="chat-line-marker">{trimmed.match(/^\d+[.)]/)[0]}</span>
          <span>{trimmed.replace(/^\d+[.)]\s*/, "")}</span>
        </div>
      );
    }
    if (/^[-–—•]/.test(trimmed) || /^\s{2,}/.test(line)) {
      return (
        <div key={j} className="chat-line chat-line-bullet">
          <span className="chat-line-dot">•</span>
          <span>{trimmed.replace(/^[-–—•]\s*/, "").trimStart()}</span>
        </div>
      );
    }
    if (/^(here'?s|you'?re|i can|there are|no |nothing|try asking)/i.test(trimmed) && j > 0) {
      return <div key={j} className="chat-line chat-line-section">{trimmed}</div>;
    }
    if (trimmed === "") return <div key={j} className="chat-line-spacer" />;
    return <div key={j} className="chat-line">{trimmed}</div>;
  });
}

export default function ChatBot() {
  const store = useData();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: "assistant", text: !!getApiKey() ? "Copilot ready. Ask me anything about your tasks, events, classes, or emails." : "Hi! Add an API key in settings to enable Copilot, or ask me anything in local mode.", type: "help", time: new Date() },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [keyInput, setKeyInput] = useState(getApiKey());
  const [aiMode, setAiMode] = useState(!!getApiKey());
  const [provider, setProvider] = useState(getProvider());
  const [keyError, setKeyError] = useState("");
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      const el = listRef.current;
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
    }
  }, [messages, typing]);

  const addMessage = (msg) => {
    setMessages((prev) => [...prev, { ...msg, time: new Date() }]);
  };

  const handleSend = async (text) => {
    const q = (text || input).trim();
    if (!q) return;
    setInput("");
    const nextMessages = [...messages, { role: "user", text: q, time: new Date() }];
    addMessage({ role: "user", text: q });
    setTyping(true);

    if (aiMode) {
      const result = await askAI(nextMessages, store);
      setTyping(false);
      if (result?.error) {
        addMessage({ role: "assistant", text: result.error, type: "unknown" });
      } else {
        addMessage({ role: "assistant", text: result.text, type: "ai" });
      }
    } else {
      setTimeout(() => {
        setTyping(false);
        const result = processQuery(q);
        addMessage({ role: "assistant", text: result.message, type: result.type });
      }, 300 + Math.random() * 250);
    }
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const saveApiKey = () => {
    const k = keyInput.trim();
    if (!k) { setKeyError("Enter a key"); return; }
    setApiKey(k);
    setAiMode(true);
    setProvider(getProvider());
    setShowKeyInput(false);
    setKeyError("");
    const prov = getProvider() === "github" ? "GitHub" : "OpenAI";
    addMessage({ role: "assistant", text: `${prov} connected! I will now use AI to answer your questions.`, type: "help" });
  };

  const removeKey = () => {
    clearApiKey();
    setAiMode(false);
    setProvider(null);
    setKeyInput("");
    setShowKeyInput(false);
    addMessage({ role: "assistant", text: "API key removed. Switched to local mode.", type: "help" });
  };

  const clearChat = () => {
    setMessages([
      { role: "assistant", text: "Chat cleared. Copilot is ready.", type: "help", time: new Date() },
    ]);
  };

  return (
    <>
      <motion.button
        className="chat-fab"
        onClick={() => setOpen((o) => !o)}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.92 }}
        transition={{ type: "spring", stiffness: 400, damping: 17 }}
        animate={{ rotate: open ? 90 : 0 }}
      >
        {open ? <IoClose /> : <IoChatbubbleEllipses />}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="chat-panel"
            initial={{ opacity: 0, y: 32, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.92 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
          >
          <LiquidGlass
            mode="standard"
            blurAmount={0.08}
            displacementScale={40}
            elasticity={0.12}
            saturation={150}
            aberrationIntensity={1.5}
            cornerRadius={18}
            style={{
              position: "absolute", inset: 0, width: "100%", height: "100%",
              top: "auto", left: "auto", pointerEvents: "none",
              borderRadius: "18px", overflow: "hidden",
            }}
          />
          <div className="chat-panel-content">
            <div className="chat-head">
              <div className="chat-head-avatar">
                <IoSparkles />
              </div>
              <div className="chat-head-info">
                <div className="chat-head-name">Copilot</div>
                <div className="chat-head-status">
                  {aiMode ? `Connected via ${provider === "github" ? "GitHub Models" : "OpenAI"}` : "AI off — enter a key in settings"}
                </div>
              </div>
              <div className="chat-head-right">
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  className="chat-head-btn"
                  onClick={clearChat}
                  title="Clear chat"
                >
                  <IoTrashOutline />
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  className="chat-head-btn"
                  onClick={() => setShowKeyInput((o) => !o)}
                  title="Settings"
                >
                  <IoSettings />
                </motion.button>
              </div>
            </div>

            <AnimatePresence>
              {showKeyInput && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="chat-key-section"
                >
                  <div className="chat-key-inner">
                    <div className="chat-key-lbl">
                      <IoKey /> API Key (OpenAI or GitHub PAT)
                    </div>
                    <input
                      className="chat-key-input"
                      type="password"
                      placeholder="sk-... or github_pat_..."
                      value={keyInput}
                      onChange={(e) => { setKeyInput(e.target.value); setKeyError(""); }}
                    />
                    {keyError && <div className="chat-key-error">{keyError}</div>}
                    <div className="chat-key-actions">
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        className="chat-key-save"
                        onClick={saveApiKey}
                      >
                        Save Key
                      </motion.button>
                      {getApiKey() && (
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          className="chat-key-remove"
                          onClick={removeKey}
                        >
                          Remove
                        </motion.button>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="chat-body" ref={listRef}>
              {messages.map((m, i) => {
                const meta = TYPE_META[m.type] || TYPE_META.unknown;
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.12, ease: "easeOut" }}
                    className={`chat-row ${m.role === "user" ? "chat-row-user" : "chat-row-bot"}`}
                  >
                    {m.role === "assistant" && (
                      <div className="chat-avatar-bot">
                        <IoSparkles />
                      </div>
                    )}
                    <div className={`chat-bubble-${m.role}`}>
                      {m.role === "assistant" && meta.label && (
                        <div className="chat-bubble-type" style={{ color: meta.color }}>
                          {meta.icon} {meta.label}
                        </div>
                      )}
                      <div className="chat-bubble-text">
                        {renderBubbleText(m.text)}
                      </div>
                      <div className="chat-bubble-time">
                        {formatTime(m.time)}
                      </div>
                    </div>
                    {m.role === "user" && (
                      <div className="chat-avatar-user">
                        <IoPerson />
                      </div>
                    )}
                  </motion.div>
                );
              })}
              {typing && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="chat-row chat-row-bot"
                >
                  <div className="chat-avatar-bot">
                    <IoSparkles />
                  </div>
                  <div className="chat-bubble-assistant chat-typing">
                    <span className="dot-1">.</span>
                    <span className="dot-2">.</span>
                    <span className="dot-3">.</span>
                  </div>
                </motion.div>
              )}
            </div>

            {messages.length === 1 && !typing && (
              <div className="chat-chips">
                {QUICK_CHIPS.map((chip) => (
                  <motion.button
                    key={chip}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.95 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="chat-chip"
                    onClick={() => handleSend(chip)}
                  >
                    {chip}
                  </motion.button>
                ))}
              </div>
            )}

            <div className="chat-foot">
              <input
                ref={inputRef}
                className="chat-input"
                placeholder="Ask about your tasks, events..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKey}
              />
              <motion.button
                whileTap={{ scale: 0.88 }}
                transition={{ type: "spring", stiffness: 400, damping: 17 }}
                className="chat-send"
                onClick={() => handleSend()}
                disabled={!input.trim()}
              >
                <IoSend />
              </motion.button>
            </div>
          </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

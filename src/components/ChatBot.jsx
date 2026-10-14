import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import LiquidGlassLayer from "./LiquidGlassLayer.jsx";
import {
  IoChatbubbleEllipses, IoClose, IoSend, IoSparkles,
  IoSettings, IoKey, IoPerson, IoTrashOutline,
  IoCalendar, IoPencil, IoMail, IoAlbums, IoHelpCircle,
  IoCheckmarkCircle, IoCloseCircle, IoAlertCircle, IoHardwareChip,
} from "react-icons/io5";
import {
  processQuery, askAI, getApiKey, setApiKey, clearApiKey, getProvider,
  getModel, getSavedModel, setModel, DEFAULT_MODELS,
} from "../utils/chatEngine.js";
import { executeTool } from "../utils/assistantTools.js";
import { useData } from "../store/useData.js";

const QUICK_CHIPS = [
  "What's due today?",
  "What's overdue?",
  "What's due this week?",
  "Show my classes",
  "Give me a summary",
];

// Local answers are instant; a short pause makes the reply feel less abrupt.
const LOCAL_REPLY_DELAY_MS = 400;

const TYPE_META = {
  tasks:   { icon: <IoPencil />,     label: "Tasks",   color: "#34c759" },
  events:  { icon: <IoCalendar />,   label: "Events",  color: "#007aff" },
  classes: { icon: <IoAlbums />,     label: "Classes", color: "#af52de" },
  gmail:   { icon: <IoMail />,       label: "Gmail",   color: "#ff9500" },
  summary: { icon: <IoSparkles />,   label: "Summary", color: "#5856d6" },
  proposal: { icon: <IoCheckmarkCircle />, label: "Confirm changes", color: "#007aff" },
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

/** Proposed changes from the assistant. Nothing happens until Confirm is clicked. */
function ProposalCard({ message, onConfirm, onCancel }) {
  const valid = message.proposals.filter((p) => p.ok);
  const pending = message.status === "pending";
  return (
    <div className="chat-proposal">
      <ul className="chat-proposal-list">
        {message.proposals.map((p) => (
          <li key={p.id} className={`chat-proposal-item ${p.ok ? "" : "is-invalid"} ${p.destructive ? "is-destructive" : ""}`}>
            {p.ok ? (p.destructive ? <IoAlertCircle /> : <IoCheckmarkCircle />) : <IoCloseCircle />}
            <span>{p.ok ? p.summary : p.error}</span>
          </li>
        ))}
      </ul>
      {pending ? (
        <div className="chat-proposal-actions">
          <button type="button" className="chat-proposal-confirm" onClick={onConfirm} disabled={valid.length === 0}>
            Confirm
          </button>
          <button type="button" className="chat-proposal-cancel" onClick={onCancel}>Cancel</button>
        </div>
      ) : (
        <div className="chat-proposal-status">{message.status === "confirmed" ? "Confirmed" : "Cancelled, nothing changed"}</div>
      )}
    </div>
  );
}

/** What the model sees about a proposal in later turns. */
function proposalHistory(text, proposals) {
  const lines = proposals.map((p) => `- ${p.ok ? p.summary : p.error}`).join("\n");
  return `${text ? `${text}\n` : ""}Proposed changes (waiting for the user to confirm):\n${lines}`;
}

export default function ChatBot() {
  const store = useData();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: "assistant", text: getApiKey() ? "Copilot ready. Ask me anything about your tasks, events, classes, or emails." : "Hi! Add an API key in settings to enable Copilot, or ask me anything in local mode.", type: "help", time: new Date(), id: 0 },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [keyInput, setKeyInput] = useState(getApiKey());
  const [modelInput, setModelInput] = useState(getSavedModel());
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

  const msgId = useRef(1);
  const addMessage = (msg) => {
    const id = ++msgId.current;
    setMessages((prev) => [...prev, { ...msg, id, time: new Date() }]);
  };
  const patchMessage = (id, patch) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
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
      } else if (result.proposals?.length) {
        const intro = result.text || "Here's what I'll change. Nothing happens until you confirm.";
        addMessage({
          role: "assistant", type: "proposal", status: "pending", text: intro,
          proposals: result.proposals, historyText: proposalHistory(result.text, result.proposals),
        });
      } else {
        addMessage({ role: "assistant", text: result.text || "Sorry, I didn't get that. Could you rephrase?", type: "ai" });
      }
    } else {
      setTimeout(() => {
        setTyping(false);
        const result = processQuery(q);
        addMessage({ role: "assistant", text: result.message, type: result.type });
      }, LOCAL_REPLY_DELAY_MS);
    }
  };

  const confirmProposal = (message) => {
    if (message.status !== "pending") return;
    // Re-checked against the data as it is now, in case it changed since the card appeared.
    const results = message.proposals.filter((p) => p.ok).map((p) => executeTool(p.name, p.args, store));
    patchMessage(message.id, { status: "confirmed" });
    const lines = results.map((r) => (r.ok ? r.message : r.error));
    addMessage({ role: "assistant", type: "ai", text: lines.join("\n"), historyText: `The user confirmed. Result:\n${lines.join("\n")}` });
  };

  const cancelProposal = (message) => {
    if (message.status !== "pending") return;
    patchMessage(message.id, { status: "cancelled" });
    addMessage({ role: "assistant", type: "ai", text: "Okay, I didn't change anything.", historyText: "The user cancelled. Nothing was changed." });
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
    setModel(modelInput);
    setAiMode(true);
    setProvider(getProvider());
    setShowKeyInput(false);
    setKeyError("");
    const prov = getProvider() === "github" ? "GitHub" : "OpenAI";
    addMessage({ role: "assistant", text: `${prov} connected (model ${getModel()}). I can answer questions and, once you confirm, add or change tasks, events and to-dos.`, type: "help" });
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
      { role: "assistant", text: "Chat cleared. Copilot is ready.", type: "help", time: new Date(), id: ++msgId.current },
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
          <LiquidGlassLayer
            displacementScale={55}
            blurAmount={0.15}
            saturation={120}
            aberrationIntensity={2.5}
            cornerRadius={18}
          >
          <div className="chat-panel-content">
            <div className="chat-head">
              <div className="chat-head-avatar">
                <IoSparkles />
              </div>
              <div className="chat-head-info">
                <div className="chat-head-name">Copilot</div>
                <div className="chat-head-status">
                  {aiMode ? `${provider === "github" ? "GitHub Models" : "OpenAI"} · ${getModel(provider)}` : "AI off — enter a key in settings"}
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
                    <div className="chat-key-lbl">
                      <IoHardwareChip /> Model
                    </div>
                    <input
                      className="chat-key-input"
                      placeholder={`Default: ${DEFAULT_MODELS[getProvider() || "openai"]}`}
                      value={modelInput}
                      onChange={(e) => setModelInput(e.target.value)}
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
              {messages.map((m) => {
                const meta = TYPE_META[m.type] || TYPE_META.unknown;
                return (
                  <motion.div
                    key={m.id}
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
                      {m.type === "proposal" && (
                        <ProposalCard
                          message={m}
                          onConfirm={() => confirmProposal(m)}
                          onCancel={() => cancelProposal(m)}
                        />
                      )}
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
          </LiquidGlassLayer>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

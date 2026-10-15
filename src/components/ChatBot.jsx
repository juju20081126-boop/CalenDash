import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LuSparkles, LuX, LuArrowUp, LuSettings2, LuTrash2, LuMessageCircle,
  LuKeyRound, LuCpu, LuCircleCheck, LuCircleX, LuCircleAlert,
  LuCalendar, LuClipboardList, LuMail, LuBookOpen, LuCircleHelp,
} from "react-icons/lu";
import {
  processQuery, askAI,
} from "../utils/chatEngine.js";
import { getSource, saveSource, clearSource, isSourceReady, sourceLabel } from "../utils/aiSource.js";
import { guessProvider, getProvider, GITHUB_RETIRED, GITHUB_RETIRED_MESSAGE } from "../../server/ai/providers.js";
import { executeTool } from "../utils/assistantTools.js";
import { useData } from "../store/useData.js";
import { Button, IconButton } from "./ui.jsx";
import { BlurSwap, Reveal } from "./Reveal.jsx";
import { SPRING_SHEET, SPRING_SNAPPY } from "../utils/motion.js";
import "../styles/chat.css";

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
  tasks:    { icon: <LuClipboardList />, label: "Tasks" },
  events:   { icon: <LuCalendar />,      label: "Events" },
  classes:  { icon: <LuBookOpen />,      label: "Classes" },
  gmail:    { icon: <LuMail />,          label: "Gmail" },
  summary:  { icon: <LuSparkles />,      label: "Summary" },
  proposal: { icon: <LuCircleCheck />,   label: "Confirm changes" },
  help:     { icon: <LuCircleHelp />,    label: "Help" },
  unknown:  { icon: null,                label: null },
};

function formatTime(d) {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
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
            {p.ok ? (p.destructive ? <LuCircleAlert /> : <LuCircleCheck />) : <LuCircleX />}
            <span>{p.ok ? p.summary : p.error}</span>
          </li>
        ))}
      </ul>
      {pending ? (
        <div className="chat-proposal-actions">
          <Button variant="primary" size="sm" className="chat-proposal-confirm" onClick={onConfirm} disabled={valid.length === 0}>
            Confirm
          </Button>
          <Button variant="secondary" size="sm" className="chat-proposal-cancel" onClick={onCancel}>Cancel</Button>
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

const MESSAGE_IN = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } };

export default function ChatBot() {
  const store = useData();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: "assistant", text: isSourceReady(getSource()) ? "Copilot ready. Ask me anything about your tasks, events, classes, or emails." : "Hi! Choose an AI source in settings to enable Copilot, or ask me anything in local mode.", type: "help", time: new Date(), id: 0 },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [source, setSource] = useState(getSource);
  const [keyInput, setKeyInput] = useState(() => getSource().apiKey);
  const [modelInput, setModelInput] = useState(() => getSource().model);
  const aiMode = isSourceReady(source);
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
    const provider = guessProvider(k);
    if (provider === GITHUB_RETIRED) { setKeyError(GITHUB_RETIRED_MESSAGE); return; }
    if (provider === "custom") { setKeyError("CalenDash doesn't recognize this key. Check that you copied all of it."); return; }
    saveSource({ kind: "key", apiKey: k, provider, model: modelInput });
    const next = getSource();
    setSource(next);
    setShowKeyInput(false);
    setKeyError("");
    addMessage({ role: "assistant", text: `${sourceLabel(next)} connected. I can answer questions and, once you confirm, add or change tasks, events and to-dos.`, type: "help" });
  };

  const removeKey = () => {
    clearSource();
    setSource(getSource());
    setModelInput("");
    setKeyInput("");
    setShowKeyInput(false);
    addMessage({ role: "assistant", text: "API key removed. Switched to local mode.", type: "help" });
  };

  const clearChat = () => {
    setMessages([
      { role: "assistant", text: "Chat cleared. Copilot is ready.", type: "help", time: new Date(), id: ++msgId.current },
    ]);
  };

  const status = sourceLabel(source);

  return (
    <>
      <motion.button
        className="chat-fab"
        aria-label={open ? "Close Copilot" : "Open Copilot"}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        whileTap={{ scale: 0.92 }}
        transition={SPRING_SNAPPY}
      >
        <BlurSwap id={open ? "close" : "open"}>{open ? <LuX /> : <LuMessageCircle />}</BlurSwap>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="chat-panel"
            role="dialog"
            aria-label="Copilot"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={SPRING_SHEET}
          >
            <div className="chat-head">
              <div className="chat-head-avatar" aria-hidden="true"><LuSparkles /></div>
              <div className="chat-head-info">
                <div className="chat-head-name">Copilot</div>
                <div className="chat-head-status">
                  <span className={`chat-status-dot ${aiMode ? "is-on" : ""}`} aria-hidden="true" />
                  <span>{status}</span>
                </div>
              </div>
              <div className="chat-head-actions">
                <IconButton label="Clear chat" className="icon-btn-sm" onClick={clearChat}><LuTrash2 /></IconButton>
                <IconButton
                  label="Copilot settings"
                  className="icon-btn-sm"
                  aria-expanded={showKeyInput}
                  onClick={() => setShowKeyInput((o) => !o)}
                >
                  <LuSettings2 />
                </IconButton>
              </div>
            </div>

            <Reveal show={showKeyInput} className="chat-settings">
              <div className="chat-settings-inner">
                <label className="chat-settings-label" htmlFor="chat-key"><LuKeyRound /> API key</label>
                <input
                  id="chat-key"
                  className="input input-sm"
                  type="password"
                  placeholder="Paste your AI provider's API key"
                  value={keyInput}
                  onChange={(e) => { setKeyInput(e.target.value); setKeyError(""); }}
                />
                <label className="chat-settings-label" htmlFor="chat-model"><LuCpu /> Model</label>
                <input
                  id="chat-model"
                  className="input input-sm"
                  placeholder={`Default: ${getProvider(guessProvider(keyInput))?.defaultModel || "required"}`}
                  value={modelInput}
                  onChange={(e) => setModelInput(e.target.value)}
                />
                {keyError && <div className="chat-key-error">{keyError}</div>}
                <div className="chat-settings-actions">
                  <Button variant="primary" size="sm" onClick={saveApiKey}>Save key</Button>
                  {source.kind && <Button variant="ghost-danger" size="sm" onClick={removeKey}>Remove key</Button>}
                </div>
              </div>
            </Reveal>

            <div className="chat-body" ref={listRef}>
              {messages.map((m) => {
                const meta = TYPE_META[m.type] || TYPE_META.unknown;
                return (
                  <motion.div
                    key={m.id}
                    {...MESSAGE_IN}
                    transition={SPRING_SNAPPY}
                    className={`chat-row ${m.role === "user" ? "chat-row-user" : "chat-row-bot"}`}
                  >
                    <div className={`chat-bubble chat-bubble-${m.role}`}>
                      {m.role === "assistant" && meta.label && (
                        <div className="chat-bubble-type">{meta.icon} {meta.label}</div>
                      )}
                      <div className="chat-bubble-text">{renderBubbleText(m.text)}</div>
                      {m.type === "proposal" && (
                        <ProposalCard
                          message={m}
                          onConfirm={() => confirmProposal(m)}
                          onCancel={() => cancelProposal(m)}
                        />
                      )}
                    </div>
                    <div className="chat-bubble-time">{formatTime(m.time)}</div>
                  </motion.div>
                );
              })}
              {typing && (
                <motion.div {...MESSAGE_IN} transition={SPRING_SNAPPY} className="chat-row chat-row-bot">
                  <div className="chat-bubble chat-bubble-assistant chat-typing" aria-label="Copilot is typing">
                    <span /><span /><span />
                  </div>
                </motion.div>
              )}
            </div>

            <div className="chat-dock">
              {messages.length === 1 && !typing && (
                <div className="chat-chips" role="group" aria-label="Suggested questions">
                  {QUICK_CHIPS.map((chip) => (
                    <button key={chip} type="button" className="chip chat-chip" onClick={() => handleSend(chip)}>
                      {chip}
                    </button>
                  ))}
                </div>
              )}
              <div className="chat-foot">
                <input
                  ref={inputRef}
                  className="input chat-input"
                  placeholder="Ask about your tasks, events…"
                  aria-label="Message Copilot"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKey}
                />
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  transition={SPRING_SNAPPY}
                  className="chat-send"
                  aria-label="Send"
                  onClick={() => handleSend()}
                  disabled={!input.trim()}
                >
                  <LuArrowUp />
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

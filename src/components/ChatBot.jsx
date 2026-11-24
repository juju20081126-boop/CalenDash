import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LuSparkles, LuX, LuMessageCircle, LuSquarePen,
  LuCircleCheck, LuCircleX, LuCircleAlert,
} from "react-icons/lu";
import { askAI, warmAgent } from "../utils/chatEngine.js";
import { processQuery } from "../utils/localAssistant.js";
import { getSource, isSourceReady, saveModel } from "../utils/aiSource.js";
import AiSourceSettings from "./AiSourceSettings.jsx";
import ChatComposer from "./ChatComposer.jsx";
import ChatReply from "./ChatReply.jsx";
import { executeBatch } from "../utils/assistantTools.js";
import { useData } from "../store/useData.js";
import { Button, IconButton, Modal } from "./ui.jsx";
import { BlurSwap } from "./Reveal.jsx";
import { SPRING, SPRING_SHEET, SPRING_SNAPPY } from "../utils/motion.js";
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

/** One turn: yours in a soft bubble; Dash's as plain text, with its confirm card, or an error note. */
function Message({ message, onConfirm, onCancel }) {
  if (message.role === "user") {
    return <motion.div {...MESSAGE_IN} transition={SPRING_SNAPPY} className="chat-msg is-user">{message.text}</motion.div>;
  }
  return (
    <motion.div {...MESSAGE_IN} transition={SPRING_SNAPPY} className="chat-msg is-dash">
      {message.error ? (
        <div className="chat-error" role="alert">
          <LuCircleAlert aria-hidden="true" />
          <span>{message.text}</span>
        </div>
      ) : (
        <ChatReply text={message.text} />
      )}
      {message.type === "proposal" && <ProposalCard message={message} onConfirm={onConfirm} onCancel={onCancel} />}
    </motion.div>
  );
}

/**
 * Dash. Floats as a bubble on most pages; on the Dash page (`onPage`) it draws
 * the same panel into that page's `slot` instead, so both share one conversation.
 */
export default function ChatBot({ onPage = false, slot = null }) {
  const store = useData();
  const [open, setOpen] = useState(false);
  const [wasOnPage, setWasOnPage] = useState(onPage);
  if (onPage !== wasOnPage) {
    setWasOnPage(onPage);
    // Arriving on the page closes the bubble, so it doesn't pop back open on the next page.
    if (onPage) setOpen(false);
  }
  const shown = open || (onPage && !!slot);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [source, setSource] = useState(getSource);
  const aiMode = isSourceReady(source);
  const empty = messages.length === 0;
  const first = (store.profile.name || "").trim().split(/\s+/)[0];
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (shown && inputRef.current) inputRef.current.focus();
  }, [shown, slot]);

  // With an agent chosen, start it while the user is still typing (also right after choosing a new one).
  useEffect(() => {
    if (shown) warmAgent(source);
  }, [shown, source]);

  // Also when the panel appears somewhere new, so it opens on the latest message.
  useEffect(() => {
    if (listRef.current) {
      const el = listRef.current;
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
    }
  }, [messages, typing, shown, slot]);

  const msgId = useRef(0);
  // Goes up with each New chat, so a reply that was still on its way to the old chat is dropped.
  const chatId = useRef(0);
  const addMessage = (msg) => {
    const id = ++msgId.current;
    setMessages((prev) => [...prev, { ...msg, id }]);
  };
  const patchMessage = (id, patch) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleSend = async (text) => {
    const q = (text || input).trim();
    if (!q) return;
    setInput("");
    const nextMessages = [...messages, { role: "user", text: q }];
    addMessage({ role: "user", text: q });
    setTyping(true);
    const chat = chatId.current;

    if (aiMode) {
      const result = await askAI(nextMessages, store);
      if (chatId.current !== chat) return;
      setTyping(false);
      if (result?.error) {
        addMessage({ role: "assistant", text: result.error, error: true });
      } else if (result.proposals?.length) {
        const intro = result.text || "Here's what I'll change. Nothing happens until you confirm.";
        addMessage({
          role: "assistant", type: "proposal", status: "pending", text: intro,
          proposals: result.proposals, historyText: proposalHistory(result.text, result.proposals),
        });
      } else {
        addMessage({ role: "assistant", text: result.text || "Sorry, I didn't get that. Could you rephrase?" });
      }
    } else {
      setTimeout(() => {
        if (chatId.current !== chat) return;
        setTyping(false);
        const result = processQuery(q, store);
        addMessage({ role: "assistant", text: result.message });
      }, LOCAL_REPLY_DELAY_MS);
    }
  };

  const confirmProposal = (message) => {
    if (message.status !== "pending") return;
    // Re-checked against the data as it is now, in case it changed since the card appeared.
    const results = executeBatch(message.proposals.filter((p) => p.ok), store);
    patchMessage(message.id, { status: "confirmed" });
    const lines = results.map((r) => (r.ok ? r.message : r.error));
    addMessage({ role: "assistant", text: lines.join("\n"), historyText: `The user confirmed. Result:\n${lines.join("\n")}` });
  };

  const cancelProposal = (message) => {
    if (message.status !== "pending") return;
    patchMessage(message.id, { status: "cancelled" });
    addMessage({ role: "assistant", text: "Okay, I didn't change anything.", historyText: "The user cancelled. Nothing was changed." });
  };

  // The form in the dialog takes the focus when it opens; closing gives it back to
  // where it was (usually the model button).
  const settingsFrom = useRef(null);
  const openSettings = () => {
    settingsFrom.current = document.activeElement;
    setSettingsOpen(true);
  };
  const closeSettings = () => {
    setSettingsOpen(false);
    const from = settingsFrom.current;
    settingsFrom.current = null;
    // Wait a frame so clicking the backdrop doesn't blur focus back off the button.
    requestAnimationFrame(() => from?.focus?.());
  };

  // Saving or turning the AI off: pick up the new settings and close the dialog.
  const settingsDone = () => {
    setSource(getSource());
    closeSettings();
  };

  // Starts over at once, even while Dash is thinking. The button goes away with the
  // messages, so the message box takes the focus.
  const newChat = () => {
    chatId.current++;
    setMessages([]);
    setTyping(false);
    inputRef.current?.focus();
  };

  // The page has its own header, so its top row only holds New chat (once there's a chat to leave).
  const top = onPage ? (
    !empty && (
      <div className="chat-top">
        <Button variant="ghost" size="sm" icon={<LuSquarePen />} onClick={newChat}>New chat</Button>
      </div>
    )
  ) : (
    <div className="chat-top">
      <div className="chat-top-name"><LuSparkles aria-hidden="true" />Dash</div>
      {!empty && <IconButton label="New chat" className="icon-btn-sm icon-btn-plain" onClick={newChat}><LuSquarePen /></IconButton>}
    </div>
  );

  const greeting = (
    <div className="chat-empty">
      <LuSparkles className="chat-empty-icon" aria-hidden="true" />
      <h2 className="chat-empty-title">{first ? `How can I help, ${first}?` : "How can I help?"}</h2>
      <p className="chat-empty-text">
        {aiMode ? "Ask about your schedule, or tell me what to add." : "Dash answers a few set questions until you set up an AI."}
      </p>
    </div>
  );

  const panel = (
    <>
      {top}

      <div className="chat-scroll" ref={listRef}>
        <div className="chat-column">
          {empty ? greeting : (
            <>
              {messages.map((m) => (
                <Message key={m.id} message={m} onConfirm={() => confirmProposal(m)} onCancel={() => cancelProposal(m)} />
              ))}
              {typing && (
                <motion.div {...MESSAGE_IN} transition={SPRING_SNAPPY} className="chat-msg is-dash chat-thinking" role="status" aria-label="Dash is thinking">
                  <LuSparkles aria-hidden="true" />
                  <span>Thinking…</span>
                </motion.div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Moves (from the middle of the page to the bottom) only when the chat starts or is cleared. */}
      <motion.div className="chat-dock" layout="position" layoutDependency={empty} transition={SPRING}>
        <ChatComposer
          value={input}
          onChange={setInput}
          onSend={() => handleSend()}
          busy={typing}
          placeholder={empty ? "Ask Dash anything…" : "Reply to Dash…"}
          inputRef={inputRef}
          source={source}
          onPickModel={(id) => setSource(saveModel(source, id))}
          onOpenSettings={openSettings}
        />
        {empty && !typing && (
          <div className="chat-chips" role="group" aria-label="Suggested questions">
            {QUICK_CHIPS.map((chip) => (
              <button key={chip} type="button" className="chip chat-chip" onClick={() => handleSend(chip)}>
                {chip}
              </button>
            ))}
          </div>
        )}
        {onPage && <p className="chat-note">Dash can make mistakes. Nothing changes until you confirm.</p>}
      </motion.div>
    </>
  );

  const panelClass = `chat-panel${onPage ? " is-page" : ""}${empty ? " is-empty" : ""}`;

  // The Dash page fades itself in, so the panel just sits in its space.
  const page = slot && createPortal(<div className={panelClass} role="region" aria-label="Dash">{panel}</div>, slot);

  const bubble = (
    <>
      <motion.button
        className="chat-fab"
        aria-label={open ? "Close Dash" : "Open Dash"}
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
            className={panelClass}
            role="dialog"
            aria-label="Dash"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={SPRING_SHEET}
          >
            {panel}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  return (
    <>
      {onPage ? page : bubble}
      {/* Outside the panel, so it opens the same from the page and the bubble. The form
          mounts each time it opens, so it starts from the model picked since. */}
      <Modal open={settingsOpen} onClose={closeSettings} title="Dash's AI settings">
        <AiSourceSettings source={source} onSaved={settingsDone} onRemoved={settingsDone} />
      </Modal>
    </>
  );
}

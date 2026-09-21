import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  IoAdd, IoTrash, IoTrashBin, IoArrowUndo, IoPin, IoSearch,
  IoDocumentText, IoChevronBack, IoClose,
} from "react-icons/io5";
import { format, formatDistanceToNow } from "date-fns";
import { useData } from "../store/dataStore.jsx";

function stripHtml(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || "";
}

function extractPreview(content, maxLen = 120) {
  const text = stripHtml(content);
  return text.length > maxLen ? text.slice(0, maxLen) + "…" : text;
}

function NoteCard({ note, active, onSelect, onPin, onDelete, onRestore, onHardDelete, folder }) {
  const dateLabel = folder === "recentlyDeleted" && note.deletedAt
    ? formatDistanceToNow(new Date(note.deletedAt), { addSuffix: true })
    : formatDistanceToNow(new Date(note.updatedAt || note.createdAt), { addSuffix: true });

  return (
    <motion.button
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, scale: 0.97 }}
      transition={{ duration: 0.15 }}
      className={`note-list-item ${active ? "active" : ""}`}
      onClick={() => onSelect(note.id)}
    >
      <div className="note-list-item-top">
        <span className="note-list-item-title">{note.title || "Untitled"}</span>
        {note.pinned && <IoPin className="note-list-item-pin" />}
      </div>
      <div className="note-list-item-preview">{extractPreview(note.content)}</div>
      <div className="note-list-item-footer">
        <span className="note-list-item-date">{dateLabel}</span>
        <div className="note-list-item-actions">
          {folder === "notes" && (
            <span className="note-list-action" onClick={(e) => { e.stopPropagation(); onPin(note.id); }}>
              <IoPin style={{ opacity: note.pinned ? 1 : 0.4 }} />
            </span>
          )}
          {folder === "recentlyDeleted" ? (
            <>
              <span className="note-list-action" onClick={(e) => { e.stopPropagation(); onRestore(note.id); }}>
                <IoArrowUndo />
              </span>
              <span className="note-list-action danger" onClick={(e) => { e.stopPropagation(); onHardDelete(note.id); }}>
                <IoTrashBin />
              </span>
            </>
          ) : (
            <span className="note-list-action danger" onClick={(e) => { e.stopPropagation(); onDelete(note.id); }}>
              <IoTrash />
            </span>
          )}
        </div>
      </div>
    </motion.button>
  );
}

const FORMAT_BTNS = [
  { cmd: "bold", label: "B", style: { fontWeight: "bold" } },
  { cmd: "italic", label: "I", style: { fontStyle: "italic" } },
  { cmd: "underline", label: "U", style: { textDecoration: "underline" } },
  { cmd: "insertUnorderedList", label: "•" },
  { cmd: "insertOrderedList", label: "1." },
];

export default function NotesPage() {
  const {
    notes, createNote, updateNoteContent, deleteNoteToTrash,
    hardDeleteNote, restoreNote, togglePinNote,
  } = useData();

  const [activeFolder, setActiveFolder] = useState("notes");
  const [selectedNoteId, setSelectedNoteId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSidebar, setShowSidebar] = useState(false);

  const editorRef = useRef(null);
  const titleRef = useRef(null);
  const saveTimer = useRef(null);
  const [isNewNote, setIsNewNote] = useState(false);

  const filteredNotes = useMemo(() => {
    let list = notes.filter((n) => n.folder === activeFolder);
    if (activeFolder === "notes") {
      const pinned = list.filter((n) => n.pinned);
      const unpinned = list.filter((n) => !n.pinned);
      list = [...pinned, ...unpinned];
    } else {
      list = [...list].sort((a, b) => new Date(b.deletedAt || b.updatedAt) - new Date(a.deletedAt || a.updatedAt));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((n) =>
        (n.title || "").toLowerCase().includes(q) ||
        stripHtml(n.content || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [notes, activeFolder, searchQuery]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId),
    [notes, selectedNoteId]
  );

  useEffect(() => {
    if (!selectedNote) {
      setSelectedNoteId(null);
      setIsNewNote(false);
    }
  }, [selectedNote]);

  useEffect(() => {
    setSelectedNoteId(null);
    setIsNewNote(false);
    setSearchQuery("");
  }, [activeFolder]);

  const handleSelect = useCallback((id) => {
    setSelectedNoteId(id);
    setIsNewNote(false);
    setShowSidebar(false);
  }, []);

  const handleNew = useCallback(() => {
    const id = crypto.randomUUID();
    createNote({ id, title: "", content: "" });
    setSelectedNoteId(id);
    setIsNewNote(true);
    setShowSidebar(false);
  }, [createNote]);

  useEffect(() => {
    if (isNewNote && selectedNoteId) {
      const fresh = notes.find((n) => n.id === selectedNoteId);
      if (fresh) {
        setIsNewNote(false);
      }
    }
  }, [notes, selectedNoteId, isNewNote]);

  const scheduleSave = useCallback((id, fields) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      updateNoteContent(id, fields);
    }, 300);
  }, [updateNoteContent]);

  const handleTitleChange = useCallback((e) => {
    if (!selectedNoteId) return;
    scheduleSave(selectedNoteId, { title: e.target.value });
  }, [selectedNoteId, scheduleSave]);

  const handleContentInput = useCallback(() => {
    if (!selectedNoteId || !editorRef.current) return;
    scheduleSave(selectedNoteId, { content: editorRef.current.innerHTML });
  }, [selectedNoteId, scheduleSave]);

  const handleFormat = useCallback((cmd) => {
    document.execCommand(cmd, false, null);
    if (editorRef.current) editorRef.current.focus();
    handleContentInput();
  }, [handleContentInput]);

  const handleDelete = useCallback((id) => {
    deleteNoteToTrash(id);
    if (selectedNoteId === id) setSelectedNoteId(null);
  }, [deleteNoteToTrash, selectedNoteId]);

  const handleHardDelete = useCallback((id) => {
    hardDeleteNote(id);
    if (selectedNoteId === id) setSelectedNoteId(null);
  }, [hardDeleteNote, selectedNoteId]);

  const handleRestore = useCallback((id) => {
    restoreNote(id);
    if (selectedNoteId === id) setSelectedNoteId(null);
  }, [restoreNote, selectedNoteId]);

  const handlePin = useCallback((id) => {
    togglePinNote(id);
  }, [togglePinNote]);

  const folderCounts = useMemo(() => ({
    notes: notes.filter((n) => n.folder === "notes").length,
    recentlyDeleted: notes.filter((n) => n.folder === "recentlyDeleted").length,
  }), [notes]);

  const handleEmptyTrash = useCallback(() => {
    const trash = notes.filter((n) => n.folder === "recentlyDeleted");
    trash.forEach((n) => hardDeleteNote(n.id));
  }, [notes, hardDeleteNote]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === "Escape" && !isNewNote) {
      if (editorRef.current) editorRef.current.blur();
      if (titleRef.current) titleRef.current.blur();
    }
  }, [isNewNote]);

  return (
    <div className="notes-page">
      <div className="notes-page-inner">
        <AnimatePresence>
          {showSidebar && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="notes-sidebar-overlay"
              onClick={() => setShowSidebar(false)}
            />
          )}
        </AnimatePresence>

        <div className={`notes-sidebar ${showSidebar ? "open" : ""}`}>
          <div className="notes-sidebar-header">
            <span className="notes-sidebar-title">Folders</span>
          </div>
          <div className="notes-sidebar-folders">
            <button
              className={`notes-folder-btn ${activeFolder === "notes" ? "active" : ""}`}
              onClick={() => { setActiveFolder("notes"); setShowSidebar(false); }}
            >
              <IoDocumentText className="notes-folder-icon" />
              <span>All Notes</span>
              <span className="notes-folder-count">{folderCounts.notes}</span>
            </button>
            <button
              className={`notes-folder-btn ${activeFolder === "recentlyDeleted" ? "active" : ""}`}
              onClick={() => { setActiveFolder("recentlyDeleted"); setShowSidebar(false); }}
            >
              <IoTrashBin className="notes-folder-icon" />
              <span>Recently Deleted</span>
              <span className="notes-folder-count">{folderCounts.recentlyDeleted}</span>
            </button>
          </div>
        </div>

        <div className="notes-list-panel">
          <div className="notes-list-header">
            <button className="notes-sidebar-toggle" onClick={() => setShowSidebar((s) => !s)}>
              <IoDocumentText />
            </button>
            <div className="notes-search-wrap">
              <IoSearch className="notes-search-icon" />
              <input
                className="notes-search-input"
                placeholder="Search notes…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button className="notes-search-clear" onClick={() => setSearchQuery("")}>
                  <IoClose />
                </button>
              )}
            </div>
            <button className="notes-new-btn" onClick={handleNew} title="New note">
              <IoAdd />
            </button>
          </div>

          <div className="notes-list-body">
            {activeFolder === "recentlyDeleted" && folderCounts.recentlyDeleted > 0 && (
              <div className="notes-trash-header">
                <span className="notes-trash-hint">Notes are permanently deleted after 30 days</span>
                <button className="notes-empty-trash-btn" onClick={handleEmptyTrash}>
                  <IoTrashBin /> Empty
                </button>
              </div>
            )}
            {filteredNotes.length === 0 ? (
              <div className="notes-empty">
                {searchQuery ? "No notes match your search" : activeFolder === "recentlyDeleted" ? "No deleted notes" : "Tap + to create your first note"}
              </div>
            ) : (
              <div className="notes-list-scroll">
                <AnimatePresence mode="popLayout">
                  {filteredNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      active={selectedNoteId === note.id}
                      onSelect={handleSelect}
                      onPin={handlePin}
                      onDelete={handleDelete}
                      onRestore={handleRestore}
                      onHardDelete={handleHardDelete}
                      folder={activeFolder}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>

        <div className="notes-editor-panel" onKeyDown={handleKeyDown}>
          {selectedNote ? (
            <div className="notes-editor-inner">
              <div className="notes-editor-toolbar">
                <button className="notes-editor-back" onClick={() => { setSelectedNoteId(null); setIsNewNote(false); }}>
                  <IoChevronBack /> Notes
                </button>
                <div className="notes-editor-format-group">
                  {FORMAT_BTNS.map((btn) => (
                    <button
                      key={btn.cmd}
                      className="notes-format-btn"
                      onClick={() => handleFormat(btn.cmd)}
                      title={btn.cmd}
                      style={btn.style || {}}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
                <div className="notes-editor-meta">
                  <span className="notes-editor-date">
                    {format(new Date(selectedNote.updatedAt || selectedNote.createdAt), "MMM d, yyyy h:mm a")}
                  </span>
                </div>
              </div>

              <input
                key={`title-${selectedNote.id}`}
                ref={titleRef}
                className="notes-editor-title"
                defaultValue={selectedNote.title}
                placeholder="Title"
                onChange={handleTitleChange}
              />

              <div
                key={`body-${selectedNote.id}`}
                ref={editorRef}
                className="notes-editor-content"
                contentEditable
                suppressContentEditableWarning
                onInput={handleContentInput}
                dangerouslySetInnerHTML={{ __html: selectedNote.content || "" }}
              />
            </div>
          ) : (
            <div className="notes-editor-empty">
              <IoDocumentText className="notes-editor-empty-icon" />
              <p>Select a note or create a new one</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

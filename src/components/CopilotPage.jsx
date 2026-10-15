/** Full-page home for Copilot. The chat itself lives in ChatBot (so the bubble and
    this page share one conversation); it draws its panel into this space. */
export default function CopilotPage({ onSlot }) {
  return <div className="page copilot-page" ref={onSlot} />;
}

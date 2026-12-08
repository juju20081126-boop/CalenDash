import { Fragment } from "react";
import { parseReply } from "../utils/chatFormat.js";

function Spans({ spans }) {
  return spans.map((s, i) => {
    if (s.bold) return <strong key={i}>{s.text}</strong>;
    if (s.italic) return <em key={i}>{s.text}</em>;
    if (s.code) return <code key={i}>{s.text}</code>;
    return <Fragment key={i}>{s.text}</Fragment>;
  });
}

function Block({ block }) {
  if (block.type === "heading") {
    return <p className="chat-reply-heading"><Spans spans={block.spans} /></p>;
  }
  if (block.type === "code") {
    return <pre><code>{block.text}</code></pre>;
  }
  if (block.type === "list") {
    const items = block.items.map((spans, i) => <li key={i}><Spans spans={spans} /></li>);
    return block.ordered ? <ol start={block.start}>{items}</ol> : <ul>{items}</ul>;
  }
  return (
    <p>
      {block.lines.map((spans, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          <Spans spans={spans} />
        </Fragment>
      ))}
    </p>
  );
}

/** Dash's reply with its bold, lists and code drawn. Built as elements, so HTML in a reply stays text. */
export default function ChatReply({ text }) {
  return (
    <div className="chat-reply">
      {parseReply(text).map((block, i) => <Block key={i} block={block} />)}
    </div>
  );
}

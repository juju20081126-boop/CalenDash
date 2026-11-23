/** Enter sends the message; Shift+Enter makes a new line. Enter while an input method is composing text doesn't send. */
export function isSendKey({ key, shiftKey, isComposing }) {
  return key === "Enter" && !shiftKey && !isComposing;
}

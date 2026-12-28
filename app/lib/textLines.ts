/** The lines of a text that say something. */
export function textLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** The same for a list: pasted ones bring their own numbers, dots and boxes. */
export function listLines(text: string) {
  return textLines(text)
    .map((line) => line.replace(/^(?:[-*•–☐✓]|\d{1,3}[.)])\s+/, "").trim())
    .filter(Boolean);
}

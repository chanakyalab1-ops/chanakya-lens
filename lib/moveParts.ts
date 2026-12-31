const LABELS = ["The move", "The bet", "What could counter it"] as const;

// New stories write Chanakya's Move as exactly three paragraphs, in this order.
// Anything else (every older story) is shown as plain text, never guessed at.
export function moveParts(text: string): { label: (typeof LABELS)[number]; text: string }[] | null {
  const parts = text.replace(/\r\n/g, "\n").trim().split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
  return parts.length === LABELS.length ? parts.map((p, i) => ({ label: LABELS[i], text: p })) : null;
}

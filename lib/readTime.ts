// Estimated minutes to read a story, at a relaxed 200 words a minute. Never below 1.
export function readMinutes(...parts: Array<string | null | undefined>): number {
  const words = parts.join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

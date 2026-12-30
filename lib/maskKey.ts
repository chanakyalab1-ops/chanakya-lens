// Shows that a secret exists without revealing it: only the last 4 characters.
export function maskKey(v: string | undefined): string {
  if (!v) return "not set";
  if (v.length <= 8) return "set (too short to mask safely)";
  return `set, ends ${v.slice(-4)}, ${v.length} characters`;
}

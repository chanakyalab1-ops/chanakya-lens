// Which Lens pages a reader follows. Kept in their own browser; no account needed.
export const FOLLOW_KEY = "cl_follows";
export const MAX_FOLLOWS = 20;

export function parseFollows(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9-]{1,60}$/.test(x)))].slice(0, MAX_FOLLOWS) : [];
  } catch {
    return [];
  }
}

export function toggleFollow(list: string[], slug: string): string[] {
  if (list.includes(slug)) return list.filter((s) => s !== slug);
  return [...list, slug].slice(-MAX_FOLLOWS);
}

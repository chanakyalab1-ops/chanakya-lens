import { ALL_ENTITIES, storiesFor, type LensEntity } from "./lens";
import type { Story } from "./stories";

// Other Lens pages whose stories overlap with this one's, counted from the
// stories themselves. Needs at least `min` shared stories to count as a link.
export function coCovered(entity: LensEntity, matched: Story[], max = 6, min = 2): { entity: LensEntity; shared: number }[] {
  if (matched.length < min) return [];
  const skip = new Set([entity.slug, ...(entity.related ?? [])]);
  const out: { entity: LensEntity; shared: number }[] = [];
  for (const e of ALL_ENTITIES) {
    if (skip.has(e.slug)) continue;
    const shared = matched.filter((s) => storiesFor(e, [s]).length > 0).length;
    if (shared >= min) out.push({ entity: e, shared });
  }
  return out.sort((a, b) => b.shared - a.shared || a.entity.name.localeCompare(b.entity.name)).slice(0, max);
}

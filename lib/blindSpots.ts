import { storyReach } from "./coverageBar";
import { regionFromCountryNames } from "./regions";

export type BlindSpotPick = { id: string; label: string; countries?: string[]; region?: string };

// Where a reader says they read from. A pick is a country (or its spellings) or a whole region.
export const BLIND_SPOT_PICKS: BlindSpotPick[] = [
  { id: "india", label: "India", countries: ["India"] },
  { id: "us", label: "US", countries: ["United States", "USA", "US"] },
  { id: "china", label: "China", countries: ["China"] },
  { id: "europe", label: "Europe", region: "Europe" },
  { id: "mideast", label: "Middle East", region: "Middle East" },
];

export type BlindSpotStory = {
  slug: string;
  headline: string;
  publishedAt: string;
  sources?: { sourceCountry: string | null }[];
  offLensCountries?: Record<string, number>;
};
export type BlindSpot = { slug: string; headline: string; known: number };

const NOT_A_COUNTRY = new Set(["", "unknown", "global", "international"]);

function fromPick(pick: BlindSpotPick, country: string): boolean {
  if (pick.countries) return pick.countries.includes(country);
  return pick.region ? regionFromCountryNames([country]) === pick.region : false;
}

// Recent stories that none of the reader's outlets reported, though several outlets elsewhere did.
// Uses the same outlet countries Off-Lens shows on every story, so a gap here is the gap Off-Lens shows.
export function blindSpots(
  stories: BlindSpotStory[],
  pick: BlindSpotPick,
  opts: { now?: number; days?: number; minOutlets?: number; limit?: number } = {},
): BlindSpot[] {
  const { now = Date.now(), days = 7, minOutlets = 4, limit = 3 } = opts;
  const since = now - days * 864e5;
  const out: BlindSpot[] = [];
  for (const s of stories) {
    if (new Date(s.publishedAt).getTime() < since) continue;
    const known = (s.sources ?? []).map((x) => (x.sourceCountry ?? "").trim()).filter((c) => !NOT_A_COUNTRY.has(c.toLowerCase()));
    if (known.length < minOutlets) continue;
    // The wider search counts too: one outlet found there means it was covered.
    if ([...known, ...Object.keys(s.offLensCountries ?? {})].some((c) => fromPick(pick, c))) continue;
    // Show the wider count when there is one, the same number the story page shows.
    out.push({ slug: s.slug, headline: s.headline, known: storyReach({ offLensCountries: s.offLensCountries })?.outlets ?? known.length });
  }
  const order = new Map(stories.map((s, i) => [s.slug, i]));
  return out.sort((a, b) => b.known - a.known || order.get(a.slug)! - order.get(b.slug)!).slice(0, limit);
}

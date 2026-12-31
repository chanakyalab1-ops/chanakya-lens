import type { Story } from "./stories";
import { regionOfCountry } from "./regions";

type Counted = Pick<Story, "sources" | "subjectCountries" | "offLensCountries" | "localCheck">;
export type RegionName = "Americas" | "Asia" | "Europe" | "Middle East" | "Africa" | "Other";
export type Reach = {
  outlets: number; // outlets with a known country
  countries: number;
  byCountry: [string, number][]; // most first
  regions: { region: RegionName; n: number }[]; // most first, Other last
  wide: boolean; // from the wider search, not only the story's own sources
};

// One colour per region, kept away from the orange, gold and green that mean
// Direct, Likely and Possible. Defined in globals.css.
export const REGION_COLOR: Record<RegionName, string> = {
  Americas: "var(--reg-americas)",
  Asia: "var(--reg-asia)",
  Europe: "var(--reg-europe)",
  "Middle East": "var(--reg-mideast)",
  Africa: "var(--reg-africa)",
  Other: "var(--reg-other)",
};

// Places lib/regions does not list. Kept here because that list also picks search terms.
const MORE_REGIONS: Record<Exclude<RegionName, "Other" | "Middle East">, string[]> = {
  Asia: ["Nepal", "Sri Lanka", "Hong Kong", "Macau", "Mongolia", "Cambodia", "Laos", "Bhutan", "Maldives", "Brunei", "Kyrgyzstan", "Tajikistan", "Turkmenistan", "Azerbaijan", "Armenia", "Georgia"],
  Americas: ["Uruguay", "Paraguay", "Ecuador", "Bolivia", "Panama", "Guatemala", "Costa Rica", "Honduras", "El Salvador", "Nicaragua", "Belize", "Jamaica", "Haiti", "Dominican Republic", "Trinidad and Tobago", "Bahamas", "Guyana", "Suriname", "Barbados", "Puerto Rico"],
  Europe: ["Romania", "Bulgaria", "Hungary", "Czech Republic", "Slovakia", "Slovenia", "Serbia", "Bosnia-Herzegovina", "Albania", "Kosovo", "Moldova", "Latvia", "Lithuania", "Luxembourg", "Malta", "Iceland", "Cyprus", "San Marino", "Monaco"],
  Africa: ["Madagascar", "Mauritius", "Mauritania", "Benin", "Togo", "Gabon", "Malawi", "Namibia", "Botswana", "Lesotho", "Liberia", "Sierra Leone", "Gambia", "Guinea", "Burkina Faso", "Burundi", "Eritrea", "South Sudan", "Seychelles", "Democratic Republic of the Congo"],
};
const EXTRA = new Map(Object.entries(MORE_REGIONS).flatMap(([region, list]) => list.map((c) => [c, region as RegionName] as const)));
// A country we can place on the map ("Atlantis" and "NATO" are not).
const isPlace = (c: string) => regionFor(c) !== "Other" || c === "Australia" || c === "New Zealand";
export const regionFor = (country: string): RegionName => (regionOfCountry(country) as RegionName | null) ?? EXTRA.get(country) ?? "Other";

const NOT_A_COUNTRY = new Set(["", "unknown", "global", "international", "africa", "asia", "europe", "middle east", "southeast asia", "east asia", "central asia", "latin america", "sub-saharan africa", "north africa", "eastern europe", "western europe", "gulf states", "balkans", "tehran"]);
const ALIAS: Record<string, string> = { UAE: "United Arab Emirates", USA: "United States", US: "United States", UK: "United Kingdom" };
const clean = (c: string | null | undefined) => {
  const name = (c ?? "").trim();
  return NOT_A_COUNTRY.has(name.toLowerCase()) ? null : ALIAS[name] ?? name;
};

// Who ran the story, by country. Every count of outlets on the site comes from
// here, so the same story never shows two different numbers.
export function storyReach(story: Counted): Reach | null {
  const tally = (pairs: [string | null, number][]) => {
    const m = new Map<string, number>();
    for (const [raw, n] of pairs) {
      const c = clean(raw);
      if (c && n > 0) m.set(c, (m.get(c) ?? 0) + n);
    }
    return m;
  };
  const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const own = tally((story.sources ?? []).map((s) => [s.sourceCountry, 1]));
  const found = tally(Object.entries(story.offLensCountries ?? {}));
  const wide = total(found) > 0 && total(found) >= total(own);
  const counts = wide ? found : own;
  const outlets = total(counts);
  if (outlets < 3 || counts.size < 2) return null; // too thin to compare
  const regions = new Map<RegionName, number>();
  for (const [c, n] of counts) regions.set(regionFor(c), (regions.get(regionFor(c)) ?? 0) + n);
  return {
    outlets,
    countries: counts.size,
    byCountry: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    regions: [...regions].map(([region, n]) => ({ region, n })).sort((a, b) => Number(a.region === "Other") - Number(b.region === "Other") || b.n - a.n),
    wide,
  };
}

// count: "376 outlets." point: "None found from Cuba." text: both together.
export type CoverageFinding = { kind: "silent" | "outside" | "lopsided"; count: string; point: string; text: string; missing: string[] };

const THE = new Set(["Middle East", "Americas", "United States", "United Kingdom", "United Arab Emirates", "Philippines", "Netherlands", "Dominican Republic", "Democratic Republic of the Congo"]);
const name = (place: string) => (THE.has(place) ? `the ${place}` : place);
const finding = (kind: CoverageFinding["kind"], count: string, point: string, missing: string[] = []): CoverageFinding => ({ kind, count, point, text: `${count} ${point}`, missing });

// One plain sentence when the coverage says something worth knowing, otherwise nothing.
//   silent:   the story is about a country and none of its outlets have it. For a wide
//             count this needs lib/localCheck to have looked there and found nothing;
//             for a story's own sources it is a plain fact about those sources
//   outside:  45% or more of the outlets are from one country the story is not about
//   lopsided: 60% or more are from one region, and the story is about somewhere else
// Counts only; it says where the reporting comes from, never whether it is right.
export function coverageFinding(story: Counted): CoverageFinding | null {
  const reach = storyReach(story);
  if (!reach || reach.outlets < (reach.wide ? 10 : 5)) return null;
  const noun = reach.wide ? "outlets" : "sources";
  const sources = story.sources ?? [];
  // Either count is enough to show a country is not missing.
  const have = new Set([...sources.map((s) => s.sourceCountry), ...Object.keys(story.offLensCountries ?? {})].map(clean));
  const looked = new Map(Object.entries(story.localCheck ?? {}).map(([c, n]) => [clean(c), n]));
  const everySourcePlaced = sources.every((s) => clean(s.sourceCountry));
  const none = (c: string) => !have.has(c) && (reach.wide ? looked.get(c) === 0 : everySourcePlaced && !looked.get(c));
  const missing = [...new Set((story.subjectCountries ?? []).slice(0, 3).map(clean))].filter((c): c is string => !!c && isPlace(c) && none(c));
  if (missing.length) return finding("silent", `${reach.outlets} ${noun}.`, `${reach.wide ? "None found" : "None"} from ${missing.slice(0, 2).map(name).join(" or ")}.`, missing);

  const [most, n] = reach.byCountry[0];
  const about = (story.subjectCountries ?? []).map(clean);
  if (reach.wide && about.length && !about.includes(most) && n / reach.outlets >= 0.45) return finding("outside", `${reach.outlets} outlets.`, `${Math.round((n / reach.outlets) * 100)}% are from ${name(most)}.`);
  const top = reach.regions.find((r) => r.region !== "Other");
  if (top && !about.some((c) => c && regionFor(c) === top.region) && top.n / reach.outlets >= 0.6) return finding("lopsided", `${top.n} of ${reach.outlets} ${noun}`, `are from ${name(top.region)}.`);
  return null;
}

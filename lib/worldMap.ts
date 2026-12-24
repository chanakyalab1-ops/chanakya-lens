import { feature } from "topojson-client";
import { geoCentroid, geoNaturalEarth1, geoPath } from "d3-geo";
import type { FeatureCollection, Geometry } from "geojson";
import type { Topology, GeometryCollection } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import { ALL_ENTITIES, COUNTRIES, SYSTEMS, storiesFor, type LensEntity } from "./lens";
import type { Story } from "./stories";

export const MAP_W = 960;
export const MAP_H = 500;

// Our country names that differ from the map's.
const ALIAS: Record<string, string> = {
  "United States": "United States of America",
  "Democratic Republic of Congo": "Dem. Rep. Congo",
  "Ivory Coast": "Côte d'Ivoire",
  "Dominican Republic": "Dominican Rep.",
  "Bosnia and Herzegovina": "Bosnia and Herz.",
  "Czech Republic": "Czechia",
  "North Macedonia": "Macedonia",
  Eswatini: "eSwatini",
  Swaziland: "eSwatini",
  "Central African Republic": "Central African Rep.",
  "South Sudan": "S. Sudan",
  "Republic of the Congo": "Congo",
};

// Places that are not countries but have a spot on the map (lon, lat).
const SYSTEM_SPOTS: Record<string, [number, number]> = {
  "strait-of-hormuz": [56.3, 26.6],
  "red-sea": [38.5, 20.5],
  "taiwan-strait": [119.5, 24],
};

export type MapDot = { slug: string; name: string; x: number; y: number; r: number; n: number; developing: boolean; kind: LensEntity["kind"] };

const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const fc = feature(topo, topo.objects.countries) as unknown as FeatureCollection<Geometry, { name: string }>;
const projection = geoNaturalEarth1().fitExtent([[6, 6], [MAP_W - 6, MAP_H - 6]], { type: "Sphere" });
const path = geoPath(projection);

let landCache: string | undefined;
export function landPath(): string {
  if (!landCache) landCache = fc.features.map((f) => path(f) ?? "").join(" ");
  return landCache;
}

const centroids = new Map<string, [number, number]>();
function centroidFor(name: string): [number, number] | null {
  const key = ALIAS[name] ?? name;
  if (centroids.has(key)) return centroids.get(key)!;
  const f = fc.features.find((x) => x.properties.name === key);
  if (!f) return null;
  const c = projection(geoCentroid(f));
  if (!c) return null;
  centroids.set(key, c as [number, number]);
  return c as [number, number];
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

// A dot per place that had stories in the past week; bigger means more stories.
export function mapDots(stories: Story[], now: number = Date.now()): MapDot[] {
  const week = stories.filter((s) => now - new Date(s.publishedAt).getTime() <= WEEK);
  const places: LensEntity[] = [...SYSTEMS.filter((e) => SYSTEM_SPOTS[e.slug]), ...COUNTRIES];
  const dots: MapDot[] = [];
  for (const e of places) {
    const matched = storiesFor(e, week);
    if (matched.length === 0) continue;
    const spot = SYSTEM_SPOTS[e.slug];
    const xy = spot ? (projection(spot) as [number, number] | null) : centroidFor(e.name);
    if (!xy) continue;
    dots.push({
      slug: e.slug, name: e.name, x: Math.round(xy[0]), y: Math.round(xy[1]),
      r: Math.min(16, 4 + Math.sqrt(matched.length) * 2.2), n: matched.length,
      developing: matched.some((s) => s.status === "developing"), kind: e.kind,
    });
  }
  return dots.sort((a, b) => b.n - a.n);
}

export const MAPPABLE = new Set(ALL_ENTITIES.map((e) => e.slug));

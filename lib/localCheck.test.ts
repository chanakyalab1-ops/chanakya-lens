import { describe, expect, it } from "vitest";
import { LocalCheck, mergeChecked } from "./localCheck";

const byDomain = new Map([...Array.from({ length: 9 }, (_, i) => [`cuba${i}.test`, "Cuba"] as const), ["ulan.test", "Mongolia"]]);
const art = (domain: string, title: string, lang?: string, summary = "") => ({ title, url: `https://${domain}/${title.length}`, domain, summary, ...(lang ? { lang } : {}) });
const noise = [...Array.from({ length: 60 }, (_, i) => art(`n${i}.test`, `Village${i} council approves budget${i} repairs${i}`)), ...Array.from({ length: 9 }, (_, i) => art(`cuba${i}.test`, `Béisbol: resultado ${i} de la serie`, "es"))];
const target = { id: "s", countries: ["Cuba", "Mongolia"], articles: [{ title: "Pope Leo Urges US-Cuba Talks After Havana Strikes" }], terms: { es: { names: ["León XIV"], words: ["diálogo", "conversaciones"] } } };
const run = (extra: ReturnType<typeof art>[], t: ConstructorParameters<typeof LocalCheck>[0][number] = target) => {
  const c = new LocalCheck([t], byDomain);
  c.add([...noise, ...extra]);
  return c.result("s");
};

describe("LocalCheck", () => {
  it("says none only for a country whose press it can see", () => {
    expect(run([art("ulan.test", "Weather today", "es")]).checked).toEqual({ Cuba: 0 });
  });
  it("finds the local report the strict search missed", () => {
    const r = run([art("cuba3.test", "Papa León XIV llama al diálogo entre EE.UU. y Cuba para evitar más sufrimiento", "es")]);
    expect(r.checked.Cuba).toBe(1);
    expect(r.likely.map((l) => l.domain)).toEqual(["cuba3.test"]);
  });
  it("counts a loosely similar English headline from there", () => {
    expect(run([art("cuba4.test", "Pope asks Washington and Havana for talks")]).checked.Cuba).toBe(1);
  });
  it("proves nothing without the story's words in other languages", () => {
    expect(run([], { ...target, terms: undefined }).checked).toEqual({});
  });
  it("a find is never forgotten", () => {
    expect(mergeChecked({ Cuba: 3 }, { Cuba: 0, India: 0 })).toEqual({ Cuba: 3, India: 0 });
  });
});

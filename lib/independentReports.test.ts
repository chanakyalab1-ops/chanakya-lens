import { describe, expect, it } from "vitest";
import { searchesFor } from "./anthropic-server";
import { independentReports } from "./research";

const words = (seed: string, n = 80) => Array.from({ length: n }, (_, i) => `${seed}${i}`).join(" ");
const note = (domain: string, text: string) => ({ domain, title: "t", text });
const r = (...notes: ReturnType<typeof note>[]) => ({ notes, past: [], skipped: [] });
const wire = words("wire");

describe("separate reports", () => {
  it("counts the same agency text in two outlets once", () => {
    expect(independentReports([note("a.com", wire), note("b.com", `${wire} ${words("extra", 20)}`)])).toBe(1);
    expect(independentReports([note("a.com", wire), note("b.com", words("own"))])).toBe(2);
    expect(independentReports([note("a.com", wire), note("a.com", words("own"))])).toBe(1);
  });
  it("does not cut searches because of a copy", () => {
    expect(searchesFor(r(note("a.com", wire), note("b.com", wire)), 3)).toBe(3);
    expect(searchesFor(r(note("a.com", wire), note("b.com", words("own"))), 3)).toBe(2);
  });
});

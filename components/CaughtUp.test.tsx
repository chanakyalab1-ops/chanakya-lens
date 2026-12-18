import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import CaughtUp from "./CaughtUp";

describe("CaughtUp", () => {
  it("says the reader is caught up and offers next steps", () => {
    const html = renderToString(<CaughtUp />);
    expect(html).toContain("caught up");
    expect(html).toContain('href="/digest"');
    expect(html).toContain('href="/regions"');
    expect(html).toContain('href="/off-lens"');
  });
  it("names the time window when there is one", () => {
    expect(renderToString(<CaughtUp windowLabel="last 24 hours" />)).toContain("from the last 24 hours");
  });
});

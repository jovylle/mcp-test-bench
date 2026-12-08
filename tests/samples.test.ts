import { describe, expect, it } from "vitest";
import { SAMPLES } from "../src/samples";
import { validateServerUrl } from "../src/url";

describe("SAMPLES", () => {
  it("lists https servers with unique ids and a tool to try", () => {
    expect(SAMPLES.length).toBeGreaterThan(0);
    expect(new Set(SAMPLES.map((s) => s.id)).size).toBe(SAMPLES.length);
    for (const s of SAMPLES) {
      expect(validateServerUrl(s.url).ok).toBe(true);
      expect(s.url.startsWith("https://")).toBe(true);
      expect(s.tryTool.tool).not.toBe("");
      expect(Object.keys(s.tryTool.args).length).toBeGreaterThan(0);
    }
  });
});

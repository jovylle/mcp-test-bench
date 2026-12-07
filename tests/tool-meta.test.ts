import { describe, expect, it } from "vitest";
import { badgesFor, needsConfirmation } from "../src/tool-meta";

describe("tool annotations", () => {
  it("asks for confirmation unless readOnlyHint is true", () => {
    expect(needsConfirmation(undefined)).toBe(true);
    expect(needsConfirmation({})).toBe(true);
    expect(needsConfirmation({ readOnlyHint: false })).toBe(true);
    expect(needsConfirmation({ readOnlyHint: true })).toBe(false);
  });
  it("makes badges from hints", () => {
    expect(badgesFor({ readOnlyHint: true }).map((b) => b.label)).toEqual(["read-only"]);
    expect(badgesFor({ destructiveHint: true })[0]).toMatchObject({ label: "destructive", tone: "danger" });
    expect(badgesFor(undefined)).toEqual([]);
  });
});

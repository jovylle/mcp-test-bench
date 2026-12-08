import { describe, expect, it } from "vitest";
import { formatMs, verdictForConnected, verdictForFailure } from "../src/health";

describe("verdicts", () => {
  it("is healthy when tools exist and ping works", () => {
    expect(verdictForConnected(3, false).verdict).toBe("healthy");
  });
  it("is partial with no tools or a failed ping", () => {
    expect(verdictForConnected(0, false).verdict).toBe("partial");
    expect(verdictForConnected(3, true).verdict).toBe("partial");
  });
  it("maps failures", () => {
    expect(verdictForFailure("auth").verdict).toBe("auth");
    expect(verdictForFailure("cors").verdict).toBe("cors");
    expect(verdictForFailure("network").verdict).toBe("down");
    expect(verdictForFailure("protocol").verdict).toBe("down");
  });
  it("formats milliseconds", () => {
    expect(formatMs(12.6)).toBe("13 ms");
  });
});

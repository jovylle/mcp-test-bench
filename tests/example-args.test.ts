import { describe, expect, it } from "vitest";
import { exampleArguments } from "../src/example-args";

describe("exampleArguments", () => {
  it("makes sample values for required fields only", () => {
    const schema = {
      type: "object",
      properties: {
        q: { type: "string" },
        n: { type: "integer", minimum: 5 },
        on: { type: "boolean" },
        mode: { enum: ["a", "b"] },
        opt: { type: "string" },
      },
      required: ["q", "n", "on", "mode"],
    };
    expect(exampleArguments(schema)).toEqual({ q: "test", n: 5, on: false, mode: "a" });
  });
  it("uses a declared default", () => {
    expect(exampleArguments({ type: "object", properties: { sides: { type: "integer", default: 6 } }, required: ["sides"] })).toEqual({ sides: 6 });
  });
  it("returns an empty object when nothing is required", () => {
    expect(exampleArguments({ type: "object", properties: {} })).toEqual({});
  });
  it("gives up on a required object or array", () => {
    expect(exampleArguments({ type: "object", properties: { tags: { type: "array", items: { type: "string" } } }, required: ["tags"] })).toBeUndefined();
    expect(exampleArguments({ type: "object", additionalProperties: true })).toBeUndefined();
  });
});

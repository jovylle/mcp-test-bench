import { describe, expect, it } from "vitest";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { countBySeverity, lintTools, schemaDepth } from "../src/lint";

const tool = (over: Partial<Tool> & { name: string }): Tool => ({
  description: "Returns the current weather for a city, newest reading first.",
  inputSchema: { type: "object", properties: { city: { type: "string", description: "City name" } }, required: ["city"] },
  annotations: { readOnlyHint: true },
  ...over,
}) as Tool;

const rules = (tools: Tool[]) => lintTools(tools).map((f) => `${f.tool ?? "-"}:${f.rule}`);

describe("lintTools", () => {
  it("passes a well-formed read-only tool", () => {
    expect(lintTools([tool({ name: "get_weather" })])).toEqual([]);
  });
  it("flags missing and short descriptions", () => {
    expect(rules([tool({ name: "a", description: "" })])).toContain("a:no-description");
    expect(rules([tool({ name: "b", description: "Gets it" })])).toContain("b:short-description");
    expect(rules([tool({ name: "c", description: "x".repeat(1200) })])).toContain("c:long-description");
  });
  it("flags undocumented parameters", () => {
    const t = tool({ name: "q", inputSchema: { type: "object", properties: { a: { type: "string" }, b: { type: "string", description: "ok" } } } });
    const f = lintTools([t]).find((x) => x.rule === "param-description");
    expect(f?.message).toMatch(/1 of 2/);
  });
  it("flags a bad name and a non-object schema", () => {
    expect(rules([tool({ name: "my tool!" })])).toContain("my tool!:name-chars");
    expect(rules([tool({ name: "z", inputSchema: { type: "string" } as never })])).toContain("z:schema-type");
  });
  it("flags duplicates", () => {
    expect(rules([tool({ name: "d" }), tool({ name: "d" })])).toContain("d:duplicate-name");
  });
  it("handles annotations", () => {
    expect(rules([tool({ name: "get_x", annotations: undefined })])).toContain("get_x:no-readonly-hint");
    const write = lintTools([tool({ name: "delete_user", annotations: undefined })]);
    expect(write.find((f) => f.rule === "no-readonly-hint")?.severity).toBe("tip");
    expect(write.map((f) => f.rule)).toContain("no-destructive-hint");
    expect(rules([tool({ name: "delete_user", annotations: { readOnlyHint: true } })])).toContain("delete_user:readonly-mismatch");
    expect(rules([tool({ name: "delete_user", annotations: { readOnlyHint: false, destructiveHint: true } })])).toEqual([]);
  });
  it("flags composition and deep nesting", () => {
    const comp = tool({ name: "c", inputSchema: { type: "object", properties: { v: { oneOf: [{ type: "string" }, { type: "number" }], description: "d" } } } });
    expect(rules([comp])).toContain("c:schema-composition");
    const deep = { type: "object", properties: { a: { type: "object", properties: { b: { type: "object", properties: { c: { type: "string" } } } } } } };
    expect(schemaDepth(deep)).toBe(4);
    expect(rules([tool({ name: "n", inputSchema: deep as never })])).toContain("n:schema-depth");
  });
  it("counts by severity", () => {
    const c = countBySeverity(lintTools([tool({ name: "a", description: "" })]));
    expect(c.error).toBe(1);
  });
});

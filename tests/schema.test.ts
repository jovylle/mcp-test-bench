import { describe, expect, it } from "vitest";
import { buildArguments, schemaToForm } from "../src/schema";

const schema = {
  type: "object",
  properties: {
    name: { type: "string", description: "Who" },
    count: { type: "integer", minimum: 1, maximum: 10 },
    ratio: { type: "number" },
    loud: { type: "boolean" },
    mode: { type: "string", enum: ["a", "b"] },
    tags: { type: "array", items: { type: "string" } },
    either: { anyOf: [{ type: "string" }, { type: "number" }] },
  },
  required: ["name", "count"],
};

describe("schemaToForm", () => {
  const model = schemaToForm(schema);
  const kind = (n: string) => model.fields.find((f) => f.name === n)?.kind;

  it("maps types to field kinds", () => {
    expect(kind("name")).toBe("string");
    expect(kind("count")).toBe("integer");
    expect(kind("ratio")).toBe("number");
    expect(kind("loud")).toBe("boolean");
    expect(kind("mode")).toBe("enum");
    expect(kind("tags")).toBe("json");
    expect(kind("either")).toBe("string");
  });
  it("keeps required flags, descriptions, enum values and bounds", () => {
    expect(model.fields.find((f) => f.name === "name")).toMatchObject({ required: true, description: "Who" });
    expect(model.fields.find((f) => f.name === "mode")?.enumValues).toEqual(["a", "b"]);
    expect(model.fields.find((f) => f.name === "count")).toMatchObject({ minimum: 1, maximum: 10 });
  });
  it("gives an empty form for an empty object schema", () => {
    expect(schemaToForm({ type: "object", properties: {} })).toEqual({ fields: [], wholeObjectJson: false });
  });
  it("falls back to whole-object JSON when no properties are declared but input is open", () => {
    expect(schemaToForm({ type: "object", additionalProperties: true }).wholeObjectJson).toBe(true);
    expect(schemaToForm(undefined).wholeObjectJson).toBe(false);
  });
  it("shows a union that includes a string as a text box, and other unions as JSON", () => {
    const m = schemaToForm({
      type: "object",
      properties: {
        repo: { anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] },
        mix: { anyOf: [{ type: "number" }, { type: "boolean" }] },
      },
    });
    expect(m.fields.map((f) => f.kind)).toEqual(["string", "json"]);
  });
  it("treats non-string enums as raw JSON", () => {
    expect(schemaToForm({ type: "object", properties: { n: { enum: [1, 2] } } }).fields[0]?.kind).toBe("json");
  });
});

describe("buildArguments", () => {
  const model = schemaToForm(schema);

  it("builds typed arguments and drops empty optional fields", () => {
    const r = buildArguments(model, { name: "x", count: "3", ratio: "", loud: "true", mode: "b", tags: '["p","q"]', either: "" });
    expect(r).toEqual({ ok: true, args: { name: "x", count: 3, loud: true, mode: "b", tags: ["p", "q"] } });
  });
  it("reports missing required fields", () => {
    const r = buildArguments(model, {});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["count", "name"]);
  });
  it("validates integers, bounds, numbers and JSON", () => {
    const r = buildArguments(model, { name: "x", count: "2.5", ratio: "abc", tags: "[oops" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["count", "ratio", "tags"]);
    const high = buildArguments(model, { name: "x", count: "11" });
    expect(high.ok).toBe(false);
  });
  it("rejects an enum value outside the list", () => {
    const r = buildArguments(model, { name: "x", count: "1", mode: "z" });
    expect(r.ok).toBe(false);
  });
  it("parses the whole-object JSON box and rejects non-objects", () => {
    const open = schemaToForm({ type: "object", additionalProperties: true });
    expect(buildArguments(open, {}, '{"a":1}')).toEqual({ ok: true, args: { a: 1 } });
    expect(buildArguments(open, {}, "[1]").ok).toBe(false);
    expect(buildArguments(open, {}, "{bad").ok).toBe(false);
    expect(buildArguments(open, {}, "")).toEqual({ ok: true, args: {} });
  });
});

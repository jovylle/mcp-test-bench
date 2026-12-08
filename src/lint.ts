import type { Tool } from "@modelcontextprotocol/sdk/types.js";

export type Severity = "error" | "warn" | "tip";

export interface Finding {
  tool?: string;
  severity: Severity;
  rule: string;
  message: string;
}

type Schema = Record<string, unknown>;
const isObject = (v: unknown): v is Schema => typeof v === "object" && v !== null && !Array.isArray(v);

const WRITE_WORDS = /(^|[_-])(delete|remove|drop|destroy|write|create|update|insert|send|post|set|reset|kill|deploy|publish)([_-]|$)/i;
const READ_WORDS = /^(get|list|read|search|find|fetch|query|show|describe|lookup|check)([_-]|[A-Z]|$)/;

/** Deepest nesting of object properties. A flat schema is 1. */
export function schemaDepth(schema: unknown, depth = 1): number {
  if (!isObject(schema)) return depth - 1;
  let max = depth;
  if (isObject(schema.properties)) {
    for (const sub of Object.values(schema.properties)) max = Math.max(max, schemaDepth(sub, depth + 1));
  }
  if (isObject(schema.items)) max = Math.max(max, schemaDepth(schema.items, depth + 1));
  return max;
}

function usesComposition(schema: unknown): boolean {
  if (Array.isArray(schema)) return schema.some(usesComposition);
  if (!isObject(schema)) return false;
  if ("oneOf" in schema || "allOf" in schema || "$ref" in schema || "if" in schema) return true;
  return Object.values(schema).some(usesComposition);
}

/** Checks on the tool definitions an agent reads. Each rule comes from published MCP tool-design advice. */
export function lintTools(tools: readonly Tool[]): Finding[] {
  const out: Finding[] = [];
  const add = (tool: string | undefined, severity: Severity, rule: string, message: string) =>
    out.push({ ...(tool !== undefined ? { tool } : {}), severity, rule, message });

  const seen = new Set<string>();
  for (const t of tools) {
    if (seen.has(t.name)) add(t.name, "error", "duplicate-name", "Two tools share this name.");
    seen.add(t.name);

    if (!/^[A-Za-z0-9_.-]{1,128}$/.test(t.name)) {
      add(t.name, "warn", "name-chars", "Use only letters, digits, underscore, dash and dot, up to 128 characters. Some clients reject other names.");
    } else if (t.name.length > 64) {
      add(t.name, "warn", "name-length", "Names over 64 characters are rejected by some clients.");
    }

    const desc = (t.description ?? "").trim();
    if (desc.length === 0) add(t.name, "error", "no-description", "No description. An agent picks tools by reading it.");
    else if (desc.length < 20) add(t.name, "warn", "short-description", "The description is very short. Say what it does, when to use it and what it returns.");
    else if (desc.length > 1000) add(t.name, "warn", "long-description", "The description is over 1,000 characters. It is sent on every request and costs tokens.");

    const schema = t.inputSchema as Schema;
    if (!isObject(schema) || schema.type !== "object") {
      add(t.name, "error", "schema-type", 'inputSchema must be a JSON Schema with type "object".');
    } else {
      const props = isObject(schema.properties) ? Object.entries(schema.properties) : [];
      const undocumented = props.filter(([, p]) => !isObject(p) || typeof p.description !== "string" || p.description.trim() === "");
      if (props.length > 0 && undocumented.length > 0) {
        add(t.name, "warn", "param-description", `${undocumented.length} of ${props.length} parameters have no description: ${undocumented.map(([n]) => n).join(", ")}.`);
      }
      if (usesComposition(schema)) add(t.name, "warn", "schema-composition", "Uses oneOf, allOf, if or $ref. Support for these varies between clients. A flat schema is more portable.");
      if (schemaDepth(schema) > 3) add(t.name, "tip", "schema-depth", "Parameters are nested more than two levels deep. Flat inputs are easier for models to fill in.");
    }

    const ann = t.annotations;
    if (ann?.readOnlyHint === undefined) {
      const looksRead = READ_WORDS.test(t.name);
      add(
        t.name,
        looksRead ? "warn" : "tip",
        "no-readonly-hint",
        looksRead
          ? "Looks like a read tool but readOnlyHint is not set. Clients treat it as a write and ask for confirmation each time."
          : "readOnlyHint is not set, so clients assume the tool can change things.",
      );
    } else if (ann.readOnlyHint === true && WRITE_WORDS.test(t.name)) {
      add(t.name, "warn", "readonly-mismatch", "Marked read-only, but the name suggests it changes something.");
    }
    if (ann?.readOnlyHint !== true && ann?.destructiveHint === undefined && WRITE_WORDS.test(t.name)) {
      add(t.name, "tip", "no-destructive-hint", "Says nothing about whether it is destructive. Set destructiveHint so clients know how careful to be.");
    }
  }

  if (tools.length > 30) add(undefined, "tip", "many-tools", `${tools.length} tools. Long tool lists make it harder for a model to pick the right one.`);
  return out;
}

export function countBySeverity(findings: readonly Finding[]): Record<Severity, number> {
  const c: Record<Severity, number> = { error: 0, warn: 0, tip: 0 };
  for (const f of findings) c[f.severity]++;
  return c;
}

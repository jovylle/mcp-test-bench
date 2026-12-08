import { schemaToForm, type Field } from "./schema";

function exampleFor(f: Field): unknown {
  if (f.defaultValue !== undefined && f.kind !== "json") {
    if (f.kind === "number" || f.kind === "integer") return Number(f.defaultValue);
    if (f.kind === "boolean") return f.defaultValue === "true";
    return f.defaultValue;
  }
  switch (f.kind) {
    case "string":
      return "test";
    case "enum":
      return f.enumValues?.[0];
    case "boolean":
      return false;
    case "number":
    case "integer":
      return f.minimum ?? 1;
    case "json":
      return undefined;
  }
}

/**
 * Sample arguments for a tool, covering required parameters only.
 * Returns undefined when a required parameter has a shape we cannot make up (object, array, union).
 */
export function exampleArguments(inputSchema: unknown): Record<string, unknown> | undefined {
  const model = schemaToForm(inputSchema);
  if (model.wholeObjectJson) return undefined;
  const args: Record<string, unknown> = {};
  for (const f of model.fields) {
    if (!f.required) continue;
    const v = exampleFor(f);
    if (v === undefined || (typeof v === "number" && !Number.isFinite(v))) return undefined;
    args[f.name] = v;
  }
  return args;
}

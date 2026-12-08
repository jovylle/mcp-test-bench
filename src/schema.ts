/** Maps a tool's JSON Schema inputSchema to form fields, and form values back to call arguments. */

export type FieldKind = "string" | "number" | "integer" | "boolean" | "enum" | "json";

export interface Field {
  name: string;
  kind: FieldKind;
  required: boolean;
  description?: string;
  enumValues?: string[];
  defaultValue?: string;
  minimum?: number;
  maximum?: number;
}

export interface FormModel {
  fields: Field[];
  /** True when the schema declares no properties but accepts arbitrary input, so one raw JSON box is shown. */
  wholeObjectJson: boolean;
}

type Schema = Record<string, unknown>;

const isObject = (v: unknown): v is Schema => typeof v === "object" && v !== null && !Array.isArray(v);

function defaultToString(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  return typeof v === "string" ? v : JSON.stringify(v);
}

export function fieldFromSchema(name: string, schema: unknown, required: boolean): Field {
  const s = isObject(schema) ? schema : {};
  const base = {
    name,
    required,
    ...(typeof s.description === "string" ? { description: s.description } : {}),
    ...(defaultToString(s.default) !== undefined ? { defaultValue: defaultToString(s.default) as string } : {}),
  };

  if (Array.isArray(s.enum) && s.enum.length > 0 && s.enum.every((v) => typeof v === "string")) {
    return { ...base, kind: "enum", enumValues: s.enum as string[] };
  }

  // A union that includes a plain string (for example string or array of strings) is shown as a text box.
  const union = [s.anyOf, s.oneOf].find(Array.isArray) as unknown[] | undefined;
  if (union?.some((b) => isObject(b) && b.type === "string" && b.enum === undefined)) {
    return { ...base, kind: "string" };
  }

  const bounds = {
    ...(typeof s.minimum === "number" ? { minimum: s.minimum } : {}),
    ...(typeof s.maximum === "number" ? { maximum: s.maximum } : {}),
  };

  switch (s.type) {
    case "string":
      return { ...base, kind: "string" };
    case "number":
      return { ...base, kind: "number", ...bounds };
    case "integer":
      return { ...base, kind: "integer", ...bounds };
    case "boolean":
      return { ...base, kind: "boolean" };
    default:
      // object, array, union types, anyOf/oneOf, $ref, or no type: let the user type JSON.
      return { ...base, kind: "json" };
  }
}

export function schemaToForm(inputSchema: unknown): FormModel {
  const s = isObject(inputSchema) ? inputSchema : {};
  const props = isObject(s.properties) ? s.properties : undefined;

  if (!props) {
    const open = s.additionalProperties === true || (isObject(s.additionalProperties)) || (s.type !== undefined && s.type !== "object");
    return { fields: [], wholeObjectJson: open };
  }

  const required = new Set(Array.isArray(s.required) ? s.required.filter((r): r is string => typeof r === "string") : []);
  const fields = Object.entries(props).map(([name, sub]) => fieldFromSchema(name, sub, required.has(name)));
  return { fields, wholeObjectJson: false };
}

export type BuildResult =
  | { ok: true; args: Record<string, unknown> }
  | { ok: false; errors: Record<string, string> };

/** Convert raw form strings into a typed arguments object. Empty optional fields are left out. */
export function buildArguments(
  model: FormModel,
  values: Record<string, string>,
  wholeObjectText = "",
): BuildResult {
  const errors: Record<string, string> = {};
  let args: Record<string, unknown> = {};

  if (model.wholeObjectJson && wholeObjectText.trim()) {
    try {
      const parsed: unknown = JSON.parse(wholeObjectText);
      if (!isObject(parsed)) errors["(arguments)"] = "Arguments must be a JSON object.";
      else args = parsed;
    } catch (e) {
      errors["(arguments)"] = `Invalid JSON: ${(e as Error).message}`;
    }
  }

  for (const f of model.fields) {
    const raw = (values[f.name] ?? "").toString();
    const empty = f.kind === "string" ? raw === "" : raw.trim() === "";
    if (empty) {
      if (f.required) errors[f.name] = "Required.";
      continue;
    }
    switch (f.kind) {
      case "string":
        args[f.name] = raw;
        break;
      case "enum":
        if (!f.enumValues?.includes(raw)) errors[f.name] = "Pick one of the listed values.";
        else args[f.name] = raw;
        break;
      case "boolean":
        if (raw !== "true" && raw !== "false") errors[f.name] = "Choose true or false.";
        else args[f.name] = raw === "true";
        break;
      case "number":
      case "integer": {
        const n = Number(raw);
        if (!Number.isFinite(n)) errors[f.name] = "Enter a number.";
        else if (f.kind === "integer" && !Number.isInteger(n)) errors[f.name] = "Enter a whole number.";
        else if (f.minimum !== undefined && n < f.minimum) errors[f.name] = `Must be at least ${f.minimum}.`;
        else if (f.maximum !== undefined && n > f.maximum) errors[f.name] = `Must be at most ${f.maximum}.`;
        else args[f.name] = n;
        break;
      }
      case "json":
        try {
          args[f.name] = JSON.parse(raw);
        } catch (e) {
          errors[f.name] = `Invalid JSON: ${(e as Error).message}`;
        }
        break;
    }
  }

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, args };
}

import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { h, json } from "../dom";
import { buildArguments, schemaToForm, type Field, type FormModel } from "../schema";
import { badgesFor, needsConfirmation } from "../tool-meta";
import { toolTokens } from "../tokens";
import type { Finding } from "../lint";
import { rpcBody, toCurl } from "../curl";
import { classifyError } from "../errors";
import { copyButton } from "./copy";
import { resultView } from "./result";
import type { Ctx } from "./ctx";

export interface Hint {
  tool: string;
  args: Record<string, string>;
}

type Input = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function fieldInput(f: Field): Input {
  const id = `f-${Math.random().toString(36).slice(2)}`;
  switch (f.kind) {
    case "enum": {
      const sel = h("select", { id }, ...(f.required ? [] : [h("option", { value: "" }, "(unset)")]), ...f.enumValues!.map((v) => h("option", { value: v }, v)));
      sel.value = f.defaultValue ?? (f.required ? f.enumValues![0]! : "");
      return sel;
    }
    case "boolean": {
      const sel = h("select", { id }, h("option", { value: "" }, "(unset)"), h("option", { value: "true" }, "true"), h("option", { value: "false" }, "false"));
      sel.value = f.defaultValue ?? "";
      return sel;
    }
    case "number":
    case "integer": {
      const i = h("input", { id, type: "number", step: f.kind === "integer" ? "1" : "any" });
      if (f.minimum !== undefined) i.min = String(f.minimum);
      if (f.maximum !== undefined) i.max = String(f.maximum);
      i.value = f.defaultValue ?? "";
      return i;
    }
    case "json": {
      const t = h("textarea", { id, rows: "3", spellcheck: "false", placeholder: "JSON value" });
      t.value = f.defaultValue ?? "";
      return t;
    }
    default: {
      const i = h("input", { id, type: "text" });
      i.value = f.defaultValue ?? "";
      return i;
    }
  }
}

export function toolCard(ctx: Ctx, tool: Tool, findings: readonly Finding[], hint?: Hint): HTMLElement {
  const model: FormModel = schemaToForm(tool.inputSchema);
  const prefill = hint && hint.tool === tool.name ? hint.args : undefined;
  const inputs = new Map<string, Input>();

  const fieldRows = model.fields.map((f) => {
    const input = fieldInput(f);
    if (prefill?.[f.name] !== undefined) input.value = prefill[f.name] as string;
    inputs.set(f.name, input);
    return h(
      "label",
      { class: "field" },
      h("span", { class: "field-name" }, f.name, f.required ? h("em", {}, " *") : null, h("small", {}, ` ${f.kind}`)),
      f.description ? h("span", { class: "hint" }, f.description) : null,
      input,
      h("span", { class: "field-error", "data-error-for": f.name }),
    );
  });
  const wholeBox = model.wholeObjectJson
    ? h("textarea", { rows: "4", spellcheck: "false", placeholder: '{"key": "value"}', "aria-label": "Arguments as JSON" })
    : null;

  const output = h("div", { class: "output", "aria-live": "polite" });
  const tools = h("div", { class: "output-tools" });
  const callBtn = h("button", { type: "submit", class: "primary" }, "Call tool");

  const readValues = () => {
    const values: Record<string, string> = {};
    for (const [name, el] of inputs) values[name] = el.value;
    return buildArguments(model, values, wholeBox?.value ?? "");
  };

  const form = h(
    "form",
    {
      onsubmit: async (e) => {
        e.preventDefault();
        form.querySelectorAll(".field-error").forEach((n) => (n.textContent = ""));
        const built = readValues();
        if (!built.ok) {
          for (const [name, msg] of Object.entries(built.errors)) {
            const slot = form.querySelector(`[data-error-for="${CSS.escape(name)}"]`);
            if (slot) slot.textContent = msg;
          }
          output.className = "output error";
          output.replaceChildren(h("strong", {}, "Fix the highlighted fields."), ...(built.errors["(arguments)"] ? [h("p", {}, built.errors["(arguments)"])] : []));
          return;
        }
        if (needsConfirmation(tool.annotations)) {
          const why = tool.annotations?.destructiveHint ? "It is marked destructive." : "It is not marked read-only, so it may change something.";
          if (!confirm(`Call "${tool.name}" on this server?\n${why}`)) return;
        }
        callBtn.disabled = true;
        output.className = "output";
        tools.replaceChildren();
        output.replaceChildren(h("em", {}, "Calling…"));
        const t0 = performance.now();
        try {
          const result = await ctx.session().client.callTool({ name: tool.name, arguments: built.args });
          const ms = performance.now() - t0;
          output.className = `output ${result.isError ? "error" : "ok"}`;
          output.replaceChildren(resultView(result, ms));
          tools.replaceChildren(
            copyButton("Copy result", () => json(result)),
            copyButton("Copy as curl", () =>
              toCurl({
                url: ctx.url(),
                method: "tools/call",
                params: { name: tool.name, arguments: built.args },
                ...(ctx.session().health.sessionId ? { sessionId: ctx.session().health.sessionId as string } : {}),
                ...(ctx.session().health.protocolVersion ? { protocolVersion: ctx.session().health.protocolVersion as string } : {}),
                usesToken: ctx.usesToken(),
              }),
            ),
            copyButton("Copy JSON-RPC body", () => rpcBody("tools/call", { name: tool.name, arguments: built.args })),
          );
        } catch (err) {
          const c = classifyError(err);
          output.className = "output error";
          output.replaceChildren(h("strong", {}, c.title), h("p", {}, c.message));
        } finally {
          callBtn.disabled = false;
        }
      },
    },
    ...fieldRows,
    wholeBox ? h("label", { class: "field" }, h("span", { class: "field-name" }, "Arguments (JSON)"), wholeBox, h("span", { class: "field-error", "data-error-for": "(arguments)" })) : null,
    model.fields.length === 0 && !wholeBox ? h("p", { class: "hint" }, "This tool takes no arguments.") : null,
    callBtn,
  );

  const badges = badgesFor(tool.annotations).map((b) => h("span", { class: `badge ${b.tone}` }, b.label));
  const unmarked = tool.annotations?.readOnlyHint !== true;
  const issues = findings.filter((f) => f.tool === tool.name && f.severity !== "tip");

  const card = h(
    "details",
    { class: "card", "data-tool": tool.name, open: prefill !== undefined },
    h(
      "summary",
      {},
      h("strong", {}, tool.name),
      ...badges,
      unmarked ? h("span", { class: "badge warn" }, "asks to confirm") : null,
      issues.length ? h("span", { class: "badge warn", title: issues.map((i) => i.message).join("\n") }, `${issues.length} to fix`) : null,
      h("span", { class: "tokens" }, `~${toolTokens(tool)} tokens`),
    ),
    tool.description ? h("p", { class: "desc" }, tool.description) : h("p", { class: "desc missing" }, "No description."),
    issues.length ? h("ul", { class: "findings" }, ...issues.map((i) => h("li", {}, i.message))) : null,
    form,
    output,
    tools,
  );
  return card;
}

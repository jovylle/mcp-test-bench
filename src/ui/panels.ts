import type { Prompt, Resource } from "@modelcontextprotocol/sdk/types.js";
import { h, json } from "../dom";
import type { Session } from "../client";
import { formatMs, verdictForConnected } from "../health";
import { countBySeverity, type Finding } from "../lint";
import { contextCost } from "../tokens";
import { runReadOnlyTests, untestedCount, type TestResult } from "../autotest";
import { buildReport } from "../report";
import { clientSnippets } from "../snippets";
import { classifyError } from "../errors";
import { copyButton } from "./copy";
import { resultView } from "./result";
import type { Ctx } from "./ctx";

const row = (k: string, v: string) => h("tr", {}, h("th", { scope: "row" }, k), h("td", {}, v));

export function healthPanel(s: Session): HTMLElement {
  const v = verdictForConnected(s.tools.length, s.health.pingMs === undefined);
  return h(
    "section",
    { class: "panel health" },
    h("h2", {}, "Health"),
    h("p", {}, h("span", { class: `verdict ${v.verdict}` }, v.label), ` ${v.detail}`),
    h(
      "table",
      {},
      row("initialize", `${formatMs(s.health.initializeMs)}${s.health.protocolVersion ? `, protocol ${s.health.protocolVersion}` : ""}`),
      row("ping", s.health.pingMs !== undefined ? formatMs(s.health.pingMs) : `failed: ${s.health.pingError ?? "no reply"}`),
      row("list", `${formatMs(s.health.listMs)}`),
      row("offers", `${s.tools.length} tools, ${s.resources.length} resources, ${s.prompts.length} prompts`),
      row("capabilities", s.health.capabilities.join(", ") || "none declared"),
      row("session", s.health.sessionId ? "the server uses sessions" : "stateless (no session id)"),
    ),
  );
}

const SEV_LABEL = { error: "Fix", warn: "Improve", tip: "Tip" } as const;

export function checksPanel(s: Session, findings: readonly Finding[]): HTMLElement {
  const counts = countBySeverity(findings);
  const cost = contextCost(s.tools);
  const top = cost.perTool.slice(0, 3);
  return h(
    "section",
    { class: "panel" },
    h("h2", {}, "Tool definition checks"),
    h("p", { class: "hint" }, "What an AI agent sees when it reads this server. These checks run here, with no AI model and no data sent anywhere."),
    h(
      "p",
      { class: "counts" },
      h("span", { class: "count error" }, `${counts.error} to fix`),
      h("span", { class: "count warn" }, `${counts.warn} to improve`),
      h("span", { class: "count tip" }, `${counts.tip} tips`),
    ),
    h(
      "p",
      {},
      h("strong", {}, `About ${cost.total.toLocaleString()} tokens`),
      " to load every tool definition into a model's context, on every conversation.",
      top.length ? ` Heaviest: ${top.map((t) => `${t.name} (${t.tokens})`).join(", ")}.` : "",
    ),
    findings.length
      ? h("ul", { class: "findings" }, ...findings.map((f) => h("li", { class: f.severity }, h("strong", {}, `${SEV_LABEL[f.severity]}: `), f.tool ? h("code", {}, f.tool) : "server", ` ${f.message}`)))
      : h("p", { class: "ok-line" }, "No problems found in the tool definitions."),
  );
}

export function testPanel(
  s: Session,
  onDone: (r: TestResult[]) => void,
): HTMLElement {
  const out = h("div", { class: "test-out" });
  const readOnly = s.tools.filter((t) => t.annotations?.readOnlyHint === true).length;
  const left = untestedCount(s.tools);
  const btn = h("button", { type: "button", class: "primary" }, `Test ${readOnly} read-only tool${readOnly === 1 ? "" : "s"}`);
  if (readOnly === 0) btn.disabled = true;

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    out.replaceChildren(h("em", {}, "Running…"));
    const results = await runReadOnlyTests(
      s.tools,
      (name, args) => s.client.callTool({ name, arguments: args }, undefined, { timeout: 20000 }) as Promise<{ isError?: boolean; content?: unknown }>,
      (done, total) => out.replaceChildren(h("em", {}, `Running… ${done} of ${total}`)),
    );
    const pass = results.filter((r) => r.status === "pass").length;
    out.replaceChildren(
      h("p", {}, h("strong", {}, `${pass} of ${results.length} passed.`), ` ${left} tool${left === 1 ? "" : "s"} not marked read-only ${left === 1 ? "was" : "were"} left alone.`),
      h(
        "table",
        { class: "results-table" },
        h("tr", {}, h("th", {}, "Tool"), h("th", {}, "Result"), h("th", {}, "Time"), h("th", {}, "Detail")),
        ...results.map((r) =>
          h("tr", { class: `t-${r.status}` }, h("td", {}, h("code", {}, r.tool)), h("td", {}, r.status), h("td", {}, r.ms !== undefined ? formatMs(r.ms) : "-"), h("td", {}, r.detail)),
        ),
      ),
    );
    btn.disabled = false;
    onDone(results);
  });

  return h(
    "section",
    { class: "panel" },
    h("h2", {}, "Try every safe tool"),
    h(
      "p",
      { class: "hint" },
      "Calls each tool that is marked read-only once, with made-up sample inputs, and reports pass, fail and time. Tools that are not marked read-only are never called.",
    ),
    btn,
    out,
  );
}

export function reportBar(s: Session, ctx: Ctx, findings: () => readonly Finding[], tests: () => readonly TestResult[] | undefined): HTMLElement {
  const text = () => {
    const t = tests();
    return buildReport({
      url: ctx.url(),
      serverName: s.serverName,
      serverVersion: s.serverVersion,
      health: s.health,
      tools: s.tools,
      resourceCount: s.resources.length,
      promptCount: s.prompts.length,
      findings: findings(),
      ...(t ? { tests: t } : {}),
    });
  };
  return h(
    "section",
    { class: "panel" },
    h("h2", {}, "Share the result"),
    h("p", { class: "hint" }, "A Markdown summary for a bug report or pull request. It has no token and no tool output beyond a short preview."),
    copyButton("Copy report as Markdown", text, "primary"),
  );
}

export function snippetsPanel(s: Session, url: string, usesToken: boolean): HTMLElement {
  return h(
    "section",
    { class: "panel" },
    h("h2", {}, "Use this server in your client"),
    usesToken ? h("p", { class: "hint" }, "Your token is not included. Replace YOUR_TOKEN.") : null,
    ...clientSnippets(s.serverName, url, usesToken).map((sn) =>
      h("div", { class: "snippet" }, h("div", { class: "snippet-head" }, h("strong", {}, sn.label), h("small", {}, ` ${sn.hint}`), copyButton("Copy", () => sn.text)), h("pre", {}, sn.text)),
    ),
  );
}

export function resourceCard(ctx: Ctx, r: Resource): HTMLElement {
  const output = h("div", { class: "output" });
  const btn = h("button", { type: "button", class: "primary" }, "Read");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    output.replaceChildren(h("em", {}, "Reading…"));
    const t0 = performance.now();
    try {
      const res = await ctx.session().client.readResource({ uri: r.uri });
      output.className = "output ok";
      output.replaceChildren(resultView(res, performance.now() - t0));
    } catch (err) {
      const c = classifyError(err);
      output.className = "output error";
      output.replaceChildren(h("strong", {}, c.title), h("p", {}, c.message));
    } finally {
      btn.disabled = false;
    }
  });
  return h("details", { class: "card" }, h("summary", {}, h("strong", {}, r.name), h("small", {}, ` ${r.uri}`)), r.description ? h("p", { class: "desc" }, r.description) : null, btn, output);
}

export function promptCard(ctx: Ctx, p: Prompt): HTMLElement {
  const output = h("div", { class: "output" });
  const argInputs = new Map<string, HTMLInputElement>();
  const rows = (p.arguments ?? []).map((a) => {
    const i = h("input", { type: "text" });
    argInputs.set(a.name, i);
    return h("label", { class: "field" }, h("span", { class: "field-name" }, a.name, a.required ? h("em", {}, " *") : null), a.description ? h("span", { class: "hint" }, a.description) : null, i);
  });
  const btn = h("button", { type: "submit", class: "primary" }, "Get prompt");
  const form = h(
    "form",
    {
      onsubmit: async (e) => {
        e.preventDefault();
        const args: Record<string, string> = {};
        for (const [k, el] of argInputs) if (el.value !== "") args[k] = el.value;
        btn.disabled = true;
        try {
          const res = await ctx.session().client.getPrompt({ name: p.name, arguments: args });
          output.className = "output ok";
          output.replaceChildren(h("pre", {}, json(res)));
        } catch (err) {
          const c = classifyError(err);
          output.className = "output error";
          output.replaceChildren(h("strong", {}, c.title), h("p", {}, c.message));
        } finally {
          btn.disabled = false;
        }
      },
    },
    ...rows,
    btn,
  );
  return h("details", { class: "card" }, h("summary", {}, h("strong", {}, p.name)), p.description ? h("p", { class: "desc" }, p.description) : null, form, output);
}

import "./style.css";
import { h, json } from "./dom";
import { validateServerUrl } from "./url";
import { classifyError } from "./errors";
import { classifyAndDiagnose } from "./diagnose";
import { formatMs, verdictForConnected, verdictForFailure } from "./health";
import { clientSnippets } from "./snippets";
import { connectMcp, type LogEntry, type Session } from "./client";
import { buildArguments, schemaToForm, type Field, type FormModel } from "./schema";
import { badgesFor, needsConfirmation } from "./tool-meta";
import { SAMPLES, type Sample } from "./samples";
import type { Prompt, Resource, Tool } from "@modelcontextprotocol/sdk/types.js";

const app = document.getElementById("app") as HTMLElement;

let session: Session | undefined;
const logEntries: LogEntry[] = [];

const urlInput = h("input", {
  type: "url",
  id: "url",
  placeholder: "https://your-server.example.com/mcp",
  autocomplete: "off",
  spellcheck: "false",
  required: true,
});
const tokenInput = h("input", {
  type: "password",
  id: "token",
  placeholder: "optional bearer token (kept in memory only)",
  autocomplete: "off",
});
const connectBtn = h("button", { type: "submit" }, "Connect");
const status = h("div", { class: "status", role: "status", "aria-live": "polite" });
const results = h("div", { class: "results" });
const logBody = h("div", { class: "log-body" });

// ?url= prefills the field. It never connects by itself.
const prefill = new URLSearchParams(location.search).get("url");
if (prefill) urlInput.value = prefill;

function showStatus(kind: "info" | "error" | "ok", title: string, message = "") {
  status.className = `status ${kind}`;
  status.replaceChildren(...[h("strong", {}, title), ...(message ? [h("p", {}, message)] : [])]);
}

function addLog(entry: LogEntry) {
  logEntries.push(entry);
  logBody.append(
    h(
      "details",
      { class: `log-entry ${entry.direction}` },
      h("summary", {}, `${entry.at.slice(11, 23)}  ${entry.direction === "request" ? "→ request" : "← response"}  ${summaryOf(entry)}`),
      h("pre", {}, json(entry.message)),
    ),
  );
}

function summaryOf(e: LogEntry): string {
  const m = e.message as { method?: string; id?: unknown; error?: unknown };
  return [m.method ?? (m.error ? "error" : "result"), m.id !== undefined ? `#${String(m.id)}` : ""].join(" ").trim();
}

function describeFailure(err: unknown, into: HTMLElement) {
  const c = classifyError(err);
  into.className = "output error";
  into.replaceChildren(h("strong", {}, c.title), h("p", {}, c.message));
}

function fieldInput(f: Field): HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement {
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

function toolCard(tool: Tool, hint?: Sample["tryTool"]): HTMLElement {
  const prefill = hint && hint.tool === tool.name ? hint.args : undefined;
  const model: FormModel = schemaToForm(tool.inputSchema);
  const inputs = new Map<string, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>();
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

  const output = h("div", { class: "output" });
  const callBtn = h("button", { type: "submit" }, "Call tool");
  const badges = badgesFor(tool.annotations).map((b) => h("span", { class: `badge ${b.tone}` }, b.label));
  const unmarked = tool.annotations?.readOnlyHint !== true;

  const form = h(
    "form",
    {
      onsubmit: async (e) => {
        e.preventDefault();
        form.querySelectorAll(".field-error").forEach((n) => (n.textContent = ""));
        const values: Record<string, string> = {};
        for (const [name, el] of inputs) values[name] = el.value;
        const built = buildArguments(model, values, wholeBox?.value ?? "");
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
        output.replaceChildren(h("em", {}, "Calling…"));
        try {
          const result = await session!.client.callTool({ name: tool.name, arguments: built.args });
          output.className = `output ${result.isError ? "error" : "ok"}`;
          output.replaceChildren(h("pre", {}, json(result)));
        } catch (err) {
          describeFailure(err, output);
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

  return h(
    "details",
    { class: "card", open: prefill !== undefined },
    h("summary", {}, h("strong", {}, tool.name), ...badges, unmarked ? h("span", { class: "badge warn" }, "asks to confirm") : null),
    tool.description ? h("p", { class: "desc" }, tool.description) : null,
    form,
    output,
  );
}

function resourceCard(r: Resource): HTMLElement {
  const output = h("div", { class: "output" });
  const btn = h("button", {
    type: "button",
    onclick: async () => {
      btn.disabled = true;
      output.replaceChildren(h("em", {}, "Reading…"));
      try {
        const res = await session!.client.readResource({ uri: r.uri });
        output.className = "output ok";
        output.replaceChildren(h("pre", {}, json(res)));
      } catch (err) {
        describeFailure(err, output);
      } finally {
        btn.disabled = false;
      }
    },
  }, "Read");
  return h("details", { class: "card" }, h("summary", {}, h("strong", {}, r.name), h("small", {}, ` ${r.uri}`)), r.description ? h("p", { class: "desc" }, r.description) : null, btn, output);
}

function promptCard(p: Prompt): HTMLElement {
  const output = h("div", { class: "output" });
  const argInputs = new Map<string, HTMLInputElement>();
  const rows = (p.arguments ?? []).map((a) => {
    const i = h("input", { type: "text" });
    argInputs.set(a.name, i);
    return h("label", { class: "field" }, h("span", { class: "field-name" }, a.name, a.required ? h("em", {}, " *") : null), a.description ? h("span", { class: "hint" }, a.description) : null, i);
  });
  const btn = h("button", { type: "submit" }, "Get prompt");
  const form = h("form", {
    onsubmit: async (e) => {
      e.preventDefault();
      const args: Record<string, string> = {};
      for (const [k, el] of argInputs) if (el.value !== "") args[k] = el.value;
      btn.disabled = true;
      try {
        const res = await session!.client.getPrompt({ name: p.name, arguments: args });
        output.className = "output ok";
        output.replaceChildren(h("pre", {}, json(res)));
      } catch (err) {
        describeFailure(err, output);
      } finally {
        btn.disabled = false;
      }
    },
  }, ...rows, btn);
  return h("details", { class: "card" }, h("summary", {}, h("strong", {}, p.name)), p.description ? h("p", { class: "desc" }, p.description) : null, form, output);
}

function healthPanel(s: Session): HTMLElement {
  const v = verdictForConnected(s.tools.length, s.health.pingMs === undefined);
  const row = (step: string, result: string) => h("tr", {}, h("th", { scope: "row" }, step), h("td", {}, result));
  return h(
    "section",
    { class: "health" },
    h("h2", {}, "Health check"),
    h("p", {}, h("span", { class: `verdict ${v.verdict}` }, v.label), ` ${v.detail}`),
    h(
      "table",
      {},
      row("initialize", `${formatMs(s.health.initializeMs)}${s.health.protocolVersion ? `, protocol ${s.health.protocolVersion}` : ""}`),
      row("ping", s.health.pingMs !== undefined ? formatMs(s.health.pingMs) : `failed: ${s.health.pingError ?? "no reply"}`),
      row("list", `${formatMs(s.health.listMs)}, ${s.tools.length} tools, ${s.resources.length} resources, ${s.prompts.length} prompts`),
      row("capabilities", s.health.capabilities.join(", ") || "none declared"),
      row("session", s.health.sessionId ? "the server uses sessions" : "stateless (no session id)"),
    ),
  );
}

function snippetsPanel(s: Session, url: string, usesToken: boolean): HTMLElement {
  return h(
    "details",
    { class: "card" },
    h("summary", {}, h("strong", {}, "Use this server in your client")),
    usesToken ? h("p", { class: "hint" }, "Your token is not included. Replace YOUR_TOKEN.") : null,
    ...clientSnippets(s.serverName, url, usesToken).map((sn) => {
      const copy = h("button", {
        type: "button",
        onclick: async () => {
          try {
            await navigator.clipboard.writeText(sn.text);
            copy.textContent = "Copied";
          } catch {
            copy.textContent = "Select and copy by hand";
          }
          setTimeout(() => (copy.textContent = "Copy"), 1500);
        },
      }, "Copy");
      return h("div", { class: "snippet" }, h("div", { class: "snippet-head" }, h("strong", {}, sn.label), h("small", {}, ` ${sn.hint}`), copy), h("pre", {}, sn.text));
    }),
  );
}

function section(title: string, items: HTMLElement[], emptyText: string): HTMLElement {
  return h("section", {}, h("h2", {}, `${title} (${items.length})`), ...(items.length ? items : [h("p", { class: "hint" }, emptyText)]));
}

function renderSession(s: Session, url: string, usesToken: boolean, hint?: Sample["tryTool"]) {
  results.replaceChildren(
    h("div", { class: "server" }, h("strong", {}, s.serverName), h("span", {}, ` v${s.serverVersion}`), h("button", { type: "button", class: "link", onclick: disconnect }, "Disconnect")),
    healthPanel(s),
    section("Tools", s.tools.map((t) => toolCard(t, hint)), "This server offers no tools."),
    section("Resources", s.resources.map(resourceCard), "This server offers no resources."),
    section("Prompts", s.prompts.map(promptCard), "This server offers no prompts."),
    snippetsPanel(s, url, usesToken),
  );
}

async function disconnect() {
  const s = session;
  session = undefined;
  results.replaceChildren();
  showStatus("info", "Disconnected.");
  await s?.close().catch(() => {});
}

async function connect(hint?: Sample["tryTool"]) {
  const check = validateServerUrl(urlInput.value);
  if (!check.ok) return showStatus("error", "Check the URL", check.reason);

  connectBtn.disabled = true;
  results.replaceChildren();
  logEntries.length = 0;
  logBody.replaceChildren();
  showStatus("info", "Connecting…");
  try {
    await session?.close().catch(() => {});
    const token = tokenInput.value.trim() || undefined;
    session = await connectMcp({ url: check.url, token, onLog: addLog });
    showStatus("ok", `Connected to ${session.serverName} v${session.serverVersion}`);
    renderSession(session, check.url.href, token !== undefined, hint);
  } catch (err) {
    session = undefined;
    showStatus("info", "Connection failed. Working out why…");
    const c = await classifyAndDiagnose(err, check.url);
    const label = verdictForFailure(c.kind).label;
    showStatus("error", c.title === label ? label : `${label}: ${c.title}`, c.message);
  } finally {
    connectBtn.disabled = false;
  }
}

function sampleCard(sample: Sample): HTMLElement {
  return h(
    "li",
    { class: "sample" },
    h("div", {}, h("strong", {}, sample.name), h("small", {}, ` by ${sample.by}`), h("p", { class: "desc" }, sample.blurb), h("code", {}, sample.url)),
    h(
      "button",
      {
        type: "button",
        onclick: () => {
          urlInput.value = sample.url;
          tokenInput.value = "";
          void connect(sample.tryTool);
        },
      },
      "Try it",
    ),
  );
}

app.append(
  h(
    "section",
    { class: "samples" },
    h("h2", {}, "Try a public server"),
    h("p", { class: "hint" }, "No sign-in needed. Press Try it to connect and open an example call. Your browser talks to these servers directly, and each is run by a third party."),
    h("ul", {}, ...SAMPLES.map(sampleCard)),
  ),
  h("h2", {}, "Test your own server"),
  h(
    "form",
    { class: "connect", onsubmit: (e) => { e.preventDefault(); void connect(); } },
    h("label", {}, "Server URL (Streamable HTTP)", urlInput),
    h("label", {}, "Bearer token (optional)", tokenInput),
    connectBtn,
  ),
  h(
    "details",
    { class: "help" },
    h("summary", {}, "Can't connect?"),
    h("p", {}, "Your server must allow requests from web pages (CORS). It needs to:"),
    h(
      "ul",
      {},
      h("li", {}, "send ", h("code", {}, "Access-Control-Allow-Origin"), " and answer the OPTIONS preflight with a 2xx status"),
      h("li", {}, "allow the headers ", h("code", {}, "Content-Type, Accept, Authorization, Mcp-Protocol-Version, Mcp-Session-Id")),
      h("li", {}, "expose the header ", h("code", {}, "Mcp-Session-Id")),
    ),
    h("p", {}, "Servers on ", h("code", {}, "http://localhost"), " work too, once they send those headers. Remote servers must use https."),
  ),
  status,
  results,
  h(
    "details",
    { class: "log" },
    h("summary", {}, "Raw request / response log"),
    h("button", { type: "button", class: "link", onclick: () => { logEntries.length = 0; logBody.replaceChildren(); } }, "Clear log"),
    logBody,
  ),
  h(
    "footer",
    {},
    "No analytics, no cookies, no storage, no third-party scripts. The token stays in this tab's memory.",
  ),
);

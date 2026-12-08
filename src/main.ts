import "./style.css";
import { h, json } from "./dom";
import { validateServerUrl } from "./url";
import { classifyAndDiagnose } from "./diagnose";
import { verdictForFailure } from "./health";
import { connectMcp, type LogEntry, type Session } from "./client";
import { lintTools, type Finding } from "./lint";
import { SAMPLES, type Sample } from "./samples";
import type { TestResult } from "./autotest";
import type { Ctx } from "./ui/ctx";
import { copyButton } from "./ui/copy";
import { toolCard, type Hint } from "./ui/tool-card";
import { checksPanel, healthPanel, promptCard, reportBar, resourceCard, snippetsPanel, testPanel } from "./ui/panels";

const app = document.getElementById("app") as HTMLElement;

let session: Session | undefined;
let connectedUrl = "";
let usesToken = false;
let findings: Finding[] = [];
let testResults: TestResult[] | undefined;
const logEntries: LogEntry[] = [];

const ctx: Ctx = {
  session: () => {
    if (!session) throw new Error("Not connected");
    return session;
  },
  url: () => connectedUrl,
  usesToken: () => usesToken,
};

const urlInput = h("input", {
  type: "url",
  id: "url",
  placeholder: "https://your-server.example.com/mcp",
  autocomplete: "off",
  spellcheck: "false",
  required: true,
});
const tokenInput = h("input", { type: "password", id: "token", placeholder: "optional, kept in memory only", autocomplete: "off" });
const connectBtn = h("button", { type: "submit", class: "primary" }, "Connect");
const status = h("div", { class: "status", role: "status", "aria-live": "polite" });
const results = h("div", { class: "results" });
const logBody = h("div", { class: "log-body" });

// ?url= prefills the field. It never connects by itself.
const prefill = new URLSearchParams(location.search).get("url");
if (prefill) urlInput.value = prefill;

function showStatus(kind: "info" | "error" | "ok", title: string, message = "") {
  status.className = `status ${kind}`;
  status.replaceChildren(h("strong", {}, title), ...(message ? [h("p", {}, message)] : []));
}

function addLog(entry: LogEntry) {
  logEntries.push(entry);
  const m = entry.message as { method?: string; id?: unknown; error?: unknown };
  const what = [m.method ?? (m.error ? "error" : "result"), m.id !== undefined ? `#${String(m.id)}` : ""].join(" ").trim();
  logBody.append(
    h(
      "details",
      { class: `log-entry ${entry.direction}` },
      h("summary", {}, `${entry.at.slice(11, 23)}  ${entry.direction === "request" ? "→" : "←"}  ${what}`),
      h("pre", {}, json(entry.message)),
    ),
  );
  const count = document.getElementById("log-count");
  if (count) count.textContent = String(logEntries.length);
}

function renderTabs(s: Session, hint?: Hint) {
  const toolList = h("div", { class: "card-list" });
  const filter = h("input", { type: "search", placeholder: `Filter ${s.tools.length} tools by name or description`, "aria-label": "Filter tools" });
  const empty = h("p", { class: "hint", hidden: true }, "No tool matches.");
  const cards = s.tools.map((t) => ({ tool: t, el: toolCard(ctx, t, findings, hint) }));
  toolList.append(...cards.map((c) => c.el));
  filter.addEventListener("input", () => {
    const q = filter.value.trim().toLowerCase();
    let shown = 0;
    for (const c of cards) {
      const hit = !q || c.tool.name.toLowerCase().includes(q) || (c.tool.description ?? "").toLowerCase().includes(q);
      c.el.hidden = !hit;
      if (hit) shown++;
    }
    empty.hidden = shown !== 0;
  });

  const overview = h(
    "div",
    {},
    healthPanel(s),
    checksPanel(s, findings),
    testPanel(s, (r) => (testResults = r)),
    reportBar(s, ctx, () => findings, () => testResults),
    snippetsPanel(s, connectedUrl, usesToken),
  );
  const tabs: { id: string; label: string; count?: number; body: HTMLElement }[] = [
    { id: "overview", label: "Overview", body: overview },
    { id: "tools", label: "Tools", count: s.tools.length, body: h("div", {}, s.tools.length ? filter : null, h("div", {}, empty), s.tools.length ? toolList : h("p", { class: "hint" }, "This server offers no tools.")) },
    { id: "resources", label: "Resources", count: s.resources.length, body: h("div", { class: "card-list" }, ...(s.resources.length ? s.resources.map((r) => resourceCard(ctx, r)) : [h("p", { class: "hint" }, "This server offers no resources.")])) },
    { id: "prompts", label: "Prompts", count: s.prompts.length, body: h("div", { class: "card-list" }, ...(s.prompts.length ? s.prompts.map((p) => promptCard(ctx, p)) : [h("p", { class: "hint" }, "This server offers no prompts.")])) },
    {
      id: "log",
      label: "Log",
      body: h(
        "div",
        {},
        h("p", { class: "hint" }, "Every JSON-RPC message this page sent or received."),
        h("div", { class: "row" }, copyButton("Copy log", () => json(logEntries)), h("button", { type: "button", class: "small", onclick: () => { logEntries.length = 0; logBody.replaceChildren(); const c = document.getElementById("log-count"); if (c) c.textContent = "0"; } }, "Clear")),
        logBody,
      ),
    },
  ];

  const bar = h("div", { class: "tabs", role: "tablist" });
  const panels: HTMLElement[] = [];
  const select = (id: string) => {
    bar.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === id)));
    for (const p of panels) p.hidden = p.dataset.tab !== id;
  };
  for (const t of tabs) {
    const countEl = t.id === "log" ? h("span", { class: "tab-count", id: "log-count" }, String(logEntries.length)) : t.count !== undefined ? h("span", { class: "tab-count" }, String(t.count)) : null;
    bar.append(h("button", { type: "button", role: "tab", "data-tab": t.id, "aria-selected": "false", onclick: () => select(t.id) }, t.label, countEl));
    const panel = h("div", { role: "tabpanel", "data-tab": t.id, hidden: true }, t.body);
    panels.push(panel);
  }
  results.replaceChildren(
    h("div", { class: "server-bar" }, h("strong", {}, s.serverName), h("span", { class: "muted" }, ` v${s.serverVersion}`), h("button", { type: "button", class: "link", onclick: disconnect }, "Disconnect")),
    bar,
    ...panels,
  );
  select(hint ? "tools" : "overview");
}

async function disconnect() {
  const s = session;
  session = undefined;
  results.replaceChildren();
  showStatus("info", "Disconnected.");
  await s?.close().catch(() => {});
}

async function connect(hint?: Hint) {
  const check = validateServerUrl(urlInput.value);
  if (!check.ok) return showStatus("error", "Check the URL", check.reason);

  connectBtn.disabled = true;
  results.replaceChildren();
  logEntries.length = 0;
  logBody.replaceChildren();
  testResults = undefined;
  showStatus("info", "Connecting…");
  try {
    await session?.close().catch(() => {});
    const token = tokenInput.value.trim() || undefined;
    session = await connectMcp({ url: check.url, token, onLog: addLog });
    connectedUrl = check.url.href;
    usesToken = token !== undefined;
    findings = lintTools(session.tools);
    showStatus("ok", `Connected to ${session.serverName} v${session.serverVersion}`);
    renderTabs(session, hint);
    document.querySelector<HTMLDetailsElement>(".samples")?.removeAttribute("open");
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
    "header",
    { class: "top" },
    h("h1", {}, "MCP Test Bench"),
    h("p", { class: "lede" }, "Connect to any MCP server from your browser. See if it is healthy, whether an AI agent can read it well, and try every tool. No sign-up, no install."),
    h("p", { class: "chips" }, h("span", {}, "Runs in your browser"), h("span", {}, "No backend, no tracking"), h("span", {}, "Token stays in memory")),
  ),
  h(
    "form",
    { class: "connect", onsubmit: (e) => { e.preventDefault(); void connect(); } },
    h("div", { class: "connect-row" }, h("label", {}, "Server URL (Streamable HTTP)", urlInput), h("label", {}, "Bearer token", tokenInput), connectBtn),
  ),
  status,
  results,
  h(
    "details",
    { class: "samples", open: true },
    h("summary", {}, h("strong", {}, "No server handy? Try a public one")),
    h("p", { class: "hint" }, "No sign-in needed. Press Try it to connect and open an example call. Your browser talks to these servers directly, and each is run by a third party."),
    h("ul", {}, ...SAMPLES.map(sampleCard)),
  ),
  h(
    "details",
    { class: "help" },
    h("summary", {}, "Can't connect? What your server must allow"),
    h("p", {}, "A web page can only call a server that allows it (CORS). Your server needs to:"),
    h(
      "ul",
      {},
      h("li", {}, "send ", h("code", {}, "Access-Control-Allow-Origin"), " and answer the OPTIONS preflight with a 2xx status"),
      h("li", {}, "allow the headers ", h("code", {}, "Content-Type, Accept, Authorization, Mcp-Protocol-Version, Mcp-Session-Id")),
      h("li", {}, "expose the header ", h("code", {}, "Mcp-Session-Id")),
    ),
    h("p", {}, "Servers on ", h("code", {}, "http://localhost"), " work too, once they send those headers. Remote servers must use https."),
  ),
  h("footer", {}, "No analytics, no cookies, no storage, no third-party scripts. Built by ", h("a", { href: "https://jovylle.com", rel: "noopener" }, "Jovylle"), ". ", h("a", { href: "https://github.com/jovylle/mcp-test-bench", rel: "noopener" }, "Source on GitHub"), "."),
);

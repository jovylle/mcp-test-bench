import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import type { HealthReport } from "./client";
import { countBySeverity, type Finding } from "./lint";
import { formatMs, verdictForConnected } from "./health";
import type { TestResult } from "./autotest";
import { contextCost } from "./tokens";

export interface ReportInput {
  url: string;
  serverName: string;
  serverVersion: string;
  health: HealthReport;
  tools: readonly Tool[];
  resourceCount: number;
  promptCount: number;
  findings: readonly Finding[];
  tests?: readonly TestResult[];
  date?: string;
}

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** Markdown summary of a test run. It carries no token and no tool output beyond a short preview. */
export function buildReport(r: ReportInput): string {
  const v = verdictForConnected(r.tools.length, r.health.pingMs === undefined);
  const counts = countBySeverity(r.findings);
  const cost = contextCost(r.tools);
  const lines: string[] = [
    `# MCP server report: ${r.serverName} v${r.serverVersion}`,
    "",
    `- URL: ${r.url}`,
    `- Date: ${r.date ?? new Date().toISOString().slice(0, 10)}`,
    `- Verdict: **${v.label}**. ${v.detail}`,
    `- Protocol: ${r.health.protocolVersion ?? "unknown"}. Sessions: ${r.health.sessionId ? "yes" : "no (stateless)"}`,
    `- Timing: initialize ${formatMs(r.health.initializeMs)}, ping ${r.health.pingMs !== undefined ? formatMs(r.health.pingMs) : "failed"}, list ${formatMs(r.health.listMs)}`,
    `- Offers: ${r.tools.length} tools, ${r.resourceCount} resources, ${r.promptCount} prompts`,
    `- Context cost: about ${cost.total} tokens to load every tool definition`,
    "",
    `## Tool definition checks`,
    "",
    `${counts.error} errors, ${counts.warn} warnings, ${counts.tip} tips.`,
    "",
  ];
  if (r.findings.length) {
    lines.push("| Severity | Tool | Check | Detail |", "|---|---|---|---|");
    for (const f of r.findings) lines.push(`| ${f.severity} | ${f.tool ?? "(server)"} | ${f.rule} | ${esc(f.message)} |`);
    lines.push("");
  }
  if (r.tests) {
    lines.push("## Read-only tool test", "");
    if (r.tests.length === 0) lines.push("No tool is marked readOnlyHint: true, so nothing was called.", "");
    else {
      lines.push("| Tool | Result | Time | Detail |", "|---|---|---|---|");
      for (const t of r.tests) lines.push(`| ${t.tool} | ${t.status} | ${t.ms !== undefined ? formatMs(t.ms) : "-"} | ${esc(t.detail)} |`);
      lines.push("");
    }
  }
  lines.push("Made with mcp-test-bench. The test ran in the browser and no data went through a third party.");
  return lines.join("\n");
}

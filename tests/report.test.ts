import { describe, expect, it } from "vitest";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { buildReport } from "../src/report";
import { lintTools } from "../src/lint";
import { contextCost, estimateTokens } from "../src/tokens";
import { rpcBody, toCurl } from "../src/curl";

const tools = [{ name: "get_x", description: "", inputSchema: { type: "object", properties: {} } }] as Tool[];

describe("buildReport", () => {
  it("summarises the run and has no token in it", () => {
    const md = buildReport({
      url: "https://example.com/mcp",
      serverName: "demo",
      serverVersion: "1.0",
      health: { initializeMs: 120, pingMs: 30, listMs: 40, protocolVersion: "2025-06-18", capabilities: ["tools"] },
      tools,
      resourceCount: 0,
      promptCount: 0,
      findings: lintTools(tools),
      tests: [{ tool: "get_x", status: "pass", ms: 12, detail: "a|b" }],
      date: "2026-12-08",
    });
    expect(md).toContain("# MCP server report: demo v1.0");
    expect(md).toContain("Verdict: **Healthy**");
    expect(md).toContain("| error | get_x | no-description |");
    expect(md).toContain("| get_x | pass | 12 ms | a\\|b |");
    expect(md).not.toMatch(/Bearer/);
  });
});

describe("tokens", () => {
  it("estimates about four characters per token", () => {
    expect(estimateTokens("abcdefgh")).toBe(2);
    const c = contextCost(tools);
    expect(c.total).toBeGreaterThan(0);
    expect(c.perTool[0]?.name).toBe("get_x");
  });
});

describe("toCurl", () => {
  it("repeats a call and uses a token placeholder", () => {
    const cmd = toCurl({ url: "https://e.com/mcp", method: "tools/call", params: { name: "x", arguments: { a: "it's" } }, sessionId: "s1", usesToken: true });
    expect(cmd).toContain("curl -sS 'https://e.com/mcp'");
    expect(cmd).toContain("Mcp-Session-Id: s1");
    expect(cmd).toContain("Authorization: Bearer YOUR_TOKEN");
    expect(cmd).toContain(`it'\\''s`);
    expect(JSON.parse(rpcBody("ping", {}))).toEqual({ jsonrpc: "2.0", id: 1, method: "ping", params: {} });
  });
});

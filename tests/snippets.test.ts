import { describe, expect, it } from "vitest";
import { clientSnippets, slugName } from "../src/snippets";

describe("slugName", () => {
  it("makes a safe key", () => {
    expect(slugName("Microsoft Learn MCP Server")).toBe("microsoft-learn-mcp-server");
    expect(slugName("../etc; rm -rf")).toBe("etc-rm-rf");
    expect(slugName("!!!")).toBe("my-server");
  });
});

describe("clientSnippets", () => {
  const url = "https://example.com/mcp";
  it("builds the four client configs", () => {
    const s = clientSnippets("Demo", url, false);
    expect(s.map((x) => x.id)).toEqual(["claude-code", "cursor", "vscode", "windsurf"]);
    expect(s[0]?.text).toBe("claude mcp add --transport http demo 'https://example.com/mcp'");
    expect(JSON.parse(s[1]!.text)).toEqual({ mcpServers: { demo: { url } } });
    expect(JSON.parse(s[2]!.text)).toEqual({ servers: { demo: { type: "http", url } } });
    expect(JSON.parse(s[3]!.text)).toEqual({ mcpServers: { demo: { serverUrl: url } } });
  });
  it("uses a placeholder, never a real token", () => {
    const text = clientSnippets("Demo", url, true).map((x) => x.text).join("\n");
    expect(text).toMatch(/YOUR_TOKEN/);
    expect(text).not.toMatch(/secret-value/);
  });
  it("quotes a url with a single quote for the shell", () => {
    expect(clientSnippets("d", "https://e.com/a'b", false)[0]?.text).toContain(`'https://e.com/a'\\''b'`);
  });
});

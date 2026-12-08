/** Public MCP servers that need no sign-in, offered as one-click examples. */
export interface Sample {
  id: string;
  name: string;
  by: string;
  url: string;
  blurb: string;
  /** A tool to open with its form already filled in. The visitor still presses "Call tool". */
  tryTool: { tool: string; args: Record<string, string> };
}

export const SAMPLES: readonly Sample[] = [
  {
    id: "deepwiki",
    name: "DeepWiki",
    by: "Cognition",
    url: "https://mcp.deepwiki.com/mcp",
    blurb: "Generated docs and Q&A for any public GitHub repository.",
    tryTool: { tool: "read_wiki_structure", args: { repoName: "modelcontextprotocol/typescript-sdk" } },
  },
  {
    id: "ms-learn",
    name: "Microsoft Learn",
    by: "Microsoft",
    url: "https://learn.microsoft.com/api/mcp",
    blurb: "Search official Microsoft and Azure documentation and code samples.",
    tryTool: { tool: "microsoft_docs_search", args: { query: "Azure Functions timeout" } },
  },
  {
    id: "gitmcp",
    name: "GitMCP",
    by: "GitMCP",
    url: "https://gitmcp.io/modelcontextprotocol/typescript-sdk",
    blurb: "Turns a GitHub repo into an MCP server. Change the owner/repo in the URL to try another.",
    tryTool: { tool: "search_typescript_sdk_docs", args: { query: "StreamableHTTPClientTransport" } },
  },
  {
    id: "cf-docs",
    name: "Cloudflare Docs",
    by: "Cloudflare",
    url: "https://docs.mcp.cloudflare.com/mcp",
    blurb: "Search the Cloudflare developer documentation.",
    tryTool: { tool: "search_cloudflare_documentation", args: { query: "Workers static assets" } },
  },
];

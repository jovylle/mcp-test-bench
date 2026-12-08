export interface Snippet {
  id: string;
  label: string;
  hint: string;
  text: string;
}

/** A safe config key: letters, digits, dash and underscore only. */
export function slugName(serverName: string): string {
  const s = serverName.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");
  return s || "my-server";
}

const shQuote = (v: string): string => `'${v.replace(/'/g, `'\\''`)}'`;

/**
 * Config for adding the server to common clients. The bearer token is never included.
 * When a token was used, the snippet carries a YOUR_TOKEN placeholder where the client supports headers.
 */
export function clientSnippets(serverName: string, url: string, usesToken: boolean): Snippet[] {
  const name = slugName(serverName);
  const auth = { Authorization: "Bearer YOUR_TOKEN" };
  const json = (v: unknown) => JSON.stringify(v, null, 2);

  return [
    {
      id: "claude-code",
      label: "Claude Code",
      hint: "Run in a terminal.",
      text:
        `claude mcp add --transport http ${name} ${shQuote(url)}` +
        (usesToken ? ` --header ${shQuote("Authorization: Bearer YOUR_TOKEN")}` : ""),
    },
    {
      id: "cursor",
      label: "Cursor",
      hint: "Add to .cursor/mcp.json",
      text: json({ mcpServers: { [name]: { url, ...(usesToken ? { headers: auth } : {}) } } }),
    },
    {
      id: "vscode",
      label: "VS Code",
      hint: "Add to .vscode/mcp.json",
      text: json({ servers: { [name]: { type: "http", url, ...(usesToken ? { headers: auth } : {}) } } }),
    },
    {
      id: "windsurf",
      label: "Windsurf",
      hint: "Add to mcp_config.json",
      text: json({ mcpServers: { [name]: { serverUrl: url, ...(usesToken ? { headers: auth } : {}) } } }),
    },
  ];
}

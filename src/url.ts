export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: string };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Accept https URLs, and http only for localhost. Rejects anything else, and embedded credentials. */
export function validateServerUrl(input: string): UrlCheck {
  const raw = input.trim();
  if (!raw) return { ok: false, reason: "Enter the URL of your MCP server." };

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "That is not a valid URL. Example: https://example.com/mcp" };
  }

  if (url.username || url.password) {
    return { ok: false, reason: "Do not put a username or password in the URL. Use the bearer token field." };
  }
  if (url.protocol === "https:") return { ok: true, url };
  if (url.protocol === "http:") {
    if (LOCAL_HOSTS.has(url.hostname)) return { ok: true, url };
    return { ok: false, reason: "Plain http is only allowed for localhost. Use https for remote servers." };
  }
  return { ok: false, reason: `The ${url.protocol.replace(":", "")} scheme is not supported. Use https.` };
}

import { McpError } from "@modelcontextprotocol/sdk/types.js";
import { StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export type ErrorKind = "cors" | "network" | "auth" | "http" | "protocol" | "unknown";

export interface ClassifiedError {
  kind: ErrorKind;
  title: string;
  message: string;
}

const NETWORK_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "ECONNRESET", "ETIMEDOUT", "EAI_AGAIN"]);

function causeCode(err: unknown): string | undefined {
  let cur: unknown = err;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    const code = (cur as { code?: unknown }).code;
    if (typeof code === "string") return code;
    cur = (cur as { cause?: unknown }).cause;
  }
  return undefined;
}

function isFetchFailure(err: unknown): boolean {
  if (!(err instanceof TypeError)) return false;
  // Chrome: "Failed to fetch". Firefox: "NetworkError when attempting to fetch resource.". Safari: "Load failed".
  return /failed to fetch|networkerror|load failed|fetch failed/i.test(err.message);
}

/**
 * Turn whatever the client threw into a plain-language explanation.
 * A browser hides the real reason for a blocked cross-origin request, so a bare fetch
 * failure is reported as "probably CORS". Under Node the error has a code, so it is exact.
 */
export function classifyError(err: unknown): ClassifiedError {
  const code = causeCode(err);
  if (code && NETWORK_CODES.has(code)) {
    return {
      kind: "network",
      title: "Could not reach the server",
      message: `The connection failed (${code}). Check that the server is running and the URL and port are correct.`,
    };
  }

  if (isFetchFailure(err)) {
    return {
      kind: "cors",
      title: "Probably blocked by CORS",
      message:
        "The browser could not complete the request. The most common reason is CORS: a web page can only talk to a server that sends " +
        "Access-Control-Allow-Origin headers, answers the OPTIONS preflight, allows the headers Content-Type, Accept, Authorization, " +
        "Mcp-Protocol-Version and Mcp-Session-Id, and exposes Mcp-Session-Id. " +
        "The browser does not tell us the exact cause, so it could also be that the server is down, the URL is wrong, " +
        "or an https page is calling a non-local http server. Open the browser console for the exact message.",
    };
  }

  if (err instanceof StreamableHTTPError) {
    const status = err.code;
    if (status === 401 || status === 403) {
      return {
        kind: "auth",
        title: `Not authorized (HTTP ${status})`,
        message: "The server refused the request. Enter a bearer token if the server needs one, and check that it is valid.",
      };
    }
    if (status === 404) {
      return { kind: "http", title: "Not found (HTTP 404)", message: "Nothing answers at that URL. Check the path, it is often /mcp." };
    }
    return { kind: "http", title: `HTTP error${status ? ` ${status}` : ""}`, message: err.message };
  }

  if (err instanceof McpError) {
    return { kind: "protocol", title: `MCP error ${err.code}`, message: err.message };
  }

  if (err instanceof SyntaxError || (err instanceof Error && err.name === "ZodError")) {
    return {
      kind: "protocol",
      title: "The server did not speak MCP",
      message: "The reply could not be parsed as an MCP message. Check that the URL is an MCP endpoint using the Streamable HTTP transport.",
    };
  }

  const message = err instanceof Error ? err.message : String(err);
  return { kind: "unknown", title: "Something went wrong", message };
}

import type { ErrorKind } from "./errors";

export type Verdict = "healthy" | "partial" | "auth" | "cors" | "down";

export interface VerdictInfo {
  verdict: Verdict;
  label: string;
  detail: string;
}

/** Verdict for a server we connected to. Connected but with nothing to call is "partial". */
export function verdictForConnected(toolCount: number, pingFailed: boolean): VerdictInfo {
  if (toolCount === 0) {
    return { verdict: "partial", label: "Partial", detail: "The server speaks MCP but offers no tools." };
  }
  if (pingFailed) {
    return { verdict: "partial", label: "Partial", detail: "The server works but did not answer ping, which the MCP spec requires." };
  }
  return { verdict: "healthy", label: "Healthy", detail: "Handshake, ping and tool listing all succeeded." };
}

/** Verdict for a connection that failed, from the classified error. */
export function verdictForFailure(kind: ErrorKind): VerdictInfo {
  switch (kind) {
    case "auth":
      return { verdict: "auth", label: "Authentication required", detail: "The server answered but wants a valid bearer token." };
    case "cors":
      return { verdict: "cors", label: "Blocked by CORS", detail: "The server is reachable, but it does not allow web pages to call it." };
    default:
      return { verdict: "down", label: "Unreachable or not MCP", detail: "The handshake did not complete." };
  }
}

export const formatMs = (ms: number): string => `${Math.round(ms)} ms`;

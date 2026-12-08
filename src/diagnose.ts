import { classifyError, type ClassifiedError } from "./errors";

export type Reachability = "reachable" | "unreachable";

/**
 * After a fetch failure, tell CORS apart from a server that cannot be reached at all.
 * A no-cors request skips the CORS check. It resolves with an opaque response if the server
 * answered at all, and rejects only when the connection itself failed (DNS, TLS, refused, offline).
 */
export async function probeReachability(
  url: URL,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<Reachability> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    await fetchFn(url.href, { method: "GET", mode: "no-cors", cache: "no-store", credentials: "omit", signal: ctrl.signal });
    return "reachable";
  } catch {
    return "unreachable";
  } finally {
    clearTimeout(timer);
  }
}

const CORS_NEEDS =
  "It must send Access-Control-Allow-Origin, answer the OPTIONS preflight with a 2xx status, allow the headers " +
  "Content-Type, Accept, Authorization, Mcp-Protocol-Version and Mcp-Session-Id, and expose Mcp-Session-Id. " +
  "The browser does not say which of these is missing. The browser console shows the exact message.";

/** Replace the guess "probably CORS" with a firmer answer once reachability is known. */
export function refineWithReachability(c: ClassifiedError, reach: Reachability): ClassifiedError {
  if (c.kind !== "cors") return c;
  if (reach === "reachable") {
    return {
      kind: "cors",
      title: "Blocked by CORS",
      message: `The server answered a plain request, but the browser blocked the real one. ${CORS_NEEDS}`,
    };
  }
  return {
    kind: "network",
    title: "Could not reach the server",
    message:
      "The browser could not connect at all. This is not CORS. Check the URL and port, that the server is running, " +
      "that its certificate is valid for https, and your network connection.",
  };
}

export async function classifyAndDiagnose(err: unknown, url: URL, fetchFn: typeof fetch = fetch): Promise<ClassifiedError> {
  const c = classifyError(err);
  if (c.kind !== "cors") return c;
  return refineWithReachability(c, await probeReachability(url, fetchFn));
}

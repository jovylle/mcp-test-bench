import { describe, expect, it } from "vitest";
import { McpError } from "@modelcontextprotocol/sdk/types.js";
import { StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { classifyError } from "../src/errors";

describe("classifyError", () => {
  it("reports a bare fetch failure as probable CORS", () => {
    for (const msg of ["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"]) {
      const c = classifyError(new TypeError(msg));
      expect(c.kind).toBe("cors");
      expect(c.message).toMatch(/Access-Control-Allow-Origin/);
    }
  });
  it("reports a refused connection as a network error", () => {
    const err = new TypeError("fetch failed", { cause: Object.assign(new Error("x"), { code: "ECONNREFUSED" }) });
    expect(classifyError(err).kind).toBe("network");
  });
  it("classifies HTTP status errors", () => {
    expect(classifyError(new StreamableHTTPError(401, "no")).kind).toBe("auth");
    expect(classifyError(new StreamableHTTPError(403, "no")).kind).toBe("auth");
    expect(classifyError(new StreamableHTTPError(404, "no")).kind).toBe("http");
    expect(classifyError(new StreamableHTTPError(500, "boom")).kind).toBe("http");
  });
  it("classifies MCP and parse errors as protocol", () => {
    expect(classifyError(new McpError(-32601, "Method not found")).kind).toBe("protocol");
    expect(classifyError(new SyntaxError("Unexpected token <")).kind).toBe("protocol");
  });
  it("falls back to unknown", () => {
    const c = classifyError("weird");
    expect(c.kind).toBe("unknown");
    expect(c.message).toBe("weird");
  });
});

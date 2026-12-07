import { describe, expect, it } from "vitest";
import { validateServerUrl } from "../src/url";

describe("validateServerUrl", () => {
  it("accepts https", () => {
    const r = validateServerUrl("https://example.com/mcp");
    expect(r.ok).toBe(true);
  });
  it("accepts http only on localhost", () => {
    expect(validateServerUrl("http://localhost:3000/mcp").ok).toBe(true);
    expect(validateServerUrl("http://127.0.0.1:3000/mcp").ok).toBe(true);
    expect(validateServerUrl("http://[::1]:3000/mcp").ok).toBe(true);
    expect(validateServerUrl("http://example.com/mcp").ok).toBe(false);
  });
  it("rejects empty, malformed and other schemes", () => {
    expect(validateServerUrl("   ").ok).toBe(false);
    expect(validateServerUrl("not a url").ok).toBe(false);
    expect(validateServerUrl("ftp://example.com").ok).toBe(false);
    expect(validateServerUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateServerUrl("file:///etc/passwd").ok).toBe(false);
  });
  it("rejects credentials in the URL", () => {
    const r = validateServerUrl("https://user:pw@example.com/mcp");
    expect(r.ok).toBe(false);
  });
  it("does not treat a lookalike host as localhost", () => {
    expect(validateServerUrl("http://localhost.evil.com/mcp").ok).toBe(false);
  });
});

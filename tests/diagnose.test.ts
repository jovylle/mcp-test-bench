import { describe, expect, it } from "vitest";
import { classifyAndDiagnose, probeReachability, refineWithReachability } from "../src/diagnose";
import { classifyError } from "../src/errors";

const url = new URL("https://example.com/mcp");
const okFetch = (async () => new Response(null)) as typeof fetch;
const failFetch = (async () => {
  throw new TypeError("Failed to fetch");
}) as typeof fetch;

describe("probeReachability", () => {
  it("reports reachable when a no-cors request resolves", async () => {
    let seen: RequestInit | undefined;
    const f = (async (_u: string, init?: RequestInit) => {
      seen = init;
      return new Response(null);
    }) as typeof fetch;
    expect(await probeReachability(url, f)).toBe("reachable");
    expect(seen?.mode).toBe("no-cors");
    expect(seen?.credentials).toBe("omit");
  });
  it("reports unreachable when the request rejects", async () => {
    expect(await probeReachability(url, failFetch)).toBe("unreachable");
  });
  it("gives up after the timeout", async () => {
    const hang = ((_u: string, init?: RequestInit) =>
      new Promise((_r, rej) => init?.signal?.addEventListener("abort", () => rej(new Error("aborted"))))) as typeof fetch;
    expect(await probeReachability(url, hang, 20)).toBe("unreachable");
  });
});

describe("refineWithReachability", () => {
  const guess = classifyError(new TypeError("Failed to fetch"));
  it("confirms CORS when the server is reachable", () => {
    const c = refineWithReachability(guess, "reachable");
    expect(c.kind).toBe("cors");
    expect(c.title).toBe("Blocked by CORS");
    expect(c.message).toMatch(/Mcp-Session-Id/);
  });
  it("turns a guess into a network error when unreachable", () => {
    const c = refineWithReachability(guess, "unreachable");
    expect(c.kind).toBe("network");
    expect(c.message).toMatch(/not CORS/);
  });
  it("leaves other kinds alone", () => {
    const other = classifyError(new SyntaxError("x"));
    expect(refineWithReachability(other, "unreachable")).toBe(other);
  });
});

describe("classifyAndDiagnose", () => {
  it("only probes for fetch failures", async () => {
    let probed = false;
    const f = (async () => {
      probed = true;
      return new Response(null);
    }) as typeof fetch;
    await classifyAndDiagnose(new SyntaxError("x"), url, f);
    expect(probed).toBe(false);
    expect((await classifyAndDiagnose(new TypeError("Failed to fetch"), url, okFetch)).title).toBe("Blocked by CORS");
    expect((await classifyAndDiagnose(new TypeError("Failed to fetch"), url, failFetch)).kind).toBe("network");
  });
});

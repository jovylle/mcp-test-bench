import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { exampleArguments } from "./example-args";

export type TestStatus = "pass" | "fail" | "skipped";

export interface TestResult {
  tool: string;
  status: TestStatus;
  ms?: number;
  detail: string;
  args?: Record<string, unknown>;
}

export type CallFn = (name: string, args: Record<string, unknown>) => Promise<{ isError?: boolean; content?: unknown }>;

/** First text found in a tool result, shortened for display. */
function firstText(result: { content?: unknown }): string {
  const c = Array.isArray(result.content) ? result.content : [];
  const t = c.find((b): b is { text: string } => typeof b === "object" && b !== null && typeof (b as { text?: unknown }).text === "string");
  return (t?.text ?? "").replace(/\s+/g, " ").slice(0, 120);
}

/**
 * Call every tool that declares readOnlyHint: true, once, with made-up arguments.
 * Nothing else is called, so the run cannot change anything on a server that tells the truth.
 */
export async function runReadOnlyTests(
  tools: readonly Tool[],
  call: CallFn,
  onProgress?: (done: number, total: number) => void,
  now: () => number = () => performance.now(),
): Promise<TestResult[]> {
  const candidates = tools.filter((t) => t.annotations?.readOnlyHint === true);
  const results: TestResult[] = [];
  for (const t of candidates) {
    const args = exampleArguments(t.inputSchema);
    if (!args) {
      results.push({ tool: t.name, status: "skipped", detail: "Needs an object or array argument, so no sample could be made. Try it by hand." });
    } else {
      const t0 = now();
      try {
        const r = await call(t.name, args);
        const ms = now() - t0;
        results.push(
          r.isError
            ? { tool: t.name, status: "fail", ms, args, detail: `The tool returned an error: ${firstText(r) || "(no text)"}` }
            : { tool: t.name, status: "pass", ms, args, detail: firstText(r) || "(no text)" },
        );
      } catch (err) {
        results.push({ tool: t.name, status: "fail", ms: now() - t0, args, detail: err instanceof Error ? err.message : String(err) });
      }
    }
    onProgress?.(results.length, candidates.length);
  }
  return results;
}

export function untestedCount(tools: readonly Tool[]): number {
  return tools.filter((t) => t.annotations?.readOnlyHint !== true).length;
}

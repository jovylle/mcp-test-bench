import { describe, expect, it } from "vitest";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { runReadOnlyTests, untestedCount, type CallFn } from "../src/autotest";

const t = (name: string, readOnly: boolean | undefined, required: string[] = [], props: Record<string, unknown> = {}): Tool =>
  ({ name, inputSchema: { type: "object", properties: props, required }, annotations: readOnly === undefined ? undefined : { readOnlyHint: readOnly } }) as Tool;

describe("runReadOnlyTests", () => {
  it("calls only read-only tools and reports pass, fail and skipped", async () => {
    const called: string[] = [];
    const call: CallFn = async (name) => {
      called.push(name);
      if (name === "bad") return { isError: true, content: [{ type: "text", text: "nope" }] };
      if (name === "boom") throw new Error("timeout");
      return { content: [{ type: "text", text: "hello  world" }] };
    };
    const tools = [
      t("ok", true),
      t("bad", true),
      t("boom", true),
      t("needs_obj", true, ["o"], { o: { type: "object" } }),
      t("writer", false),
      t("unknown", undefined),
    ];
    const progress: number[] = [];
    const r = await runReadOnlyTests(tools, call, (d) => progress.push(d));
    expect(called).toEqual(["ok", "bad", "boom"]);
    expect(r.map((x) => `${x.tool}:${x.status}`)).toEqual(["ok:pass", "bad:fail", "boom:fail", "needs_obj:skipped"]);
    expect(r[0]?.detail).toBe("hello world");
    expect(r[1]?.detail).toMatch(/nope/);
    expect(r[2]?.detail).toBe("timeout");
    expect(progress).toEqual([1, 2, 3, 4]);
    expect(untestedCount(tools)).toBe(2);
  });
});

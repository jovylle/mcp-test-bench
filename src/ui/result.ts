import { h, json } from "../dom";
import { formatMs } from "../health";

function prettyText(text: string): string {
  const t = text.trim();
  if (t.startsWith("{") || t.startsWith("[")) {
    try {
      return json(JSON.parse(t));
    } catch {
      /* not JSON, show as is */
    }
  }
  return text;
}

interface Block {
  type?: string;
  text?: string;
  data?: string;
  mimeType?: string;
  uri?: string;
  name?: string;
}

/** Readable view of a tool result: text blocks as text, images as images, then the raw JSON underneath. */
export function resultView(result: unknown, ms?: number): HTMLElement {
  const r = result as { content?: Block[]; contents?: Block[]; messages?: unknown[]; isError?: boolean; structuredContent?: unknown };
  const blocks = r.content ?? r.contents ?? [];
  const parts: HTMLElement[] = [];

  for (const b of blocks) {
    if (typeof b.text === "string") {
      parts.push(h("pre", { class: "text-block" }, prettyText(b.text)));
    } else if (b.type === "image" && typeof b.data === "string" && /^image\/(png|jpeg|gif|webp)$/.test(b.mimeType ?? "")) {
      parts.push(h("img", { class: "result-img", alt: "Image returned by the tool", src: `data:${b.mimeType};base64,${b.data}` }));
    } else if (b.type === "resource_link" || b.uri) {
      parts.push(h("p", {}, "Resource: ", h("code", {}, b.uri ?? b.name ?? "")));
    } else {
      parts.push(h("pre", {}, json(b)));
    }
  }
  if (r.structuredContent !== undefined) {
    parts.push(h("details", {}, h("summary", {}, "Structured content"), h("pre", {}, json(r.structuredContent))));
  }

  return h(
    "div",
    { class: "result" },
    r.isError ? h("strong", { class: "result-error" }, "The tool reported an error") : null,
    ms !== undefined ? h("small", { class: "result-ms" }, `Answered in ${formatMs(ms)}`) : null,
    ...parts,
    h("details", {}, h("summary", {}, "Raw JSON"), h("pre", {}, json(result))),
  );
}

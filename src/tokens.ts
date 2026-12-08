import type { Tool } from "@modelcontextprotocol/sdk/types.js";

/** Rough token count: about four characters per token. Good for comparing, not for billing. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

/** Tokens a client spends loading one tool definition into a model's context. */
export function toolTokens(t: Tool): number {
  const { name, description, inputSchema, annotations } = t;
  return estimateTokens(JSON.stringify({ name, description, inputSchema, annotations }));
}

export function contextCost(tools: readonly Tool[]): { total: number; perTool: { name: string; tokens: number }[] } {
  const perTool = tools.map((t) => ({ name: t.name, tokens: toolTokens(t) })).sort((a, b) => b.tokens - a.tokens);
  return { total: perTool.reduce((n, t) => n + t.tokens, 0), perTool };
}

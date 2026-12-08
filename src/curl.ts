import { slugName } from "./snippets";

export interface RpcCall {
  url: string;
  method: string;
  params: Record<string, unknown>;
  sessionId?: string;
  protocolVersion?: string;
  usesToken: boolean;
}

export function rpcBody(method: string, params: Record<string, unknown>, id = 1): string {
  return JSON.stringify({ jsonrpc: "2.0", id, method, params });
}

const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

/** A curl command that repeats one JSON-RPC call. The token is a placeholder. */
export function toCurl(c: RpcCall): string {
  const headers = [
    "Content-Type: application/json",
    "Accept: application/json, text/event-stream",
    ...(c.protocolVersion ? [`Mcp-Protocol-Version: ${c.protocolVersion}`] : []),
    ...(c.sessionId ? [`Mcp-Session-Id: ${c.sessionId}`] : []),
    ...(c.usesToken ? ["Authorization: Bearer YOUR_TOKEN"] : []),
  ];
  return [`curl -sS ${q(c.url)}`, ...headers.map((h) => `  -H ${q(h)}`), `  -d ${q(rpcBody(c.method, c.params))}`].join(" \\\n");
}

export const fileSafe = (name: string): string => slugName(name);

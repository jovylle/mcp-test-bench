import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/cfworker";
import type { JSONRPCMessage, Prompt, Resource, Tool } from "@modelcontextprotocol/sdk/types.js";

export interface LogEntry {
  at: string;
  direction: "request" | "response";
  message: JSONRPCMessage;
}

export interface HealthReport {
  initializeMs: number;
  /** Undefined when the server rejected ping. */
  pingMs?: number;
  pingError?: string;
  listMs: number;
  protocolVersion?: string;
  sessionId?: string;
  capabilities: string[];
}

export interface Session {
  health: HealthReport;
  client: Client;
  serverName: string;
  serverVersion: string;
  tools: Tool[];
  resources: Resource[];
  prompts: Prompt[];
  close(): Promise<void>;
}

export interface ConnectOptions {
  url: URL;
  /** Bearer token. Kept in memory only and sent as an Authorization header. */
  token?: string;
  onLog?: (entry: LogEntry) => void;
}

/** Transport that reports every JSON-RPC message it sends or receives, for the raw log. */
class LoggingTransport extends StreamableHTTPClientTransport {
  constructor(url: URL, token: string | undefined, private readonly log: (e: LogEntry) => void) {
    super(url, token ? { requestInit: { headers: { Authorization: `Bearer ${token}` } } } : undefined);
    this.onmessage = (message) => this.log({ at: new Date().toISOString(), direction: "response", message });
  }

  override async send(
    message: JSONRPCMessage | JSONRPCMessage[],
    options?: Parameters<StreamableHTTPClientTransport["send"]>[1],
  ): Promise<void> {
    for (const m of Array.isArray(message) ? message : [message]) {
      this.log({ at: new Date().toISOString(), direction: "request", message: m });
    }
    return super.send(message, options);
  }
}

async function listAll<T>(page: (cursor?: string) => Promise<{ items: T[]; next?: string }>): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  do {
    const r = await page(cursor);
    out.push(...r.items);
    cursor = r.next;
  } while (cursor);
  return out;
}

/** Connect, then list tools, resources and prompts. Lists the server does not support come back empty. */
export async function connectMcp(opts: ConnectOptions): Promise<Session> {
  const transport = new LoggingTransport(opts.url, opts.token, opts.onLog ?? (() => {}));
  // The default validator (Ajv) builds code with eval, which the page's CSP forbids. This one does not.
  const client = new Client(
    { name: "mcp-test-bench", version: "0.1.0" },
    { capabilities: {}, jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
  );
  const t0 = performance.now();
  await client.connect(transport);
  const initializeMs = performance.now() - t0;

  let pingMs: number | undefined;
  let pingError: string | undefined;
  const t1 = performance.now();
  try {
    await client.ping();
    pingMs = performance.now() - t1;
  } catch (err) {
    pingError = err instanceof Error ? err.message : String(err);
  }

  const caps = client.getServerCapabilities() ?? {};
  const info = client.getServerVersion();

  const t2 = performance.now();
  const tools = caps.tools
    ? await listAll(async (cursor) => {
        const r = await client.listTools(cursor ? { cursor } : undefined);
        return { items: r.tools, next: r.nextCursor };
      })
    : [];
  const resources = caps.resources
    ? await listAll(async (cursor) => {
        const r = await client.listResources(cursor ? { cursor } : undefined);
        return { items: r.resources, next: r.nextCursor };
      })
    : [];
  const prompts = caps.prompts
    ? await listAll(async (cursor) => {
        const r = await client.listPrompts(cursor ? { cursor } : undefined);
        return { items: r.prompts, next: r.nextCursor };
      })
    : [];

  const listMs = performance.now() - t2;

  return {
    health: {
      initializeMs,
      ...(pingMs !== undefined ? { pingMs } : {}),
      ...(pingError !== undefined ? { pingError } : {}),
      listMs,
      ...(transport.protocolVersion ? { protocolVersion: transport.protocolVersion } : {}),
      ...(transport.sessionId ? { sessionId: transport.sessionId } : {}),
      capabilities: Object.keys(caps),
    },
    client,
    serverName: info?.name ?? "(unnamed server)",
    serverVersion: info?.version ?? "?",
    tools,
    resources,
    prompts,
    close: () => client.close(),
  };
}

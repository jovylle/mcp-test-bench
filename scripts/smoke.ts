// Smoke test: connect to a running MCP server with the same client code as the page,
// list its tools and call magic_8ball. Expects silly-mcp (npm start) unless MCP_URL is set.
import { connectMcp } from "../src/client";
import { classifyError } from "../src/errors";
import { validateServerUrl } from "../src/url";

const target = validateServerUrl(process.env.MCP_URL ?? "http://localhost:3000/mcp");
if (!target.ok) {
  console.error(`FAIL bad URL: ${target.reason}`);
  process.exit(1);
}

let exitCode = 0;
try {
  const session = await connectMcp({ url: target.url });
  console.log(`connected: ${session.serverName} v${session.serverVersion}`);
  console.log(`tools (${session.tools.length}): ${session.tools.map((t) => t.name).join(", ")}`);

  if (!session.tools.some((t) => t.name === "magic_8ball")) throw new Error("magic_8ball not found");
  const result = await session.client.callTool({ name: "magic_8ball", arguments: {} });
  console.log("magic_8ball ->", JSON.stringify(result));
  if (result.isError) throw new Error("magic_8ball returned isError");

  await session.close();
  console.log("OK");
} catch (err) {
  const c = classifyError(err);
  console.error(`FAIL [${c.kind}] ${c.title}: ${c.message}`);
  exitCode = 1;
}
process.exit(exitCode);

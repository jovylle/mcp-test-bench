# mcp-test-bench

Test your MCP server in the browser. Paste the URL of an MCP server, connect, and try its tools, resources and prompts. This is phase 1: an inspector only. No chat, no LLM, no backend.

## Privacy

- The page is static. Your browser connects straight to your MCP server. There is no proxy and no backend, so we never see your URLs, tokens or data.
- No analytics, no logging, no cookies, no localStorage. The bearer token lives in the page's memory and is gone when you close or reload the tab.
- No third-party scripts, CDNs or web fonts. Everything is bundled.
- A strict Content-Security-Policy limits the page to its own files. It can connect to `https:` servers, and to `http:` only on localhost.
- `?url=` fills in the URL field. It never connects on its own.

## What it checks

After a connection the page shows a health check: a verdict (healthy, partial, authentication required, blocked by CORS, unreachable), the time of each step (initialize, ping, list), the protocol version, the server's capabilities and whether it uses sessions. It also gives copy-paste config for Claude Code, Cursor, VS Code and Windsurf, with a `YOUR_TOKEN` placeholder and never your real token.

When the browser blocks a request, the page sends one more request that skips the CORS check. If that gets through, the server is reachable and the real problem is CORS. If it fails too, the server cannot be reached at all.

## Run it

```sh
npm install
npm run dev      # local dev server
npm run build    # type check and build into dist/
npm test         # unit tests (vitest)
npm run smoke    # node check against a running MCP server
```

`dist/` is plain static files. Any static host can serve it.

### Try it without a server of your own

The page lists public servers that need no sign-in, with a one-click "Try it" that connects and opens an example call: DeepWiki, Microsoft Learn, GitMCP and Cloudflare Docs. They are third-party services, so a call goes from the visitor's browser straight to them. The list is in `src/samples.ts`.

To test against a local server, `silly-mcp` works (`npm start` there serves `http://localhost:3000/mcp` and sends CORS headers). `npm run smoke` connects to that URL, lists the tools and calls `magic_8ball`. Set `MCP_URL` to point the smoke test at another server.

## The CORS limit

A web page can only call a server that allows it. Your MCP server must send CORS headers, or the browser blocks the request before we see a reply. The server needs to:

- send `Access-Control-Allow-Origin` (a specific origin or `*`)
- answer the `OPTIONS` preflight request with a 2xx status
- allow the request headers `Content-Type`, `Accept`, `Authorization`, `Mcp-Protocol-Version` and `Mcp-Session-Id`
- expose the response header `Mcp-Session-Id` with `Access-Control-Expose-Headers`

The browser does not say why a cross-origin request failed. When the page sees a bare "Failed to fetch", it reports "probably CORS" and lists the other causes (server down, wrong URL, https page calling non-local http). The browser console has the exact reason.

If you cannot change the server, use the Node-based `npm run smoke`, or wait for phase 3.

## Plan

1. **Inspector (this phase).** Connect, list, call tools with generated forms, raw log.
2. **Chat with bring-your-own key.** Talk to your MCP tools through an LLM, with a key you paste in. The key stays in the browser.
3. **Optional proxy with SSRF guards.** For servers without CORS. Opt-in, with blocks on private and internal addresses.
4. **Shareable links.** Links that prefill a server and a tool call.

## Deploy

Hosted on Cloudflare as a Worker with static assets, at https://mcp-test.uft1.com. Config is in `wrangler.jsonc`.

```sh
npm run deploy   # builds, then runs wrangler deploy (needs wrangler login)
```

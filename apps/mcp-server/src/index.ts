import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildServer } from "./server.js";

const app = express();
app.use(express.json());

/**
 * Single MCP endpoint. Stateless Streamable HTTP (Open Q1 default): a fresh
 * McpServer + transport is built per request with `sessionIdGenerator: undefined`,
 * so there is no session validation. `app.all` handles both POST (requests) and
 * GET (standalone SSE) per the transport contract.
 *
 * Stateful fallback (only if ChatGPT's Apps host requires persistent sessions):
 * construct the transport ONCE with `sessionIdGenerator: () => randomUUID()`
 * (`import { randomUUID } from "node:crypto"`) and route by the `mcp-session-id`
 * header into a per-session transport map.
 */
app.all("/mcp", async (req, res) => {
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

// PORT is the ONLY env value read here — it is not a secret (MCP-06 / T-02-02).
const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`MCP server on http://localhost:${port}/mcp`);
});

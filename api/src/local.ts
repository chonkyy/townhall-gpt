// Local dev server: wraps the Lambda handler on :3001. Vite proxies /api here.
import { createServer } from "node:http";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { readEnvFile } from "./envFile.js";

// Email settings from .env.deploy (git-ignored). Links in local emails point at the Vite dev server.
for (const [k, v] of Object.entries(readEnvFile(new URL("../../.env.deploy", import.meta.url).pathname))) process.env[k] ??= v;
process.env.APP_URL = process.env.LOCAL_APP_URL ?? "http://localhost:5173";
const { handler } = await import("./handler.js");

const PORT = Number(process.env.PORT ?? 3001);

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const url = new URL(req.url ?? "/", "http://localhost");
  const event = {
    rawPath: url.pathname,
    rawQueryString: url.search.slice(1),
    headers: req.headers as Record<string, string>,
    body: Buffer.concat(chunks).toString("utf8"),
    isBase64Encoded: false,
    requestContext: { http: { method: req.method ?? "GET", path: url.pathname } },
  } as unknown as APIGatewayProxyEventV2;
  const out = await handler(event);
  res.writeHead(out.statusCode ?? 200, out.headers as Record<string, string>);
  res.end(out.body ?? "");
}).listen(PORT, () => console.log(`API on http://localhost:${PORT}`));

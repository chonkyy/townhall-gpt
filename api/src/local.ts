// Local dev server: wraps the Lambda handler on :3001. Vite proxies /api here.
import { createServer } from "node:http";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { handler } from "./handler.js";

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

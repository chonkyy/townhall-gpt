import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { BadRequest, chat, validate } from "./chat/chat.js";
import { PRIMARY_MODEL } from "./chat/bedrock.js";
import { CaseError, createCase, getCase } from "./cases/cases.js";

const VERSION = process.env.APP_VERSION ?? "dev";

const json = (statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});
const error = (statusCode: number, code: string, message: string) => json(statusCode, { error: { code, message } });

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  const method = event.requestContext?.http?.method ?? "GET";
  const path = (event.rawPath ?? "/").replace(/\/+$/, "") || "/";

  try {
    if (method === "GET" && path === "/api/health") return json(200, { ok: true, model: PRIMARY_MODEL, version: VERSION });

    if (method === "POST" && path === "/api/chat") {
      let body: unknown;
      try {
        const raw = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : event.body ?? "";
        body = JSON.parse(raw);
      } catch {
        return error(400, "bad_json", "Body must be JSON");
      }
      const { model, toolCalls, ...res } = await chat(validate(body));
      console.log(JSON.stringify({ route: "chat", model, toolCalls, stage: res.caseState.stage, agency: res.caseState.routing?.primary.id }));
      return json(200, res);
    }

    if (method === "POST" && path === "/api/cases") {
      let body: unknown;
      try { body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : event.body ?? ""); }
      catch { return error(400, "bad_json", "Body must be JSON"); }
      const c = await createCase(body);
      console.log(JSON.stringify({ route: "cases.create", ref: c.ref, agency: c.agencyId, category: c.category }));
      return json(201, c);
    }

    const m = path.match(/^\/api\/cases\/([^/]+)$/);
    if (method === "GET" && m) return json(200, await getCase(m[1]));

    return error(404, "not_found", `No route for ${method} ${path}`);
  } catch (err) {
    if (err instanceof CaseError) return error(err.status, err.code, err.message);
    if (err instanceof BadRequest) return error(400, "bad_request", err.message);
    console.error(err);
    return error(502, "upstream", "The assistant is busy right now. Please try again.");
  }
}

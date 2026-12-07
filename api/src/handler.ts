import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { BadRequest, chat, validate } from "./chat/chat.js";
import { PRIMARY_MODEL } from "./chat/bedrock.js";
import { addAgencyEvent, CaseError, createCase, getCase, getForRespond } from "./cases/cases.js";
import { notifyAgency } from "./notify/email.js";
import { createUpload, photoUrls } from "./cases/photos.js";
import type { Case } from "./shared/types.js";

const VERSION = process.env.APP_VERSION ?? "dev";

const json = (statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});
const error = (statusCode: number, code: string, message: string) => json(statusCode, { error: { code, message } });

/** What the /respond page shows: the case as the agency saw it in the email. */
const forAgency = async (c: Case, requested: string | null) => ({
  ref: c.ref, summary: c.summary, category: c.category, subtype: c.subtype, location: c.location, details: c.details,
  createdAt: c.createdAt, status: c.status, agency: c.routing.primary.name, requested,
  closed: c.status === "RESOLVED" || c.status === "REJECTED", lastEvent: c.events.at(-1),
  photoUrls: await photoUrls(c.photos),
});
const withPhotos = async (c: Case): Promise<Case> => ({ ...c, photoUrls: await photoUrls(c.photos) });
const parse = (event: APIGatewayProxyEventV2): unknown =>
  JSON.parse(event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : event.body ?? "");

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
      const email = await notifyAgency(c);  // never throws; a failed email doesn't block the citizen
      console.log(JSON.stringify({ route: "cases.create", ref: c.ref, agency: c.agencyId, category: c.category, channel: c.routing.primary.delivery?.channel, email }));
      return json(201, await withPhotos(c));
    }

    if (method === "POST" && path === "/api/uploads") {
      let body: unknown;
      try { body = parse(event); } catch { return error(400, "bad_json", "Body must be JSON"); }
      return json(201, await createUpload(body));
    }

    const m = path.match(/^\/api\/cases\/([^/]+)$/);
    if (method === "GET" && m) return json(200, await withPhotos(await getCase(m[1])));

    // Agency response links from the case email: /respond/{ref}?s={status}&t={token}
    const r = path.match(/^\/api\/respond\/([^/]+)$/);
    if (method === "GET" && r) {
      const q = new URLSearchParams(event.rawQueryString ?? "");
      return json(200, await forAgency(await getForRespond(r[1], q.get("s"), q.get("t")), q.get("s")));
    }
    const ev = path.match(/^\/api\/cases\/([^/]+)\/events$/);
    if (method === "POST" && ev) {
      let body: unknown;
      try { body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : event.body ?? ""); }
      catch { return error(400, "bad_json", "Body must be JSON"); }
      const c = await addAgencyEvent(ev[1], body);
      console.log(JSON.stringify({ route: "cases.event", ref: c.ref, status: c.status }));
      return json(200, await forAgency(c, c.status));
    }

    return error(404, "not_found", `No route for ${method} ${path}`);
  } catch (err) {
    if (err instanceof CaseError) return error(err.status, err.code, err.message);
    if (err instanceof BadRequest) return error(400, "bad_request", err.message);
    console.error(err);
    return error(502, "upstream", "The assistant is busy right now. Please try again.");
  }
}

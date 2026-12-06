// Signed links for the agency email buttons (/respond/{ref}?s={status}&t={token}).
// token = "<expiry ms>.<HMAC-SHA256(ref + status + expiry, RESPOND_SECRET)>" in base64url. Valid 7 days.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Status } from "../shared/types.js";

export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const RESPOND_STATUSES = ["IN_PROGRESS", "RESOLVED", "REJECTED"] as const satisfies readonly Status[];
export type RespondStatus = (typeof RESPOND_STATUSES)[number];
export const isRespondStatus = (s: unknown): s is RespondStatus => RESPOND_STATUSES.includes(s as RespondStatus);

const secretOrThrow = (secret = process.env.RESPOND_SECRET) => {
  if (!secret || secret.length < 16) throw new Error("RESPOND_SECRET is not set");
  return secret;
};
const sign = (ref: string, status: string, exp: number, secret: string) =>
  createHmac("sha256", secret).update(`${ref}${status}${exp}`).digest("base64url");

export function makeToken(ref: string, status: RespondStatus, now = new Date(), secret?: string): string {
  const exp = now.getTime() + TOKEN_TTL_MS;
  return `${exp}.${sign(ref, status, exp, secretOrThrow(secret))}`;
}

export type TokenCheck = "ok" | "bad" | "expired";
export function checkToken(ref: string, status: string, token: unknown, now = new Date(), secret?: string): TokenCheck {
  if (typeof token !== "string" || !isRespondStatus(status)) return "bad";
  const m = token.match(/^(\d{10,16})\.([A-Za-z0-9_-]{43})$/);
  if (!m) return "bad";
  const exp = Number(m[1]);
  const want = Buffer.from(sign(ref, status, exp, secretOrThrow(secret)));
  const got = Buffer.from(m[2]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return "bad";
  return now.getTime() > exp ? "expired" : "ok";
}

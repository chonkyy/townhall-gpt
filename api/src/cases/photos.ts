// Photo attachments (Task 13, Req 9): presigned PUT into the private PhotoBucket, presigned GET for Track and /respond.
import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { LIMITS, PHOTO_TYPES, type UploadResponse } from "../shared/types.js";
import { CaseError } from "./errors.js";

export const PHOTO_KEY_RE = /^uploads\/\d{8}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export const isPhotoKey = (k: unknown): k is string => typeof k === "string" && PHOTO_KEY_RE.test(k);
/** Keeps only keys this API issued, at most 3. */
export const cleanPhotos = (p: unknown): string[] =>
  Array.isArray(p) ? [...new Set(p.filter(isPhotoKey))].slice(0, LIMITS.maxPhotos) : [];

export function validateUpload(body: unknown): { contentType: keyof typeof PHOTO_TYPES; size: number } {
  const b = (body ?? {}) as { contentType?: unknown; size?: unknown };
  if (typeof b.contentType !== "string" || !(b.contentType in PHOTO_TYPES))
    throw new CaseError(400, "bad_upload", "Only JPG, PNG or WebP photos are accepted");
  const size = Number(b.size);
  if (!Number.isInteger(size) || size <= 0 || size > LIMITS.maxPhotoBytes)
    throw new CaseError(400, "bad_upload", "Photos must be 5 MB or smaller");
  return { contentType: b.contentType as keyof typeof PHOTO_TYPES, size };
}

/** uploads/YYYYMMDD (MYT)/uuid.ext */
export function photoKey(contentType: keyof typeof PHOTO_TYPES, now = new Date()): string {
  const day = new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10).replace(/-/g, "");
  return `uploads/${day}/${randomUUID()}.${PHOTO_TYPES[contentType]}`;
}

let s3: S3Client | undefined;
// WHEN_REQUIRED: otherwise SDK v3 signs checksum headers into presigned PUTs, which browsers don't send.
const client = () => (s3 ??= new S3Client({ region: process.env.AWS_REGION ?? "ap-southeast-5", requestChecksumCalculation: "WHEN_REQUIRED" }));
const bucket = () => process.env.PHOTO_BUCKET;

export async function createUpload(body: unknown, now = new Date()): Promise<UploadResponse> {
  const { contentType, size } = validateUpload(body);
  const Bucket = bucket();
  if (!Bucket) throw new CaseError(503, "photos_unavailable", "Photo uploads are not available right now");
  const key = photoKey(contentType, now);
  const putUrl = await getSignedUrl(client(), new PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: size }),
    { expiresIn: 300, signableHeaders: new Set(["content-type", "content-length"]) });
  return { key, putUrl };
}

/** Presigned GETs. Signed at the start of the hour (valid 2 h) so 10 s polling gets the same URLs and images aren't re-fetched. */
export async function photoUrls(keys: string[] | undefined, now = new Date()): Promise<string[]> {
  const Bucket = bucket();
  const valid = cleanPhotos(keys);
  if (!Bucket || !valid.length) return [];
  const signingDate = new Date(Math.floor(now.getTime() / 3600_000) * 3600_000);
  try {
    return await Promise.all(valid.map((Key) => getSignedUrl(client(), new GetObjectCommand({ Bucket, Key }), { expiresIn: 7200, signingDate })));
  } catch (err) {
    console.error("photoUrls", err);
    return [];
  }
}

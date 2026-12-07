import { describe, expect, it } from "vitest";
import { cleanPhotos, PHOTO_KEY_RE, photoKey, photoUrls, validateUpload } from "./photos.js";
import { buildCase } from "./cases.js";
import type { CaseState } from "../shared/types.js";

const key = (n: number) => `uploads/20261207/00000000-0000-4000-8000-00000000000${n}.jpg`;

describe("photo uploads", () => {
  it("accepts JPG/PNG/WebP up to 5 MB", () => {
    for (const t of ["image/jpeg", "image/png", "image/webp"]) expect(validateUpload({ contentType: t, size: 1000 }).contentType).toBe(t);
    expect(validateUpload({ contentType: "image/jpeg", size: 5 * 1024 * 1024 }).size).toBe(5 * 1024 * 1024);
  });
  it("rejects other types, empty, oversize and missing fields", () => {
    for (const b of [{ contentType: "image/gif", size: 10 }, { contentType: "application/pdf", size: 10 }, { contentType: "image/jpeg", size: 0 },
      { contentType: "image/jpeg", size: 5 * 1024 * 1024 + 1 }, { contentType: "image/png" }, { size: 10 }, null])
      expect(() => validateUpload(b)).toThrow(/JPG|5 MB/);
  });
  it("makes keys under the MYT date that pass the key check", () => {
    const k = photoKey("image/webp", new Date("2026-12-06T16:30:00Z"));
    expect(k).toMatch(PHOTO_KEY_RE);
    expect(k.startsWith("uploads/20261207/")).toBe(true);
  });
  it("keeps only issued keys, deduplicated, at most 3", () => {
    expect(cleanPhotos([key(1), "https://evil.example/x.jpg", key(1), "../secret", 5, key(2), key(3), key(4)])).toEqual([key(1), key(2), key(3)]);
    expect(cleanPhotos("nope")).toEqual([]);
  });
  it("buildCase stores only valid keys", () => {
    const cs: CaseState = { lang: "en", category: "road_damage", summary: "Pothole",
      location: { state: "Selangor", city: "Petaling Jaya", area: "SS2" }, roadType: "municipal",
      details: {}, photos: [key(1), "javascript:alert(1)"], stage: "confirming" };
    expect(buildCase({ caseState: cs }, new Date(), "TH-20261207-0001").photos).toEqual([key(1)]);
  });
  it("returns no URLs without a bucket", async () => {
    delete process.env.PHOTO_BUCKET;
    expect(await photoUrls([key(1)])).toEqual([]);
  });
});

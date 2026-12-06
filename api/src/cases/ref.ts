// Reference numbers: TH-YYYYMMDD-XXXX (MYT date + 4 random digits), design.md §4.
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;

/** YYYYMMDD of the given instant in Malaysia time (UTC+8, no DST). */
export function mytDate(now: Date = new Date()): string {
  return new Date(now.getTime() + MYT_OFFSET_MS).toISOString().slice(0, 10).replace(/-/g, "");
}

export function makeRef(now: Date = new Date(), rand: () => number = Math.random): string {
  const n = Math.floor(rand() * 10_000) % 10_000;
  return `TH-${mytDate(now)}-${String(n).padStart(4, "0")}`;
}

export const REF_RE = /^TH-\d{8}-\d{4}$/;
export const normalizeRef = (s: string) => s.trim().toUpperCase();

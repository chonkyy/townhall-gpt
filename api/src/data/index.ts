import type { Agency, Council, Delivery, DirectoryEntry, OfficeInfo, Schedule, StateInfo } from "../shared/types.js";
import agenciesJson from "./agencies.json";
import statesJson from "./states.json";
import councilsJson from "./councils.json";
import directoryJson from "./directory.json";
import schedulesJson from "./schedules.json";

export const agencies = agenciesJson as Agency[];
export const states = statesJson as StateInfo[];
export const councils = councilsJson as Council[];
/** Sample garbage schedules for the demo areas (KL, PJ, Penang Island). All sample: true. */
export const schedules = schedulesJson as Schedule[];
/** All 432 rows of data/agency-directory.csv (regenerate with: npx tsx scripts/import-directory.ts). */
export const directory = directoryJson as DirectoryEntry[];

const dirById = new Map(directory.map((e) => [e.id, e]));
export const getDirEntry = (dirId: string): DirectoryEntry | undefined => dirById.get(dirId);
/** Delivery details for an agency or council that links to a directory row. The research notes stay
 *  server-side (some name officers), so the browser gets channel, hub, address and links only. */
export const deliveryFor = (dirId?: string): Delivery | undefined => {
  const d = dirId ? dirById.get(dirId)?.delivery : undefined;
  if (!d) return undefined;
  const { notes: _notes, ...rest } = d;
  return rest;
};

/** Logo and office map for an agency card. The embed is left out when the map query had no usable
 *  address (name + state only), because the pin may be wrong; the card then shows the link only. */
export const officeFor = (dirId?: string): Partial<OfficeInfo> => {
  const e = dirId ? dirById.get(dirId) : undefined;
  if (!e) return {};
  const out: Partial<OfficeInfo> = {};
  if (e.logoUrl) out.logoUrl = e.logoUrl;
  if (e.mapsUrl) out.mapsUrl = e.mapsUrl;
  if (e.mapsEmbedUrl && e.mapsQueryBasis === "name + address") out.mapsEmbedUrl = e.mapsEmbedUrl;
  if (e.address) out.officeAddress = e.address;
  return out;
};

const agencyById = new Map(agencies.map((a) => [a.id, a]));

export function getAgency(id: string): Agency {
  const a = agencyById.get(id);
  if (!a) throw new Error(`Unknown agency id: ${id}`);
  return a;
}

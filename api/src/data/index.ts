import type { Agency, Council, StateInfo } from "../shared/types.js";
import agenciesJson from "./agencies.json";
import statesJson from "./states.json";
import councilsJson from "./councils.json";

export const agencies = agenciesJson as Agency[];
export const states = statesJson as StateInfo[];
export const councils = councilsJson as Council[];

const agencyById = new Map(agencies.map((a) => [a.id, a]));

export function getAgency(id: string): Agency {
  const a = agencyById.get(id);
  if (!a) throw new Error(`Unknown agency id: ${id}`);
  return a;
}

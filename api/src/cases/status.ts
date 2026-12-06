// Lazy status (design.md §4): a ROUTED case reads as RECEIVED 2 minutes after routing.
// Nothing is written; the agency's next update (Task 12) persists the real state.
import type { Case, Status } from "../shared/types.js";
import { isHandoffChannel } from "../shared/delivery.js";

export const RECEIVED_AFTER_MS = 2 * 60 * 1000;
export const RECEIVED_NOTE = "Acknowledged by agency intake (simulated)";
export const STATUS_FLOW: Status[] = ["SUBMITTED", "ROUTED", "RECEIVED", "IN_PROGRESS", "RESOLVED"];

export function withLazyStatus(c: Case, now: Date = new Date()): Case {
  if (c.status !== "ROUTED") return c;
  // Handoff cases are sent by the citizen, so no agency intake can be simulated.
  if (isHandoffChannel(c.routing?.primary?.delivery)) return c;
  const routed = [...c.events].reverse().find((e) => e.status === "ROUTED");
  if (!routed) return c;
  const at = new Date(routed.at).getTime() + RECEIVED_AFTER_MS;
  if (now.getTime() < at) return c;
  return {
    ...c,
    status: "RECEIVED",
    events: [...c.events, { status: "RECEIVED", at: new Date(at).toISOString(), by: "system", note: RECEIVED_NOTE }],
  };
}

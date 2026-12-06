// Delivery-channel rules shared by the API (and usable by web via @shared).
import type { AgencyRef, Delivery } from "./types.js";

/** The citizen sends the report themselves (portal, app, WhatsApp, phone). A TH- case is still created. */
export const isHandoffChannel = (d?: Delivery): boolean =>
  !!d && ["Portal handoff", "App handoff", "App / hotline handoff", "WhatsApp handoff", "Phone handoff"].includes(d.channel);

/** Nothing is submitted: emergencies (call 999) and handoff-only agencies such as MACC (content is never stored or forwarded). */
export const isBlockedChannel = (d?: Delivery): boolean =>
  !!d && (d.channel === "Emergency handoff" || d.channel === "Handoff only - do not auto-send");

/** Email-channel agencies get the case email (Part 2). Agencies without a directory row get none. */
export const isEmailChannel = (a?: AgencyRef): boolean => a?.delivery?.channel === "Email";

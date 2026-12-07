import { describe, expect, it } from "vitest";
import { filterContacts } from "./contactFilter.js";

describe("filterContacts", () => {
  it.each([
    ["You can call MBPJ at 03-7956 3544.", "You can call MBPJ at (see the card)."],
    ["Hotline 1-300-88-0146 or WhatsApp 019-778 8212", "Hotline (see the card) or WhatsApp (see the card)"],
    ["Call 03-7956 3544 or 03-7956 3545", "Call (see the card)"],
    ["Call +60 3-2617 9000 today", "Call (see the card) today"],
    ["Email aduan@mbpj.gov.my for help", "Email (see the card) for help"],
    ["Visit https://www.mbpj.gov.my/aduan.", "Visit (see the card)."],
    ["Go to www.jpj.gov.my", "Go to (see the card)"],
    ["See portal mbpp.gov.my now", "See portal (see the card) now"],
  ])("strips %s", (input, expected) => {
    expect(filterContacts(input, []).text).toBe(expected);
  });

  it.each([
    "Call 999 now, or 997 for Bomba.",
    "Your reference is TH-20261207-0042.",
    "Collection days: Mon, Thu (7-12-2026).",
    "Pothole on Jalan SS2/24, about 1 m wide.",
    "It costs RM 1500 for 2 years.",
    "Mungkin dikendalikan oleh Majlis Bandaraya Petaling Jaya (MBPJ).",
  ])("leaves %s alone", (input) => {
    expect(filterContacts(input, [])).toEqual({ text: input, removed: 0 });
  });

  it("keeps contacts the user wrote", () => {
    const r = filterContacts("We will contact you at 012-345 6789 or ali@example.com.", ["my number is 0123456789, email ali@example.com"]);
    expect(r.removed).toBe(0);
  });

  it("uses the conversation language", () => {
    expect(filterContacts("Hubungi 03-7956 3544.", [], "ms").text).toBe("Hubungi (lihat kad).");
  });
});

import { describe, expect, it } from "vitest";
import { CARD_MASK, IC_MASK, redact } from "./redact.js";

describe("redact", () => {
  it.each([
    ["my IC is 900101-14-5678", `my IC is ${IC_MASK}`],
    ["IC 900101145678 ok", `IC ${IC_MASK} ok`],
    ["card 4111 1111 1111 1111 pls", `card ${CARD_MASK} pls`],
    ["5500-0000-0000-0004", CARD_MASK],
  ])("masks %s", (input, expected) => {
    expect(redact(input)).toEqual({ text: expected, redacted: true });
  });

  it.each([
    "call me at 012-345 6789",
    "03-2617 9000",
    "pothole on Jalan SS2/24 since 12/11/2026",
    "ref TH-20261207-1234",
    "1234 5678 9012 3456", // fails Luhn
    "999999-99-9999",      // not a date
    "RM 1500",
  ])("leaves %s alone", (input) => {
    expect(redact(input)).toEqual({ text: input, redacted: false });
  });
});

// Masks MyKad (IC) and payment-card numbers before text reaches the model (design.md §6.2, PRIVACY rule).

const CARD = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;
const IC = /(?<!\d)(\d{2})(\d{2})(\d{2})[ -]?(\d{2})[ -]?(\d{4})(?!\d)/g;

export const IC_MASK = "[IC number removed]";
export const CARD_MASK = "[card number removed]";

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

export function redact(text: string): { text: string; redacted: boolean } {
  let redacted = false;
  let out = text.replace(CARD, (m) => {
    const digits = m.replace(/\D/g, "");
    if (digits.length < 13 || !luhn(digits)) return m;
    redacted = true;
    return CARD_MASK;
  });
  // IC: YYMMDD-PB-NNNN, with a plausible birth date.
  out = out.replace(IC, (m, _yy, mm, dd) => {
    const month = Number(mm), day = Number(dd);
    if (month < 1 || month > 12 || day < 1 || day > 31) return m;
    redacted = true;
    return IC_MASK;
  });
  return { text: out, redacted };
}

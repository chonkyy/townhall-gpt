// Post-filter for the assistant text (design.md §11): the model must never write contacts, because the
// cards are the only source of them. Phone numbers, emails and websites in the reply are replaced with
// a pointer to the card, unless the user wrote them first (e.g. their own phone number).
// 999 and 997 (the only numbers the prompt allows) are too short to match.

import type { Lang } from "../shared/types.js";

const PHONE = /(?<![\w+/.-])\+?\d[\d -]{5,16}\d(?![\w/])/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const URL = /\b(?:https?:\/\/|www\.)[^\s)\]]+|\b[\w-]+(?:\.[\w-]+)*\.(?:gov|com|org|edu)\.my\b[^\s)\]]*/gi;
const DATE = /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/;

const SEE_CARD: Record<Lang, string> = {
  en: "(see the card)",
  ms: "(lihat kad)",
  zh: "（见卡片）",
  ta: "(அட்டையைப் பார்க்கவும்)",
};

const digits = (s: string) => s.replace(/\D/g, "");

/** Malaysian-looking phone numbers: 0x…, +60…, 1-300/1-800/1-700 lines; 7–12 digits. */
function isPhone(m: string): boolean {
  const d = digits(m);
  if (d.length < 7 || d.length > 12 || DATE.test(m.trim())) return false;
  return /^(0|60|1[378]00)/.test(d);
}

export function filterContacts(reply: string, userTexts: string[], lang: Lang = "en"): { text: string; removed: number } {
  const said = userTexts.join("\n");
  const saidDigits = new Set((said.match(PHONE) ?? []).map(digits));
  const saidLower = said.toLowerCase();
  const mark = SEE_CARD[lang] ?? SEE_CARD.en;
  let removed = 0;

  let text = reply
    .replace(EMAIL, (m) => (saidLower.includes(m.toLowerCase()) ? m : (removed++, mark)))
    .replace(URL, (m) => {
      const clean = m.replace(/[.,;:!?]+$/, "");
      if (saidLower.includes(clean.toLowerCase())) return m;
      removed++;
      return mark + m.slice(clean.length);
    })
    .replace(PHONE, (m) => (!isPhone(m) || saidDigits.has(digits(m)) ? m : (removed++, mark)));

  if (removed) {
    // "call (see the card) or (see the card)" → one pointer.
    const esc = mark.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`${esc}(?:\\s*(?:,|/|or|atau|或|அல்லது)?\\s*${esc})+`, "g"), mark);
  }
  return { text, removed };
}

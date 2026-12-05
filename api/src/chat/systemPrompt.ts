import type { CaseState, PreferredLanguage } from "../shared/types.js";
import { PARTYROCK_PROMPT } from "./partyrockPrompt.js";

const LANG_NAMES: Record<PreferredLanguage, string> = {
  auto: "Auto-detect",
  en: "English",
  ms: "Malay",
  zh: "Mandarin",
  ta: "Tamil",
};

// Static part first (cacheable), per-request state after the cache point.
export function staticPrompt(preferred: PreferredLanguage): string {
  return PARTYROCK_PROMPT.replaceAll("[Preferred Language]", LANG_NAMES[preferred]);
}

export function dynamicPrompt(caseState: CaseState, preferred: PreferredLanguage, redacted = false): string {
  let s = `PREFERRED LANGUAGE: ${LANG_NAMES[preferred]}\nCURRENT CASE STATE: ${JSON.stringify(caseState)}`;
  if (redacted) {
    s += "\nREDACTION NOTICE: The user's last message contained an IC or card number, which was masked. Remind them briefly not to share such details.";
  }
  return s;
}

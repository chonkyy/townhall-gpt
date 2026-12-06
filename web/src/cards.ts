// Chat cards rendered from the API's UI blocks (design.md §7, Task 9).
// Each renderer returns an HTML string: threads are saved and restored as innerHTML, so every
// interactive element works through data-* attributes and the legacy app's delegated click handler.
// All dynamic text goes through esc(). No emojis.
import type { AgencyRef, CaseState, Contact, Lang, Level, RoutingResult, UIBlock } from "@shared/types";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// ---------- Card strings (EN / BM / 中文 / தமிழ்) ----------
const T = {
  en: {
    federal: "Federal agency", state: "State agency", local: "Local council", utility: "Utility", emergency: "Emergency",
    verified: "Verified", suggested: "Suggested", why: "Why", more: "More contacts", less: "Fewer contacts", also: "Also relevant",
    noContacts: "We could not verify this agency's contacts yet. The agency below can forward your complaint.",
    notApplicable: "This is a personal or family matter, so TownHall GPT does not file it as a report. These services can help you directly:",
    emergencyTitle: "Call 999 now", scamTitle: "Call NSRC 997 now",
    emergencyBody: "If anyone is in danger, call first. You can come back to this chat afterwards.",
    scamBody: "The National Scam Response Centre can try to stop the transfer. Call now, then continue here.",
    confirmTitle: "Check your report", agency: "Goes to", contactTitle: "Your contact details (optional)",
    contactHint: "Only if you want the agency to reach you. Never your IC, bank or password details.",
    name: "Name", phone: "Phone", email: "Email", submit: "Submit", edit: "Edit", photos: "Photos",
    typeYes: "Tap Submit, or type \"yes\".", replaced: "Replaced by a newer summary below.", editHint: "Tell me what to change in the box below.", allDetails: "All details", demo: "Demo",
  },
  ms: {
    federal: "Agensi persekutuan", state: "Agensi negeri", local: "Pihak berkuasa tempatan", utility: "Utiliti", emergency: "Kecemasan",
    verified: "Disahkan", suggested: "Cadangan", why: "Sebab", more: "Lagi hubungan", less: "Kurangkan", also: "Turut berkaitan",
    noContacts: "Hubungan agensi ini belum dapat disahkan. Agensi di bawah boleh memanjangkan aduan anda.",
    notApplicable: "Ini urusan peribadi atau keluarga, jadi TownHall GPT tidak memfailkannya sebagai laporan. Perkhidmatan ini boleh membantu anda secara terus:",
    emergencyTitle: "Hubungi 999 sekarang", scamTitle: "Hubungi NSRC 997 sekarang",
    emergencyBody: "Jika ada sesiapa dalam bahaya, hubungi dahulu. Anda boleh kembali ke perbualan ini selepas itu.",
    scamBody: "Pusat Respons Scam Kebangsaan boleh cuba menyekat pemindahan wang. Hubungi sekarang, kemudian sambung di sini.",
    confirmTitle: "Semak laporan anda", agency: "Dihantar kepada", contactTitle: "Maklumat hubungan anda (pilihan)",
    contactHint: "Hanya jika anda mahu agensi menghubungi anda. Jangan beri nombor IC, bank atau kata laluan.",
    name: "Nama", phone: "Telefon", email: "E-mel", submit: "Hantar", edit: "Ubah", photos: "Gambar",
    typeYes: "Tekan Hantar, atau taip \"ya\".", replaced: "Diganti oleh ringkasan baharu di bawah.", editHint: "Beritahu saya apa yang perlu diubah di kotak bawah.", allDetails: "Semua butiran", demo: "Demo",
  },
  zh: {
    federal: "联邦机构", state: "州政府机构", local: "地方政府", utility: "公用事业", emergency: "紧急",
    verified: "已核实", suggested: "建议", why: "原因", more: "更多联系方式", less: "收起", also: "相关机构",
    noContacts: "我们尚未核实该机构的联系方式。下方机构可以转交您的投诉。",
    notApplicable: "这是个人或家庭事务，TownHall GPT 不会将其作为投诉提交。以下机构可以直接帮助您：",
    emergencyTitle: "立即拨打 999", scamTitle: "立即拨打 NSRC 997",
    emergencyBody: "如有人身危险，请先拨打电话，之后可以回到这里继续。",
    scamBody: "国家诈骗应对中心可以尝试拦截转账。请立即拨打，然后回到这里继续。",
    confirmTitle: "请核对您的报告", agency: "提交至", contactTitle: "您的联系方式（可选）",
    contactHint: "仅在您希望机构联系您时填写。切勿提供身份证、银行或密码信息。",
    name: "姓名", phone: "电话", email: "电邮", submit: "提交", edit: "修改", photos: "照片",
    typeYes: "点击提交，或输入“是”。", replaced: "已被下方较新的摘要取代。", editHint: "请在下方输入框告诉我需要修改的内容。", allDetails: "全部详情", demo: "演示",
  },
  ta: {
    federal: "கூட்டரசு நிறுவனம்", state: "மாநில நிறுவனம்", local: "ஊராட்சி மன்றம்", utility: "பயன்பாட்டு சேவை", emergency: "அவசரம்",
    verified: "சரிபார்க்கப்பட்டது", suggested: "பரிந்துரை", why: "காரணம்", more: "மேலும் தொடர்புகள்", less: "குறைவாகக் காட்டு", also: "தொடர்புடையவை",
    noContacts: "இந்த நிறுவனத்தின் தொடர்புகள் இன்னும் சரிபார்க்கப்படவில்லை. கீழே உள்ள நிறுவனம் உங்கள் புகாரை அனுப்பி வைக்கும்.",
    notApplicable: "இது தனிப்பட்ட அல்லது குடும்ப விஷயம், எனவே TownHall GPT இதைப் புகாராகப் பதிவு செய்யாது. இந்தச் சேவைகள் நேரடியாக உதவும்:",
    emergencyTitle: "இப்போதே 999 அழைக்கவும்", scamTitle: "இப்போதே NSRC 997 அழைக்கவும்",
    emergencyBody: "யாராவது ஆபத்தில் இருந்தால், முதலில் அழைக்கவும். பிறகு இங்கே தொடரலாம்.",
    scamBody: "தேசிய மோசடி எதிர்வினை மையம் பணப் பரிமாற்றத்தைத் தடுக்க முயலும். இப்போதே அழைத்து, பிறகு இங்கே தொடரவும்.",
    confirmTitle: "உங்கள் புகாரைச் சரிபார்க்கவும்", agency: "அனுப்பப்படும் இடம்", contactTitle: "உங்கள் தொடர்பு விவரங்கள் (விருப்பம்)",
    contactHint: "நிறுவனம் உங்களைத் தொடர்பு கொள்ள வேண்டுமெனில் மட்டும். அடையாள அட்டை, வங்கி அல்லது கடவுச்சொல் விவரங்களை ஒருபோதும் தர வேண்டாம்.",
    name: "பெயர்", phone: "தொலைபேசி", email: "மின்னஞ்சல்", submit: "சமர்ப்பி", edit: "திருத்து", photos: "படங்கள்",
    typeYes: "சமர்ப்பி என்பதைத் தட்டவும், அல்லது \"ஆம்\" என்று தட்டச்சு செய்யவும்.", replaced: "கீழே உள்ள புதிய சுருக்கத்தால் மாற்றப்பட்டது.", editHint: "எதை மாற்ற வேண்டும் என்று கீழே உள்ள பெட்டியில் சொல்லுங்கள்.", allDetails: "அனைத்து விவரங்கள்", demo: "டெமோ",
  },
} satisfies Record<Lang, Record<string, string>>;
type Strings = (typeof T)["en"];
const strings = (lang?: string): Strings => T[(lang as Lang) in T ? (lang as Lang) : "en"];

// ---------- Contacts ----------
// Display order: hotline -> WhatsApp -> portal -> app -> phone -> email (stable within a group).
const isHotline = (c: Contact) =>
  c.kind === "phone" && (/hotline|care ?line|call cent|contact cent|talian|24/i.test(c.label ?? "") || /^1-?[38]00|^\d{3,5}$/.test(c.value.trim()));
const rank = (c: Contact) =>
  isHotline(c) ? 0 : ({ whatsapp: 1, web: 2, app: 3, phone: 4, email: 5 } as const)[c.kind] ?? 6;
export const orderContacts = (cs: Contact[]) =>
  cs.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);

const digits = (v: string) => v.replace(/[^\d+]/g, "");
function contactHref(c: Contact): string | null {
  const v = c.value.trim();
  switch (c.kind) {
    case "phone": return "tel:" + digits(v);
    case "whatsapp": { const d = v.replace(/\D/g, ""); return "https://wa.me/" + (d.startsWith("0") ? "6" + d : d); }
    case "email": return "mailto:" + v;
    case "web": return /^https?:\/\//i.test(v) ? v : "https://" + v;
    default: return null;
  }
}
const KIND_LABEL: Record<Contact["kind"], string> = { phone: "Phone", whatsapp: "WhatsApp", email: "Email", web: "Website", app: "App" };

function contactChip(c: Contact): string {
  const href = contactHref(c);
  const label = c.label || KIND_LABEL[c.kind];
  const inner = `<span class="ck">${esc(label)}</span>${esc(c.value)}`;
  const ext = c.kind === "web" || c.kind === "whatsapp" ? ' target="_blank" rel="noopener noreferrer"' : "";
  return href ? `<a class="chip contact" href="${esc(href)}"${ext}>${inner}</a>` : `<span class="chip contact">${inner}</span>`;
}

function contactList(a: AgencyRef, s: Strings, visible = 3): string {
  const cs = orderContacts(a.contacts ?? []);
  if (a.website && !cs.some((c) => c.kind === "web")) cs.push({ kind: "web", value: a.website });
  if (!cs.length) return "";
  const shown = cs.slice(0, visible).map(contactChip).join("");
  const rest = cs.slice(visible).map(contactChip).join("");
  return `<div class="chips inline contacts">${shown}${rest ? `<span class="more-contacts" hidden>${rest}</span><button type="button" class="chip more" data-more="1" data-less="${esc(s.less)}" data-more-label="${esc(s.more)}" aria-expanded="false">${esc(s.more)} (${cs.length - visible})</button>` : ""}</div>`;
}

const levelPill = (l: Level, s: Strings) => `<span class="pill level-${esc(l)}">${esc(s[l] ?? l)}</span>`;

// ---------- Cards ----------
export function emergencyBanner(b: Extract<UIBlock, { type: "emergency" }>, lang?: string): string {
  const s = strings(lang);
  const scam = b.number === "997";
  const tips = (b.tips ?? []).filter(Boolean);
  return `<div class="card emergency-card" role="alert">
    <a class="emergency-call" href="tel:${esc(digits(b.number))}"><span class="em-num">${esc(b.number)}</span><span>${esc(scam ? s.scamTitle : s.emergencyTitle)}</span></a>
    <p>${esc(scam ? s.scamBody : s.emergencyBody)}</p>
    ${tips.length ? `<ul>${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
  </div>`;
}

export function agencyCard(r: RoutingResult, lang?: string): string {
  const s = strings(lang);
  const p = r.primary;
  const badge = r.confidence === "verified"
    ? `<span class="pill done">${esc(s.verified)}</span>`
    : `<span class="pill wait">${esc(s.suggested)}</span>`;
  const primaryContacts = contactList(p, s);
  // Reasons read "Damage on a town road in SS2 → <agency name>": the name is already the heading
  const reason = (r.reason ?? "").replace(/\s*→\s*(.+)$/, (m, to: string) => (p.name.includes(to.trim()) ? "" : m));
  const secondary = (r.secondary ?? []).map((a) =>
    `<div class="agency-sec"><div class="row"><strong>${esc(a.name)}</strong>${levelPill(a.level, s)}</div>${contactList(a, s, 2)}</div>`).join("");
  return `<div class="card agency-card${r.notSubmittable ? " not-applicable" : ""}">
    ${r.notSubmittable ? `<p class="na-note">${esc(s.notApplicable)}</p>` : ""}
    <div class="row agency-head"><h3>${esc(p.name)}</h3></div>
    <div class="badges">${levelPill(p.level, s)}${r.notSubmittable ? "" : badge}</div>
    ${reason ? `<p class="agency-reason"><span class="dim">${esc(s.why)}:</span> ${esc(reason)}</p>` : ""}
    ${primaryContacts || (r.notSubmittable ? "" : `<p class="dim small">${esc(s.noContacts)}</p>`)}
    ${secondary ? `<div class="agency-also"><div class="dim small">${esc(s.also)}</div>${secondary}</div>` : ""}
  </div>`;
}

// Minimal safe markdown for the summary: escaped lines, "- " bullets become a list.
function summaryHtml(text: string): string {
  const lines = String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const items = lines.map((l) => l.replace(/^(?:[-*•]|\d+\.)\s+/, "").replace(/\*\*/g, ""));
  if (lines.length > 1 || /^(?:[-*•]|\d+\.)\s+/.test(lines[0] ?? "")) return `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
  return `<p>${esc(items[0] ?? "")}</p>`;
}

export function confirmCard(b: Extract<UIBlock, { type: "confirm_card" }>, cs: CaseState, lang?: string): string {
  const s = strings(lang);
  const details = Object.entries(b.details ?? {}).filter(([k, v]) => k && v);
  const agency = cs.routing?.primary;
  const photos = (cs.photos ?? []).slice(0, 3);
  const field = (key: string, label: string, type: string, auto: string) =>
    `<label><span>${esc(label)}</span><input type="${type}" data-field="${key}" autocomplete="${auto}" maxlength="120"></label>`;
  return `<div class="card confirm-card" data-pending="1">
    <h3>${esc(s.confirmTitle)}</h3>
    <div class="confirm-summary">${summaryHtml(b.summary)}</div>
    ${agency ? `<dl class="kv"><dt>${esc(s.agency)}</dt><dd><strong>${esc(agency.name)}</strong></dd></dl>` : ""}
    ${details.length ? `<details class="all-details"><summary>${esc(s.allDetails)}</summary><dl class="kv">${details.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></details>` : ""}
    ${photos.length ? `<div class="thumbs" aria-label="${esc(s.photos)}">${photos.map((u) => `<img src="${esc(u)}" alt="">`).join("")}</div>` : ""}
    <details class="contact-fields"><summary>${esc(s.contactTitle)}</summary>
      <p class="dim small">${esc(s.contactHint)}</p>
      <div class="fields">${field("name", s.name, "text", "name")}${field("phone", s.phone, "tel", "tel")}${field("email", s.email, "email", "email")}</div>
    </details>
    <div class="confirm-actions">
      <button type="button" class="btn primary" data-submit="1">${esc(s.submit)}</button>
      <button type="button" class="btn" data-edit="1">${esc(s.edit)}</button>
      <span class="dim small">${esc(s.typeYes)}</span>
    </div>
    <p class="dim small replaced-note">${esc(s.replaced)}</p>
  </div>`;
}

/** Cards shown above the reply (emergency) and below it (agency, confirm). Info cards come in Task 11. */
export function renderBlocks(blocks: UIBlock[], cs: CaseState, lang?: string): { before: string; after: string } {
  let before = "", after = "";
  for (const b of blocks ?? []) {
    if (b.type === "emergency") before += emergencyBanner(b, lang);
    else if (b.type === "agency_card") after += agencyCard(b.routing, lang);
    else if (b.type === "confirm_card") after += confirmCard(b, cs, lang);
  }
  return { before, after };
}

// Typed confirmation while a confirm card is pending (design.md §6.3).
const YES = new Set(["yes", "y", "yep", "yeah", "ya", "ye", "yup", "ok", "okay", "betul", "ya betul", "boleh", "setuju", "hantar", "submit", "是", "是的", "好", "好的", "对", "ஆம்", "சரி"]);
export const isYes = (text: string) => YES.has(text.trim().toLowerCase().replace(/[.!。！\s]+$/u, ""));

/** Reads the optional contact fields of a confirm card. Empty fields are left out. */
export function readContact(card: Element): { name?: string; phone?: string; email?: string } {
  const out: Record<string, string> = {};
  card.querySelectorAll<HTMLInputElement>("input[data-field]").forEach((i) => { const v = i.value.trim(); if (v) out[i.dataset.field!] = v; });
  return out;
}

/** Fallback when the model has not reported caseState.lang yet (e.g. an emergency on the first turn). */
const MALAY = /\b(saya|tak|tidak|ada|di|dan|yang|ini|itu|rumah|jalan|sudah|dah|kami|kepada|baru|sejak|tolong|boleh|lori|sampah|air|lampu|rosak|bila|mana)\b/gi;
export function guessLang(text: string): Lang {
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u4E00-\u9FFF]/.test(text)) return "zh";
  return (text.match(MALAY) ?? []).length >= 2 ? "ms" : "en";
}

export const THCards = { renderBlocks, isYes, readContact, orderContacts, strings, guessLang };

declare global {
  interface Window { THCards: typeof THCards }
}

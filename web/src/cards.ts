// Chat cards rendered from the API's UI blocks (design.md §7, Task 9).
// Each renderer returns an HTML string: threads are saved and restored as innerHTML, so every
// interactive element works through data-* attributes and the legacy app's delegated click handler.
// All dynamic text goes through esc(). No emojis.
import type { AgencyRef, Case, CaseState, Contact, Delivery, DeliveryChannel, Lang, Level, LocalInfo, RoutingResult, Status, UIBlock, Weekday } from "@shared/types";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");

// ---------- Card strings (EN / BM / 中文 / தமிழ்) ----------
const T = {
  en: {
    deliveredVia: "Delivered via", trackedIn: "tracked in {hub}",
    chEmail: "Email to agency", chPortal: "Agency's online portal (you send it)", chApp: "Agency's app (you send it)",
    chAppHotline: "Agency's app or hotline (you send it)", chWhatsApp: "WhatsApp (you send it)", chPhone: "Phone call (you make it)",
    chEmergency: "Emergency line 999", chHandoffOnly: "Agency's own official channels only",
    handoffNote: "This agency doesn't take complaints by email. After you submit, we'll prepare the text for you to send.",
    handoffOnlyNote: "Report this directly to {agency} through its official channels. TownHall GPT does not store or forward these reports.",
    openPortal: "Open the official site",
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
    photosAttached: "📷 {n} photo(s) attached", photoBadType: "Only JPG, PNG or WebP photos up to 5 MB.", photoMax: "You can attach up to 3 photos.", photoFailed: "A photo didn't upload. Remove it and try again.", photoWait: "Wait for the photos to finish uploading.", photoUnavailable: "Photo uploads aren't available right now.",
    typeYes: "Tap Submit, or type \"yes\".", replaced: "Replaced by a newer summary below.", editHint: "Tell me what to change in the box below.", allDetails: "All details", demo: "Demo", officeLocation: "Office location", openMap: "Open in Google Maps", demoMapNote: "Location from public listings (demo).",
  },
  ms: {
    deliveredVia: "Dihantar melalui", trackedIn: "dijejak dalam {hub}",
    chEmail: "E-mel kepada agensi", chPortal: "Portal dalam talian agensi (anda hantar sendiri)", chApp: "Aplikasi agensi (anda hantar sendiri)",
    chAppHotline: "Aplikasi atau talian agensi (anda hantar sendiri)", chWhatsApp: "WhatsApp (anda hantar sendiri)", chPhone: "Panggilan telefon (anda buat sendiri)",
    chEmergency: "Talian kecemasan 999", chHandoffOnly: "Saluran rasmi agensi sahaja",
    handoffNote: "Agensi ini tidak menerima aduan melalui e-mel. Selepas anda menghantar, kami akan sediakan teks untuk anda hantar sendiri.",
    handoffOnlyNote: "Laporkan terus kepada {agency} melalui saluran rasminya. TownHall GPT tidak menyimpan atau memanjangkan laporan seperti ini.",
    openPortal: "Buka laman rasmi",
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
    photosAttached: "📷 {n} gambar dilampirkan", photoBadType: "Hanya gambar JPG, PNG atau WebP sehingga 5 MB.", photoMax: "Anda boleh lampirkan sehingga 3 gambar.", photoFailed: "Satu gambar gagal dimuat naik. Buang dan cuba lagi.", photoWait: "Tunggu sehingga gambar selesai dimuat naik.", photoUnavailable: "Muat naik gambar tidak tersedia sekarang.",
    typeYes: "Tekan Hantar, atau taip \"ya\".", replaced: "Diganti oleh ringkasan baharu di bawah.", editHint: "Beritahu saya apa yang perlu diubah di kotak bawah.", allDetails: "Semua butiran", demo: "Demo", officeLocation: "Lokasi pejabat", openMap: "Buka di Google Maps", demoMapNote: "Lokasi daripada senarai awam (demo).",
  },
  zh: {
    deliveredVia: "提交方式", trackedIn: "通过 {hub} 追踪",
    chEmail: "电邮至机构", chPortal: "机构网上平台（由您提交）", chApp: "机构应用程序（由您提交）",
    chAppHotline: "机构应用程序或热线（由您提交）", chWhatsApp: "WhatsApp（由您发送）", chPhone: "电话（由您拨打）",
    chEmergency: "紧急热线 999", chHandoffOnly: "仅限机构官方渠道",
    handoffNote: "该机构不接受电邮投诉。提交后，我们会为您准备好文字，由您自行发送。",
    handoffOnlyNote: "请直接通过 {agency} 的官方渠道举报。TownHall GPT 不会保存或转发此类举报。",
    openPortal: "打开官方网站",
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
    photosAttached: "📷 已附上 {n} 张照片", photoBadType: "仅限 5 MB 以内的 JPG、PNG 或 WebP 照片。", photoMax: "最多可附上 3 张照片。", photoFailed: "有一张照片上传失败，请移除后重试。", photoWait: "请等待照片上传完成。", photoUnavailable: "目前无法上传照片。",
    typeYes: "点击提交，或输入“是”。", replaced: "已被下方较新的摘要取代。", editHint: "请在下方输入框告诉我需要修改的内容。", allDetails: "全部详情", demo: "演示", officeLocation: "办公地点", openMap: "在 Google 地图中打开", demoMapNote: "位置来自公开资料（演示）。",
  },
  ta: {
    deliveredVia: "அனுப்பும் வழி", trackedIn: "{hub} இல் கண்காணிக்கப்படும்",
    chEmail: "நிறுவனத்துக்கு மின்னஞ்சல்", chPortal: "நிறுவனத்தின் இணைய தளம் (நீங்களே அனுப்புவீர்கள்)", chApp: "நிறுவனத்தின் செயலி (நீங்களே அனுப்புவீர்கள்)",
    chAppHotline: "நிறுவனத்தின் செயலி அல்லது ஹாட்லைன் (நீங்களே அனுப்புவீர்கள்)", chWhatsApp: "WhatsApp (நீங்களே அனுப்புவீர்கள்)", chPhone: "தொலைபேசி அழைப்பு (நீங்களே அழைப்பீர்கள்)",
    chEmergency: "அவசர எண் 999", chHandoffOnly: "நிறுவனத்தின் அதிகாரப்பூர்வ வழிகள் மட்டும்",
    handoffNote: "இந்த நிறுவனம் மின்னஞ்சல் மூலம் புகார்களை ஏற்பதில்லை. சமர்ப்பித்த பிறகு, நீங்கள் அனுப்புவதற்கான உரையைத் தயாரித்துத் தருவோம்.",
    handoffOnlyNote: "இதை {agency} நிறுவனத்தின் அதிகாரப்பூர்வ வழிகள் மூலம் நேரடியாகப் புகாரளிக்கவும். TownHall GPT இத்தகைய புகார்களைச் சேமிப்பதோ அனுப்புவதோ இல்லை.",
    openPortal: "அதிகாரப்பூர்வ தளத்தைத் திற",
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
    photosAttached: "📷 {n} படம்(கள்) இணைக்கப்பட்டன", photoBadType: "5 MB வரையிலான JPG, PNG அல்லது WebP படங்கள் மட்டும்.", photoMax: "அதிகபட்சம் 3 படங்களை இணைக்கலாம்.", photoFailed: "ஒரு படம் பதிவேற்றப்படவில்லை. அதை அகற்றி மீண்டும் முயலவும்.", photoWait: "படங்கள் பதிவேற்றம் முடியும் வரை காத்திருக்கவும்.", photoUnavailable: "இப்போது படங்களைப் பதிவேற்ற முடியாது.",
    typeYes: "சமர்ப்பி என்பதைத் தட்டவும், அல்லது \"ஆம்\" என்று தட்டச்சு செய்யவும்.", replaced: "கீழே உள்ள புதிய சுருக்கத்தால் மாற்றப்பட்டது.", editHint: "எதை மாற்ற வேண்டும் என்று கீழே உள்ள பெட்டியில் சொல்லுங்கள்.", allDetails: "அனைத்து விவரங்கள்", demo: "டெமோ", officeLocation: "அலுவலக இருப்பிடம்", openMap: "Google Maps-இல் திற", demoMapNote: "பொதுப் பட்டியல்களிலிருந்து இருப்பிடம் (டெமோ).",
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

// ---------- Delivery channels (data/agency-directory.csv) ----------
const CHANNEL_KEY: Record<DeliveryChannel, keyof Strings> = {
  "Email": "chEmail", "Portal handoff": "chPortal", "App handoff": "chApp", "App / hotline handoff": "chAppHotline",
  "WhatsApp handoff": "chWhatsApp", "Phone handoff": "chPhone", "Emergency handoff": "chEmergency",
  "Handoff only - do not auto-send": "chHandoffOnly",
};
/** Channels where the citizen sends the report themselves (a TH- case is still created). */
export const isHandoff = (d?: Delivery) =>
  !!d && ["Portal handoff", "App handoff", "App / hotline handoff", "WhatsApp handoff", "Phone handoff"].includes(d.channel);
/** Channels where nothing is submitted at all. */
export const isBlockedChannel = (d?: Delivery) => !!d && (d.channel === "Emergency handoff" || d.channel === "Handoff only - do not auto-send");
const channelText = (d: Delivery, s: Strings) => s[CHANNEL_KEY[d.channel]] ?? d.channel;
/** "Delivered via: Email to agency · tracked in SISPAA". Empty when the agency has no directory row. */
function deliveredVia(a: AgencyRef, s: Strings): string {
  const d = a.delivery;
  if (!d) return "";
  const hub = d.hub !== "None" && d.hub !== "Own system" ? ` · ${fill(s.trackedIn, { hub: d.hub })}` : "";
  return `<p class="delivered-via small"><span class="dim">${esc(s.deliveredVia)}:</span> ${esc(channelText(d, s))}${esc(hub)}</p>`;
}
/** Emergency and handoff-only channels: a call/official-channel block instead of Submit. */
function blockedChannel(a: AgencyRef, s: Strings): string {
  const d = a.delivery!;
  if (d.channel === "Emergency handoff")
    return `<a class="emergency-call" href="tel:999"><span class="em-num">999</span><span>${esc(s.emergencyTitle)}</span></a>`;
  const url = d.handoff?.url;
  return `<p class="handoff-only">${esc(fill(s.handoffOnlyNote, { agency: a.name }))}</p>
    ${url ? `<a class="btn primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.openPortal)}</a>` : ""}`;
}

// ---------- Logo and office map (data/agency-directory.csv logo/maps columns) ----------
/** "Majlis Bandaraya Johor Bahru (MBJB)" → "MB"; "Tenaga Nasional Berhad" → "TN". */
const initials = (name: string) => {
  const abbr = name.match(/\(([A-Z][A-Za-z@&]{1,})\)/)?.[1];
  const src = abbr ?? name.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("");
  return (src || name).replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase();
};
/** Agency favicon, or an initials badge when the agency has no directory row. */
const agencyLogo = (a: AgencyRef, small = false) => a.logoUrl
  ? `<img class="agency-logo${small ? " sm" : ""}" src="${esc(a.logoUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
  : `<span class="agency-initials${small ? " sm" : ""}" aria-hidden="true">${esc(initials(a.name))}</span>`;
const mapLink = (a: AgencyRef, s: Strings) => a.mapsUrl
  ? `<a class="btn map-link" href="${esc(a.mapsUrl)}" target="_blank" rel="noopener noreferrer">${esc(s.openMap)}</a>` : "";
/** Office address, embedded map (only when the listing had a full address) and a Google Maps link. */
function officeMap(a: AgencyRef, s: Strings): string {
  if (!a.mapsUrl && !a.officeAddress) return "";
  const embed = a.mapsEmbedUrl
    ? `<iframe class="agency-map" src="${esc(a.mapsEmbedUrl)}" title="${esc(`${s.officeLocation}: ${a.name}`)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>` : "";
  return `<div class="agency-office">
    <div class="dim small">${esc(s.officeLocation)}</div>
    ${a.officeAddress ? `<p class="office-address small">${esc(a.officeAddress)}</p>` : ""}
    ${embed}
    <div class="office-actions">${mapLink(a, s)}<span class="dim small">${esc(s.demoMapNote)}</span></div>
  </div>`;
}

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
    `<div class="agency-sec"><div class="row">${agencyLogo(a, true)}<strong>${esc(a.name)}</strong>${levelPill(a.level, s)}</div>${contactList(a, s, 2)}${a.mapsUrl ? `<div class="office-actions">${mapLink(a, s)}</div>` : ""}</div>`).join("");
  return `<div class="card agency-card${r.notSubmittable ? " not-applicable" : ""}">
    ${r.notSubmittable ? `<p class="na-note">${esc(s.notApplicable)}</p>` : ""}
    <div class="row agency-head">${agencyLogo(p)}<h3>${esc(p.name)}</h3></div>
    <div class="badges">${levelPill(p.level, s)}${r.notSubmittable ? "" : badge}</div>
    ${reason ? `<p class="agency-reason"><span class="dim">${esc(s.why)}:</span> ${esc(reason)}</p>` : ""}
    ${r.notSubmittable ? "" : deliveredVia(p, s)}
    ${!r.notSubmittable && isBlockedChannel(p.delivery) ? blockedChannel(p, s) : ""}
    ${primaryContacts || (r.notSubmittable || isBlockedChannel(p.delivery) ? "" : `<p class="dim small">${esc(s.noContacts)}</p>`)}
    ${officeMap(p, s)}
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

/** Photo thumbnails: dataURL thumbs made in the browser (chat) or presigned GETs (Track, linked to the full image). */
export function thumbsHtml(srcs: string[], label: string, link = false): string {
  const imgs = srcs.filter(Boolean).map((u) => link
    ? `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${esc(label)}" loading="lazy"></a>`
    : `<img src="${esc(u)}" alt="">`);
  return imgs.length ? `<div class="thumbs" aria-label="${esc(label)}">${imgs.join("")}</div>` : "";
}

export function confirmCard(b: Extract<UIBlock, { type: "confirm_card" }>, cs: CaseState, lang?: string, thumbs: Record<string, string> = {}): string {
  const s = strings(lang);
  const details = Object.entries(b.details ?? {}).filter(([k, v]) => k && v);
  const agency = cs.routing?.primary;
  const photos = (cs.photos ?? []).slice(0, 3).map((k) => thumbs[k]).filter(Boolean);
  const field = (key: string, label: string, type: string, auto: string) =>
    `<label><span>${esc(label)}</span><input type="${type}" data-field="${key}" autocomplete="${auto}" maxlength="120"></label>`;
  return `<div class="card confirm-card" data-pending="1">
    <h3>${esc(s.confirmTitle)}</h3>
    <div class="confirm-summary">${summaryHtml(b.summary)}</div>
    ${agency ? `<dl class="kv"><dt>${esc(s.agency)}</dt><dd><strong>${esc(agency.name)}</strong></dd></dl>${deliveredVia(agency, s)}` : ""}
    ${agency && isHandoff(agency.delivery) ? `<p class="dim small">${esc(s.handoffNote)}</p>` : ""}
    ${details.length ? `<details class="all-details"><summary>${esc(s.allDetails)}</summary><dl class="kv">${details.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></details>` : ""}
    ${thumbsHtml(photos, s.photos)}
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

// ---------- Info card (Task 11): sample garbage schedule ----------
const WEEK: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const TI = {
  en: { title: "Rubbish collection", sample: "Sample schedule", domestic: "Household waste", recycling: "Recycling", bulky: "Bulky waste",
    collector: "Collected by", next: "Next collection", bulkyRule: "{nth} {day} of each month", nth: ["", "First", "Second", "Third", "Fourth"],
    days: { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" },
    note: "Demo sample data, not the official timetable.", report: "Report a missed collection",
    say: "I want to report a missed rubbish collection in {place}.", locale: "en-MY",
    localCouncil: "The local council for {place}" },
  ms: { title: "Jadual kutipan sampah", sample: "Contoh jadual", domestic: "Sisa domestik", recycling: "Kitar semula", bulky: "Sisa pukal",
    collector: "Dikutip oleh", next: "Kutipan seterusnya", bulkyRule: "{day} {nth} setiap bulan", nth: ["", "pertama", "kedua", "ketiga", "keempat"],
    days: { mon: "Isnin", tue: "Selasa", wed: "Rabu", thu: "Khamis", fri: "Jumaat", sat: "Sabtu", sun: "Ahad" },
    note: "Data contoh demo, bukan jadual rasmi.", report: "Laporkan sampah tak dikutip",
    say: "Saya nak laporkan sampah tak dikutip di {place}.", locale: "ms-MY",
    localCouncil: "Pihak berkuasa tempatan {place}" },
  zh: { title: "垃圾收集时间", sample: "示例时间表", domestic: "生活垃圾", recycling: "回收", bulky: "大型废物",
    collector: "收集单位", next: "下次收集", bulkyRule: "每月第{nth}个{day}", nth: ["", "一", "二", "三", "四"],
    days: { mon: "星期一", tue: "星期二", wed: "星期三", thu: "星期四", fri: "星期五", sat: "星期六", sun: "星期日" },
    note: "演示用示例数据，并非官方时间表。", report: "投诉垃圾未收集",
    say: "我想投诉{place}的垃圾没有被收集。", locale: "zh-CN",
    localCouncil: "{place}地方政府" },
  ta: { title: "குப்பை சேகரிப்பு அட்டவணை", sample: "மாதிரி அட்டவணை", domestic: "வீட்டுக் குப்பை", recycling: "மறுசுழற்சி", bulky: "பெரிய கழிவுகள்",
    collector: "சேகரிப்பவர்", next: "அடுத்த சேகரிப்பு", bulkyRule: "ஒவ்வொரு மாதமும் {nth} {day}", nth: ["", "முதல்", "இரண்டாவது", "மூன்றாவது", "நான்காவது"],
    days: { mon: "திங்கள்", tue: "செவ்வாய்", wed: "புதன்", thu: "வியாழன்", fri: "வெள்ளி", sat: "சனி", sun: "ஞாயிறு" },
    note: "டெமோ மாதிரித் தரவு, அதிகாரப்பூர்வ அட்டவணை அல்ல.", report: "சேகரிக்கப்படாத குப்பையைப் புகாரளி",
    say: "{place} இல் குப்பை சேகரிக்கப்படவில்லை என்று புகார் செய்ய விரும்புகிறேன்.", locale: "ta-MY",
    localCouncil: "{place} உள்ளாட்சி மன்றம்" },
} satisfies Record<Lang, unknown>;

/** Next collection day in Malaysian time (today only if the window hasn't ended). Shown as a date so restored chats stay correct. */
export function nextCollection(days: Weekday[], window: string, now = new Date()): Date | undefined {
  if (!days.length) return undefined;
  const myt = new Date(now.getTime() + 8 * 3600_000);             // MYT = UTC+8, no DST
  const end = window.split("-")[1]?.trim() ?? "23:59";
  const [eh, em] = end.split(":").map(Number);
  const endedToday = myt.getUTCHours() * 60 + myt.getUTCMinutes() >= (eh || 0) * 60 + (em || 0);
  for (let i = endedToday ? 1 : 0; i < 8; i++) {
    const d = new Date(myt.getTime() + i * 86400_000);
    if (days.includes(WEEK[d.getUTCDay()])) return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  return undefined;
}

export function infoCard(info: LocalInfo, lang?: string): string {
  const t = TI[(lang as Lang) in TI ? (lang as Lang) : "en"];
  const sc = info.schedule;
  const dayList = (d: Weekday[]) => d.map((x) => t.days[x]).join(", ");
  const place = info.area.includes(info.state) || /,/.test(info.area) ? info.area : `${info.area}, ${info.state}`;
  const row = (k: string, v: string) => (v ? `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>` : "");
  const report = `<button type="button" class="btn primary" data-say="${esc(fill(t.say, { place }))}">${esc(t.report)}</button>`;
  const next = nextCollection(sc.domestic.days, sc.domestic.window);
  const nextText = next ? next.toLocaleDateString(t.locale, { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }) : "";
  return `<div class="card info-card">
    <div class="row agency-head"><h3>${esc(t.title)}</h3></div>
    <div class="badges"><span class="pill wait">${esc(t.sample)}</span><span class="pill">${esc(place)}</span></div>
    <dl class="kv">
      ${row(t.domestic, `${dayList(sc.domestic.days)}, ${sc.domestic.window}`)}
      ${row(t.next, nextText)}
      ${sc.recycling ? row(t.recycling, `${dayList(sc.recycling.days)}, ${sc.recycling.window}`) : ""}
      ${sc.bulky ? row(t.bulky, fill(t.bulkyRule, { nth: t.nth[sc.bulky.nth], day: t.days[sc.bulky.day] })) : ""}
      ${row(t.collector, sc.collector || fill(t.localCouncil, { place: info.area }))}
    </dl>
    <p class="dim small">${esc(t.note)}</p>
    ${report}
  </div>`;
}

/** Cards shown above the reply (emergency) and below it (agency, confirm, info). */
export function renderBlocks(blocks: UIBlock[], cs: CaseState, lang?: string, thumbs: Record<string, string> = {}): { before: string; after: string } {
  let before = "", after = "";
  for (const b of blocks ?? []) {
    if (b.type === "emergency") before += emergencyBanner(b, lang);
    else if (b.type === "agency_card") after += agencyCard(b.routing, lang);
    else if (b.type === "confirm_card") after += confirmCard(b, cs, lang, thumbs);
    else if (b.type === "info_card") after += infoCard(b.info, lang);
  }
  return { before, after };
}

// ---------- Submission and tracking (Task 10) ----------
const TRACK_EN = {
  pipeCheck: "Checking your report", pipeRoute: "Finding who's in charge", pipeRef: "Creating your reference number", pipeSend: "Sending to",
  submittedTitle: "Report submitted", refLabel: "Reference number", copy: "Copy", copied: "Reference number copied",
  track: "Track this report", next: "What happens next",
  nextBody: "{agency} receives your report through its complaints channel. You can follow its progress on the Track page with your reference number. You don't need to follow up.",
  escalate: "No action after 14 days? You can escalate to the Public Complaints Bureau (BPA) through SISPAA.",
  demoNotSent: "Demo: not sent to a real agency.", submitFailed: "Couldn't submit just now. Please try again.",
  trackTitle: "My reports", trackIntro: "Enter a reference number, or open one of your recent reports. No account needed.",
  trackBtn: "Track", recent: "Recent reports", noReports: "No reports yet. When you submit a report in the chat, you get a reference number (TH-...) and can follow its progress here.",
  notFound: "We couldn't find a report with reference {ref}. Check the number and try again.",
  loadFailed: "Couldn't load this report just now. It will retry automatically.",
  handledBy: "Handled by", location: "Location", submittedOn: "Submitted", updates: "Updates", latest: "Latest", details: "Details",
  back: "Back to My reports", autoRefresh: "Updates automatically every 10 seconds.",
  noteRouted: "Sent to {agency} (simulated)", noteReceived: "Acknowledged by agency intake (simulated)",
  sendYourself: "Send it yourself", handoffBody: "{agency} doesn't take complaints by email. Copy the report below and send it with the buttons underneath. Keep the reference number for your records.",
  copyText: "Copy report text", textCopied: "Report text copied", openWhatsApp: "Open WhatsApp with this text", callNum: "Call {tel}", category: "Category",
  noteHandoff: "Prepared for you to send to {agency}",
  SUBMITTED: "Submitted", ROUTED: "Sent to agency", RECEIVED: "Received", IN_PROGRESS: "In progress", RESOLVED: "Resolved", REJECTED: "Rejected",
};
type TrackStrings = typeof TRACK_EN;
const TT: Record<Lang, TrackStrings> = {
  en: TRACK_EN,
  ms: {
    sendYourself: "Hantar sendiri", handoffBody: "{agency} tidak menerima aduan melalui e-mel. Salin laporan di bawah dan hantar melalui butang di bawahnya. Simpan nombor rujukan untuk rekod anda.",
    copyText: "Salin teks laporan", textCopied: "Teks laporan disalin", openWhatsApp: "Buka WhatsApp dengan teks ini", callNum: "Hubungi {tel}", category: "Kategori",
    noteHandoff: "Disediakan untuk anda hantar kepada {agency}",
    pipeCheck: "Menyemak laporan anda", pipeRoute: "Mencari pihak yang bertanggungjawab", pipeRef: "Menjana nombor rujukan", pipeSend: "Menghantar kepada",
    submittedTitle: "Laporan dihantar", refLabel: "Nombor rujukan", copy: "Salin", copied: "Nombor rujukan disalin",
    track: "Jejak laporan ini", next: "Apa seterusnya",
    nextBody: "{agency} menerima laporan anda melalui saluran aduannya. Anda boleh mengikuti perkembangannya di halaman Jejak dengan nombor rujukan anda. Anda tidak perlu membuat susulan.",
    escalate: "Tiada tindakan selepas 14 hari? Anda boleh membawanya ke Biro Pengaduan Awam (BPA) melalui SISPAA.",
    demoNotSent: "Demo: tidak dihantar kepada agensi sebenar.", submitFailed: "Tidak dapat menghantar sekarang. Sila cuba lagi.",
    trackTitle: "Laporan saya", trackIntro: "Masukkan nombor rujukan, atau buka salah satu laporan terkini anda. Tiada akaun diperlukan.",
    trackBtn: "Jejak", recent: "Laporan terkini", noReports: "Belum ada laporan. Apabila anda menghantar laporan dalam perbualan, anda akan mendapat nombor rujukan (TH-...) dan boleh mengikuti perkembangannya di sini.",
    notFound: "Kami tidak menemui laporan dengan rujukan {ref}. Semak nombor itu dan cuba lagi.",
    loadFailed: "Tidak dapat memuatkan laporan ini sekarang. Ia akan cuba semula secara automatik.",
    handledBy: "Dikendalikan oleh", location: "Lokasi", submittedOn: "Dihantar", updates: "Kemas kini", latest: "Terkini", details: "Butiran",
    back: "Kembali ke Laporan saya", autoRefresh: "Dikemas kini secara automatik setiap 10 saat.",
    noteRouted: "Dihantar kepada {agency} (simulasi)", noteReceived: "Diterima oleh unit aduan agensi (simulasi)",
    SUBMITTED: "Dihantar", ROUTED: "Dihantar ke agensi", RECEIVED: "Diterima", IN_PROGRESS: "Dalam tindakan", RESOLVED: "Selesai", REJECTED: "Ditolak",
  },
  zh: {
    sendYourself: "由您自行提交", handoffBody: "{agency} 不接受电邮投诉。请复制下方报告，再通过下面的按钮提交，并保留参考编号以备查询。",
    copyText: "复制报告内容", textCopied: "报告内容已复制", openWhatsApp: "用此内容打开 WhatsApp", callNum: "拨打 {tel}", category: "类别",
    noteHandoff: "已准备好，由您提交至 {agency}",
    pipeCheck: "正在核对您的报告", pipeRoute: "正在查找负责机构", pipeRef: "正在生成参考编号", pipeSend: "正在提交至",
    submittedTitle: "报告已提交", refLabel: "参考编号", copy: "复制", copied: "参考编号已复制",
    track: "追踪此报告", next: "接下来",
    nextBody: "{agency} 将通过其投诉渠道收到您的报告。您可以凭参考编号在追踪页面查看进度，无需自行跟进。",
    escalate: "14 天后仍无行动？您可以通过 SISPAA 向公共投诉局（BPA）申诉。",
    demoNotSent: "演示：并未发送给真实机构。", submitFailed: "暂时无法提交，请再试一次。",
    trackTitle: "我的报告", trackIntro: "输入参考编号，或打开您最近的报告。无需注册账户。",
    trackBtn: "追踪", recent: "最近的报告", noReports: "还没有报告。在对话中提交报告后，您会获得参考编号（TH-...），并可在此查看进度。",
    notFound: "找不到参考编号为 {ref} 的报告。请检查编号后再试。",
    loadFailed: "暂时无法加载此报告，系统会自动重试。",
    handledBy: "负责机构", location: "地点", submittedOn: "提交时间", updates: "进度更新", latest: "最新", details: "详情",
    back: "返回我的报告", autoRefresh: "每 10 秒自动更新。",
    noteRouted: "已转交至 {agency}（模拟）", noteReceived: "机构投诉部门已受理（模拟）",
    SUBMITTED: "已提交", ROUTED: "已转交机构", RECEIVED: "已受理", IN_PROGRESS: "处理中", RESOLVED: "已解决", REJECTED: "已拒绝",
  },
  ta: {
    sendYourself: "நீங்களே அனுப்புங்கள்", handoffBody: "{agency} மின்னஞ்சல் மூலம் புகார்களை ஏற்பதில்லை. கீழே உள்ள புகாரை நகலெடுத்து, அதன் கீழுள்ள பொத்தான்கள் மூலம் அனுப்புங்கள். குறிப்பு எண்ணை உங்கள் பதிவுக்கு வைத்திருங்கள்.",
    copyText: "புகார் உரையை நகலெடு", textCopied: "புகார் உரை நகலெடுக்கப்பட்டது", openWhatsApp: "இந்த உரையுடன் WhatsApp திற", callNum: "{tel} அழைக்கவும்", category: "வகை",
    noteHandoff: "{agency} நிறுவனத்துக்கு நீங்கள் அனுப்புவதற்குத் தயாரிக்கப்பட்டது",
    pipeCheck: "உங்கள் புகாரைச் சரிபார்க்கிறது", pipeRoute: "பொறுப்பான நிறுவனத்தைக் கண்டறிகிறது", pipeRef: "குறிப்பு எண்ணை உருவாக்குகிறது", pipeSend: "அனுப்புகிறது:",
    submittedTitle: "புகார் சமர்ப்பிக்கப்பட்டது", refLabel: "குறிப்பு எண்", copy: "நகலெடு", copied: "குறிப்பு எண் நகலெடுக்கப்பட்டது",
    track: "இந்தப் புகாரைக் கண்காணி", next: "அடுத்து என்ன",
    nextBody: "{agency} தனது புகார் வழியாக உங்கள் புகாரைப் பெறும். உங்கள் குறிப்பு எண்ணைக் கொண்டு கண்காணிப்புப் பக்கத்தில் முன்னேற்றத்தைப் பார்க்கலாம். நீங்கள் பின்தொடர வேண்டியதில்லை.",
    escalate: "14 நாட்களுக்குப் பிறகும் நடவடிக்கை இல்லையா? SISPAA வழியாகப் பொதுப் புகார் பணியகத்திடம் (BPA) மேல்முறையீடு செய்யலாம்.",
    demoNotSent: "டெமோ: உண்மையான நிறுவனத்துக்கு அனுப்பப்படவில்லை.", submitFailed: "இப்போது சமர்ப்பிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    trackTitle: "என் புகார்கள்", trackIntro: "குறிப்பு எண்ணை உள்ளிடவும், அல்லது உங்கள் சமீபத்திய புகாரைத் திறக்கவும். கணக்கு தேவையில்லை.",
    trackBtn: "கண்காணி", recent: "சமீபத்திய புகார்கள்", noReports: "இன்னும் புகார்கள் இல்லை. உரையாடலில் புகாரைச் சமர்ப்பித்தால், குறிப்பு எண் (TH-...) கிடைக்கும்; அதன் முன்னேற்றத்தை இங்கே பார்க்கலாம்.",
    notFound: "{ref} என்ற குறிப்பு எண்ணுடன் புகார் எதுவும் இல்லை. எண்ணைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    loadFailed: "இந்தப் புகாரை இப்போது ஏற்ற முடியவில்லை. தானாகவே மீண்டும் முயற்சிக்கும்.",
    handledBy: "கையாளும் நிறுவனம்", location: "இடம்", submittedOn: "சமர்ப்பித்த நேரம்", updates: "புதுப்பிப்புகள்", latest: "சமீபத்தியது", details: "விவரங்கள்",
    back: "என் புகார்களுக்குத் திரும்பு", autoRefresh: "ஒவ்வொரு 10 வினாடிக்கும் தானாகப் புதுப்பிக்கப்படும்.",
    noteRouted: "{agency} நிறுவனத்துக்கு அனுப்பப்பட்டது (மாதிரி)", noteReceived: "நிறுவனத்தின் புகார் பிரிவு பெற்றுக்கொண்டது (மாதிரி)",
    SUBMITTED: "சமர்ப்பிக்கப்பட்டது", ROUTED: "நிறுவனத்துக்கு அனுப்பப்பட்டது", RECEIVED: "பெறப்பட்டது", IN_PROGRESS: "நடவடிக்கையில்", RESOLVED: "தீர்க்கப்பட்டது", REJECTED: "நிராகரிக்கப்பட்டது",
  },
};
const tstrings = (lang?: string): TrackStrings => TT[(lang as Lang) in TT ? (lang as Lang) : "en"];
const LOCALE: Record<Lang, string> = { en: "en-MY", ms: "ms-MY", zh: "zh-CN", ta: "ta-MY" };
const when = (iso: string, lang?: string) => {
  try {
    return new Date(iso).toLocaleString(LOCALE[(lang as Lang) in LOCALE ? (lang as Lang) : "en"], { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  } catch { return iso; }
};
const FLOW: Status[] = ["SUBMITTED", "ROUTED", "RECEIVED", "IN_PROGRESS", "RESOLVED"];
const statusPill = (st: Status, t: TrackStrings) =>
  `<span class="pill status-${esc(st.toLowerCase())}${st === "RESOLVED" ? " done" : ""}">${esc(t[st] ?? st)}</span>`;

/** The .pipeline shown while the case is created. app.js marks steps done one by one (data-step). */
export function submitPipeline(agencyName: string, lang?: string): string {
  const t = tstrings(lang);
  const steps = [t.pipeCheck, t.pipeRoute, t.pipeRef, `${t.pipeSend} ${agencyName}`];
  return `<ol class="pipeline submit-pipeline">${steps.map((l, i) => `<li data-step="${i}"><span class="dot"></span><span>${esc(l)}</span></li>`).join("")}</ol>`;
}

/** SubmittedCard: fixed templates only, so nothing in it comes from the model (design.md §6.3). */
export function submittedCard(c: Case, lang?: string): string {
  const s = strings(lang), t = tstrings(lang);
  const p = c.routing.primary;
  return `<div class="card submitted-card" data-ref="${esc(c.ref)}">
    <div class="row"><h3>${esc(t.submittedTitle)}</h3><span class="pill demo-pill">${esc(s.demo)}</span></div>
    <div class="ref-box"><div><div class="dim small">${esc(t.refLabel)}</div><div class="ref-num">${esc(c.ref)}</div></div>
      <button type="button" class="chip copy-ref" data-copy="${esc(c.ref)}" data-copied="${esc(t.copied)}">${esc(t.copy)}</button></div>
    <dl class="kv"><dt>${esc(s.agency)}</dt><dd><strong>${esc(p.name)}</strong> ${levelPill(p.level, s)}</dd></dl>
    ${deliveredVia(p, s)}
    ${isHandoff(p.delivery) ? handoffStep(c, lang) : `${contactList(p, s)}
    <p><strong>${esc(t.next)}</strong></p>
    <p>${esc(fill(t.nextBody, { agency: p.name }))}</p>`}
    <p class="dim small">${esc(t.escalate)}</p>
    <div class="confirm-actions"><button type="button" class="btn primary" data-track="${esc(c.ref)}">${esc(t.track)}</button></div>
    <p class="dim small demo-label">${esc(t.demoNotSent)}</p>
  </div>`;
}

const human = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
export const placeText = (l: Case["location"]) =>
  [l.street, l.area, l.city, l.state].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ");

/** The structured complaint the citizen pastes into the agency's portal, app or WhatsApp. */
export function handoffText(c: Case, lang?: string): string {
  const t = tstrings(lang);
  const place = placeText(c.location ?? {});
  return [
    `${c.summary}`,
    "",
    `${t.refLabel}: ${c.ref}`,
    `${t.category}: ${human(c.category)}${c.subtype ? ` (${c.subtype})` : ""}`,
    place ? `${t.location}: ${place}${c.location?.landmark ? ` (${c.location.landmark})` : ""}` : "",
    ...Object.entries(c.details ?? {}).map(([k, v]) => `${k}: ${v}`),
    `${t.submittedOn}: ${when(c.createdAt, lang)}`,
  ].filter((l, i) => l || i === 1).join("\n").slice(0, 1800);
}

/** "Send it yourself": copy the text, then open the portal, WhatsApp or the phone line. */
function handoffStep(c: Case, lang?: string): string {
  const s = strings(lang), t = tstrings(lang);
  const p = c.routing.primary, d = p.delivery!, h = d.handoff ?? {};
  const text = handoffText(c, lang);
  const actions = [
    h.whatsapp ? `<a class="btn primary" href="https://wa.me/${esc(h.whatsapp)}?text=${esc(encodeURIComponent(text))}" target="_blank" rel="noopener noreferrer">${esc(t.openWhatsApp)}</a>` : "",
    h.url ? `<a class="btn primary" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">${esc(s.openPortal)}</a>` : "",
    h.tel ? `<a class="btn" href="tel:${esc(h.tel)}">${esc(fill(t.callNum, { tel: h.tel }))}</a>` : "",
  ].join("");
  return `<div class="handoff-step">
    <p><strong>${esc(t.sendYourself)}</strong></p>
    <p>${esc(fill(t.handoffBody, { agency: p.name }))}</p>
    ${d.channel !== "Email" && !h.url && !h.whatsapp && !h.tel ? `<p class="dim small">${esc(d.address)}</p>` : ""}
    <textarea class="handoff-text" readonly rows="6" aria-label="${esc(t.copyText)}">${esc(text)}</textarea>
    <div class="confirm-actions"><button type="button" class="btn" data-copy="${esc(text)}" data-copied="${esc(t.textCopied)}">${esc(t.copyText)}</button>${actions}</div>
  </div>`;
}

export interface RecentRef { ref: string; summary: string; agency: string; createdAt: string; status: Status }

const miniSteps = (st: Status) => {
  const n = FLOW.indexOf(st);
  return `<div class="mini-steps">${FLOW.map((_, i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</div>`;
};

/** Track page (the "My reports" view): ref input plus the recent refs from localStorage. */
export function trackPage(recent: RecentRef[], lang?: string, message = ""): string {
  const t = tstrings(lang);
  const list = recent.length
    ? `<div class="side-label track-label">${esc(t.recent)}</div>` + recent.map((r) => `<button type="button" class="report-item" data-track="${esc(r.ref)}">
        <div class="row"><strong>${esc(r.summary)}</strong>${statusPill(r.status, t)}</div>
        ${miniSteps(r.status)}
        <div class="dim small">${esc(r.ref)} · ${esc(r.agency)} · ${esc(when(r.createdAt, lang))}</div>
      </button>`).join("")
    : `<div class="empty"><p class="dim">${esc(t.noReports)}</p></div>`;
  return `<h2>${esc(t.trackTitle)}</h2>
    <p class="dim">${esc(t.trackIntro)}</p>
    <form class="track-form" id="trackForm" autocomplete="off">
      <input id="trackInput" type="text" placeholder="TH-20261206-1234" aria-label="${esc(t.refLabel)}" maxlength="20" spellcheck="false">
      <button type="submit" class="btn primary">${esc(t.trackBtn)}</button>
    </form>
    ${message ? `<div class="empty track-msg" role="status"><p>${esc(message)}</p></div>` : ""}
    <div class="report-list">${list}</div>
    <p class="dim small">${esc(t.demoNotSent)}</p>`;
}

export const notFoundText = (ref: string, lang?: string) => fill(tstrings(lang).notFound, { ref });

// System notes are fixed text: show them in the page language. Agency notes are shown as written.
const eventNote = (e: Case["events"][number], agency: string, t: TrackStrings, handoff = false) =>
  e.by === "system" && e.status === "ROUTED" ? fill(handoff ? t.noteHandoff : t.noteRouted, { agency })
  : e.by === "system" && e.status === "RECEIVED" ? t.noteReceived
  : e.note ?? "";

/** Detail view: summary, status timeline (.steps), events (.feed, newest first), "Handled by". */
export function trackDetail(c: Case, lang?: string, error = ""): string {
  const s = strings(lang), t = tstrings(lang);
  const n = FLOW.indexOf(c.status);
  const rejected = c.status === "REJECTED";
  const p = c.routing.primary;
  const steps = FLOW.map((st, i) => `<div class="step${i <= n ? " on" : ""}${i === n ? " now" : ""}"><i></i>${esc(t[st])}</div>`).join("");
  const events = [...c.events].reverse().map((e, i) => `<li><strong>${esc(t[e.status] ?? e.status)}</strong>${i === 0 ? ` <span class="pill">${esc(t.latest)}</span>` : ""}
      ${eventNote(e, p.name, t, isHandoff(p.delivery)) ? `<div>${esc(eventNote(e, p.name, t, isHandoff(p.delivery)))}</div>` : ""}<small>${esc(when(e.at, lang))}</small></li>`).join("");
  const loc = c.location ?? {};
  const place = [loc.street, loc.area, loc.city, loc.state].filter(Boolean).join(", ");
  const details = Object.entries(c.details ?? {});
  return `<button type="button" class="back" data-view="reports">← ${esc(t.back)}</button>
    <div class="row"><h2>${esc(c.summary)}</h2></div>
    <div class="badges">${statusPill(c.status, t)}<span class="pill demo-pill">${esc(s.demo)}</span></div>
    <p class="dim small">${esc(t.refLabel)}: <strong class="ref-inline">${esc(c.ref)}</strong> · ${esc(t.submittedOn)} ${esc(when(c.createdAt, lang))}</p>
    ${error ? `<p class="dim small track-err" role="status">${esc(error)}</p>` : ""}
    ${rejected ? "" : `<div class="steps">${steps}</div>`}
    <div class="card"><h3>${esc(t.updates)}</h3><ul class="feed">${events}</ul><p class="dim small">${esc(t.autoRefresh)}</p></div>
    <div class="card"><h3>${esc(t.handledBy)}</h3>
      <div class="row agency-head"><strong>${esc(p.name)}</strong></div>
      <div class="badges">${levelPill(p.level, s)}</div>
      ${contactList(p, s)}
    </div>
    <div class="card"><h3>${esc(t.details)}</h3><dl class="kv">
      ${place ? `<dt>${esc(t.location)}</dt><dd>${esc(place)}</dd>` : ""}
      ${details.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}
    </dl>${thumbsHtml(c.photoUrls ?? [], s.photos, true)}</div>
    <p class="dim small demo-label">${esc(t.demoNotSent)}</p>`;
}
export { tstrings };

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

export const THCards = { thumbsHtml, handoffText, renderBlocks, isYes, readContact, orderContacts, strings, guessLang, submitPipeline, submittedCard, trackPage, trackDetail, notFoundText, tstrings };

declare global {
  interface Window { THCards: typeof THCards }
}

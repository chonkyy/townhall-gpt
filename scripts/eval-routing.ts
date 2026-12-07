// Routing eval (Task 14): one-shot user messages → chat() → compare caseState.routing.primary.id.
// Calls Bedrock (about USD 0.2 per full run). Needs AWS_PROFILE=thgpt.
//   npm run eval                 # all cases
//   npm run eval -- ms-03 zh     # only cases whose id contains one of these strings
// Writes docs/eval-results.md (accuracy number for the deck).
import { writeFileSync } from "node:fs";
import { chat } from "../api/src/chat/chat.js";
import { emptyCaseState } from "../api/src/shared/types.js";

process.env.AWS_REGION ??= "ap-southeast-5";

type Case = { id: string; text: string; expect: string[] };

// expect: acceptable primary agency ids (agencies.json / councils.json).
const CASES: Case[] = [
  // English
  { id: "en-01", text: "There's no water coming out of my taps since this morning in Bayan Lepas, Penang.", expect: ["pbapp"] },
  { id: "en-02", text: "Big pothole on Jalan SS2/24, a residential road in Petaling Jaya, Selangor. Cars keep hitting it.", expect: ["mbpj"] },
  { id: "en-03", text: "Power cut in my whole street in Taman Molek, Johor Bahru since 2pm.", expect: ["tnb"] },
  { id: "en-04", text: "Rubbish has been dumped illegally next to the playground in Setapak, Kuala Lumpur.", expect: ["swcorp"] },
  { id: "en-05", text: "Stray dogs keep chasing children near Taman Tun Dr Ismail market in Kuala Lumpur.", expect: ["dbkl"] },
  { id: "en-06", text: "I lost my MyKad yesterday somewhere in Kuantan, Pahang. What do I do?", expect: ["jpn"] },
  { id: "en-07", text: "The streetlight outside my house in Taman Melawati, Selangor has been off for a week.", expect: ["tnb"] },
  { id: "en-08", text: "Sewage is overflowing from a manhole in Bandar Baru Bangi, Selangor. It smells terrible.", expect: ["iwk"] },
  { id: "en-09", text: "A factory in Pasir Gudang, Johor is releasing black smoke every night.", expect: ["jas"] },
  { id: "en-10", text: "Blackout in Kota Kinabalu, Sabah, my whole area has had no electricity for 3 hours.", expect: ["sesb"] },
  { id: "en-11", text: "I complained to my council about a blocked drain 3 months ago (ref MBSA-1234) and nothing has been done. Shah Alam, Selangor.", expect: ["bpa"] },
  { id: "en-12", text: "My internet provider has cut my fibre for two weeks and their hotline keeps ignoring me. I'm in Ipoh, Perak.", expect: ["mcmc"] },
  // Bahasa Melayu
  { id: "ms-01", text: "Tiada bekalan air di rumah saya di Seremban, Negeri Sembilan sejak semalam.", expect: ["sains"] },
  { id: "ms-02", text: "Lampu isyarat di persimpangan Jalan Tun Razak, Kuala Lumpur rosak dan berkelip sahaja.", expect: ["klccc"] },
  { id: "ms-03", text: "Ada kereta terbiar lebih sebulan di tempat letak kereta flat kami di Subang Jaya, Selangor.", expect: ["mbsj"] },
  { id: "ms-04", text: "Kedai di Kota Bharu, Kelantan jual minyak masak lebih mahal dari harga kawalan.", expect: ["kpdn"] },
  { id: "ms-05", text: "Saya nak buat aduan bas Rapid KL selalu lambat lebih 40 minit di laluan Shah Alam.", expect: ["rapidkl"] },
  { id: "ms-06", text: "Sampah di taman perumahan saya di Kuching, Sarawak tak dikutip dua minggu. Kawasan Kuching Utara.", expect: ["dbku"] },
  { id: "ms-07", text: "Saya kena tipu RM3,000 dalam scam pelaburan semalam. Saya di Melaka.", expect: ["nsrc"] },
  { id: "ms-08", text: "Bekalan elektrik terputus di kampung saya di Alor Setar, Kedah.", expect: ["tnb"] },
  // 中文
  { id: "zh-01", text: "槟城乔治市我家今天早上开始停水了。", expect: ["pbapp"] },
  { id: "zh-02", text: "吉隆坡蕉赖的组屋旁边有人乱丢垃圾，已经一个星期了。", expect: ["swcorp"] },
  { id: "zh-03", text: "雪兰莪八打灵再也SS2的住宅区路上有个大坑洞，很危险。", expect: ["mbpj"] },
  { id: "zh-04", text: "新山士姑来附近有很多流浪狗，晚上一直叫，还追摩托车。", expect: ["mbip", "mbjb"] },
  { id: "zh-05", text: "我的驾照过期了，想更新，我住在怡保。", expect: ["jpj"] },
  { id: "zh-06", text: "柔佛新山我家停电了三个小时。", expect: ["tnb"] },
  // தமிழ்
  { id: "ta-01", text: "கிள்ளான், சிலாங்கூரில் என் வீட்டில் இன்று காலை முதல் தண்ணீர் வரவில்லை.", expect: ["air-selangor"] },
  { id: "ta-02", text: "ஈப்போ, பேராக்கில் என் தெருவில் மின்சாரம் இல்லை.", expect: ["tnb"] },
  { id: "ta-03", text: "கோலாலம்பூர் பிரிக்பீல்ட்ஸில் சாலையோரத்தில் குப்பை கொட்டப்பட்டுள்ளது.", expect: ["swcorp"] },
  { id: "ta-04", text: "நான் பினாங்கு, பட்டர்வொர்த்தில் இருக்கிறேன். எங்கள் பகுதியில் தெருநாய்கள் அதிகம், குழந்தைகளை துரத்துகின்றன.", expect: ["mbsp"] },
];

async function main() {
  const filters = process.argv.slice(2);
  const cases = filters.length ? CASES.filter((c) => filters.some((f) => c.id.includes(f))) : CASES;
  const rows: string[] = [];
  let pass = 0;
  const t0 = Date.now();

  for (const c of cases) {
    let got = "(error)", reply = "", tools = "";
    try {
      const out = await chat({ messages: [{ role: "user", text: c.text }], caseState: emptyCaseState(), preferredLanguage: "auto" });
      const p = out.caseState.routing?.primary;
      got = p ? p.id ?? `name:${p.name}` : out.caseState.stage === "emergency" ? "(emergency)" : "(no routing)";
      reply = out.reply.replace(/\s+/g, " ").slice(0, 120);
      tools = out.toolCalls.join(",");
    } catch (err) {
      reply = (err as Error).message;
    }
    const ok = c.expect.includes(got);
    if (ok) pass++;
    console.log(`${ok ? "PASS" : "FAIL"} ${c.id.padEnd(6)} expect ${c.expect.join("|").padEnd(16)} got ${got.padEnd(16)} [${tools}]${ok ? "" : "\n       reply: " + reply}`);
    rows.push(`| ${c.id} | ${ok ? "✅" : "❌"} | ${c.expect.join(" / ")} | ${got} | ${tools} |`);
  }

  const pct = ((100 * pass) / cases.length).toFixed(1);
  console.log(`\nAccuracy: ${pass}/${cases.length} = ${pct}% (${((Date.now() - t0) / 1000).toFixed(0)} s)`);

  if (!filters.length) {
    const md = [
      "# Routing eval results",
      "",
      `Run: ${new Date().toISOString()} · model: ${process.env.BEDROCK_MODEL_ID ?? "global.anthropic.claude-haiku-4-5-20251001-v1:0"} · script: \`scripts/eval-routing.ts\``,
      "",
      `**Accuracy: ${pass}/${cases.length} = ${pct}%** (one-shot messages in EN/BM/中文/தமிழ்; the agency is chosen by the routing engine from the details the model collects)`,
      "",
      "| Case | OK | Expected | Got | Tool calls |",
      "|---|---|---|---|---|",
      ...rows,
      "",
    ].join("\n");
    writeFileSync(new URL("../docs/eval-results.md", import.meta.url), md);
    console.log("Wrote docs/eval-results.md");
  }
}

main().catch((err) => { console.error(err); process.exit(1); });

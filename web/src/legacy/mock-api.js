// Mock chat backend. Replace window.MockChat.send with a real call (e.g. POST /chat) later.
// Contract:
//   send({ message, draft, reports, lastLocation, user, topic }) -> Promise<{
//     intent: "report" | "chat",
//     reply: string,
//     categoryId?: string,            // intent "report" only
//     divisionId?: string,
//     topic?: "schedule" | null,      // set while waiting for the user's area
//     chips?: [{ label, say }]        // optional quick replies
//   }>
// "chat" intents are information only and never need an account. "report" intents do.
window.MockChat = (() => {
  const { categories, divisions, organization, statusSteps, garbage } = window.DB;
  const has = (t, words) => words.some((w) => t.includes(w));
  const find = (t, list, words) => list.find((i) => has(t, words(i)));
  const delay = (min, max) => new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));

  const ROAD_WORDS = ["road", "jalan", "street", "lorong", "highway", "lane", "traffic", "lamp", "streetlight", "pavement", "footpath", "kerb", "junction", "roundabout", "lubang", "parit"];
  const SCHEDULE_WORDS = ["garbage", "rubbish", "trash", "waste", "sampah", "refuse", "dustbin", "recycl", "bin collection", "collection day", "pickup", "pick up", "pick-up"];
  const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const joinDays = (days) => days.map((d) => DAY[d]).reduce((s, d, i, a) => (i === 0 ? d : s + (i === a.length - 1 ? " and " : ", ") + d), "");
  function nextPickup(days) {
    const today = new Date().getDay();
    const diffs = days.map((d) => ({ d, diff: (d - today + 7) % 7 })).sort((a, b) => a.diff - b.diff)[0];
    if (diffs.diff === 0) return "today";
    if (diffs.diff === 1) return "tomorrow (" + DAY[diffs.d] + ")";
    return DAY[diffs.d] + " (in " + diffs.diff + " days)";
  }

  function scheduleReply(t, topic) {
    const area = garbage.areas.find((a) => has(t, a.aliases));
    const div = area ? divisions.find((d) => d.id === area.division) : find(t, divisions, (d) => d.aliases);
    if (area) {
      return {
        intent: "chat", topic: null,
        reply: `${area.name}, ${div.name}: household garbage is collected every ${joinDays(area.days)}, between ${area.from} and ${area.to}. Recycling is collected on ${DAY[area.recycling]}.\nThe next household pickup is ${nextPickup(area.days)}. Please put your bin out before ${area.from}.`
      };
    }
    if (div) {
      const areas = garbage.areas.filter((a) => a.division === div.id);
      return {
        intent: "chat", topic: "schedule",
        reply: `Here is the garbage collection schedule for ${div.name}:\n` +
          areas.map((a) => `- ${a.name}: ${joinDays(a.days)}, ${a.from} to ${a.to}`).join("\n") +
          "\nTell me your area and I'll give you the next pickup date.",
        chips: areas.map((a) => ({ label: a.name, say: a.name }))
      };
    }
    if (!topic && !has(t, SCHEDULE_WORDS)) return null;
    return {
      intent: "chat", topic: "schedule",
      reply: "Which area are you in? I can check the garbage truck schedule for any division.",
      chips: divisions.map((d) => ({ label: d.name, say: d.name }))
    };
  }

  async function send({ message, draft, reports, lastLocation, user, topic }) {
    await delay(900, 1700);
    const t = message.toLowerCase().trim();

    // Information requests: no account needed, and never part of a report in progress
    if (!draft) {
      const hasArea = garbage.areas.some((a) => has(t, a.aliases)) || find(t, divisions, (d) => d.aliases);
      const catHit = find(t, categories, (c) => c.keywords);
      const asksWhen = has(t, ["schedule", "when", "what day", "which day", "jadual", "bila", "time", "come", "collect"]);
      if ((has(t, SCHEDULE_WORDS) && (!catHit || asksWhen)) || (topic === "schedule" && hasArea)) {
        const r = scheduleReply(t, topic);
        if (r) return r;
      }
      if (/^(hi|hello|hey|hai|helo|selamat|good (morning|afternoon|evening))\b/.test(t)) {
        return { intent: "chat", reply: "Hello! You can ask me about the garbage truck schedule, or tell me about a road problem and where it is. I'll find the right officer at " + organization.short + ", file the report and keep you updated." };
      }
      if (has(t, ["thank", "terima kasih", "tq"])) {
        return { intent: "chat", reply: "You're welcome." };
      }
      if (has(t, ["status", "update", "progress", "my report", "laporan saya", "any news"])) {
        if (!user) return { intent: "chat", reply: "Log in to see your reports and their status. You don't need an account to ask about schedules." };
        const r = reports[0];
        if (!r) return { intent: "chat", reply: "You don't have any reports yet. Tell me about a problem and I'll file one." };
        const c = categories.find((x) => x.id === r.categoryId);
        return { intent: "chat", reply: `Your latest report ${r.id} (${c.label.toLowerCase()}, ${r.location}) is at the "${statusSteps[r.status]}" stage. Open My reports to see the full timeline.` };
      }
      if (has(t, ["who are you", "what can you do", "how does this work", "help"])) {
        return { intent: "chat", reply: "I'm TownhallGPT. Ask me for information, such as the garbage truck schedule, with no account needed. If you report a road problem, I work out which officer is responsible, send them a formal report and tell you how it's going. Reporting needs an account so you can track it." };
      }
    }

    const cat = (draft && draft.categoryId && categories.find((c) => c.id === draft.categoryId)) || find(t, categories, (c) => c.keywords);
    let div = (draft && draft.divisionId && divisions.find((d) => d.id === draft.divisionId)) || find(t, divisions, (d) => d.aliases);
    if (!div && lastLocation) div = divisions.find((d) => d.id === lastLocation);

    const looksLikeReport = draft || cat || div || has(t, ROAD_WORDS);
    if (!looksLikeReport) {
      return { intent: "chat", reply: "I can check the garbage truck schedule for your area, or help with road and drainage problems such as potholes, blocked drains, damaged signs, bridges and landslides. What do you need?" };
    }

    const out = { intent: "report", categoryId: cat && cat.id, divisionId: div && div.id };
    if (cat && div) out.reply = `Thanks. That sounds like ${cat.label.toLowerCase()} in ${div.name}.`;
    else if (cat) out.reply = `That sounds like ${cat.label.toLowerCase()}. Which area is it in?`;
    else if (div) out.reply = `Got it, ${div.name}. What kind of problem is it?`;
    else out.reply = "I can help with that. What kind of problem is it, and where?";
    return out;
  }

  return { send };
})();

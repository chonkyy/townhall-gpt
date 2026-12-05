(() => {
  const { categories, divisions, seedReports, statusSteps, organization } = window.DB;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let reports = [];      // empty for guests; filled after login
  let user = null;       // null = guest
  let pendingConv = null; // chat waiting for the user to sign in before its report is sent
  let draft = null;      // report being built in the current conversation
  let busy = false;
  let files = [];        // attached file names
  let lastLocation = "";
  let voiceMode = false; // two-way spoken conversation
  let listening = null;  // active SpeechRecognition
  let voiceDone = false; // set once a report is filed during a voice conversation
  let convs = [];        // chat history, newest first: { id, title, html, draft }
  let currentConv = null;
  let convCount = 0;

  // ---------- Views ----------
  function show(view) {
    ["home", "reports", "detail", "agency"].forEach((v) => ($("view-" + v).hidden = v !== view));
    document.querySelectorAll(".nav-item").forEach((b) =>
      b.classList.toggle("active", b.dataset.view === view || (view === "detail" && b.dataset.view === "reports")));
    $("sidebar").classList.remove("open");
  }

  function resetHome() {
    if (busy) { toast("Please wait, I'm still working on your report."); return; }
    stopVoice(); stopDictation();
    currentConv = null;
    draft = null; files = []; lastLocation = "";
    $("thread").innerHTML = "";
    renderAttached();
    $("input").value = "";
    syncComposer();
    $("main").dataset.mode = "home";
    renderLists();
    show("home");
  }

  // ---------- Chat history ----------
  function ensureConv(firstText) {
    if (currentConv) return;
    currentConv = { id: "c" + (++convCount), title: firstText.length > 48 ? firstText.slice(0, 48) + "..." : firstText, html: "", draft: null };
    convs.unshift(currentConv);
  }
  function saveConv() {
    if (!currentConv) return;
    currentConv.html = $("thread").innerHTML;
    currentConv.draft = draft;
    renderLists();
  }
  function openConv(id) {
    const c = convs.find((x) => x.id === id);
    if (!c) return;
    if (busy) { toast("Please wait, I'm still working on your report."); return; }
    stopVoice(); stopDictation();
    currentConv = c;
    draft = c.draft; files = []; lastLocation = "";
    $("thread").innerHTML = c.html;
    renderAttached();
    $("input").value = "";
    syncComposer();
    $("main").dataset.mode = "chat";
    renderLists();
    show("home");
    scrollEnd();
  }
  function seedConvs() {
    // Past chats that led to the two sample reports
    return seedReports.slice().reverse().map((r) => {
      const c = categories.find((x) => x.id === r.categoryId), d = divisions.find((x) => x.id === r.divisionId), o = d.officer;
      const html =
        '<div class="msg user">' + esc(r.text) + "</div>" +
        '<div class="msg bot"><div class="bubble"><p>' + esc("Thanks. That sounds like " + c.label.toLowerCase() + " in " + d.name + ". I'll file it with " + organization.short + " now.") + '</p></div><img src="/assets/logo-128.png" alt="" class="spark sm"></div>' +
        '<div class="msg bot"><div class="bubble"><div class="card"><h3>Report sent &middot; ' + esc(r.id) + '</h3>' +
        '<p class="dim">You don\'t need to call or follow up. We\'ll message you here when something changes.</p>' +
        '<dl class="kv"><dt>Sent to</dt><dd>' + esc(o.name) + ", " + esc(d.name) + ' Division</dd><dt>Unit</dt><dd>' + esc(c.unit) + '</dd></dl>' +
        '<button class="btn primary" data-open="' + esc(r.id) + '">Track this report</button></div></div></div>';
      return { id: "c" + (++convCount), title: c.label + " - " + r.location, html, draft: null };
    });
  }

  // ---------- Sidebar / lists ----------
  const statusPill = (r) => {
    const last = statusSteps.length - 1;
    const cls = r.status >= last ? "done" : r.status === 0 ? "wait" : "";
    return `<span class="pill ${cls}">${esc(statusSteps[r.status])}</span>`;
  };
  const catOf = (r) => categories.find((c) => c.id === r.categoryId);
  const divOf = (r) => divisions.find((d) => d.id === r.divisionId);

  function emptyReports() {
    return user
      ? '<div class="empty"><p>No reports yet.</p><p class="dim">When you report a problem, you can follow its progress here.</p></div>'
      : '<div class="empty"><p>Log in to see and track your reports.</p><p class="dim">You can ask about schedules without an account.</p><button class="btn primary" data-auth="login">Log in</button><button class="btn" data-auth="signup">Create account</button></div>';
  }

  function renderUser() {
    $("userAvatar").textContent = user ? user.name.charAt(0).toUpperCase() : "G";
    $("userAvatar").classList.toggle("guest", !user);
    $("userName").textContent = user ? user.name : "Guest";
    $("userSub").textContent = user ? "Citizen account" : "Not signed in";
    $("userAction").textContent = user ? "Log out" : "Log in";
  }

  function renderLists() {
    $("recentList").innerHTML = convs.map((c) =>
      `<button data-conv="${esc(c.id)}" class="${c === currentConv ? "active" : ""}">${esc(c.title)}</button>`).join("");
    $("reportList").innerHTML = !reports.length ? emptyReports() : reports.map((r) => `
      <button class="report-item" data-open="${esc(r.id)}">
        <div class="row"><strong>${esc(catOf(r).label)}</strong>${statusPill(r)}</div>
        <div class="dim">${esc(r.location)} &middot; ${esc(r.id)} &middot; ${esc(r.filed)}</div>
        <div class="mini-steps" aria-hidden="true">${statusSteps.map((s, i) => `<i class="${i <= r.status ? "on" : ""}"></i>`).join("")}</div>
        <div class="latest">${esc(r.updates[r.updates.length - 1])}</div>
      </button>`).join("");
  }

  function renderDetail(id) {
    const r = reports.find((x) => x.id === id);
    if (!r) return;
    const d = divOf(r), c = catOf(r), o = d.officer;
    $("detail").innerHTML = `
      <button class="back" id="backBtn">&larr; My reports</button>
      <div class="row"><h2>${esc(c.label)}</h2>${statusPill(r)}</div>
      <p class="dim">${esc(r.id)} &middot; ${esc(r.location)} &middot; filed ${esc(r.filed)}</p>
      <div class="steps">${statusSteps.map((s, i) =>
        `<div class="step ${i <= r.status ? "on" : ""} ${i === r.status ? "now" : ""}"><i></i>${esc(s)}</div>`).join("")}</div>

      <div class="card"><h3>Updates</h3>
        <ul class="feed">${r.updates.slice().reverse().map((u, i) =>
          `<li>${esc(u)}<small>${i === 0 ? "Latest" : ""}</small></li>`).join("")}</ul>
      </div>

      <div class="card"><h3>Handled by</h3>
        <dl class="kv">
          <dt>Organization</dt><dd>${esc(organization.name)}</dd>
          <dt>Division</dt><dd>${esc(d.name)} &middot; ${esc(c.unit)}</dd>
          <dt>Officer in charge</dt><dd>${esc(o.name)}, ${esc(o.title)}</dd>
          <dt>Expected response</dt><dd>Within ${c.slaDays} day${c.slaDays > 1 ? "s" : ""}</dd>
        </dl>
      </div>
      <div class="card"><h3>What you reported</h3><p>${esc(r.text)}</p></div>`;
    $("backBtn").onclick = () => show("reports");
    show("detail");
  }

  function renderAgency() {
    $("agency").innerHTML = `
      <h2>${esc(organization.short)}</h2>
      <p class="dim">${esc(organization.scope)}. This is the agency your reports are routed to in this demo.</p>
      <div class="card"><h3>Divisions and officers in charge</h3>
        <dl class="kv">${divisions.map((d) =>
          `<dt>${esc(d.name)}</dt><dd>${esc(d.officer.name)}<br><span class="dim">${esc(d.officer.phone)}</span></dd>`).join("")}</dl>
      </div>
      <div class="card"><h3>Issue types</h3>
        <dl class="kv">${categories.map((c) =>
          `<dt>${esc(c.label)}</dt><dd>${esc(c.unit)}<br><span class="dim">Response target: ${c.slaDays} day(s)</span></dd>`).join("")}</dl>
      </div>`;
  }

  // ---------- Conversation ----------
  function addMsg(role, html, spoken) {
    const el = document.createElement("div");
    el.className = "msg " + role;
    if (role === "user") el.textContent = html;
    else el.innerHTML = `<div class="bubble">${html}</div>`;
    $("thread").appendChild(el);
    $("thread").scrollTop = $("thread").scrollHeight;
    if (role === "bot" && voiceMode && spoken) speak(spoken);
    saveConv();
    return el;
  }

  const detect = (text, list, getWords) => {
    const t = text.toLowerCase();
    return list.find((item) => getWords(item).some((w) => t.includes(w)));
  };

  function askMissing(el) {
    // With el, chips are appended to that assistant message. Without it, a new message is added.
    const out = (text, chips, spoken) => {
      if (el) el.querySelector(".bubble").insertAdjacentHTML("beforeend", chips);
      else addMsg("bot", "<p>" + text + "</p>" + chips, spoken);
    };
    if (!draft.categoryId) {
      out("What kind of problem is it?", `<div class="chips inline">${categories.map((c) =>
        `<button class="chip" data-cat="${c.id}">${esc(c.label)}</button>`).join("")}</div>`, "What kind of problem is it? For example pothole, blocked drain, road sign, bridge, or landslide.");
      return true;
    }
    if (!draft.divisionId) {
      out('Which area is it in? You can also use "Use my location" in the + menu.', `<div class="chips inline">${divisions.map((d) =>
        `<button class="chip" data-div="${d.id}">${esc(d.name)}</button>`).join("")}</div>`, "Which area is it in? For example Kuching, Miri, Sibu, or Bintulu.");
      return true;
    }
    return false;
  }

  const SPARK_DONE = '<img src="/assets/logo-128.png" alt="" class="spark sm">';
  const scrollEnd = () => { $("thread").scrollTop = $("thread").scrollHeight; };

  // Assistant reply that streams in word by word
  async function say(text, spoken) {
    const el = addMsg("bot", "<p></p>", spoken || text);
    const p = el.querySelector("p");
    const words = text.split(" ");
    const step = reduceMotion() ? 0 : 28;
    for (let i = 0; i < words.length; i++) {
      p.textContent = words.slice(0, i + 1).join(" ");
      scrollEnd();
      if (step) await wait(step);
    }
    el.insertAdjacentHTML("beforeend", SPARK_DONE);
    saveConv();
    return el;
  }

  // Animated "thinking" indicator shown while the mock API is working
  function addLoading() {
    const el = document.createElement("div");
    el.className = "msg bot";
    el.innerHTML = '<div class="thinking" role="status"><img src="/assets/logo-128.png" alt="" class="spark"><span class="think-label">Thinking</span></div>';
    $("thread").appendChild(el);
    scrollEnd();
    const label = el.querySelector(".think-label");
    const phrases = ["Reading your message", "Checking " + organization.short + " records", "Working out who's in charge"];
    let n = 0;
    const timer = setInterval(() => { label.textContent = phrases[n++ % phrases.length]; }, 1100);
    el.stop = () => { clearInterval(timer); el.remove(); };
    return el;
  }

  // A report needs an account. Information requests never reach this point.
  function proceed() {
    if (user) file(); else gate();
  }
  async function gate() {
    pendingConv = currentConv;
    const el = await say("I have what I need. To send this to the officer and let you track it, please log in or create an account. Asking about schedules never needs one.");
    el.querySelector(".bubble").insertAdjacentHTML("beforeend", '<div class="chips inline"><button class="chip" data-auth="login">Log in</button><button class="chip" data-auth="signup">Create account</button></div>');
    saveConv();
  }

  async function handleText(text) {
    if (busy) return;
    busy = true;
    $("main").dataset.mode = "chat";
    ensureConv(text);
    addMsg("user", text + (files.length ? `\nAttached: ${files.join(", ")}` : ""));
    const loader = addLoading();

    let res;
    try {
      res = await window.MockChat.send({ message: text, draft, reports, lastLocation, user, topic: currentConv && currentConv.topic });
    } catch (err) {
      res = { intent: "chat", reply: "Sorry, something went wrong on my side. Please try again." };
    }
    loader.stop();
    if (currentConv) currentConv.topic = res.topic || null;

    if (res.intent !== "report") {
      const info = await say(res.reply);
      if (res.chips && res.chips.length) {
        info.querySelector(".bubble").insertAdjacentHTML("beforeend", '<div class="chips inline">' + res.chips.map((c) =>
          '<button class="chip" data-say="' + esc(c.say) + '">' + esc(c.label) + "</button>").join("") + "</div>");
      }
      busy = false;
      saveConv();
      return;
    }

    if (!draft) draft = { text, categoryId: null, divisionId: null, location: "" };
    else draft.text += " " + text;
    if (res.categoryId && !draft.categoryId) draft.categoryId = res.categoryId;
    if (res.divisionId && !draft.divisionId) draft.divisionId = res.divisionId;
    if (!draft.location) {
      const m = text.match(/\b(?:in|at|near|di|berhampiran)\s+([^.,!?]{3,40})/i);
      if (m) draft.location = m[1].trim();
    }

    const el = await say(res.reply);
    busy = false;
    const needMore = askMissing(el);
    saveConv();
    if (!needMore) proceed();
  }

  function pick(kind, id) {
    if (!draft || busy) return;
    if (kind === "cat") draft.categoryId = id;
    else draft.divisionId = id;
    const label = kind === "cat" ? categories.find((c) => c.id === id).label : divisions.find((d) => d.id === id).name;
    addMsg("user", label);
    const needMore = askMissing();
    saveConv();
    if (!needMore) proceed();
  }

  async function file() {
    busy = true;
    const c = categories.find((x) => x.id === draft.categoryId);
    const d = divisions.find((x) => x.id === draft.divisionId);
    const o = d.officer;
    const id = "JKR-" + String(240340 + reports.length * 7);

    const steps = [
      ["Understanding your report", `Looks like: ${c.label}`],
      ["Finding who's in charge", `${organization.short} \u00b7 ${d.name} Division \u00b7 ${c.unit}`],
      ["Writing the formal report", "Location, description and photo attached"],
      ["Sending to the officer", `${o.name} (${o.title})`]
    ];
    const el = addMsg("bot", `Got it. I'll handle this for you.<ul class="pipeline">${steps.map((s) =>
      `<li><span class="dot"></span><span>${esc(s[0])}<small></small></span></li>`).join("")}</ul>`, "Got it. I will handle this for you.");
    const items = el.querySelectorAll(".pipeline li");
    for (let i = 0; i < items.length; i++) {
      items[i].classList.add("active");
      await wait(900);
      items[i].classList.replace("active", "done");
      items[i].querySelector("small").textContent = steps[i][1];
      $("thread").scrollTop = $("thread").scrollHeight;
    }

    const report = {
      id, categoryId: c.id, divisionId: d.id,
      location: draft.location || `${d.name} area`,
      text: draft.text + (files.length ? ` (attached: ${files.join(", ")})` : ""),
      filed: "Just now", status: 0,
      updates: ["Report received and logged"]
    };
    reports.unshift(report);
    voiceDone = true;
    renderLists();

    addMsg("bot", `
      <div class="card">
        <h3>Report sent &middot; ${esc(id)}</h3>
        <p class="dim">You don't need to call or follow up. We'll message you here when something changes.</p>
        <dl class="kv">
          <dt>Sent to</dt><dd>${esc(o.name)}, ${esc(d.name)} Division</dd>
          <dt>Unit</dt><dd>${esc(c.unit)}</dd>
          <dt>Expected response</dt><dd>Within ${c.slaDays} day${c.slaDays > 1 ? "s" : ""}</dd>
        </dl>
        <button class="btn primary" data-open="${esc(id)}">Track this report</button>
        <button class="btn" id="againBtn">Report another issue</button>
      </div>`, `Your report is sent. Ticket ${id}, sent to ${o.name} at the ${d.name} division. I will keep you updated here.`);
    if (currentConv) currentConv.title = c.label + " - " + report.location;
    draft = null; files = []; lastLocation = "";
    renderAttached();
    busy = false;
    saveConv();

    // Demo only: simulate the agency acknowledging the report
    setTimeout(() => advance(report, 1, `Assigned to ${o.name} (${c.unit})`), 7000);
  }

  function advance(report, status, message) {
    report.status = status;
    report.updates.push(message);
    renderLists();
    toast(`${report.id}: ${message}`);
    if (!$("view-detail").hidden && $("detail").innerHTML.includes(report.id)) renderDetail(report.id);
  }

  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 4500);
  }

  // ---------- Wiring ----------
  const suggestions = [
    ["", "There's a pothole on my road in Kuching"],
    ["", "A drain is blocked and flooding the road in Miri"],
    ["", "A road sign is damaged near Sibu"],
    ["", "A tree has fallen across the road in Bintulu"],
    ["", "When does the garbage truck come in Miri?"]
  ];
  $("chips").innerHTML = suggestions.map((s, i) => `<button class="chip" data-sug="${i}">${esc(s[1])}</button>`).join("");

  // ----- Composer -----
  const input = $("input");
  function syncComposer() {
    const has = input.value.trim().length > 0;
    $("sendBtn").hidden = !has;
    $("voiceBtn").hidden = has;
    // Measure the natural height. scrollHeight rounds down, which at fractional zoom levels
    // made the box 1px too short, so a scrollbar appeared and pushed the placeholder out of view.
    input.style.height = "auto";
    const natural = Math.max(input.scrollHeight, Math.ceil(input.getBoundingClientRect().height));
    input.style.height = Math.min(natural, 140) + "px";
    input.style.overflowY = natural > 140 ? "auto" : "hidden";
    input.scrollTop = 0;
  }
  input.addEventListener("input", syncComposer);
  window.addEventListener("resize", syncComposer); // browser zoom fires resize
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncComposer);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("composer").requestSubmit(); }
  });
  $("composer").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    stopDictation();
    input.value = "";
    syncComposer();
    handleText(text);
  });

  function renderAttached() {
    const a = $("attached");
    a.innerHTML = files.map((f, i) => `<span class="file-tag">${esc(f)}<button type="button" data-rm="${i}" aria-label="Remove ${esc(f)}">×</button></span>`).join("")
      + (lastLocation ? `<span class="file-tag">${esc(divisions.find((d) => d.id === lastLocation).name)}<button type="button" data-rm="loc" aria-label="Remove location">×</button></span>` : "");
  }

  // + menu
  function toggleMenu(open) {
    $("plusMenu").hidden = !open;
    $("plusBtn").setAttribute("aria-expanded", String(open));
  }
  $("plusBtn").addEventListener("click", (e) => { e.stopPropagation(); toggleMenu($("plusMenu").hidden); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".plus-wrap")) toggleMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") toggleMenu(false); });
  $("files").addEventListener("change", (e) => {
    files = files.concat(Array.from(e.target.files).map((f) => f.name));
    e.target.value = "";
    renderAttached();
    toggleMenu(false);
  });
  $("locBtn").addEventListener("click", () => {
    // Demo only: pretend GPS resolved to Kuching
    lastLocation = "kuching";
    renderAttached();
    toggleMenu(false);
    toast("Location set to Kuching (demo)");
  });

  // ----- Speech -----
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canSpeak = "speechSynthesis" in window;

  function makeRecognizer(continuous) {
    if (!SR) { toast("Speech input isn't supported in this browser. Try Chrome or Edge."); return null; }
    const r = new SR();
    r.lang = "en-MY";
    r.interimResults = true;
    r.continuous = continuous;
    return r;
  }

  // Dictation: speech becomes editable text, nothing is sent
  function stopDictation() {
    if (listening && listening.kind === "dictate") listening.rec.stop();
    $("dictateBtn").classList.remove("on");
  }
  $("dictateBtn").addEventListener("click", () => {
    if (listening && listening.kind === "dictate") return stopDictation();
    if (voiceMode) return;
    const rec = makeRecognizer(true);
    if (!rec) return;
    const base = input.value ? input.value.trim() + " " : "";
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t; else interim += t;
      }
      input.value = base + finalText + interim;
      syncComposer();
    };
    rec.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") toast("Dictation error: " + e.error); };
    rec.onend = () => { listening = null; $("dictateBtn").classList.remove("on"); input.focus(); };
    listening = { kind: "dictate", rec };
    $("dictateBtn").classList.add("on");
    rec.start();
  });

  // Voice conversation: you talk, TownhallGPT talks back
  function setVoiceState(t) { $("voiceState").textContent = t; }
  function speak(text) {
    if (!canSpeak) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB";
    u.onstart = () => setVoiceState("Speaking…");
    u.onend = () => { if (voiceMode && !busy) { if (voiceDone) stopVoice(); else listen(); } };
    speechSynthesis.speak(u);
  }
  function listen() {
    if (!voiceMode) return;
    const rec = makeRecognizer(false);
    if (!rec) return stopVoice();
    let heard = "";
    rec.onresult = (e) => { heard = e.results[0][0].transcript; };
    rec.onerror = (e) => { if (e.error === "not-allowed") { toast("Microphone permission is blocked."); stopVoice(); } };
    rec.onend = () => {
      listening = null;
      if (!voiceMode) return;
      if (heard) { setVoiceState("Thinking…"); handleText(heard); }
      else listen(); // nothing heard, keep listening
    };
    listening = { kind: "voice", rec };
    setVoiceState("Listening…");
    rec.start();
  }
  function startVoice() {
    if (!SR) return toast("Voice conversation isn't supported in this browser. Try Chrome or Edge.");
    stopDictation();
    voiceMode = true; voiceDone = false;
    $("voiceBar").hidden = false;
    $("voiceBtn").classList.add("on");
    if (!draft) {
      $("main").dataset.mode = "chat";
      addMsg("bot", "I'm listening. Tell me your problem.", "I'm listening. Tell me your problem.");
    }
  }
  function stopVoice() {
    voiceMode = false;
    if (canSpeak) speechSynthesis.cancel();
    if (listening && listening.kind === "voice") { try { listening.rec.abort(); } catch (_) {} listening = null; }
    $("voiceBar").hidden = true;
    $("voiceBtn").classList.remove("on");
  }
  $("voiceBtn").addEventListener("click", () => (voiceMode ? stopVoice() : startVoice()));
  $("voiceEnd").addEventListener("click", stopVoice);
  $("menuBtn").addEventListener("click", () => {
    if (window.matchMedia("(max-width: 800px)").matches) $("sidebar").classList.add("open");
    else setCollapsed(false);
  });
  // ----- Search palette -----
  const ov = $("searchOverlay"), modal = $("searchModal"), backdrop = $("searchBackdrop"), sInput = $("searchInput");
  const EASE = "cubic-bezier(.2, .8, .2, 1)";
  let sTab = "all", sSel = 0, sItems = [], sOpen = false, sAnim = null, sOrigin = null;
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const searchData = () => {
    const q = sInput.value.trim().toLowerCase();
    const has = (...t) => !q || t.join(" ").toLowerCase().includes(q);
    const out = [];
    if (sTab === "all" || sTab === "reports")
      reports.filter((r) => has(r.id, r.location, r.text, catOf(r).label)).forEach((r) =>
        out.push({ group: "Reports", label: catOf(r).label + " - " + r.location, hint: r.id, run: () => renderDetail(r.id) }));
    if (sTab === "all" || sTab === "officers")
      divisions.filter((d) => has(d.name, d.officer.name, d.officer.title)).forEach((d) =>
        out.push({ group: "Officers", label: d.officer.name, hint: d.name + " Division", run: () => { renderAgency(); show("agency"); } }));
    if (sTab === "all" || sTab === "issues")
      categories.filter((c) => has(c.label, c.unit)).forEach((c) =>
        out.push({ group: "Issue types", label: c.label, hint: c.unit, run: () => { renderAgency(); show("agency"); } }));
    if ((sTab === "all") && has("new report", "new", "report a problem"))
      out.push({ group: "Actions", label: "New report", hint: "", run: () => resetHome() });
    return out;
  };

  function renderSearch() {
    sItems = searchData();
    if (sSel >= sItems.length) sSel = Math.max(0, sItems.length - 1);
    if (!sItems.length) { $("searchResults").innerHTML = '<div class="sempty">No results</div>'; return; }
    let last = "", html = "";
    sItems.forEach((it, i) => {
      if (it.group !== last) { html += '<div class="sgroup">' + esc(it.group) + "</div>"; last = it.group; }
      html += '<button type="button" class="sitem' + (i === sSel ? " sel" : "") + '" data-si="' + i + '"><span>' + esc(it.label) + "</span>" + (it.hint ? "<small>" + esc(it.hint) + "</small>" : "") + "</button>";
    });
    $("searchResults").innerHTML = html;
  }

  function startTransform() {
    // Start from the Search item in the sidebar and grow toward the center
    const m = modal.getBoundingClientRect();
    const b = sOrigin && sOrigin.width > 0 ? sOrigin : { left: window.innerWidth / 2 - 60, top: window.innerHeight / 2 - 18, width: 120, height: 36 };
    const dx = b.left + b.width / 2 - (m.left + m.width / 2);
    const dy = b.top + b.height / 2 - (m.top + m.height / 2);
    const sx = Math.max(b.width / m.width, 0.12), sy = Math.max(b.height / m.height, 0.06);
    return "translate(" + dx + "px, " + dy + "px) scale(" + sx + ", " + sy + ")";
  }

  function openSearch() {
    if (sOpen) return;
    sOpen = true;
    const btn = $("navSearch");
    sOrigin = btn.getBoundingClientRect();
    sTab = "all"; sSel = 0; sInput.value = "";
    document.querySelectorAll(".stab").forEach((t) => t.classList.toggle("active", t.dataset.tab === "all"));
    renderSearch();
    ov.hidden = false;
    if (sAnim) sAnim.forEach((x) => x.cancel());
    if (reduceMotion()) { backdrop.style.opacity = 1; }
    else {
      const from = startTransform();
      sAnim = [
        modal.animate([{ transform: from, opacity: 0.2, borderRadius: "10px" }, { transform: "none", opacity: 1, borderRadius: "22px" }], { duration: 420, easing: EASE, fill: "both" }),
        backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out", fill: "both" })
      ];
    }
    sInput.focus();
  }

  function closeSearch() {
    if (!sOpen) return;
    sOpen = false;
    const finish = () => { ov.hidden = true; if (sAnim) sAnim.forEach((x) => x.cancel()); sAnim = null; };
    if (reduceMotion()) return finish();
    if (sAnim) sAnim.forEach((x) => x.cancel());
    const to = startTransform();
    const am = modal.animate([{ transform: "none", opacity: 1, borderRadius: "22px" }, { transform: to, opacity: 0, borderRadius: "10px" }], { duration: 300, easing: "cubic-bezier(.4, 0, .6, 1)", fill: "both" });
    const ab = backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "both" });
    sAnim = [am, ab];
    am.onfinish = finish;
  }

  function runSearchItem(i) {
    const it = sItems[i];
    if (!it) return;
    closeSearch();
    it.run();
  }

  $("navSearch").addEventListener("click", () => { sidebar.classList.remove("open"); openSearch(); });
  $("searchClose").addEventListener("click", closeSearch);
  backdrop.addEventListener("click", closeSearch);
  sInput.addEventListener("input", () => { sSel = 0; renderSearch(); });
  $("searchTabs").addEventListener("click", (e) => {
    const t = e.target.closest(".stab");
    if (!t) return;
    sTab = t.dataset.tab; sSel = 0;
    document.querySelectorAll(".stab").forEach((x) => x.classList.toggle("active", x === t));
    renderSearch(); sInput.focus();
  });
  $("searchResults").addEventListener("click", (e) => {
    const b = e.target.closest(".sitem");
    if (b) runSearchItem(+b.dataset.si);
  });
  $("searchResults").addEventListener("mousemove", (e) => {
    const b = e.target.closest(".sitem");
    if (b && +b.dataset.si !== sSel) { sSel = +b.dataset.si; document.querySelectorAll(".sitem").forEach((x) => x.classList.toggle("sel", x === b)); }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); sOpen ? closeSearch() : openSearch(); return; }
    if (!sOpen) return;
    if (e.key === "Escape") { e.preventDefault(); closeSearch(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!sItems.length) return;
      sSel = (sSel + (e.key === "ArrowDown" ? 1 : -1) + sItems.length) % sItems.length;
      renderSearch();
      const el = document.querySelector(".sitem.sel"); if (el) el.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") { e.preventDefault(); runSearchItem(sSel); }
  });

  // ----- Guest / account (mock) -----
  let authMode = "login";
  function setAuthMode(mode) {
    authMode = mode;
    const login = mode === "login";
    $("authTitle").textContent = login ? "Log in" : "Create account";
    $("authSub").textContent = login ? "Log in to send reports and track them." : "Sign up to send reports and track them.";
    $("nameField").hidden = login;
    $("authSubmit").textContent = login ? "Log in" : "Create account";
    $("authSwitchText").textContent = login ? "New here?" : "Already have an account?";
    $("authSwitch").textContent = login ? "Create an account" : "Log in";
    $("authPass").autocomplete = login ? "current-password" : "new-password";
    $("authError").textContent = "";
    if (login) { if (!$("authEmail").value) $("authEmail").value = "ali@example.com"; if (!$("authPass").value) $("authPass").value = "demo123"; }
  }
  function openAuth(mode) {
    setAuthMode(mode === "signup" ? "signup" : "login");
    $("authOverlay").hidden = false;
    (authMode === "signup" ? $("authName") : $("authEmail")).focus();
  }
  function closeAuth() { $("authOverlay").hidden = true; }
  function onAuthSuccess(u) {
    user = u;
    if (u.seed) { reports = seedReports.map((r) => ({ ...r })); convs = convs.concat(seedConvs()); }
    else reports = [];
    renderUser();
    renderLists();
    toast("Signed in as " + u.name);
    if (pendingConv && pendingConv === currentConv && draft && draft.categoryId && draft.divisionId) {
      pendingConv = null;
      (async () => { await say("Thanks, you're signed in. Sending your report now."); file(); })();
    }
  }
  function logout() {
    if (busy) { toast("Please wait, I'm still working on your report."); return; }
    user = null; reports = []; convs = []; currentConv = null; pendingConv = null; draft = null;
    renderUser();
    resetHome();
    toast("Logged out");
  }
  $("authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("authName").value.trim(), email = $("authEmail").value.trim(), pass = $("authPass").value;
    let err = "";
    if (authMode === "signup" && !name) err = "Please enter your name.";
    else if (!/^\S+@\S+\.\S+$/.test(email)) err = "Enter a valid email address.";
    else if (pass.length < 6) err = "Password must be at least 6 characters.";
    $("authError").textContent = err;
    if (err) return;
    const btn = $("authSubmit"), label = btn.textContent;
    btn.disabled = true; btn.textContent = "Please wait...";
    await wait(700);
    btn.disabled = false; btn.textContent = label;
    const local = email.split("@")[0];
    closeAuth();
    onAuthSuccess(authMode === "login" ? { name: local.charAt(0).toUpperCase() + local.slice(1), seed: true } : { name, seed: false });
  });
  $("authSwitch").addEventListener("click", () => setAuthMode(authMode === "login" ? "signup" : "login"));
  $("authClose").addEventListener("click", closeAuth);
  $("authGuest").addEventListener("click", closeAuth);
  $("authBackdrop").addEventListener("click", closeAuth);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("authOverlay").hidden) closeAuth(); });
  $("userAction").addEventListener("click", () => (user ? logout() : openAuth("login")));
  $("userAvatar").addEventListener("click", () => { if (!user) openAuth("login"); });

  // Collapse / expand sidebar (desktop collapses to an icon strip, mobile slides it away)
  const sidebar = $("sidebar");
  const isMobile = () => window.matchMedia("(max-width: 800px)").matches;
  function setCollapsed(c) {
    sidebar.classList.toggle("collapsed", c);
    const label = c ? "Expand sidebar" : "Collapse sidebar";
    $("sideToggle").setAttribute("aria-label", label);
    $("sideToggle").title = label;
    try { localStorage.setItem("sidebarCollapsed", c ? "1" : "0"); } catch (_) {}
  }
  $("sideToggle").addEventListener("click", () => {
    if (isMobile()) sidebar.classList.remove("open");
    else setCollapsed(!sidebar.classList.contains("collapsed"));
  });
  try { if (localStorage.getItem("sidebarCollapsed") === "1" && !isMobile()) setCollapsed(true); } catch (_) {}
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.auth) openAuth(t.dataset.auth);
    else if (t.dataset.say) { input.value = t.dataset.say; $("composer").requestSubmit(); }
    else if (t.dataset.conv) openConv(t.dataset.conv);
    else if (t.dataset.rm) { if (t.dataset.rm === "loc") lastLocation = ""; else files.splice(+t.dataset.rm, 1); renderAttached(); }
    else if (t.dataset.sug) { input.value = suggestions[t.dataset.sug][1]; $("composer").requestSubmit(); }
    else if (t.dataset.cat) pick("cat", t.dataset.cat);
    else if (t.dataset.div) pick("div", t.dataset.div);
    else if (t.dataset.open) renderDetail(t.dataset.open);
    else if (t.id === "againBtn") resetHome();
    else if (t.dataset.view === "home") resetHome();
    else if (t.dataset.view === "reports") show("reports");
    else if (t.dataset.view === "agency") { renderAgency(); show("agency"); }
  });

  renderUser();
  renderLists();
  syncComposer();
  show("home");
})();


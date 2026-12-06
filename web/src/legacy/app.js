(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = window.THApi;
  const cards = window.THCards;

  // Conversations live in sessionStorage so a reload keeps them (design.md §7).
  // Each: { id, title, html, messages: [{role, text}], caseState }
  const STORE_KEY = "thgpt.convs.v1";
  const LANG_KEY = "thgpt.lang";
  let convs = [];
  let currentConv = null;
  let busy = false;
  let files = [];        // attached file names (photo upload comes in Task 13)
  let voiceMode = false; // two-way spoken conversation
  let listening = null;  // active SpeechRecognition
  let voiceDone = false;
  let lang = "auto";     // preferred language: auto | en | ms | zh | ta

  function persist() {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ convs, current: currentConv && currentConv.id }));
    } catch (_) {}
  }
  function restore() {
    try {
      const s = JSON.parse(sessionStorage.getItem(STORE_KEY) || "null");
      if (s && Array.isArray(s.convs)) {
        convs = s.convs;
        currentConv = convs.find((c) => c.id === s.current) || null;
      }
    } catch (_) {}
    try { lang = localStorage.getItem(LANG_KEY) || "auto"; } catch (_) {}
  }
  const newId = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- Views ----------
  function show(view) {
    if (view !== "detail") stopPolling();
    if (view !== "detail" && /^\/track\//.test(location.pathname)) history.replaceState(null, "", "/");
    ["home", "reports", "detail", "agency"].forEach((v) => ($("view-" + v).hidden = v !== view));
    document.querySelectorAll(".nav-item").forEach((b) =>
      b.classList.toggle("active", b.dataset.view === view || (view === "detail" && b.dataset.view === "reports")));
    $("sidebar").classList.remove("open");
  }

  function resetHome() {
    if (busy) { toast("Please wait, I'm still working on your message."); return; }
    stopVoice(); stopDictation();
    currentConv = null;
    files = [];
    $("thread").innerHTML = "";
    renderAttached();
    $("input").value = "";
    syncComposer();
    $("main").dataset.mode = "home";
    renderLists();
    persist();
    show("home");
  }

  // ---------- Chat history ----------
  function ensureConv(firstText) {
    if (currentConv) return;
    currentConv = {
      id: newId(),
      title: firstText.length > 48 ? firstText.slice(0, 48) + "..." : firstText,
      html: "", messages: [], caseState: api.emptyCaseState()
    };
    convs.unshift(currentConv);
  }
  function saveConv() {
    if (!currentConv) return;
    currentConv.html = $("thread").innerHTML;
    renderLists();
    persist();
  }
  function openConv(id) {
    const c = convs.find((x) => x.id === id);
    if (!c) return;
    if (busy) { toast("Please wait, I'm still working on your message."); return; }
    stopVoice(); stopDictation();
    currentConv = c;
    files = [];
    $("thread").innerHTML = c.html;
    renderAttached();
    $("input").value = "";
    syncComposer();
    $("main").dataset.mode = "chat";
    renderLists();
    persist();
    show("home");
    scrollEnd();
  }

  // ---------- Sidebar / lists ----------
  function renderLists() {
    $("recentList").innerHTML = convs.map((c) =>
      `<button data-conv="${esc(c.id)}" class="${c === currentConv ? "active" : ""}">${esc(c.title)}</button>`).join("");
  }

  // ---------- Track (My reports): refs in localStorage, GET /api/cases/{ref}, 10 s polling ----------
  const REFS_KEY = "thgpt.refs.v1";
  const REF_RE = /^TH-\d{8}-\d{4}$/;
  let pollTimer = null;
  let trackRef = null;
  const loadRefs = () => { try { return JSON.parse(localStorage.getItem(REFS_KEY) || "[]"); } catch (_) { return []; } };
  function saveRef(c) {
    const item = { ref: c.ref, summary: c.summary, agency: c.routing.primary.name, createdAt: c.createdAt, status: c.status };
    const list = [item].concat(loadRefs().filter((r) => r.ref !== c.ref)).slice(0, 20);
    try { localStorage.setItem(REFS_KEY, JSON.stringify(list)); } catch (_) {}
  }
  // Page language: the chosen language, else the latest chat's detected language
  const uiLang = (caseLang) => {
    if (lang !== "auto") return lang;
    if (caseLang) return caseLang;
    const c = convs.find((x) => x.caseState && x.caseState.lang);
    return (c && c.caseState.lang) || "en";
  };
  function renderReports(message) {
    $("reports").innerHTML = cards.trackPage(loadRefs(), uiLang(), message || "");
  }
  async function openReports() {
    renderReports();
    show("reports");
    // Refresh the statuses of recent refs in the background
    const refs = loadRefs().slice(0, 8);
    const fresh = await Promise.all(refs.map((r) => api.getCase(r.ref).catch(() => null)));
    if (!fresh.some(Boolean) || $("view-reports").hidden) return;
    fresh.forEach((c) => { if (c) saveRef(c); });
    // saveRef moves each to the top: restore the original order
    const order = refs.map((r) => r.ref);
    const list = loadRefs().sort((a, b) => (order.indexOf(a.ref) + 1 || 99) - (order.indexOf(b.ref) + 1 || 99));
    try { localStorage.setItem(REFS_KEY, JSON.stringify(list)); } catch (_) {}
    if (!$("view-reports").hidden && !$("trackInput").value) renderReports();
  }
  function stopPolling() { clearTimeout(pollTimer); pollTimer = null; trackRef = null; }
  async function openTrack(raw) {
    const ref = String(raw || "").trim().toUpperCase();
    if (!REF_RE.test(ref)) { renderReports(cards.notFoundText(ref || "-", uiLang())); show("reports"); return; }
    stopPolling();
    trackRef = ref;
    let c;
    try { c = await api.getCase(ref); }
    catch (err) {
      if (trackRef !== ref) return;
      trackRef = null;
      if (err && err.status === 404) { renderReports(cards.notFoundText(ref, uiLang())); show("reports"); }
      else { renderReports(cards.tstrings(uiLang()).loadFailed); show("reports"); }
      return;
    }
    if (trackRef !== ref) return;
    show("detail");
    trackRef = ref;
    if (location.pathname !== "/track/" + ref) history.replaceState(null, "", "/track/" + ref);
    paintDetail(c);
    schedulePoll(c);
  }
  function paintDetail(c, error) {
    const page = $("detail"), top = page.scrollTop;
    page.innerHTML = cards.trackDetail(c, uiLang(c.lang), error || "");
    page.scrollTop = top;
    if (loadRefs().some((r) => r.ref === c.ref)) saveRef(c);
  }
  function schedulePoll(last) {
    clearTimeout(pollTimer);
    const ref = last.ref;
    pollTimer = setTimeout(async () => {
      if (trackRef !== ref || $("view-detail").hidden) return;
      try {
        const c = await api.getCase(ref);
        if (trackRef !== ref) return;
        paintDetail(c);
        schedulePoll(c);
      } catch (_) {
        if (trackRef !== ref) return;
        paintDetail(last, cards.tstrings(uiLang(last.lang)).loadFailed);
        schedulePoll(last);
      }
    }, 10000);
  }

  function renderAgency() {
    $("agency").innerHTML = `
      <h2>Who handles this?</h2>
      <p class="dim">Tell TownhallGPT what's wrong and where. It works out which body is responsible: a federal agency, a state body, your local council or a utility, anywhere in Malaysia.</p>
      <div class="card"><h3>Examples</h3>
        <dl class="kv">
          <dt>Pothole on a town road</dt><dd>Your local council (for example MBPJ in Petaling Jaya, DBKL in Kuala Lumpur)</dd>
          <dt>Pothole on a federal road</dt><dd>JKR (Public Works Department)</dd>
          <dt>No water supply</dt><dd>Your state water operator</dd>
          <dt>Uncollected rubbish</dt><dd>SWCorp or your local council, depending on the state</dd>
          <dt>Power outage</dt><dd>TNB, SESB or Sarawak Energy</dd>
          <dt>Overpricing</dt><dd>KPDN</dd>
        </dl>
      </div>
      <p class="dim">Demo. Not an official government service.</p>`;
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

  const SPARK_DONE = '<img src="/assets/logo-128.png" alt="" class="spark sm">';
  const scrollEnd = () => { $("thread").scrollTop = $("thread").scrollHeight; };

  // Minimal, safe markdown for model replies: escape first, then **bold** and "- " bullets.
  function md(text) {
    const lines = esc(text).split("\n");
    let html = "", inList = false;
    for (const raw of lines) {
      const line = raw.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
      const m = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
      if (m) { if (!inList) { html += "<ul>"; inList = true; } html += "<li>" + m[1] + "</li>"; continue; }
      if (inList) { html += "</ul>"; inList = false; }
      html += line.trim() ? "<p>" + line + "</p>" : "";
    }
    if (inList) html += "</ul>";
    return html;
  }
  const plain = (text) => text.replace(/\*\*/g, "").replace(/^\s*[-*•]\s+/gm, "");

  // Assistant reply that streams in word by word, then renders as formatted text.
  // Cards from the API's blocks go above (emergency) and below (agency, confirm) the reply.
  async function say(text, extra) {
    const before = (extra && extra.before) || "", after = (extra && extra.after) || "";
    const el = addMsg("bot", before + '<div class="reply streaming"></div>', plain(text));
    const box = el.querySelector(".reply");
    const words = text.split(" ");
    const step = reduceMotion() ? 0 : 28;
    if (step) {
      for (let i = 0; i < words.length; i++) {
        box.textContent = plain(words.slice(0, i + 1).join(" "));
        scrollEnd();
        await wait(step);
      }
    }
    box.classList.remove("streaming");
    box.innerHTML = md(text);
    if (after) el.insertAdjacentHTML("beforeend", '<div class="cards">' + after + "</div>");
    el.insertAdjacentHTML("beforeend", SPARK_DONE);
    scrollEnd();
    saveConv();
    return el;
  }

  // Animated "thinking" indicator shown while the API is working
  function addLoading() {
    const el = document.createElement("div");
    el.className = "msg bot";
    el.innerHTML = '<div class="thinking" role="status"><img src="/assets/logo-128.png" alt="" class="spark"><span class="think-label">Thinking</span></div>';
    $("thread").appendChild(el);
    scrollEnd();
    const label = el.querySelector(".think-label");
    const phrases = ["Reading your message", "Checking which agency is responsible", "Working out what to ask next"];
    let n = 0;
    const timer = setInterval(() => { label.textContent = phrases[n++ % phrases.length]; }, 1100);
    el.stop = () => { clearInterval(timer); el.remove(); };
    return el;
  }

  // Send the conversation to the API. The last message in currentConv.messages is the user's.
  async function ask() {
    busy = true;
    const loader = addLoading();
    let res;
    try {
      res = await api.chat({ messages: currentConv.messages, caseState: currentConv.caseState, preferredLanguage: lang });
    } catch (err) {
      loader.stop();
      busy = false;
      addMsg("bot", '<p class="dim">Sorry, I couldn\'t reach the assistant just now.</p><div class="chips inline"><button class="chip" data-retry="1">Retry</button></div>',
        "Sorry, I couldn't reach the assistant just now.");
      if (voiceMode) stopVoice();
      return;
    }
    loader.stop();
    currentConv.caseState = res.caseState || currentConv.caseState;
    currentConv.messages.push({ role: "assistant", text: res.reply });
    const blocks = res.blocks || [];
    // A new confirm card (or leaving the confirming stage) retires the older ones
    if (blocks.some((b) => b.type === "confirm_card") || currentConv.caseState.stage !== "confirming") retireConfirmCards();
    await say(res.reply, cards.renderBlocks(blocks, currentConv.caseState, cardLang()));
    busy = false;
    saveConv();
  }

  // Card language: the user's chosen language, else the language the model detected
  const cardLang = () => {
    if (lang !== "auto") return lang;
    if (!currentConv) return "en";
    if (currentConv.caseState && currentConv.caseState.lang) return currentConv.caseState.lang;
    const lastUser = currentConv.messages.filter((m) => m.role === "user").pop();
    return lastUser ? cards.guessLang(lastUser.text) : "en";
  };
  const pendingConfirm = () => {
    const all = $("thread").querySelectorAll('.confirm-card[data-pending="1"]');
    return all.length ? all[all.length - 1] : null;
  };
  function retireConfirmCards() {
    $("thread").querySelectorAll('.confirm-card[data-pending="1"]').forEach((c) => {
      c.removeAttribute("data-pending");
      c.classList.add("replaced");
      c.querySelectorAll("button, input").forEach((b) => b.setAttribute("disabled", ""));
    });
  }

  // Submit from the confirm card (button or typed "yes"): POST /api/cases, then the Submitted card.
  // The pipeline animates while the request runs and ends with the routed agency's name.
  async function submitCase(card) {
    if (busy || !currentConv || !card || card.dataset.pending !== "1") return;
    const conv = currentConv;
    const L = cardLang();
    const t = cards.tstrings(L);
    const agencyName = (conv.caseState.routing && conv.caseState.routing.primary.name) || "";
    busy = true;
    card.querySelectorAll("button, input").forEach((b) => b.setAttribute("disabled", ""));
    const el = addMsg("bot", cards.submitPipeline(agencyName, L));
    const steps = el.querySelectorAll(".pipeline li");
    const mark = (i) => steps.forEach((li, j) => { li.classList.toggle("done", j < i); li.classList.toggle("active", j === i); });
    const anim = (async () => {
      for (let i = 0; i < steps.length - 1; i++) { mark(i); await wait(reduceMotion() ? 0 : 650); }
      mark(steps.length - 1);
    })();
    let c;
    try {
      [c] = await Promise.all([api.createCase(conv.caseState, cards.readContact(card)), anim]);
    } catch (err) {
      el.remove();
      card.querySelectorAll("button, input").forEach((b) => b.removeAttribute("disabled"));
      busy = false;
      saveConv();
      toast(t.submitFailed);
      return;
    }
    await wait(reduceMotion() ? 0 : 450);
    mark(steps.length);
    retireConfirmCards();
    // The card text is fixed (4-language templates); the model only learns the outcome through caseState
    conv.caseState = Object.assign({}, conv.caseState, { stage: "submitted", ref: c.ref, routing: c.routing });
    conv.messages.push({ role: "assistant", text: `The report was submitted. Reference number ${c.ref}, sent to ${c.routing.primary.name}.` });
    conv.title = (c.summary.length > 40 ? c.summary.slice(0, 40) + "..." : c.summary) + " · " + c.ref;
    saveRef(c);
    if (currentConv === conv) {
      el.insertAdjacentHTML("beforeend", '<div class="cards">' + cards.submittedCard(c, L) + "</div>" + SPARK_DONE);
      scrollEnd();
      saveConv();
    } else persist();
    busy = false;
    if (voiceMode) { voiceDone = true; speak(t.submittedTitle + ". " + t.refLabel + " " + c.ref.split("").join(" ")); }
  }

  async function handleText(text) {
    if (busy) return;
    // A typed "yes" while a confirm card is pending submits it instead of going to the model
    const pending = currentConv && currentConv.caseState.stage === "confirming" && pendingConfirm();
    if (pending && cards.isYes(text) && !files.length) {
      addMsg("user", text);
      submitCase(pending);
      return;
    }
    $("main").dataset.mode = "chat";
    ensureConv(text);
    const full = text + (files.length ? `\nAttached: ${files.join(", ")}` : "");
    addMsg("user", full);
    currentConv.messages.push({ role: "user", text: full });
    files = [];
    renderAttached();
    // Keep under the API's 40-message cap: drop the oldest turns, starting the window on a user message
    while (currentConv.messages.length > 39) currentConv.messages.splice(0, 2);
    await ask();
  }

  function retry(btn) {
    if (busy || !currentConv) return;
    const last = currentConv.messages[currentConv.messages.length - 1];
    if (!last || last.role !== "user") return;
    const msg = btn.closest(".msg");
    if (msg) msg.remove();
    ask();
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
  // Demo openers from design.md §10 (scenarios A, B, C and the backup)
  const suggestions = [
    ["", "There's a huge pothole on Jalan SS2/24 near the SS2 morning market in PJ"],
    ["", "Bila lori sampah datang ke Taman Tun Dr Ismail?"],
    ["", "No water in my house in Bayan Lepas since 6am"],
    ["", "Lampu jalan rosak di Jalan Tun Razak sejak seminggu"],
    ["", "Kedai ni jual minyak masak lebih mahal dari harga kawalan"]
  ];
  $("chips").innerHTML = suggestions.map((s, i) => `<button class="chip" data-sug="${i}">${esc(s[1])}</button>`).join("");

  // ----- Language -----
  const SPEECH_LANG = { auto: "en-MY", en: "en-MY", ms: "ms-MY", zh: "zh-CN", ta: "ta-MY" };
  $("langSelect").value = lang;
  $("langSelect").addEventListener("change", (e) => {
    lang = e.target.value;
    try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
  });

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
      ;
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

  // ----- Speech -----
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canSpeak = "speechSynthesis" in window;

  function makeRecognizer(continuous) {
    if (!SR) { toast("Speech input isn't supported in this browser. Try Chrome or Edge."); return null; }
    const r = new SR();
    r.lang = SPEECH_LANG[lang] || "en-MY";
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
    u.lang = lang === "auto" || lang === "en" ? "en-GB" : SPEECH_LANG[lang];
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
    if (!currentConv) {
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
    if (sTab === "all" || sTab === "chats")
      convs.filter((c) => has(c.title, ...(c.messages || []).map((m) => m.text))).forEach((c) =>
        out.push({ group: "Chats", label: c.title, hint: "", run: () => openConv(c.id) }));
    if (sTab === "all" && has("who handles this", "agency", "agencies"))
      out.push({ group: "Pages", label: "Who handles this?", hint: "", run: () => { renderAgency(); show("agency"); } });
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
    if (t.dataset.retry) retry(t);
    else if (t.dataset.more) {
      const box = t.parentElement.querySelector(".more-contacts");
      const open = box.hidden;
      box.hidden = !open;
      t.setAttribute("aria-expanded", String(open));
      t.textContent = open ? t.dataset.less : t.dataset.moreLabel + " (" + box.children.length + ")";
      saveConv();
    }
    else if (t.dataset.submit) submitCase(t.closest(".confirm-card"));
    else if (t.dataset.track) openTrack(t.dataset.track);
    else if (t.dataset.copy) {
      const done = () => toast(t.dataset.copied || "Copied");
      if (navigator.clipboard) navigator.clipboard.writeText(t.dataset.copy).then(done, () => toast(t.dataset.copy));
      else toast(t.dataset.copy);
    }
    else if (t.dataset.edit) { input.focus(); toast(cards.strings(cardLang()).editHint); }
    else if (t.dataset.say) { input.value = t.dataset.say; $("composer").requestSubmit(); }
    else if (t.dataset.conv) openConv(t.dataset.conv);
    else if (t.dataset.rm) { files.splice(+t.dataset.rm, 1); renderAttached(); }
    else if (t.dataset.sug) { input.value = suggestions[t.dataset.sug][1]; $("composer").requestSubmit(); }
    else if (t.dataset.view === "home") resetHome();
    else if (t.dataset.view === "reports") openReports();
    else if (t.dataset.view === "agency") { renderAgency(); show("agency"); }
  });

  document.addEventListener("submit", (e) => {
    if (e.target.id !== "trackForm") return;
    e.preventDefault();
    openTrack($("trackInput").value);
  });

  // Mirror typed values into the value attribute so threads restored from innerHTML keep them
  $("thread").addEventListener("input", (e) => {
    const f = e.target.closest && e.target.closest("input[data-field]");
    if (f) { f.setAttribute("value", f.value); saveConv(); }
  });

  restore();
  $("langSelect").value = lang;
  renderLists();
  syncComposer();
  // Deep link: /track/TH-YYYYMMDD-XXXX (read before show() resets the path)
  const deep = location.pathname.match(/^\/track\/([^/]+)/);
  if (currentConv) openConv(currentConv.id); else show("home");
  if (deep) openTrack(decodeURIComponent(deep[1]));
})();


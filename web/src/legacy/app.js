(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = window.THApi;
  const cards = window.THCards;
  const I = window.THI18n;
  const tr = (k) => I.t(k);

  // Conversations live in sessionStorage so a reload keeps them (design.md §7).
  // Each: { id, title, html, messages: [{role, text}], caseState }
  const STORE_KEY = "thgpt.convs.v1";
  const LANG_KEY = "thgpt.lang";
  let convs = [];
  let currentConv = null;
  let busy = false;
  // Photos waiting in the composer: { key, thumb (small dataURL), state: uploading | done | error }.
  // On send their keys go into caseState.photos and thumbs into conv.thumbs (kept with the conversation).
  let photos = [];
  const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
  const MAX_PHOTOS = 3, MAX_PHOTO_BYTES = 5 * 1024 * 1024;
  let voiceMode = false; // two-way spoken conversation
  let voiceRun = 0;      // bumps on every start/stop so stale speech callbacks are ignored
  let listening = null;  // active SpeechRecognition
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
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
    if (busy) { toast(tr("wait")); return; }
    stopVoice(); stopDictation();
    currentConv = null;
    photos = [];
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
    if (busy) { toast(tr("wait")); return; }
    stopVoice(); stopDictation();
    currentConv = c;
    photos = [];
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
    renderRecentReports();
  }

  // Recent reports: a short list in the sidebar (with "View all") and small status cards on Home.
  // Both read the same refs as the My reports page and only show reports this browser has filed.
  const FLOW = ["SUBMITTED", "ROUTED", "RECEIVED", "IN_PROGRESS", "RESOLVED"];
  const LOCALES = { en: "en-MY", ms: "ms-MY", zh: "zh-CN", ta: "ta-MY" };
  const shortDate = (iso) => {
    try { return new Date(iso).toLocaleDateString(LOCALES[I.current()] || "en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short" }); }
    catch (_) { return ""; }
  };
  function renderRecentReports() {
    const refs = loadRefs();
    const t = cards.tstrings(I.current());
    const tone = (s) => "status-" + String(s || "").toLowerCase();
    const card = (r) => {
      const n = FLOW.indexOf(r.status) + 1; // 0 for a rejected report
      const steps = FLOW.map((_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("");
      const label = r.status === "REJECTED" ? "×" : n + "/" + FLOW.length;
      return `<button type="button" class="rr-card" data-track="${esc(r.ref)}" title="${esc(r.ref)}">
        <span class="rr-thumb ${tone(r.status)}"><span class="rr-n">${esc(label)}</span><span class="rr-steps">${steps}</span></span>
        <span class="rr-text"><span class="rr-title">${esc(r.summary)}</span><span class="rr-sub dim">${esc(t[r.status] || r.status)} · ${esc(shortDate(r.createdAt))}</span></span>
      </button>`;
    };
    $("sideReports").innerHTML = (refs.length ? refs.slice(0, 3).map(card).join("") : `<div class="side-empty dim">${esc(tr("noReportsMini"))}</div>`) +
      `<button type="button" class="rr-viewall" data-view="reports">${esc(tr("viewAll"))}</button>`;
  }
  // Pull fresh statuses for the shown reports without reordering the list
  async function refreshRecent() {
    const shown = loadRefs().slice(0, 3);
    if (!shown.length) return;
    const fresh = await Promise.all(shown.map((r) => api.getCase(r.ref).catch(() => null)));
    const list = loadRefs();
    let changed = false;
    fresh.forEach((c) => {
      const item = c && list.find((r) => r.ref === c.ref);
      if (item && item.status !== c.status) { item.status = c.status; changed = true; }
    });
    if (!changed) return;
    try { localStorage.setItem(REFS_KEY, JSON.stringify(list)); } catch (_) {}
    renderRecentReports();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshRecent(); });

  // Page language: the chosen language. On Auto the My reports list follows the UI (English),
  // and a report's detail page follows the language the report was written in.
  const uiLang = (caseLang) => (lang !== "auto" ? lang : caseLang || I.current());
  function renderReports(message) {
    $("reports").innerHTML = cards.trackPage(loadRefs(), uiLang(), message || "");
    applyPending();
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
    renderRecentReports();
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
    const rows = I.T[I.current()].ex.map((x) => `<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join("");
    $("agency").innerHTML = `
      <h2>${esc(tr("agencyTitle"))}</h2>
      <p class="dim">${esc(tr("agencyIntro"))}</p>
      <div class="card"><h3>${esc(tr("examples"))}</h3>
        <dl class="kv">${rows}</dl>
      </div>
      <p class="dim">${esc(tr("demoShort"))}</p>`;
  }

  // ---------- Conversation ----------
  function addMsg(role, html) {
    const el = document.createElement("div");
    el.className = "msg " + role;
    if (role === "user") el.textContent = html;
    else el.innerHTML = `<div class="bubble">${html}</div>`;
    $("thread").appendChild(el);
    scrollEnd();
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
    const el = addMsg("bot", before + '<div class="reply streaming"></div>');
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
    el.innerHTML = '<div class="thinking" role="status"><img src="/assets/logo-128.png" alt="" class="spark"><span class="think-label"></span></div>';
    $("thread").appendChild(el);
    scrollEnd();
    const label = el.querySelector(".think-label");
    label.textContent = tr("think");
    const phrases = tr("phrases");
    let n = 0;
    const timer = setInterval(() => { label.textContent = phrases[n++ % phrases.length]; }, 1100);
    el.stop = () => { clearInterval(timer); el.remove(); };
    return el;
  }

  // Send the conversation to the API. The last message in currentConv.messages is the user's.
  // In voice mode the reply is spoken, then the mic opens again so the conversation continues.
  async function ask() {
    busy = true;
    const run = voiceRun;
    if (voiceMode) setVoiceState("thinking");
    const loader = addLoading();
    let res;
    try {
      res = await api.chat({ messages: currentConv.messages, caseState: currentConv.caseState, preferredLanguage: lang });
    } catch (err) {
      loader.stop();
      busy = false;
      addMsg("bot", `<p class="dim">${esc(tr("error"))}</p><div class="chips inline"><button class="chip" data-retry="1">${esc(tr("retry"))}</button></div>`);
      if (voiceMode && run === voiceRun) { await speak(tr("error")); listen(run); }
      return;
    }
    loader.stop();
    currentConv.caseState = res.caseState || currentConv.caseState;
    currentConv.messages.push({ role: "assistant", text: res.reply });
    const blocks = res.blocks || [];
    // A new confirm card (or leaving the confirming stage) retires the older ones
    if (blocks.some((b) => b.type === "confirm_card") || currentConv.caseState.stage !== "confirming") retireConfirmCards();
    const talking = voiceMode && run === voiceRun ? speak(plain(res.reply)) : null;
    await say(res.reply, cards.renderBlocks(blocks, currentConv.caseState, cardLang(), currentConv.thumbs || {}));
    busy = false;
    saveConv();
    if (talking) { await talking; listen(run); }
  }

  // Card language: the language the user writes in (from the model), else the sidebar setting, else a guess
  const cardLang = () => {
    // Cards follow the language the user writes in (reported by the model with every tool call).
    // The sidebar setting only decides when that is unknown, like the model's "preferred language".
    if (currentConv && currentConv.caseState && currentConv.caseState.lang) return currentConv.caseState.lang;
    if (lang !== "auto") return lang;
    const lastUser = currentConv && currentConv.messages.filter((m) => m.role === "user").pop();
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
    const run = voiceRun;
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
      if (voiceMode && run === voiceRun) { await speak(t.submitFailed); listen(run); }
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
    // Filing ends the voice conversation: read out the reference, then close the mic
    if (voiceMode && run === voiceRun) {
      await speak(t.submittedTitle + ". " + t.refLabel + " " + c.ref.split("").join(" "));
      if (run === voiceRun) stopVoice();
    }
  }

  async function handleText(text) {
    if (busy) return;
    if (tryGuide(text)) return;
    // A typed "yes" while a confirm card is pending submits it instead of going to the model
    const pending = currentConv && currentConv.caseState.stage === "confirming" && pendingConfirm();
    if (pending && cards.isYes(text) && !photos.length) {
      addMsg("user", text);
      submitCase(pending);
      return;
    }
    $("main").dataset.mode = "chat";
    hidePromptSearch();
    const ready = photos.filter((p) => p.state === "done");
    const label = ready.length ? cards.strings(cardLang()).photosAttached.replace("{n}", ready.length) : "";
    ensureConv(text || label);
    const full = [text, label].filter(Boolean).join("\n");
    const el = addMsg("user", full);
    if (ready.length) {
      currentConv.caseState.photos = (currentConv.caseState.photos || []).concat(ready.map((p) => p.key)).slice(0, MAX_PHOTOS);
      currentConv.thumbs = currentConv.thumbs || {};
      ready.forEach((p) => { currentConv.thumbs[p.key] = p.thumb; });
      el.insertAdjacentHTML("beforeend", cards.thumbsHtml(ready.map((p) => p.thumb), cards.strings(cardLang()).photos));
      saveConv();
    }
    currentConv.messages.push({ role: "user", text: full });
    photos = [];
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
  // Demo openers from design.md §10 (scenarios A, B, C and the backup), shown in the UI language
  const suggestions = () => I.T[I.current()].sug;
  function renderChips() {
    $("chips").innerHTML = suggestions().map((s, i) => `<button class="chip" data-sug="${i}">${esc(s)}</button>`).join("");
  }

  // ----- Language -----
  // Speech recognition uses SPEECH_LANG; speech synthesis uses SPEAK_LANG (Tamil voices are usually ta-IN).
  const SPEECH_LANG = { auto: "en-MY", en: "en-MY", ms: "ms-MY", zh: "zh-CN", ta: "ta-MY" };
  const SPEAK_LANG = { auto: "en-GB", en: "en-GB", ms: "ms-MY", zh: "zh-CN", ta: "ta-IN" };
  function applyLang() {
    I.apply(lang);
    renderChips();
    renderLists();
    renderRecentReports();
    if (!$("view-agency").hidden) renderAgency();
    if (!$("view-reports").hidden) renderReports();
    setCollapsedLabel();
    $("menuBtn").title = tr("openSidebar");
    syncVoiceUI();
    if (sOpen) renderSearch();
    updatePromptSearch();
  }
  $("langSelect").addEventListener("change", (e) => {
    lang = e.target.value;
    try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
    applyLang();
    // Restart the mic so it listens in the new language
    if (voiceMode && listening) { const r = listening.rec; listening = null; try { r.abort(); } catch (_) {} }
  });

  // ----- Composer -----
  const input = $("input");
  function syncComposer() {
    const has = input.value.trim().length > 0 || photos.some((p) => p.state === "done");
    $("sendBtn").hidden = !has || voiceMode;
    $("voiceBtn").hidden = has && !voiceMode;
    // Measure the natural height. scrollHeight rounds down, which at fractional zoom levels
    // made the box 1px too short, so a scrollbar appeared and pushed the placeholder out of view.
    input.style.height = "auto";
    const natural = Math.max(input.scrollHeight, Math.ceil(input.getBoundingClientRect().height));
    input.style.height = Math.min(natural, 140) + "px";
    input.style.overflowY = natural > 140 ? "auto" : "hidden";
    input.scrollTop = 0;
  }
  input.addEventListener("input", () => { syncComposer(); updatePromptSearch(); });
  window.addEventListener("resize", syncComposer); // browser zoom fires resize
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncComposer);
  input.addEventListener("keydown", (e) => {
    if (psOpen()) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!psItems.length) return;
        psSel = (psSel + (e.key === "ArrowDown" ? 1 : -1) + psItems.length) % psItems.length;
        psMoved = true;
        renderPromptSearch();
        return;
      }
      if (e.key === "Escape") { e.preventDefault(); input.value = ""; syncComposer(); hidePromptSearch(); return; }
      if (e.key === "Enter" && !e.shiftKey && psMoved && psItems.length) { e.preventDefault(); runPromptItem(psSel); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("composer").requestSubmit(); }
  });
  $("composer").addEventListener("submit", (e) => {
    e.preventDefault();
    if (voiceMode) return;
    const text = input.value.trim();
    if (!text && !photos.length) return;
    if (photos.some((p) => p.state === "uploading")) { toast(cards.strings(cardLang()).photoWait); return; }
    if (photos.some((p) => p.state === "error")) { toast(cards.strings(cardLang()).photoFailed); return; }
    stopDictation();
    input.value = "";
    syncComposer();
    handleText(text);
  });

  function renderAttached() {
    $("attached").innerHTML = photos.map((p, i) =>
      `<span class="photo-tag ${p.state}">${p.thumb ? `<img src="${esc(p.thumb)}" alt="">` : ""}${p.state === "uploading" ? '<i class="spin" aria-hidden="true"></i>' : ""}<button type="button" data-rm="${i}" aria-label="${esc(tr("remove"))}">×</button></span>`).join("");
    syncComposer();
  }

  // Small JPEG preview (stored with the conversation, so it survives a reload)
  async function makeThumb(file) {
    try {
      const bmp = await createImageBitmap(file);
      const k = 160 / Math.max(bmp.width, bmp.height, 160);
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.7);
    } catch (_) { return ""; }
  }

  function addPhotos(list) {
    const s = cards.strings(cardLang());
    let room = MAX_PHOTOS - ((currentConv && currentConv.caseState.photos) || []).length - photos.length;
    if (list.some((f) => !f.type.startsWith("image/"))) toast(tr("docSoon"));
    list = list.filter((f) => f.type.startsWith("image/"));
    for (const f of list) {
      if (!PHOTO_TYPES.includes(f.type) || f.size > MAX_PHOTO_BYTES) { toast(s.photoBadType); continue; }
      if (room <= 0) { toast(s.photoMax); break; }
      room--;
      const p = { key: null, thumb: "", state: "uploading" };
      photos.push(p);
      makeThumb(f).then((t) => { p.thumb = t; renderAttached(); });
      api.uploadPhoto(f).then(
        (key) => { p.key = key; p.state = "done"; },
        (err) => { p.state = "error"; toast(err && err.code === "photos_unavailable" ? s.photoUnavailable : s.photoFailed); },
      ).finally(renderAttached);
    }
    renderAttached();
  }

  // + menu
  // The + menu is a small "pocket" that grows up out of the prompt bar's top-left corner. The bar and the pocket are
  // one shape: drawPocket() builds their shared outline as an SVG path and hands it to styles.css as a mask (the glass)
  // and a stroke (the rim), and clips the menu to the pocket. animatePocket() redraws it each frame as it grows.
  const POCKET = { barR: 22, topR: 18, curveR: 12 }; // pocket corner = row pill radius (10) + its 8px inset
  function pocketPath(W, H, w, h, o) {
    // o insets the path for the rim stroke. Pocket: x 0..w, y 0..h. Bar: x 0..W, y h..h+H.
    const R = POCKET.barR - o, r = Math.max(0, Math.min(POCKET.topR - o, h / 2)), f = Math.max(0, Math.min(POCKET.curveR, h / 2, W - w - R - 2));
    const tl = h >= R ? r : R + (r - R) * (h / R); // top-left corner eases from the bar's radius to the pocket's as it grows
    const x0 = o, y0 = o, x1 = W - o, y1 = h + H - o, n = (v) => v.toFixed(2);
    return [`M${n(x0)},${n(y0 + tl)}`, `A${n(tl)},${n(tl)} 0 0 1 ${n(x0 + tl)},${n(y0)}`,
      `L${n(w - r)},${n(y0)}`, `A${n(r)},${n(r)} 0 0 1 ${n(w - o)},${n(y0 + r)}`,
      `L${n(w - o)},${n(h + o - f)}`, `A${n(f)},${n(f)} 0 0 0 ${n(w - o + f)},${n(h + o)}`,
      `L${n(x1 - R)},${n(h + o)}`, `A${n(R)},${n(R)} 0 0 1 ${n(x1)},${n(h + o + R)}`,
      `L${n(x1)},${n(y1 - R)}`, `A${n(R)},${n(R)} 0 0 1 ${n(x1 - R)},${n(y1)}`,
      `L${n(x0 + R)},${n(y1)}`, `A${n(R)},${n(R)} 0 0 1 ${n(x0)},${n(y1 - R)}`, "Z"].join(" ");
  }
  // The rim: an inline SVG (updated synchronously each frame; a data-URL image would decode late and flicker)
  const SVGNS = "http://www.w3.org/2000/svg";
  const rimSvg = document.createElementNS(SVGNS, "svg");
  rimSvg.setAttribute("class", "pocket-rim");
  rimSvg.setAttribute("aria-hidden", "true");
  rimSvg.innerHTML = '<defs><linearGradient id="pocketRimGrad" x1="0" y1="0" x2="1" y2="1">'
    + '<stop offset="0" stop-color="#FFEDE5" stop-opacity=".5"/><stop offset=".3" stop-color="#fff" stop-opacity=".1"/>'
    + '<stop offset=".7" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#FFEDE5" stop-opacity=".26"/></linearGradient></defs>'
    + '<path fill="none" stroke="url(#pocketRimGrad)" stroke-width="1"/>';
  $("composer").appendChild(rimSvg);
  // The menu lives in the bar itself (not inside the input row) so it lines up with the pocket outline
  $("composer").appendChild($("plusMenu"));
  const rimPath = rimSvg.querySelector("path");

  let pocketH = 0, dims = null; // dims: sizes measured once per animation (or on resize), not every frame
  const measurePocket = () => {
    const c = $("composer"), m = $("plusMenu");
    dims = { W: c.offsetWidth, H: c.offsetHeight, w: Math.min(m.offsetWidth, c.offsetWidth - 60), mh: m.offsetHeight };
  };
  function drawPocket(h) {
    const c = $("composer"), m = $("plusMenu"), { W, H, w, mh } = dims;
    pocketH = h;
    c.style.setProperty("--ext", h.toFixed(2) + "px");
    c.style.setProperty("--pocket-clip", `path("${pocketPath(W, H, w, h, 0)}")`);
    rimPath.setAttribute("d", pocketPath(W, H, w, h, 0.5));
    m.style.clipPath = `inset(${Math.max(0, mh - h).toFixed(2)}px 0 0 0)`;
  }
  // Cubic-bezier easing (same curves as the Figma riff)
  function bezier(x1, y1, x2, y2) {
    const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
    return (x) => { let lo = 0, hi = 1, t = x; for (let i = 0; i < 20; i++) { t = (lo + hi) / 2; if (at(x1, x2, t) < x) lo = t; else hi = t; } return at(y1, y2, t); };
  }
  const EASE_OUT = bezier(.3, 1.18, .5, 1), EASE_IN = bezier(.5, 0, .2, 1);
  let pocketAnim = 0;
  function animatePocket(to, ms, ease, done) {
    cancelAnimationFrame(pocketAnim);
    const from = pocketH, t0 = performance.now();
    if (reduceMotion()) ms = 0;
    const step = (now) => {
      const k = ms ? Math.min(1, (now - t0) / ms) : 1;
      drawPocket(Math.max(0, from + (to - from) * ease(k)));
      if (k < 1) pocketAnim = requestAnimationFrame(step); else if (done) done();
    };
    pocketAnim = requestAnimationFrame(step);
  }
  // Keep the outline right if the bar changes size while the pocket is out (typing a long message, resizing the window)
  new ResizeObserver(() => { if ($("composer").classList.contains("pocket")) { measurePocket(); drawPocket(pocketH); } }).observe($("composer"));

  function toggleMenu(open) {
    const m = $("plusMenu"), c = $("composer");
    $("plusBtn").setAttribute("aria-expanded", String(open));
    if (open) {
      if (c.classList.contains("ext-open")) return;
      m.classList.remove("closing");
      m.hidden = false;
      measurePocket();
      drawPocket(pocketH); // first frame drawn before the class goes on, so the glass never shows unclipped
      c.classList.add("pocket", "ext-open");
      animatePocket(dims.mh, 450, EASE_OUT);
      return;
    }
    if (m.hidden || m.classList.contains("closing")) return;
    m.classList.add("closing");
    c.classList.remove("ext-open");
    animatePocket(0, 360, EASE_IN, () => {
      m.hidden = true; m.classList.remove("closing"); m.style.clipPath = "";
      c.classList.remove("pocket");
      ["--ext", "--pocket-clip"].forEach((v) => c.style.removeProperty(v));
    });
  }
  $("plusBtn").addEventListener("click", (e) => { e.stopPropagation(); toggleMenu(!$("composer").classList.contains("ext-open")); });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".plus-wrap, #plusMenu")) toggleMenu(false);
    if (!e.target.closest("#promptSearch") && !e.target.closest("#composer")) hidePromptSearch();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { toggleMenu(false); clearGuide(); pendingRefs = new Set(); } });
  $("files").addEventListener("change", (e) => {
    const list = Array.from(e.target.files);
    e.target.value = "";
    toggleMenu(false);
    addPhotos(list);
  });

  // ----- Search from the prompt bar -----
  // Typing "search <words>" (or "search (words)", "cari", "搜索", "தேடு") shows matches under the bar.
  let psItems = [], psSel = 0, psMoved = false;

  // ----- Prompt-bar guide -----
  // "search pothole", "where is my report", "show me 7 Dec" light up the matching spot on screen:
  // an orange pill blinks three times behind the text, then stays solid until the next click or Esc.
  // Words like "search" always run a search. Softer openers ("where is", "show me", "find") only count
  // when something matches, so a normal complaint such as "show me when the rubbish truck comes" still goes to the chat.
  const GUIDE_WORDS = [
    ["search for", true], ["search", true], ["cari", true], ["搜索", true], ["தேடு", true],
    ["where can i find", false], ["where do i find", false], ["where is", false], ["where are", false], ["where's", false], ["where’s", false],
    ["show me", false], ["show", false], ["find", false], ["carian", false], ["di mana", false], ["dimana", false],
    ["tunjukkan", false], ["tunjuk", false], ["papar", false], ["查找", false], ["在哪里", false], ["在哪", false],
    ["哪里是", false], ["哪里", false], ["显示", false], ["எங்கே", false], ["காட்டு", false], ["காண்பி", false]
  ].sort((a, b) => b[0].length - a[0].length);

  function parseGuide(text) {
    const t = String(text).trim().replace(/\s+/g, " ");
    const low = t.toLowerCase();
    for (const [w, explicit] of GUIDE_WORDS) {
      if (!low.startsWith(w)) continue;
      const rest = t.slice(w.length);
      if (/[a-z]$/.test(w) && rest && !/^[\s:：(（"“'‘]/.test(rest)) continue; // whole words only
      const q = rest.replace(/^[\s:：(（"“'‘]+/, "").replace(/[\s)）"”'’?？.。!！]+$/, "");
      return { explicit, q };
    }
    return null;
  }

  const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const STOP = new Set(["the", "a", "an", "my", "me", "of", "about", "for", "to", "report", "reports", "recent", "latest", "all", "any",
    "laporan", "saya", "terkini", "semua", "tentang", "untuk", "yang", "புகார்", "புகார்கள்", "என்", "சமீபத்திய"].map(norm));
  const guideTokens = (q) => norm(q).replace(/最近的|最近|我的|报告|的/g, " ").split(/[\s,，、]+/).filter((w) => w && !STOP.has(w));

  // Everything a user might type to describe a report: words, reference, agency, status in all four
  // languages, and the date written several ways (7 Dec, December 7, 07/12/2026, 2026-12-07, today, yesterday)
  const KL = "Asia/Kuala_Lumpur";
  function reportText(r) {
    const parts = [r.summary, r.ref, r.agency, String(r.status || "").replace(/_/g, " ")];
    ["en", "ms", "zh", "ta"].forEach((l) => parts.push(cards.tstrings(l)[r.status] || ""));
    const d = new Date(r.createdAt);
    if (!isNaN(d)) {
      const f = (loc, o) => { try { return d.toLocaleDateString(loc, Object.assign({ timeZone: KL }, o)); } catch (_) { return ""; } };
      ["en-MY", "ms-MY", "zh-CN", "ta-MY"].forEach((loc) => parts.push(
        f(loc, { day: "numeric", month: "short" }), f(loc, { day: "numeric", month: "long" }), f(loc, { day: "numeric", month: "numeric", year: "numeric" })));
      parts.push(f("en-US", { month: "short", day: "numeric" }), f("en-US", { month: "long", day: "numeric" }), f("en-US", { weekday: "long" }),
        f("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }), f("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }));
      const day = (x) => x.toLocaleDateString("en-CA", { timeZone: KL });
      const ago = Math.round((Date.parse(day(new Date())) - Date.parse(day(d))) / 864e5);
      if (ago === 0) parts.push("today", "hari ini", "今天", "இன்று");
      if (ago === 1) parts.push("yesterday", "semalam", "昨天", "நேற்று");
    }
    return norm(parts.join(" | "));
  }
  const chatText = (cv) => norm(cv.title + " " + (cv.messages || []).map((m) => m.text).join(" "));
  // Whole phrase first ("7 dec"), then every keyword anywhere ("street light razak")
  function matchBy(list, textOf, q) {
    const phrase = norm(q).trim(), toks = guideTokens(q);
    let hit = phrase ? list.filter((x) => textOf(x).includes(phrase)) : [];
    if (!hit.length && toks.length) hit = list.filter((x) => { const h = textOf(x); return toks.every((w) => h.includes(w)); });
    return hit;
  }

  let pendingRefs = new Set(), pendingFresh = false; // matches older than the sidebar list: lit again inside View all
  function clearGuide() { document.querySelectorAll(".guide-hl").forEach((el) => el.classList.remove("guide-hl", "hl-still")); }
  function lightUp(els, still) {
    clearGuide();
    const list = els.filter(Boolean);
    void document.body.offsetWidth; // lets the same element blink again
    list.forEach((el) => { el.classList.add("guide-hl"); if (still) el.classList.add("hl-still"); });
    if (list[0]) list[0].scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
  }
  const trackEls = (root, refs) => Array.from(root.querySelectorAll("[data-track]")).filter((e) => refs.has(e.dataset.track));
  function applyPending() {
    if (!pendingRefs.size) return;
    lightUp(trackEls($("reports"), pendingRefs), !pendingFresh);
    pendingFresh = false;
  }
  function revealSidebar() {
    if (isMobile()) sidebar.classList.add("open");
    else if (sidebar.classList.contains("collapsed")) setCollapsed(false);
  }
  function notify(msg) {
    toast(msg);
    if (voiceMode) { const run = voiceRun; speak(msg).then(() => listen(run)); }
  }
  const fillMsg = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : ""));

  // Returns true when the text was a search/where-is request and has been handled
  function tryGuide(text) {
    const g = parseGuide(text);
    if (!g) return false;
    pendingRefs = new Set(); pendingFresh = false;
    const done = (els, msg) => { hidePromptSearch(); revealSidebar(); openSectionsFor(els); lightUp(els); notify(msg); return true; };
    if (!g.q) {
      if (!g.explicit) return false;
      hidePromptSearch(); notify(tr("guideAsk")); return true;
    }
    if (!guideTokens(g.q).length) { // "search reports", "where is my reports"
      if (!g.explicit && !/report|laporan|报告|புகார்/i.test(g.q)) return false;
      return done([$("lblReports")], tr("guideReports"));
    }
    const refs = matchBy(loadRefs(), reportText, g.q);
    if (refs.length) {
      const set = new Set(refs.map((r) => r.ref));
      const els = trackEls($("sideReports"), set);
      const seen = new Set(els.map((e) => e.dataset.track));
      const older = refs.some((r) => !seen.has(r.ref));
      let msg = fillMsg(tr("guideFound"), { q: g.q, n: refs.length });
      if (older && !els.length) msg = fillMsg(tr("guideMore"), { all: tr("viewAll") });
      else if (older) msg += " " + fillMsg(tr("guideMore"), { all: tr("viewAll") });
      if (older) {
        pendingRefs = set; pendingFresh = true;
        els.push(sidebar.querySelector(".rr-viewall"));
      }
      return done(els, msg);
    }
    const chats = matchBy(convs, chatText, g.q);
    if (chats.length) {
      const ids = new Set(chats.map((cv) => cv.id));
      const els = Array.from($("recentList").querySelectorAll("[data-conv]")).filter((b) => ids.has(b.dataset.conv));
      return done(els, fillMsg(tr("guideFound"), { q: g.q, n: chats.length }));
    }
    const page = searchItems(g.q, "all").find((it) => it.group !== tr("chats"));
    if (page) { hidePromptSearch(); page.run(); return true; }
    if (!g.explicit) return false; // an ordinary question: let the assistant answer it
    hidePromptSearch();
    notify(fillMsg(tr("guideNone"), { q: g.q }));
    return true;
  }

  // Any click (or Esc) puts the lights out. Clicking View all keeps the older matches for the list page.
  document.addEventListener("click", (e) => {
    if (!pendingRefs.size && !document.querySelector(".guide-hl")) return;
    const keep = e.target.closest && e.target.closest('[data-view="reports"]');
    clearGuide();
    if (!keep) pendingRefs = new Set();
  }, true);
  const psOpen = () => !$("promptSearch").hidden;

  // Shared by the search palette and the prompt-bar search
  function searchItems(query, tab) {
    const q = query.trim().toLowerCase();
    const has = (...t) => !q || t.join(" ").toLowerCase().includes(q);
    const out = [];
    if (tab === "all" || tab === "chats")
      convs.filter((c) => has(c.title, ...(c.messages || []).map((m) => m.text))).forEach((c) =>
        out.push({ group: tr("chats"), label: c.title, hint: "", run: () => openConv(c.id) }));
    if (tab === "all" && has("who handles this", "agency", "agencies", tr("agency")))
      out.push({ group: tr("pages"), label: tr("agency"), hint: "", run: () => { renderAgency(); show("agency"); } });
    if (tab === "all" && has("my reports", "reports", tr("reports")))
      out.push({ group: tr("pages"), label: tr("reports"), hint: "", run: () => openReports() });
    if (tab === "all" && has("new report", "new", "report a problem", tr("newReport")))
      out.push({ group: tr("actions"), label: tr("newReport"), hint: "", run: () => resetHome() });
    return out;
  }

  function resultsHtml(items, sel) {
    let last = "", html = "";
    items.forEach((it, i) => {
      if (it.group !== last) { html += '<div class="sgroup">' + esc(it.group) + "</div>"; last = it.group; }
      html += '<button type="button" class="sitem' + (i === sel ? " sel" : "") + '" data-si="' + i + '"><span>' + esc(it.label) + "</span>" + (it.hint ? "<small>" + esc(it.hint) + "</small>" : "") + "</button>";
    });
    return html;
  }

  function updatePromptSearch() {
    const g = voiceMode ? null : parseGuide(input.value);
    if (!g || !g.explicit) return hidePromptSearch();
    psItems = searchItems(g.q || "", "all");
    psSel = 0; psMoved = false;
    renderPromptSearch();
    $("promptSearch").hidden = false;
    $("main").classList.add("searching");
  }
  function renderPromptSearch() {
    const box = $("promptSearch");
    const head = `<div class="ps-head">${esc(tr("searchHint"))} · ${esc(tr("guideEnter"))}</div>`;
    box.innerHTML = head + (psItems.length ? resultsHtml(psItems, psSel) : `<div class="sempty">${esc(tr("noResults"))}</div>`);
    const el = box.querySelector(".sitem.sel"); if (el) el.scrollIntoView({ block: "nearest" });
  }
  function hidePromptSearch() {
    $("promptSearch").hidden = true;
    $("main").classList.remove("searching");
  }
  function runPromptItem(i) {
    const it = psItems[i];
    if (!it) return;
    input.value = "";
    syncComposer();
    hidePromptSearch();
    it.run();
  }
  $("promptSearch").addEventListener("click", (e) => {
    const b = e.target.closest(".sitem");
    if (b) runPromptItem(+b.dataset.si);
  });
  $("promptSearch").addEventListener("mousemove", (e) => {
    const b = e.target.closest(".sitem");
    if (b && +b.dataset.si !== psSel) { psSel = +b.dataset.si; $("promptSearch").querySelectorAll(".sitem").forEach((x) => x.classList.toggle("sel", x === b)); }
  });

  // ----- Speech -----
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canSpeak = "speechSynthesis" in window;

  function makeRecognizer(continuous) {
    if (!SR) { toast(tr("noSpeech")); return null; }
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
    rec.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") toast(tr("dictErr") + e.error); };
    rec.onend = () => { listening = null; $("dictateBtn").classList.remove("on"); input.focus(); };
    listening = { kind: "dictate", rec };
    $("dictateBtn").classList.add("on");
    rec.start();
  });

  // ----- Voice conversation: you talk, TownhallGPT talks back, then it listens again -----
  let voiceState = "listening";
  function setVoiceState(state, text) {
    voiceState = state;
    $("voiceOrb").dataset.state = state;
    $("voiceState").textContent = text || tr(state);
  }

  function syncVoiceUI() {
    const on = voiceMode;
    $("composer").classList.toggle("voice-on", on);
    $("voiceCenter").hidden = !on;
    $("voiceIcon").setAttribute("href", on ? "#i-x" : "#i-wave");
    const label = on ? tr("endVoice") : tr("voice");
    $("voiceBtn").setAttribute("aria-label", label);
    $("voiceBtn").title = label;
    $("voiceBtn").classList.toggle("on", on);
    if (on) $("voiceState").textContent = tr(voiceState);
    syncComposer();
  }

  function pickVoice(code) {
    const voices = canSpeak ? speechSynthesis.getVoices() : [];
    const base = code.split("-")[0];
    return voices.find((v) => v.lang.replace("_", "-") === code) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(base)) || null;
  }

  // Speak text and resolve when finished. Long text is split into sentences because
  // Chrome stops long utterances after about 15 seconds without firing "end".
  function speak(text) {
    return new Promise((resolve) => {
      if (!canSpeak || !text.trim()) return resolve();
      speechSynthesis.cancel();
      const run = voiceRun;
      const code = SPEAK_LANG[lang] || "en-GB";
      const voice = pickVoice(code);
      const parts = text.replace(/\s+/g, " ").match(/[^.!?。！？]+[.!?。！？]*\s*/g) || [text];
      const chunks = [];
      parts.forEach((p) => {
        while (p.length > 220) { const cut = p.lastIndexOf(" ", 220) > 50 ? p.lastIndexOf(" ", 220) : 220; chunks.push(p.slice(0, cut)); p = p.slice(cut); }
        if (p.trim()) chunks.push(p);
      });
      let left = chunks.length, done = false;
      const finish = () => { if (!done) { done = true; clearTimeout(guard); resolve(); } };
      // Safety net in case the browser never fires "end"
      const guard = setTimeout(finish, 4000 + text.length * 120);
      setVoiceState("speaking");
      chunks.forEach((c) => {
        const u = new SpeechSynthesisUtterance(c.trim());
        u.lang = code;
        if (voice) u.voice = voice;
        u.onend = u.onerror = () => { if (--left <= 0 || run !== voiceRun) finish(); };
        speechSynthesis.speak(u);
      });
    });
  }

  function listen(run) {
    if (!voiceMode || run !== voiceRun || busy) return;
    const rec = makeRecognizer(false);
    if (!rec) return stopVoice();
    let heard = "", fatal = false;
    rec.onresult = (e) => {
      heard = Array.from(e.results).map((r) => r[0].transcript).join("");
      setVoiceState("listening", heard);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { fatal = true; toast(tr("micBlocked")); stopVoice(); }
      else if (e.error === "language-not-supported") { fatal = true; toast(tr("noSpeech")); stopVoice(); }
    };
    rec.onend = () => {
      if (listening && listening.rec === rec) listening = null;
      if (fatal || !voiceMode || run !== voiceRun) return;
      if (heard.trim()) handleText(heard.trim());
      else setTimeout(() => listen(run), 150); // nothing heard (or language changed): keep listening
    };
    listening = { kind: "voice", rec };
    setVoiceState("listening");
    try { rec.start(); } catch (_) { setTimeout(() => listen(run), 300); }
  }

  async function startVoice() {
    if (!SR) return toast(tr("noVoice"));
    stopDictation();
    hidePromptSearch();
    voiceMode = true;
    const run = ++voiceRun;
    syncVoiceUI();
    if (!currentConv) {
      $("main").dataset.mode = "chat";
      addMsg("bot", esc(tr("listenOpen")));
      await speak(tr("listenOpen"));
    }
    if (!busy) listen(run);
  }

  function stopVoice() {
    voiceRun++;
    voiceMode = false;
    if (canSpeak) speechSynthesis.cancel();
    if (listening && listening.kind === "voice") { try { listening.rec.abort(); } catch (_) {} listening = null; }
    setVoiceState("listening");
    syncVoiceUI();
  }
  if (canSpeak) speechSynthesis.getVoices(); // warm up the voice list (loads async in Chrome)

  $("voiceBtn").addEventListener("click", () => (voiceMode ? stopVoice() : startVoice()));
  $("menuBtn").addEventListener("click", () => {
    if (window.matchMedia("(max-width: 800px)").matches) $("sidebar").classList.add("open");
    else setCollapsed(false);
  });

  // ----- Search palette -----
  const ov = $("searchOverlay"), modal = $("searchModal"), backdrop = $("searchBackdrop"), sInput = $("searchInput");
  const EASE = "cubic-bezier(.2, .8, .2, 1)";
  let sTab = "all", sSel = 0, sItems = [], sOpen = false, sAnim = null, sOrigin = null;

  function renderSearch() {
    sItems = searchItems(sInput.value, sTab);
    if (sSel >= sItems.length) sSel = Math.max(0, sItems.length - 1);
    $("searchResults").innerHTML = sItems.length ? resultsHtml(sItems, sSel) : `<div class="sempty">${esc(tr("noResults"))}</div>`;
  }

  function startTransform() {
    // Grow from a small box in the centre (or from sOrigin when one is set)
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
    sOrigin = null; // grows from the centre now that the sidebar Search button is gone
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
    if (b && +b.dataset.si !== sSel) { sSel = +b.dataset.si; $("searchResults").querySelectorAll(".sitem").forEach((x) => x.classList.toggle("sel", x === b)); }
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
      const el = $("searchResults").querySelector(".sitem.sel"); if (el) el.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") { e.preventDefault(); runSearchItem(sSel); }
  });

  // ----- Collapsible sidebar sections: Recent Reports / Recent Chats (the choice is remembered) -----
  const SECTIONS = { reports: "sideReports", chats: "recentList" };
  const SEC_KEY = "thgpt.sections.v1";
  const closedSections = () => { try { return JSON.parse(localStorage.getItem(SEC_KEY) || "{}"); } catch (_) { return {}; } };
  function setSection(name, open, save = true) {
    const body = $(SECTIONS[name]), head = document.querySelector('[data-section="' + name + '"]');
    if (!body || !head) return;
    body.hidden = !open;
    head.setAttribute("aria-expanded", String(open));
    head.classList.toggle("closed", !open);
    if (save) {
      const s = closedSections(); s[name] = !open;
      try { localStorage.setItem(SEC_KEY, JSON.stringify(s)); } catch (_) {}
    }
  }
  const toggleSection = (name) => setSection(name, $(SECTIONS[name]).hidden);
  // A search that lights up something inside a minimized section opens it (without changing the saved choice)
  function openSectionsFor(els) {
    els.forEach((el) => {
      if (!el) return;
      if (el.closest("#sideReports")) setSection("reports", true, false);
      if (el.closest("#recentList")) setSection("chats", true, false);
    });
  }

  // Collapse / expand sidebar (desktop collapses to an icon strip, mobile slides it away)
  const sidebar = $("sidebar");
  const isMobile = () => window.matchMedia("(max-width: 800px)").matches;
  function setCollapsedLabel() {
    const label = tr(sidebar.classList.contains("collapsed") ? "expandSidebar" : "collapseSidebar");
    $("sideToggle").setAttribute("aria-label", label);
    $("sideToggle").title = label;
  }
  function setCollapsed(c) {
    sidebar.classList.toggle("collapsed", c);
    setCollapsedLabel();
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
    else if (t.dataset.section) toggleSection(t.dataset.section);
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
    else if (t.dataset.rm) { photos.splice(+t.dataset.rm, 1); renderAttached(); }
    else if (t.dataset.sug) { input.value = suggestions()[t.dataset.sug]; $("composer").requestSubmit(); }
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

  // ----- Light that follows the pointer across the glass (prompt bar, report cards) -----
  // Sets --mx / --my on the hovered element; styles.css turns them into a soft glow and a bright spot on the rim.
  // Mouse and pen only, one element at a time, at most once per frame.
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let lit = null, raf = 0, px = 0, py = 0;
    const clearLight = () => { if (lit) { lit.style.removeProperty("--mx"); lit.style.removeProperty("--my"); lit = null; } };
    const paintLight = () => {
      raf = 0;
      if (!lit || !lit.isConnected) return;
      const r = lit.getBoundingClientRect();
      lit.style.setProperty("--mx", (px - r.left).toFixed(1) + "px");
      lit.style.setProperty("--my", (py - r.top).toFixed(1) + "px");
    };
    document.addEventListener("pointermove", (e) => {
      const el = e.target.closest && e.target.closest(".composer, .rr-card");
      if (lit && lit !== el) clearLight();
      if (!el) return;
      lit = el; px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(paintLight);
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", clearLight);
  }

  restore();
  $("langSelect").value = lang;
  { const cs = closedSections(); Object.keys(SECTIONS).forEach((n) => setSection(n, !cs[n], false)); }
  applyLang();
  // Deep link: /track/TH-YYYYMMDD-XXXX (read before show() resets the path)
  const deep = location.pathname.match(/^\/track\/([^/]+)/);
  if (currentConv) openConv(currentConv.id); else show("home");
  if (deep) openTrack(decodeURIComponent(deep[1]));
  refreshRecent();
})();

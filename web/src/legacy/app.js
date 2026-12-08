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
    if (view === "home") syncComposer(); // the prompt bar may have been sized while hidden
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
    // Live orbs are not saved (they hold a canvas); placeTailOrb() puts the latest one back after a restore
    const copy = $("thread").cloneNode(true);
    copy.querySelectorAll(".tail-orb, .spark.sm").forEach((n) => n.remove());
    currentConv.html = copy.innerHTML;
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
    placeTailOrb();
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
      `<div class="conv-row${c === currentConv ? " current" : ""}"><button data-conv="${esc(c.id)}" class="${c === currentConv ? "active" : ""}">${esc(c.title)}</button>` +
      `<button type="button" class="conv-del" data-del="${esc(c.id)}" aria-label="${esc(tr("delChat"))}" title="${esc(tr("delChat"))}"><svg class="ico"><use href="#i-trash"/></svg></button></div>`).join("");
  }

  // Delete a previous chat: a centred confirmation dialog over a dimmed, blurred page (like Claude, ChatGPT, Gemini).
  // Cancel has focus first, so Enter or Escape never deletes by accident.
  let confirmRun = null, confirmFrom = null;
  // One confirmation dialog for every destructive action: delete a chat, remove a report from this device
  function openConfirm(title, body, yes, from, run) {
    confirmRun = run; confirmFrom = from;
    $("confirmTitle").textContent = title;
    $("confirmBody").textContent = body;
    $("confirmYes").textContent = yes;
    const ov = $("confirmOverlay");
    ov.classList.remove("closing");
    ov.hidden = false;
    $("confirmNo").focus({ preventScroll: true });
  }
  function askDeleteConv(btn) {
    const c = convs.find((x) => x.id === btn.dataset.del);
    if (!c) return;
    openConfirm(tr("delTitle"), tr("delBody").replace("{t}", c.title), tr("del"), btn, () => deleteConv(c.id));
  }
  function closeConfirm(doDelete) {
    const ov = $("confirmOverlay");
    if (ov.hidden || ov.classList.contains("closing")) return;
    const run = confirmRun, from = confirmFrom;
    confirmRun = confirmFrom = null;
    const done = () => { ov.hidden = true; ov.classList.remove("closing"); };
    if (reduceMotion()) done();
    else { ov.classList.add("closing"); setTimeout(done, 200); }
    if (doDelete && run) run();
    else if (from && from.isConnected) from.focus({ preventScroll: true });
  }
  $("confirmYes").addEventListener("click", () => closeConfirm(true));
  $("confirmOverlay").addEventListener("click", (e) => { if (e.target.closest("[data-confirm-no]")) closeConfirm(false); });
  $("confirmOverlay").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeConfirm(false); }
    else if (e.key === "Tab") { // keep focus inside the dialog
      e.preventDefault();
      (document.activeElement === $("confirmNo") ? $("confirmYes") : $("confirmNo")).focus();
    }
  });
  function deleteConv(id) {
    const c = convs.find((x) => x.id === id);
    if (!c) return;
    if (c === currentConv && busy) { toast(tr("wait")); return; }
    convs = convs.filter((x) => x !== c);
    if (c === currentConv) resetHome(); // also saves and re-renders
    else { renderLists(); persist(); }
    if (!convs.length) setSection("chats", false);
  }

  // ---------- Track (My reports): refs in localStorage, GET /api/cases/{ref}, 10 s polling ----------
  const REFS_KEY = "thgpt.refs.v1";
  const REF_RE = /^TH-\d{8}-\d{4}$/;
  let pollTimer = null;
  let trackRef = null;
  const loadRefs = () => { try { return JSON.parse(localStorage.getItem(REFS_KEY) || "[]"); } catch (_) { return []; } };
  function saveRef(c) {
    const p = c.routing.primary;
    const item = { ref: c.ref, summary: c.summary, agency: p.name, createdAt: c.createdAt, status: c.status, logoUrl: p.logoUrl || "", level: p.level };
    const list = [item].concat(loadRefs().filter((r) => r.ref !== c.ref)).slice(0, 20);
    try { localStorage.setItem(REFS_KEY, JSON.stringify(list)); } catch (_) {}
    renderRecentReports();
  }

  // Recent reports: a short list in the sidebar (with "View all") and small status cards on Home.
  // Both read the same refs as the My reports page and only show reports this browser has filed.
  const LOCALES = { en: "en-MY", ms: "ms-MY", zh: "zh-CN", ta: "ta-MY" };
  const shortDate = (iso) => {
    try { return new Date(iso).toLocaleDateString(LOCALES[I.current()] || "en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short" }); }
    catch (_) { return ""; }
  };
  function renderRecentReports() {
    const refs = loadRefs();
    const t = cards.tstrings(I.current());
    const card = (r) => {
      return `<button type="button" class="rr-card" data-track="${esc(r.ref)}" title="${esc(r.ref)}">
        ${cards.statusRing(r.status)}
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
  // My reports: Grid/List view (kept in localStorage thgpt.reportsView) and a status chip (this visit only)
  const VIEW_KEY = "thgpt.reportsView";
  const reportsView = () => { try { return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid"; } catch (_) { return "grid"; } };
  let reportsFilter = "all";
  function renderReports(message) {
    const old = $("trackInput"), q = old ? old.value : "";
    $("reports").innerHTML = cards.trackPage(loadRefs(), uiLang(), message || "", reportsView(), reportsFilter);
    if (q && !message) { $("trackInput").value = q; }
    applyReportFilters();
    applyPending();
  }
  // Search (keyword, agency, agency type, status in any language, date or ref) and the status chip, together
  function applyReportFilters() {
    const root = $("reports"), input = $("trackInput");
    const items = root.querySelectorAll(".rp-item");
    if (!items.length) return;
    const q = input ? input.value : "";
    const hits = q.trim() ? new Set(matchBy(loadRefs(), reportText, q).map((r) => r.ref)) : null;
    let shown = 0;
    items.forEach((el) => {
      const ref = el.querySelector("[data-track]").dataset.track;
      const on = (!hits || hits.has(ref)) && (reportsFilter === "all" || el.dataset.group === reportsFilter);
      el.hidden = !on;
      if (on) shown++;
    });
    const none = root.querySelector(".rp-nomatch");
    none.hidden = shown > 0;
    const p = none.querySelector("p");
    p.textContent = p.dataset.tpl.replace("{q}", q.trim());
  }
  function setReportsFilter(f) {
    reportsFilter = f;
    $("reports").querySelectorAll("[data-rfilter]").forEach((b) => {
      const on = b.dataset.rfilter === f;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
    applyReportFilters();
  }
  function setReportsView(v) {
    try { localStorage.setItem(VIEW_KEY, v); } catch (_) {}
    renderReports();
    const b = $("reports").querySelector(`[data-rview="${v}"]`);
    if (b) b.focus({ preventScroll: true });
  }
  // "Remove from this device": drops the ref from this browser's list only; the case itself stays with the agency
  function askRemoveReport(btn) {
    const r = loadRefs().find((x) => x.ref === btn.dataset.rremove);
    if (!r) return;
    const t = cards.tstrings(uiLang());
    openConfirm(t.removeTitle, t.removeBody.replace("{t}", r.summary).replace("{ref}", r.ref), t.removeYes, btn, () => {
      const list = loadRefs().filter((x) => x.ref !== r.ref);
      try { localStorage.setItem(REFS_KEY, JSON.stringify(list)); } catch (_) {}
      if (reportsFilter !== "all" && !list.some((x) => cards.statusGroup(x.status) === reportsFilter)) reportsFilter = "all";
      renderRecentReports();
      renderReports();
      toast(t.removed);
    });
  }
  async function openReports() {
    renderReports();
    show("reports");
    // Refresh the statuses of recent refs in the background
    const refs = loadRefs();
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

  // The mini AI orb (the home-screen orb, small), drawn with no background (clear). cbg only picks the dark or light look.
  const miniOrb = (speaking) => `<ai-orb class="mini-orb"${speaking ? " speaking" : ""} settings='{"clear":true,"cbg":"${document.documentElement.dataset.theme === "light" ? "#ffffff" : "#000000"}"}'></ai-orb>`;
  // Only the latest reply ends with a (live) mini orb; it moves down as new replies arrive
  function placeTailOrb() {
    const thread = $("thread");
    thread.querySelectorAll(".tail-orb, .msg.bot > .spark.sm").forEach((n) => n.remove());
    const last = thread.lastElementChild;
    if (!last || !last.matches(".msg.bot") || last.querySelector(".thinking")) return;
    last.insertAdjacentHTML("beforeend", `<span class="tail-orb" aria-hidden="true">${miniOrb(false)}</span>`);
  }

  // ----- Cards appear only when their images are ready -----
  // preloadCards() fetches and decodes every image in a card's HTML (capped at 3 s, so a slow favicon never blocks).
  // mountCards() shows a small loader if that is still running, then pops the cards in all at once.
  function preloadCards(html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const loads = Array.from(tpl.content.querySelectorAll("img")).map((im) => new Promise((done) => {
      const pic = new Image();
      pic.referrerPolicy = im.referrerPolicy || "";
      pic.onload = () => (pic.decode ? pic.decode().catch(() => {}) : Promise.resolve()).then(done);
      pic.onerror = done;
      pic.src = im.getAttribute("src");
    }));
    return Promise.race([Promise.all(loads), wait(3000)]);
  }
  async function mountCards(el, html, ready) {
    if (!html) return;
    ready = ready || preloadCards(html);
    let loader = null;
    const settled = await Promise.race([ready.then(() => true), wait(30).then(() => false)]);
    if (!settled) {
      loader = document.createElement("div");
      loader.className = "cards-loading";
      loader.setAttribute("role", "status");
      loader.setAttribute("aria-label", tr("think"));
      // The home-screen orb, mini and "speaking" (livelier) while the card's images load; removing it frees its WebGL context
      loader.innerHTML = miniOrb(true);
      el.appendChild(loader);
      scrollEnd();
      await Promise.all([ready, wait(reduceMotion() ? 0 : 420)]); // long enough to read as a deliberate beat
    }
    const box = document.createElement("div");
    box.className = "cards" + (reduceMotion() ? "" : " pop-in");
    box.innerHTML = html.replace(/ loading="lazy"/g, ""); // already in the cache: show them now
    if (loader) loader.replaceWith(box); else el.appendChild(box);
    scrollEnd();
    // Drop the class once the motion is over, so a chat restored from saved HTML does not replay it
    if (box.classList.contains("pop-in")) setTimeout(() => { box.classList.remove("pop-in"); saveConv(); }, 1400);
  }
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
  // When a reply comes with cards, its closing question goes BELOW the cards, so the user sees
  // what they need to answer last instead of losing it above a big card. Splits off the last
  // paragraph from its first question sentence onward ("…? …"); no question = nothing moves.
  function splitAsk(text) {
    const paras = text.split(/\n+/);
    const last = paras[paras.length - 1] || "";
    if (!/[?？]/.test(last) || /^\s*([-*•]|\d+\.)\s/.test(last)) return { lead: text, ask: "" };
    const sentences = last.match(/[^.!?。！？]+[.!?。！？]*["')\]]*\s*/g) || [last];
    const i = sentences.findIndex((x) => /[?？]/.test(x));
    const lead = paras.slice(0, -1).concat(sentences.slice(0, i).join("").trim()).filter((x) => x.trim()).join("\n");
    return { lead, ask: sentences.slice(i).join("").trim() };
  }
  async function stream(box, text) {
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
  }
  async function say(text, extra) {
    const before = (extra && extra.before) || "", after = (extra && extra.after) || "";
    const ready = after ? preloadCards(after) : null; // images load while the reply streams in
    // The confirm card's reply is an instruction ("check the card and tap Submit"): all of it goes below
    const { lead, ask } = !after ? { lead: text, ask: "" } : after.includes('class="card confirm-card"') ? { lead: "", ask: text } : splitAsk(text);
    const el = addMsg("bot", before + (lead ? '<div class="reply streaming"></div>' : ""));
    if (lead) await stream(el.querySelector(".reply"), lead);
    if (after) await mountCards(el, after, ready);
    if (ask) {
      el.insertAdjacentHTML("beforeend", '<div class="reply reply-ask streaming"></div>');
      await stream(el.lastElementChild, ask);
    }
    placeTailOrb();
    scrollEnd();
    saveConv();
    return el;
  }

  // Animated "thinking" indicator shown while the API is working
  function addLoading() {
    const el = document.createElement("div");
    el.className = "msg bot";
    $("thread").querySelectorAll(".tail-orb").forEach((n) => n.remove());
    // The home-screen orb, mini and "speaking" while the API works (el.stop() removes it, which frees its WebGL context)
    el.innerHTML = `<div class="thinking" role="status"><span class="think-orb" aria-hidden="true">${miniOrb(true)}</span><span class="think-label"></span></div>`;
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
      placeTailOrb();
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
      await mountCards(el, cards.submittedCard(c, L));
      placeTailOrb();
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
  // One list in mixed languages whatever the UI language, to show people they can write the way they talk:
  // English, Manglish, Malay, Chinese, Tamil (same five demo scenarios as before)
  const SUGGESTIONS = [
    "There's a huge pothole on Jalan SS2/24 near the SS2 morning market in PJ",
    "When does the lori sampah come to Taman Tun Dr Ismail?",
    "Tiada air di rumah saya di Bayan Lepas sejak pukul 6 pagi tadi",
    "Jalan Tun Razak 的路灯坏了一个星期了，晚上很暗",
    "சமையல் எண்ணெய் கட்டுப்பாட்டு விலைக்கு மேல் விற்கப்படுகிறது", // kept short: one line, so its hover pill is no wider than the others
  ];
  const suggestions = () => SUGGESTIONS;
  function renderChips() {
    const LANGS = ["en", "ms", "ms", "zh", "ta"]; // lang attribute per chip: right fonts and screen-reader voice
    $("chips").innerHTML = suggestions().map((s, i) => `<button class="chip" data-sug="${i}" lang="${LANGS[i]}">${esc(s)}</button>`).join("");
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
    syncTools();
    $("menuBtn").title = tr("openSidebar");
    syncVoiceUI();
    if (sOpen) renderSearch();
    updatePromptSearch();
  }
  // ----- Corner tools: theme and language buttons (top left of the main area) -----
  // Theme: light or dark only; the icon shows the current one (sun / moon). theme.ts does the switch (window.THTheme).
  const setTip = (btn, text) => { btn.setAttribute("aria-label", text); btn.title = text; };
  const themeNow = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
  function syncTools() {
    const t = themeNow();
    $("themeBtn").querySelector("use").setAttribute("href", t === "light" ? "#i-sun" : "#i-moon");
    setTip($("themeBtn"), tr("theme") + ": " + tr(t === "light" ? "themeLight" : "themeDark"));
    let name = "";
    $("langMenu").querySelectorAll("[data-lang]").forEach((b) => {
      const on = b.dataset.lang === lang;
      b.setAttribute("aria-checked", String(on));
      if (on) name = b.textContent.trim();
    });
    setTip($("langBtn"), tr("language") + ": " + name);
  }
  // The icon turns over as it changes
  const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  $("themeBtn").addEventListener("click", () => { if (window.THTheme) window.THTheme.toggle($("themeBtn")); });
  document.addEventListener("themechange", () => { syncTools(); replay($("themeBtn"), "flip"); });
  // Language menu: slides down from the button (open) and folds back up into it (close)
  const langMenu = $("langMenu");
  const langOpen = () => !langMenu.hidden && !langMenu.classList.contains("closing");
  function toggleLangMenu(open) {
    if (open === langOpen()) return;
    $("langBtn").setAttribute("aria-expanded", String(open));
    if (open) {
      langMenu.classList.remove("closing");
      langMenu.hidden = false;
      replay(langMenu, "opening");
      const cur = langMenu.querySelector('[aria-checked="true"]');
      if (cur) cur.focus({ preventScroll: true });
    } else if (reduceMotion()) langMenu.hidden = true;
    else {
      langMenu.classList.remove("opening");
      langMenu.classList.add("closing");
      langMenu.addEventListener("animationend", function done(e) {
        if (e.target !== langMenu) return;
        langMenu.removeEventListener("animationend", done);
        if (langMenu.classList.contains("closing")) { langMenu.hidden = true; langMenu.classList.remove("closing"); }
      });
    }
  }
  $("langBtn").addEventListener("click", (e) => { e.stopPropagation(); toggleLangMenu(!langOpen()); });
  langMenu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]");
    if (!b) return;
    e.stopPropagation();
    const sel = $("langSelect");
    if (sel.value !== b.dataset.lang) { sel.value = b.dataset.lang; sel.dispatchEvent(new Event("change")); }
    toggleLangMenu(false);
    $("langBtn").focus({ preventScroll: true });
  });
  langMenu.addEventListener("keydown", (e) => {
    const items = Array.from(langMenu.querySelectorAll("[data-lang]"));
    const i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
    } else if (e.key === "Escape") { e.stopPropagation(); toggleLangMenu(false); $("langBtn").focus(); }
  });
  document.addEventListener("click", (e) => { if (langOpen() && !e.target.closest(".lang-pick")) toggleLangMenu(false); });

  $("langSelect").addEventListener("change", (e) => {
    lang = e.target.value;
    try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
    applyLang();
    // Restart the mic so it listens in the new language
    if (voiceMode && listening) { const r = listening.rec; listening = null; try { r.abort(); } catch (_) {} }
  });

  // ----- Composer -----
  const input = $("input");
  // Home suggestions show only while the bar is empty and the + menu is closed; otherwise they fade out (styles.css)
  // Mobile typed placeholder state (see "Mobile home" below); declared here because syncComposer reads it
  const typer = { on: false, timer: 0, minH: 0, w: 0, i: 0, pos: 0, phase: "hold" };
  function syncChips() {
    $("main").classList.toggle("chips-off", input.value.length > 0 || $("composer").classList.contains("ext-open"));
  }
  function syncComposer() {
    syncChips();
    const has = input.value.trim().length > 0 || photos.some((p) => p.state === "done");
    $("sendBtn").hidden = !has || voiceMode;
    $("voiceBtn").hidden = has && !voiceMode;
    // Measure the natural height. scrollHeight rounds down, which at fractional zoom levels
    // made the box 1px too short, so a scrollbar appeared and pushed the placeholder out of view.
    // Hidden (another view is showing): nothing to measure. Measuring then gave 0, which squashed the box to its
    // padding and cut the placeholder in half. show("home") measures again once the bar is visible.
    if (!input.getClientRects().length) { input.style.height = ""; return; }
    input.style.height = "auto";
    let natural = Math.max(input.scrollHeight, Math.ceil(input.getBoundingClientRect().height));
    if (typer.on && !input.value) natural = Math.max(natural, typer.minH); // typed placeholder: the bar keeps one height
    input.style.height = Math.min(natural, 140) + "px";
    input.style.overflowY = natural > 140 ? "auto" : "hidden";
    input.scrollTop = 0;
  }
  // ----- Mobile home: no suggestion list (hidden in styles.css); the placeholder types the suggestions out instead -----
  // Cycle: the normal placeholder, then each suggestion; type, hold, erase. Paused while the bar has focus or text,
  // outside Home, in voice mode and on wider screens (the list shows there). Reduced motion: whole lines swap, no typing.
  const typerLines = () => [tr("placeholder"), ...SUGGESTIONS];
  const graphemes = (s) => (window.Intl && Intl.Segmenter
    ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s), (g) => g.segment)
    : Array.from(s)); // whole Tamil/Chinese clusters, so no broken half-glyphs while typing
  const typerWanted = () => window.matchMedia("(max-width: 800px)").matches && $("main").dataset.mode === "home"
    && !$("view-home").hidden && !input.value && document.activeElement !== input && !voiceMode;
  function typerMeasure() {
    // Tallest line, so the bar does not jump while text types and erases (at least two lines: Safari leaves
    // the placeholder out of scrollHeight)
    const keep = input.placeholder;
    let h = 0;
    for (const s of typerLines()) { input.placeholder = s; input.style.height = "auto"; h = Math.max(h, input.scrollHeight); }
    input.placeholder = keep;
    const cs = getComputedStyle(input);
    typer.minH = Math.min(140, Math.max(h, Math.ceil(parseFloat(cs.lineHeight) * 2 + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom))));
    typer.w = window.innerWidth;
  }
  function typerStop() {
    if (!typer.on) return;
    typer.on = false;
    input.placeholder = tr("placeholder");
    syncComposer();
  }
  function typerTick() {
    clearTimeout(typer.timer);
    if (!typerWanted()) { typerStop(); typer.timer = setTimeout(typerTick, 700); return; }
    if (!typer.on || typer.w !== window.innerWidth) {
      if (!typer.on) { typer.i = 0; typer.pos = 0; typer.phase = "hold"; }
      typer.on = true; typerMeasure(); syncComposer();
    }
    const lines = typerLines();
    const g = graphemes(lines[typer.i % lines.length]);
    let wait;
    if (reduceMotion()) { // swap whole lines
      typer.i = (typer.i + 1) % lines.length;
      input.placeholder = lines[typer.i];
      wait = 3500;
    } else if (typer.phase === "type") {
      typer.pos++;
      input.placeholder = g.slice(0, typer.pos).join("");
      if (typer.pos >= g.length) { typer.phase = "hold"; wait = 0; } else wait = 28 + Math.random() * 32;
    } else if (typer.phase === "hold") { // the full line stays up for a while, then erases
      input.placeholder = g.join("");
      typer.pos = g.length; typer.phase = "erase"; wait = typer.i === 0 ? 3000 : 2400;
    } else { // erase
      typer.pos = Math.min(typer.pos, g.length) - 1;
      input.placeholder = g.slice(0, Math.max(typer.pos, 0)).join("");
      if (typer.pos <= 0) { typer.i = (typer.i + 1) % lines.length; typer.pos = 0; typer.phase = "type"; wait = 400; } else wait = 16;
    }
    typer.timer = setTimeout(typerTick, wait);
  }
  input.addEventListener("focus", () => { clearTimeout(typer.timer); typerStop(); typer.timer = setTimeout(typerTick, 700); });
  input.addEventListener("blur", () => { clearTimeout(typer.timer); typer.timer = setTimeout(typerTick, 1200); });
  typer.timer = setTimeout(typerTick, 1500);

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
  // The + menu opens DOWNWARD out of the prompt bar (Figma riff "ai-dock"): bar and panel are one shape. drawPocket()
  // sets --ext, which stretches the bar's glass and rim down (styles.css) and lifts the bar so the shape stays in place,
  // and clips the panel so the growing shape uncovers it like a wipe. animatePocket() runs it with the Figma springs.
  $("composer").appendChild($("plusMenu")); // the panel hangs off the whole bar, not the + button
  let pocketH = 0, menuH = 0;
  function drawPocket(h) {
    pocketH = h;
    $("composer").style.setProperty("--ext", h.toFixed(2) + "px");
    $("plusMenu").style.clipPath = `inset(0 0 ${Math.max(0, menuH - h).toFixed(2)}px 0)`;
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
  new ResizeObserver(() => {
    const c = $("composer");
    if (!c.classList.contains("ext-open")) return;
    menuH = $("plusMenu").offsetHeight;
    cancelAnimationFrame(pocketAnim); drawPocket(menuH);
  }).observe($("composer"));

  function toggleMenu(open) {
    const m = $("plusMenu"), c = $("composer");
    $("plusBtn").setAttribute("aria-expanded", String(open));
    if (open) {
      if (c.classList.contains("ext-open")) return;
      m.classList.remove("closing");
      m.hidden = false;
      menuH = m.offsetHeight;
      drawPocket(pocketH); // first frame drawn before the class goes on, so the panel never shows unclipped
      c.classList.add("pocket", "ext-open");
      syncChips();
      animatePocket(menuH, 450, EASE_OUT);
      return;
    }
    if (m.hidden || m.classList.contains("closing")) return;
    m.classList.add("closing");
    c.classList.remove("ext-open");
    syncChips();
    animatePocket(0, 360, EASE_IN, () => {
      m.hidden = true; m.classList.remove("closing"); m.style.clipPath = "";
      c.classList.remove("pocket");
      c.style.removeProperty("--ext");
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
    if (r.level) ["en", "ms", "zh", "ta"].forEach((l) => parts.push(cards.strings(l)[r.level] || ""));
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

  // ----- Mic level meter: the dictation waveform and the voice-mode orb both read it -----
  // A second mic stream next to SpeechRecognition (Chrome allows both, one permission prompt). null if refused.
  async function openMeter() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      return {
        // 0..1 (room noise ~0, normal speech ~0.3..0.8)
        level() {
          an.getFloatTimeDomainData(buf);
          let s = 0;
          for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
          return Math.max(0, Math.min(1, Math.sqrt(Math.sqrt(s / buf.length)) * 2.2 - 0.14));
        },
        close() { stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); },
      };
    } catch (_) { return null; }
  }

  // ----- Dictation: speech becomes editable text, nothing is sent. A live waveform runs along the bar,
  // with a stop button at the right end; the text appears in the box when you stop. -----
  let dict = null; // { rec, meter, raf, levels, last }
  function stopDictation() {
    if (!dict) return;
    const d = dict;
    dict = null;
    try { d.rec.stop(); } catch (_) {}
    if (listening && listening.rec === d.rec) listening = null;
    cancelAnimationFrame(d.raf);
    if (d.meter) d.meter.close();
    d.closed = true;
    $("dictateBtn").classList.remove("on");
    $("composer").classList.remove("dict-on");
    $("dictBar").hidden = true;
    syncComposer();
    input.focus();
  }
  // Bars scroll in from the right edge, one every 45 ms; before any sound there is a faint dotted line
  function drawWave(d) {
    const cv = $("dictWave"), g = cv.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const now = performance.now(), STEP = 5, BW = 2.5, EVERY = 45;
    if (now - d.last >= EVERY) {
      d.last = now;
      d.levels.push(d.meter ? d.meter.level() : 0);
      if (d.levels.length > 600) d.levels.shift();
    }
    const shift = reduceMotion() ? 0 : Math.min(1, (now - d.last) / EVERY) * STEP;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = d.color;
    const n = Math.ceil(w / STEP) + 1;
    for (let i = 0; i < n; i++) {
      const lv = d.levels[d.levels.length - 1 - i];
      const x = w - BW - i * STEP - shift;
      if (x < -BW) break;
      const bh = lv === undefined ? 2.5 : Math.max(2.5, lv * h * 0.92);
      g.globalAlpha = lv === undefined ? 0.28 : 0.55 + Math.min(0.45, lv);
      // fade the oldest bars out at the left end
      g.globalAlpha *= Math.min(1, x / 40);
      g.beginPath();
      g.roundRect ? g.roundRect(x, (h - bh) / 2, BW, bh, BW / 2) : g.rect(x, (h - bh) / 2, BW, bh);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  function startDictation() {
    if (voiceMode || dict) return;
    const rec = makeRecognizer(true);
    if (!rec) return;
    const base = input.value ? input.value.trim() + " " : "";
    let finalText = "";
    const d = { rec, meter: null, raf: 0, levels: [], last: 0, closed: false, color: "" };
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t; else interim += t;
      }
      input.value = base + finalText + interim;
      if (!d.closed) syncChips(); else syncComposer();
    };
    rec.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") toast(tr("dictErr") + e.error); };
    rec.onend = () => { if (dict === d) stopDictation(); }; // Chrome ends by itself after a long silence
    dict = d;
    listening = { kind: "dictate", rec };
    $("dictateBtn").classList.add("on");
    $("composer").classList.add("dict-on");
    $("dictBar").hidden = false;
    d.color = getComputedStyle($("dictWave")).color;
    const loop = () => { if (d.closed) return; drawWave(d); d.raf = requestAnimationFrame(loop); };
    d.raf = requestAnimationFrame(loop);
    openMeter().then((m) => { if (d.closed) { if (m) m.close(); } else d.meter = m; });
    try { rec.start(); } catch (_) { stopDictation(); }
    $("dictStop").focus({ preventScroll: true });
  }
  $("dictateBtn").addEventListener("click", () => (dict ? stopDictation() : startDictation()));
  $("dictStop").addEventListener("click", stopDictation);

  // ----- Voice conversation: you talk, TownHallGPT talks back, then it listens again -----
  // The prompt bar shrinks into a tap-to-speak mic, an X to its right ends the session, and the orb grows
  // into a big avatar above it that reacts to your voice (mic level) and pulses while it speaks.
  let voiceState = "listening", voicePaused = false, voiceMeter = null, voiceLoop = 0, stopSpeaking = null, stageTimer = 0;
  const avatar = () => $("voiceAvatarBox").querySelector("ai-orb");
  function setVoiceState(state, caption) {
    voiceState = state;
    $("voiceOrb").dataset.state = state;
    $("voiceStage").dataset.state = state;
    $("voiceState").textContent = tr(state);
    if (caption !== undefined) $("voiceCaption").textContent = caption;
    const a = avatar();
    if (a) a.speaking = state === "speaking";
  }

  // The big orb springs out of wherever the orb was (the home hero orb or the chat's mini orb)
  function growAvatar(src) {
    if (reduceMotion()) return;
    const box = $("voiceAvatarBox"), end = box.getBoundingClientRect();
    if (!end.width) return;
    const from = src && src.width
      ? `translate(${src.left + src.width / 2 - (end.left + end.width / 2)}px, ${src.top + src.height / 2 - (end.top + end.height / 2)}px) scale(${src.width / end.width})`
      : "translateY(60px) scale(.35)";
    box.animate([{ transform: from, opacity: src ? 1 : 0 }, { transform: "none", opacity: 1 }],
      { duration: 760, easing: "cubic-bezier(.2, .9, .25, 1.12)" });
  }

  function syncVoiceUI(src, bar) {
    const on = voiceMode;
    $("composer").classList.toggle("voice-on", on);
    $("main").classList.toggle("voice-live", on);
    $("voiceCenter").hidden = !on;
    $("voiceEnd").hidden = !on;
    const stage = $("voiceStage"), box = $("voiceAvatarBox");
    clearTimeout(stageTimer);
    if (on) {
      stage.hidden = false;
      stage.classList.remove("leaving");
      if (!avatar()) {
        const bg = document.documentElement.dataset.theme === "light" ? "#ffffff" : "#000000";
        // drawn with no background (like the chat's mini orbs), so the stage can fade and scale without a square showing
        box.innerHTML = `<ai-orb class="mini-orb voice-avatar" label="TownHallGPT" settings='{"clear":true,"cbg":"${bg}"}'></ai-orb>`;
        growAvatar(src);
      }
      $("voiceState").textContent = tr(voiceState);
    } else {
      stage.classList.add("leaving");
      // removing the orb frees its WebGL context
      stageTimer = setTimeout(() => { stage.hidden = true; stage.classList.remove("leaving"); box.innerHTML = ""; $("voiceCaption").textContent = ""; }, reduceMotion() ? 0 : 340);
      // the textarea was measured while the bar was still a circle: measure again once it has grown back
      setTimeout(() => { if (!voiceMode) syncComposer(); }, 700);
    }
    syncComposer();
    morphBar(bar);
  }

  // ----- The bar morph (pill ⇄ mic circle). The real composer switches shape at once and stays invisible
  // (.morphing) while a contentless copy of its glass flies from the old shape to the new one. Only that one fixed,
  // empty element changes size each frame, so nothing else reflows and no blur is re-rendered. -----
  let morphAnim = null;
  function snapBar(withContent) {
    const comp = $("composer");
    const rect = comp.getBoundingClientRect();
    let clone = null;
    if (withContent) {
      clone = comp.querySelector(".composer-row").cloneNode(true);
      clone.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
      const ta = clone.querySelector("textarea");
      if (ta) { ta.value = input.value; ta.style.height = input.style.height; }
    }
    return { rect, clone, radius: comp.classList.contains("voice-on") ? rect.height / 2 : 22 };
  }
  function morphBar(from) {
    if (morphAnim) morphAnim.finish();
    const comp = $("composer");
    if (reduceMotion() || !from || !from.rect.width) return;
    const to = comp.getBoundingClientRect();
    if (!to.width) return;
    const toRadius = comp.classList.contains("voice-on") ? to.height / 2 : 22;
    const g = document.createElement("div");
    g.className = "composer-ghost";
    g.setAttribute("aria-hidden", "true");
    if (from.clone) {
      const w = document.createElement("div");
      w.className = "ghost-content";
      w.style.width = from.rect.width + "px";
      w.appendChild(from.clone);
      g.appendChild(w);
      w.animate([{ opacity: 1, filter: "blur(0)" }, { opacity: 0, filter: "blur(4px)" }], { duration: 200, easing: "ease-out", fill: "forwards" });
    }
    document.body.appendChild(g);
    comp.classList.add("morphing");
    const box = (r, rad) => ({ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderRadius: rad + "px" });
    const anim = g.animate([box(from.rect, from.radius), box(to, toRadius)], { duration: 580, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "forwards" });
    morphAnim = anim;
    const done = () => {
      g.remove();
      comp.classList.remove("morphing");
      if (morphAnim === anim) morphAnim = null;
      // back to the full bar: its contents fade in
      if (!comp.classList.contains("voice-on")) comp.querySelector(".composer-row").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
    };
    anim.onfinish = done;
    anim.oncancel = done;
  }

  // ~11 times a second: listening → the orb (and the mic button's ring) follow your voice; speaking → it pulses
  function runVoiceLoop() {
    let last = 0;
    const tick = (now) => {
      if (!voiceMode) return;
      voiceLoop = requestAnimationFrame(tick);
      if (now - last < 90) return;
      last = now;
      const a = avatar();
      let lv = 0;
      if (voiceState === "listening" && voiceMeter) {
        lv = voiceMeter.level();
        if (lv > 0.06 && a && a.poke) a.poke(lv * 0.8);
      } else if (voiceState === "speaking" && a && a.poke) a.poke(0.2 + Math.random() * 0.4);
      $("voiceCenter").style.setProperty("--lv", lv.toFixed(3));
    };
    voiceLoop = requestAnimationFrame(tick);
  }

  // Best voice for the language: exact locale over same language, and the browser's natural-sounding cloud voices
  // (Edge "… Online (Natural)", Chrome "Google …") over the robotic local ones
  function pickVoice(code) {
    const voices = canSpeak ? speechSynthesis.getVoices() : [];
    const base = code.split("-")[0];
    const score = (v) => {
      const l = v.lang.replace("_", "-");
      const langScore = l === code ? 2 : l.toLowerCase().startsWith(base) ? 1 : 0;
      if (!langScore) return 0;
      return langScore * 10 + (/natural|neural/i.test(v.name) ? 4 : /online|google/i.test(v.name) ? 3 : 0);
    };
    let best = null, top = 0;
    voices.forEach((v) => { const sc = score(v); if (sc > top) { top = sc; best = v; } });
    return best;
  }

  // Speak text and resolve when finished (or cut off by tapping the mic). Long text is split into sentences
  // because Chrome stops long utterances after about 15 seconds without firing "end".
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
      const finish = () => { if (!done) { done = true; clearTimeout(guard); if (stopSpeaking === cut) stopSpeaking = null; resolve(); } };
      const cut = () => { speechSynthesis.cancel(); finish(); };
      stopSpeaking = cut;
      // Safety net in case the browser never fires "end"
      const guard = setTimeout(finish, 4000 + text.length * 120);
      if (voiceMode) setVoiceState("speaking", chunks[0] ? chunks[0].trim() : "");
      chunks.forEach((c) => {
        const u = new SpeechSynthesisUtterance(c.trim());
        u.lang = code;
        if (voice) u.voice = voice;
        u.onstart = () => { if (!done && voiceMode && run === voiceRun) setVoiceState("speaking", c.trim()); };
        u.onend = u.onerror = () => { if (--left <= 0 || run !== voiceRun) finish(); };
        speechSynthesis.speak(u);
      });
    });
  }

  function listen(run) {
    if (!voiceMode || run !== voiceRun || busy) return;
    if (voicePaused) return setVoiceState("paused", "");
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
      if (fatal || !voiceMode || run !== voiceRun || voicePaused) return;
      if (heard.trim()) handleText(heard.trim());
      else setTimeout(() => listen(run), 150); // nothing heard (or language changed): keep listening
    };
    listening = { kind: "voice", rec };
    setVoiceState("listening", "");
    try { rec.start(); } catch (_) { setTimeout(() => listen(run), 300); }
  }

  // Tap the mic: while it speaks → cut it off and listen; while listening → pause; while paused → listen again
  $("voiceCenter").addEventListener("click", () => {
    if (!voiceMode) return;
    if (voiceState === "speaking") { if (stopSpeaking) stopSpeaking(); return; }
    if (voiceState === "listening") {
      voicePaused = true;
      if (listening && listening.kind === "voice") { const r = listening.rec; listening = null; try { r.abort(); } catch (_) {} }
      return setVoiceState("paused", "");
    }
    if (voiceState === "paused") { voicePaused = false; listen(voiceRun); }
  });

  async function startVoice() {
    if (!SR) return toast(tr("noVoice"));
    stopDictation();
    hidePromptSearch();
    // where the orb is now, so the big one can grow out of it
    const srcEl = $("main").dataset.mode === "home" ? document.querySelector("#heroLogo .hero-orb") : document.querySelector("#thread .tail-orb ai-orb");
    const src = srcEl && srcEl.getClientRects().length ? srcEl.getBoundingClientRect() : null;
    const bar = snapBar(true);
    // Some browsers (e.g. Chromium on Linux without speech-dispatcher) have no voices: speaking then does nothing, so say so
    if (!canSpeak || !speechSynthesis.getVoices().length) toast(tr("noTts"));
    voiceMode = true;
    voicePaused = false;
    const run = ++voiceRun;
    if (!currentConv) $("main").dataset.mode = "chat";
    setVoiceState(busy ? "thinking" : "listening", "");
    syncVoiceUI(src, bar);
    runVoiceLoop();
    openMeter().then((m) => { if (voiceMode && run === voiceRun) voiceMeter = m; else if (m) m.close(); });
    $("voiceCenter").focus({ preventScroll: true });
    if (!currentConv) {
      addMsg("bot", esc(tr("listenOpen")));
      await speak(tr("listenOpen"));
    }
    if (!busy) listen(run);
  }

  function stopVoice() {
    const bar = voiceMode ? snapBar(false) : null;
    voiceRun++;
    voiceMode = false;
    voicePaused = false;
    stopSpeaking = null;
    if (canSpeak) speechSynthesis.cancel();
    if (listening && listening.kind === "voice") { try { listening.rec.abort(); } catch (_) {} listening = null; }
    cancelAnimationFrame(voiceLoop);
    if (voiceMeter) { voiceMeter.close(); voiceMeter = null; }
    setVoiceState("listening");
    syncVoiceUI(null, bar);
    if (document.activeElement === $("voiceCenter") || document.activeElement === $("voiceEnd")) input.focus({ preventScroll: true });
  }
  if (canSpeak) speechSynthesis.getVoices(); // warm up the voice list (loads async in Chrome)

  $("voiceBtn").addEventListener("click", () => (voiceMode ? stopVoice() : startVoice()));
  $("voiceEnd").addEventListener("click", stopVoice);
  // Esc stops dictation or ends voice mode (overlays such as search handle their own Esc first)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || sOpen) return;
    if (dict) stopDictation();
    else if (voiceMode && !document.querySelector(".confirm-overlay:not([hidden])")) stopVoice();
  });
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

  // ----- Sidebar sections: Recent Reports (open on load) / Previous Chats (closed), each in its own glass container -----
  // Opening works like the + menu (Figma riff "ai-dock"), downward: the container's body grows from 0 with the same
  // spring (450ms open, 360ms close), uncovering the list like a wipe, a divider fades in and the rows settle in.
  const SECTIONS = { reports: "sideReports", chats: "recentList" };
  const secAnim = {};
  const isSectionOpen = (name) => !!document.querySelector('[data-section="' + name + '"][aria-expanded="true"]');
  function setSection(name, open) {
    const list = $(SECTIONS[name]), head = document.querySelector('[data-section="' + name + '"]');
    if (!list || !head || isSectionOpen(name) === open) return;
    const wrap = list.parentElement, dock = head.closest(".side-dock");
    head.setAttribute("aria-expanded", String(open));
    head.classList.toggle("closed", !open);
    dock.classList.toggle("open", open);
    cancelAnimationFrame(secAnim[name]);
    const from = wrap.hidden ? 0 : wrap.getBoundingClientRect().height;
    wrap.hidden = false;
    const to = open ? list.offsetHeight : 0;
    if (open) { dock.classList.add("rows-in"); setTimeout(() => dock.classList.remove("rows-in"), 800); }
    const ms = reduceMotion() ? 0 : open ? 450 : 360, ease = open ? EASE_OUT : EASE_IN, t0 = performance.now();
    const step = (now) => {
      const k = ms ? Math.min(1, (now - t0) / ms) : 1;
      wrap.style.height = Math.max(0, from + (to - from) * ease(k)).toFixed(2) + "px";
      if (k < 1) { secAnim[name] = requestAnimationFrame(step); return; }
      if (open) wrap.style.height = ""; // natural height again, so list updates resize it
      else wrap.hidden = true;
    };
    secAnim[name] = requestAnimationFrame(step);
  }
  // Nothing inside: refuse to open with a short side-to-side shake, like a declined Apple Pay
  function refuse(el) {
    if (!el) return;
    el.classList.remove("refuse");
    void el.offsetWidth; // restart the animation on repeated taps
    el.classList.add("refuse");
    el.addEventListener("animationend", () => el.classList.remove("refuse"), { once: true });
    try { if (navigator.vibrate) navigator.vibrate([20, 40, 20]); } catch (_) {}
  }
  const toggleSection = (name) => {
    const list = $(SECTIONS[name]);
    if (!isSectionOpen(name) && list && !list.children.length) {
      refuse(document.querySelector('[data-section="' + name + '"]').closest(".side-dock"));
      return;
    }
    setSection(name, !isSectionOpen(name));
  };
  // A search that lights up something inside a minimized section opens it (without changing the saved choice)
  function openSectionsFor(els) {
    els.forEach((el) => {
      if (!el) return;
      if (el.closest("#sideReports")) setSection("reports", true);
      if (el.closest("#recentList")) setSection("chats", true);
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
  // Mobile drawer: tap the scrim or press Esc to close it
  $("sideScrim").addEventListener("click", () => sidebar.classList.remove("open"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isMobile() && sidebar.classList.contains("open")) sidebar.classList.remove("open");
  });
  // Hooks for the onboarding tour (web/src/tour.ts): open the sidebar for a step, then put it back as it was
  window.THApp = {
    revealSidebar,
    sidebarState: () => ({ collapsed: sidebar.classList.contains("collapsed"), open: sidebar.classList.contains("open") }),
    restoreSidebar: (st) => {
      if (isMobile()) sidebar.classList.toggle("open", st.open);
      else if (sidebar.classList.contains("collapsed") !== st.collapsed) setCollapsed(st.collapsed);
    },
    showHome: () => { if ($("view-home").hidden) show("home"); },
  };
  $("tourBtn").addEventListener("click", () => { if (window.THTour) window.THTour.start(); });
  $("sideToggle").addEventListener("click", () => {
    if (isMobile()) sidebar.classList.remove("open");
    else setCollapsed(!sidebar.classList.contains("collapsed"));
  });
  try {
    // Closed by default (the home orb and the voice avatar then sit dead centre); stays open once the user opens it
    if (localStorage.getItem("sidebarCollapsed") !== "0" && !isMobile()) {
      sidebar.classList.add("instant"); // restore without playing the close animation
      setCollapsed(true);
      requestAnimationFrame(() => requestAnimationFrame(() => sidebar.classList.remove("instant")));
    }
  } catch (_) {}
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
    else if (t.dataset.rfilter) setReportsFilter(t.dataset.rfilter);
    else if (t.dataset.rview) setReportsView(t.dataset.rview);
    else if (t.dataset.rremove) askRemoveReport(t);
    else if (t.dataset.copy) {
      const done = () => toast(t.dataset.copied || "Copied");
      if (navigator.clipboard) navigator.clipboard.writeText(t.dataset.copy).then(done, () => toast(t.dataset.copy));
      else toast(t.dataset.copy);
    }
    else if (t.dataset.edit) { input.focus(); toast(cards.strings(cardLang()).editHint); }
    else if (t.dataset.say) { input.value = t.dataset.say; $("composer").requestSubmit(); }
    else if (t.dataset.conv) openConv(t.dataset.conv);
    else if (t.dataset.del) askDeleteConv(t);
    else if (t.dataset.rm) { photos.splice(+t.dataset.rm, 1); renderAttached(); }
    else if (t.dataset.sug) { input.value = suggestions()[t.dataset.sug]; $("composer").requestSubmit(); }
    else if (t.dataset.view === "home") resetHome();
    else if (t.dataset.view === "reports") openReports();
    else if (t.dataset.view === "agency") { renderAgency(); show("agency"); }
  });

  document.addEventListener("submit", (e) => {
    if (e.target.id !== "trackForm") return;
    e.preventDefault();
    const q = $("trackInput").value;
    if (REF_RE.test(q.trim().toUpperCase())) openTrack(q);
    else applyReportFilters();
  });
  document.addEventListener("input", (e) => { if (e.target.id === "trackInput") applyReportFilters(); });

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
      const el = e.target.closest && e.target.closest(".composer, .rr-card, .rp-card");
      if (lit && lit !== el) clearLight();
      if (!el) return;
      lit = el; px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(paintLight);
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", clearLight);
  }

  restore();
  $("langSelect").value = lang;
  applyLang();
  // Deep link: /track/TH-YYYYMMDD-XXXX (read before show() resets the path)
  const deep = location.pathname.match(/^\/track\/([^/]+)/);
  if (currentConv) openConv(currentConv.id); else show("home");
  if (deep) openTrack(decodeURIComponent(deep[1]));
  refreshRecent();
})();

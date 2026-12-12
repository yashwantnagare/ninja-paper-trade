// App shell: header, router, home screen
(function () {
  const { $, $$, h } = N;
  const App = (window.App = { screens: {}, cur: null });
  const TABS = [["home", "Home", "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"], ["backtest", "Backtest", "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 14h9"],
    ["practice", "Practice", "M12 8v4l3 2M21 12a9 9 0 1 1-3-6.7M21 4v5h-5"], ["live", "Live", "M5 12a7 7 0 0 1 14 0M8.5 12a3.5 3.5 0 0 1 7 0M12 12v8M2 12a10 10 0 0 1 20 0"],
    ["crypto", "Crypto", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 7.5h3.2a2 2 0 0 1 0 4H10zm0 4h3.8a2 2 0 0 1 0 4H10zM10 6.5v11M12 6v1.5M12 16.5V18"],
    ["journal", "P&L", "M4 4v16h16M8 14l3-3 3 2 5-6"], ["learn", "Learn", "M2 7l10-4 10 4-10 4zM6 9v6c3 2 9 2 12 0V9"]];
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

  App.register = (id, s) => (App.screens[id] = s);
  // Free plan shows one small ad slot per screen (Plus and Pro: no ads). Until an ad network is added it shows our own offer.
  App.adSlot = () => ""; // no ads (for now)
  // ---------------- back button ----------------
  // Every screen change and every open box / sub-view gets its own browser history entry, so the phone's Back
  // button (or the browser's) goes to the previous thing instead of closing the app. state = {scr, d}: the screen,
  // and how many sub-views (boxes, a running replay, full-screen chart) were open at that point.
  const Nav = (App.nav = { stack: [], trail: [], n: Date.now(), pend: 0, skip: 0, q: [] });
  const top = () => Nav.trail[Nav.trail.length - 1] || null;
  const push = (st) => { st.id = ++Nav.n; Nav.trail.push(st); if (Nav.skip || Nav.pend) Nav.q.push(st); else history.pushState(st, "", "#" + st.scr); return st; };
  // several sub-views closing at once (a box, then the replay under it) become one history.go(-n)
  const flush = () => { const n = Nav.pend; Nav.pend = 0; if (n) { Nav.skip++; history.go(-n); } };
  // open a sub-view on the current screen. close() is called when Back closes it; call h.done() when it closes itself.
  App.sub = (close) => {
    const h = { close, closed: false, done() { if (h.closed) return; h.closed = true; const i = Nav.stack.indexOf(h); if (i >= 0) Nav.stack.splice(i, 1);
      // only step back if this sub-view's history entry is the one we are on (not if you already moved to another screen)
      const t = top(); if (t && t.id === h.st.id) { Nav.trail.pop(); if (!Nav.pend++) queueMicrotask(flush); } } };
    Nav.stack.push(h); h.st = push({ scr: App.cur || (location.hash || "#home").slice(1), d: Nav.stack.length }); return h;
  };
  window.addEventListener("popstate", (e) => {
    if (Nav.skip) { Nav.skip--; const q = Nav.q.splice(0); q.forEach((st) => history.pushState(st, "", "#" + st.scr)); return; }
    const st = e.state && e.state.scr ? e.state : { scr: (location.hash || "#home").slice(1), d: 0, id: -1 };
    const k = Nav.trail.findIndex((x) => x.id === st.id); if (k >= 0) Nav.trail.length = k + 1; else Nav.trail.push(st);
    // close what was opened after this point, newest first
    while (Nav.stack.length > (st.d || 0)) { const h = Nav.stack.pop(); h.closed = true; try { h.close(); } catch (err) { console.error(err); } }
    if (App.screens[st.scr] && st.scr !== App.cur) App.go(st.scr, undefined, true);
  });
  // an on-screen Back button: phones in app mode and iPhones have no Back key, so every screen you opened from another
  // screen (a Live card, a chart, a screener result) shows "Back" in the header. Screens opened from the tab bar don't.
  const TABIDS = TABS.map((x) => x[0]), via = {}; let viaTab = false;
  const backUpd = () => { const b = $("#hback"); if (!b) return; const id = App.cur, show = !!id && Nav.trail.length > 1 && (!TABIDS.includes(id) || via[id] === "link"); b.hidden = !show; document.body.classList.toggle("has-back", show); };
  App.backUpd = backUpd;
  App.go = (id, arg, fromBack) => {
    if (!App.screens[id]) id = "home";
    if (!fromBack) via[id] = viaTab ? "tab" : "link"; viaTab = false;
    // live NSE screens need the user's own broker (bundled NSE data is 30+ days old by SEBI's rule)
    if (["options", "stocks", "trade"].includes(id) && !Feed.dhan) id = "livegate";
    if (App.cur && App.cur !== id) { const prev = App.screens[App.cur]; prev.el && prev.el.classList.remove("on"); prev.hide && prev.hide(); }
    const s = App.screens[id];
    if (!s.el) { s.el = h(`<section class="screen" id="s-${id}"></section>`); $("#view").appendChild(s.el); s.mount(s.el); }
    s.el.classList.add("on"); App.cur = id; s.show && s.show(arg);
    // the chart screen ("trade") has no tab of its own: it lights Trade for indices and index options, Stocks for stocks
    const sym = id === "trade" ? (arg && arg.sym) || N.load("sym", "NIFTY") : null, und = sym && window.Opt && Opt.is(sym) ? Opt.meta[sym].und : sym;
    const tab = ["options", "stocks", "trade", "livegate"].includes(id) ? "live" : id === "chain" || id === "basket" ? "practice" : id;
    $$(".tabbtn").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
    if (!fromBack) { const t = top(); if (!t || t.scr !== id) push({ scr: id, d: Nav.stack.length }); }
    window.scrollTo(0, 0); backUpd();
  };

  function shell() {
    document.body.insertAdjacentHTML("beforeend", `
      <div class="liquid" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <header class="top">
        <button class="hback" id="hback" hidden aria-label="Back to the previous screen"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Back</span></button>
        <div class="logo" title="NINJA PAPER TRADE"><b>NINJA</b><i>PAPER TRADE</i></div>
        <nav class="tabs">${TABS.map(([id, t, d]) => `<button class="tabbtn" data-t="${id}">${icon(d)}<span>${t}</span></button>`).join("")}</nav>
        <div class="grow"></div>
        <div class="mkt" id="mkt"><i></i><span></span></div>
        <div class="funds" id="funds"><small>Paper money</small><b>₹10,00,000</b></div>
      </header>
      <main id="view"></main>
      <footer class="lfoot"><span>Education only · Paper money, never real orders · Not SEBI-registered, no tips or advice · NSE data is at least ${N.LAG_DAYS} days old unless you connect your own broker <a data-why="lag">why?</a></span>
        <nav>${Object.entries(Legal.PAGES).map(([k, [t]]) => `<a data-lg="${k}">${t}</a>`).join("")}</nav></footer>
      <nav class="bottom">${TABS.map(([id, t, d]) => `<button class="tabbtn" data-t="${id}">${icon(d)}<span>${t}</span></button>`).join("")}</nav>`);
    $(".logo").onclick = () => { viaTab = true; App.go("home"); };
    $$(".tabbtn").forEach((b) => (b.onclick = () => { viaTab = true; App.go(b.dataset.t); }));
    // Back: close the newest box or sub-view first, else the previous screen (history keeps the phone's Back key in step)
    $("#hback").onclick = () => { if (Nav.trail.length > 1) history.back(); else App.go("home"); };
    $("#funds").onclick = () => Topup.open();
    $$("[data-lg]").forEach((a) => (a.onclick = () => Legal.open(a.dataset.lg)));
    const upd = () => {
      const st = Feed.status(), el = $("#mkt"), cls = "mkt " + st.cls; if (el.className !== cls) el.className = cls;
      const html = st.open || st.edu ? st.text : `${st.text} <em>· opens ${N.fmtNext(st.m.next)}</em>`, sp = el.querySelector("span"); if (sp._h !== html) { sp._h = html; sp.innerHTML = html; }
      const v = Acct.value(), f = $("#funds b"), txt = N.rs(v); if (f.textContent !== txt) { f.textContent = txt; f.className = N.cls(v - N.CAPITAL); }
    };
    Feed.on(upd); Acct.on(upd); upd();
  }

  // ---------------- Home ----------------
  App.register("home", {
    mount(el) {
      const st = Feed.status();
      const hr = new Date(N.nowIST()).getUTCHours(), greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
      el.innerHTML = `
        <div class="hero"><canvas class="hero-bg"></canvas>
          <div class="hero-in">
            <div class="hello">${greet}, ${N.esc(N.load("name", "") || "Ninja")} 👋</div>
            <h1>Learn trading by <span class="grad">testing it</span>, not by losing money.</h1>
            <p class="lead">Backtest any idea on years of real Indian market data. Practise options on any past day as if it were live. Practise with ₹10,00,000 of paper money. All free.</p>
            <div class="hero-cta"><button class="btn primary big" data-go="backtest">🧪 Open the Backtest Lab</button><button class="btn big ghost" data-go="practice">⚡ Practice like it's live</button></div>
            <div class="hero-mkt ${st.cls}" id="homeMkt"></div>
          </div>
          <div class="hero-card tilt"><div class="k">Your paper account</div><div class="big-v" id="hv">₹0</div>
            <div class="hc-row"><div><small>Today's P&L</small><b id="hp">₹0</b></div><div><small>Trades</small><b id="ht">0</b></div><div><small>Win rate</small><b id="hw">-</b></div></div>
            <div class="hc-xp"><small>Learning progress</small><div class="bar"><i id="hxp"></i></div><span id="hxpt"></span></div></div>
        </div>
        <div class="strip" id="idxStrip"></div>
        <h2 class="sec">What do you want to do?</h2>
        <div class="feat">
          ${card("backtest", "🧪", "Backtest Lab", "Pick a market and a rule, or build your own. See every trade, the equity curve vs buy & hold, a luck test and an optimiser. Earn badges.", "Main feature")}
          ${card("practice", "⚡", "Practice like it's live", "Pick Nifty, Bank Nifty, Sensex or any F&O stock and a day in the last 5 years. Tap an option in that morning's chain and trade it as the day plays out.", "Options · any day")}
          ${card("live", "🔌", "Live with your broker", "Connect your own Upstox, Fyers or Dhan API for free live NSE prices on your device, then paper-trade the live market.", "Bring your own API")}
          ${card("crypto", "₿", "Live crypto, gold & forex", "Bitcoin, Ethereum and Gold live 24×7, plus EUR/USD, GBP/USD, USD/JPY and USD/CHF. Paper trades with leverage, stop loss and target.", "Always live")}
          ${card("live", "🔍", "Live screener", "Connect your own broker in Live, then scan 285 stocks with EMA, VWAP, Supertrend and RSI on today's prices.", "Inside Live")}
          ${card("journal", "📒", "P&L journal", "Every trade you close is logged. Win rate, risk : reward, expectancy and where you lose money.", "Auto journal")}
          ${card("learn", "🎓", "Lessons", "Short interactive lessons. Why most traders lose, stop losses, risk, and how each indicator really works.", '<span id="lessonsDone"></span>')}
        </div>
        <div class="grid2">
          <div class="card truth"><div class="ring" id="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="bg"/><circle cx="60" cy="60" r="52" class="fg" id="ringFg"/></svg><b id="ringV">0%</b></div>
            <div><div class="k">The hard truth</div><h3>About 9 out of 10 F&O traders lost money</h3><p class="note">SEBI's study found 91% of individual F&O traders lost money in FY25. That is why this app makes you test and practise first.</p><button class="btn sm" data-go="learn">Read the lesson</button></div></div>
          <div class="card why-card"><div class="k">Good to know</div><h3>Why is the market data ${N.LAG_DAYS} days old?</h3><p class="note">This is an education app, and SEBI requires price data used for education to be at least ${N.LAG_DAYS} days old. Live prices come only from your own broker. Everything here is free.</p>
            <div class="two"><button class="btn sm" data-why="lag">Why 30 days?</button><button class="btn sm" data-why="optdata">Why estimated options?</button><button class="btn sm" data-why="free">Why free?</button></div></div>
        </div>`;
      $$("[data-go]", el).forEach((b) => (b.onclick = () => App.go(b.dataset.go)));
      $$(".feat .fcard", el).forEach((c) => (c.onclick = () => App.go(c.dataset.go)));
      tilt(el);
      if (App.heroBg) App.heroBg.stop();
      App.heroBg = Intro.Scene($(".hero-bg", el), { rows: 4, cols: 30, nums: 18, seed: 11, paused: () => App.cur !== "home" || document.hidden, yaw: 0.2, settle: 3 });
      this.strip();
      Feed.on(() => App.cur === "home" && this.strip(true));
      Acct.on(() => App.cur === "home" && this.stats());
    },
    strip(live) {
      const el = this.el, syms = ["NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCAP100", "NIFTYIT", "INDIAVIX"];
      if (!$(".ix", el)) $("#idxStrip", el).innerHTML = syms.map((s) => `<div class="ix" data-s="${s}"><div class="ixn">${N.name(s)}</div><div class="ixp"></div><div class="ixc"></div>${N.spark(N.daily(s).slice(-30).map((b) => b.c), 110, 28)}</div>`).join("");
      for (const s of syms) { const b = $(`.ix[data-s="${s}"]`, el), p = Feed.P[s], c = Feed.chg(s), pe = $(".ixp", b), old = +pe.dataset.v;
        pe.textContent = N.px(p.ltp); pe.title = Feed.dhan ? "Live from your broker" : "Close of " + N.fmtDate(N.dayMs(N.LAST_DATE)); pe.dataset.v = p.ltp; if (live && old && old !== p.ltp) { pe.classList.remove("fu", "fd"); void pe.offsetWidth; pe.classList.add(p.ltp > old ? "fu" : "fd"); }
        const ce = $(".ixc", b); ce.textContent = `${c >= 0 ? "+" : ""}${N.px(c)} (${N.pct(Feed.chgPct(s))})${Feed.dhan ? "" : " · " + N.fmtDay(N.dayMs(N.LAST_DATE))}`; ce.className = "ixc " + N.cls(c);
        b.onclick = () => (Feed.dhan ? App.go("trade", { sym: s }) : N.isIndex(s) && s !== "INDIAVIX" ? Backtest.open({ group: "idx", mkt: s, tf: ["NIFTY", "BANKNIFTY", "SENSEX"].includes(s) ? 5 : "D" }) : null); }
      const st = Feed.status(), hm = $("#homeMkt", el);
      if (hm.className !== "hero-mkt " + st.cls) hm.className = "hero-mkt " + st.cls;
      const last = N.fmtDate(N.dayMs(N.LAST_DATE));
      const hh = Feed.dhan ? `<i></i> ${st.text}. Live prices come from your own account.` : `<i></i> Education data: real prices up to ${last} (at least ${N.LAG_DAYS} days old, SEBI rule). <a data-why="lag">Why?</a> For live NSE, <a data-g="live">connect your broker</a>.`;
      if (hm._h === hh) return; hm._h = hh; hm.innerHTML = hh;
      hm.querySelectorAll("[data-g]").forEach((a) => (a.onclick = () => App.go(a.dataset.g)));
    },
    stats() {
      const el = this.el, s = Acct.stats(), today = N.ymd(N.nowIST()), tp = Acct.trades.filter((t) => N.ymd(t.tOut) === today).reduce((m, t) => m + t.pnl, 0) + Acct.unreal();
      const hv = $("#hv", el), val = Acct.value(); if (hv._v !== val) { hv._v === undefined ? N.countTo(hv, val) : (hv.textContent = N.rs(val)); hv._v = val; } const hp = $("#hp", el); hp.textContent = N.srs(tp); hp.className = N.cls(tp);
      $("#ht", el).textContent = s.n; $("#hw", el).textContent = s.n ? s.win.toFixed(0) + "%" : "-";
      const L = window.Learn, done = L ? L.doneCount() : 0, tot = L ? L.total() : 1;
      $("#hxp", el).style.width = (done / tot) * 100 + "%"; $("#hxpt", el).textContent = `${done} of ${tot} lessons`; $("#lessonsDone", el).textContent = `${done}/${tot} done`;
    },
    show() {
      this.stats(); this.strip();
      if (this.shown) return; this.shown = true; // the ring counts up once; coming back to Home is instant
      const fg = $("#ringFg", this.el), v = $("#ringV", this.el), C = 2 * Math.PI * 52; fg.style.strokeDasharray = C; fg.style.strokeDashoffset = C;
      setTimeout(() => { fg.style.strokeDashoffset = C * (1 - 0.91); N.countTo(v, 91, (x) => Math.round(x) + "%", 1400); }, 200);
    },
  });
  function card(go, emo, t, d, tag) { return `<div class="fcard tilt" data-go="${go}"><div class="emo">${emo}</div><h3>${t}</h3><p>${d}</p><div class="ftag">${tag}</div><div class="shine"></div></div>`; }
  function tilt(root) {
    $$(".tilt", root).forEach((c) => {
      c.addEventListener("pointermove", (e) => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        c.style.transform = `perspective(800px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateZ(6px)`; c.style.setProperty("--mx", (x + 0.5) * 100 + "%"); c.style.setProperty("--my", (y + 0.5) * 100 + "%"); });
      c.addEventListener("pointerleave", () => (c.style.transform = ""));
    });
  }
  App.tilt = tilt;

  // premium lock (experiment: no payments yet)
  App.premium = (what) => Ent.showPlans(what);
  // shown instead of the live NSE screens until the user connects a broker
  App.register("livegate", { mount(el) { App.needLive(el); }, show() { if (this.el) App.needLive(this.el); } });

  // intro first, then login (website/app) or straight in (local), then the app
  // no intro video: the app opens at once and the 3D candle ring spins in behind it
  // the app loads underneath while the short intro plays (about 2.6 s, tap to skip); then we ask for a name once
  App.start = () => {
    Intro.play(() => setTimeout(() => Legal.gate(askName), 650));
    const recent = Promise.all([N.hist("INDIAVIX"), ...["NIFTY", "BANKNIFTY", "SENSEX"].map((s) => { const d = N.intraDays(s); return d.length ? N.loadIntra(s, d[Math.max(0, d.length - 12)], d[d.length - 1]) : 0; })]).catch(() => {});
    Ent.start(() => Promise.race([recent, new Promise((r) => setTimeout(r, 4000))]).then(boot));
  };
  function askName(force) {
    if (!force && N.load("name", "")) return;
    const guess = N.load("name", "") || (window.Ent && Ent.user && Ent.user.name) || "";
    const m = N.modal(`<h2>Welcome to NINJA PAPER TRADE</h2><p class="note">A free education app: backtest ideas, replay real past days, and practise with paper money.</p><p class="note">What should we call you?</p>
      <input id="nmIn" class="full" maxlength="24" placeholder="Your name" value="${N.esc(guess)}" autocomplete="given-name" style="width:100%;margin:6px 0 12px">
      <button class="btn primary full" id="nmGo" style="width:100%">Let's go</button>`, { cls: "narrow", noClose: !force });
    const inp = m.el.querySelector("#nmIn"); setTimeout(() => inp.focus(), 60);
    const go = () => { const v = inp.value.trim().replace(/\s+/g, " ").slice(0, 24); if (!v) { inp.focus(); return; } N.save("name", v); m.close();
      const g = document.querySelector(".hello"); if (g) g.textContent = g.textContent.replace(/, .*$/, ", " + v + " 👋"); document.dispatchEvent(new Event("name")); };
    m.el.querySelector("#nmGo").onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") go(); };
  }
  App.askName = askName;


  function boot() {
    shell(); Feed.start();
    // when the plan changes (after a payment), redraw the screens so locks update
    document.addEventListener("ent", () => { for (const k in App.screens) { const sc = App.screens[k]; if (sc.el && sc.mount && (k === "practice" || k === "scan")) { sc.el.innerHTML = ""; sc.mount(sc.el); } } });
    // the first history entry is always Home, so Back from any screen you opened the app on lands on Home, not outside the app
    const first = (location.hash || "#home").slice(1);
    const go = () => { const h0 = { scr: "home", d: 0, id: ++Nav.n }; Nav.trail = [h0]; history.replaceState(h0, "", "#home"); if (first !== "home" && App.screens[first]) App.go("home", undefined, true); App.go(first); };
    // a box that can be closed (✕ or tapping outside) also closes with Back
    const modal0 = N.modal;
    N.modal = (html, opts = {}) => { if (opts.noClose) return modal0(html, opts); let hh = null;
      const m = modal0(html, { ...opts, onClose: () => { hh && hh.done(); opts.onClose && opts.onClose(); } }); hh = App.sub(() => m.close()); return m; };
    // full-screen chart: Back leaves full screen first (real full screen, and the fallback that only uses a CSS class)
    let fsH = null; const fsSync = () => { const on = !!document.fullscreenElement || document.body.classList.contains("nofs-scroll");
      if (on && !fsH) fsH = App.sub(() => { fsH = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); $$(".cfs").forEach((x) => x.classList.remove("cfs")); document.body.classList.remove("nofs-scroll"); });
      else if (!on && fsH) { const h = fsH; fsH = null; h.done(); } };
    document.addEventListener("fullscreenchange", fsSync); new MutationObserver(fsSync).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("hashchange", () => { const id = location.hash.slice(1); if (id && id !== App.cur && App.screens[id]) App.go(id); });
    // signed-in users: keep a server record of which Terms version they accepted
    if (window.Ent && Ent.user && Ent.api && N.load("tosV", "") === Legal.V && N.load("tosSent", "") !== Legal.V)
      Ent.api("/accept", { v: Legal.V, age18: true, ua: navigator.userAgent }).then(() => N.save("tosSent", Legal.V)).catch(() => {});
    go();
    // the welcome card waits until the Terms and the name box are done, so it never covers the name box
    if (!N.load("welcomed", 0)) {
      const welcome = () => setTimeout(() => window.Learn && !N.load("welcomed", 0) && Learn.welcome(), 400);
      if (N.load("name", "")) setTimeout(welcome, 500); else document.addEventListener("name", welcome, { once: true });
    }
  }
})();

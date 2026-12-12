// Practice (backtest replay): trade real past sessions candle by candle
(function () {
  const { $, $$, h } = N;
  // what is open depends on the plan (Ent, js/account.js). On the website the server enforces the same rule.
  const IDX = { NIFTY: { t: "Nifty 50", lot: 65 }, BANKNIFTY: { t: "Bank Nifty", lot: 30 }, SENSEX: { t: "Sensex", lot: 20 } };
  const daysOf = (s) => Ent.dayList(s);
  const locked = (list, d) => (isC(cfg.inst) ? !Crypto.dayList().includes(d) : false); // everything is free
  const LOCKMSG = () => `Free covers the last ${NPlans.PLANS.free.replaySessions} market days. Plus opens the last 15 days, and Pro opens the whole year.`;
  const stkDates = () => N.daily("NIFTY").slice(-250).map((b) => N.ymd(b.t));
  let el, chart, R = null, raf = null;
  // Back button: a running replay is a sub-view of Practice, so Back leaves it (report first if you traded) instead of the app
  let navH = null;
  const navOn = () => { if (!navH && !isC(cfg.inst) && window.App && App.sub) navH = App.sub(() => { navH = null; if (R && (R.trades.length || R.pos)) report(true); else setup(); }); };
  const navOff = () => { const h = navH; navH = null; h && h.done(); };
  const cfg = N.load("pcfg2", { inst: "NIFTY", day: null, days: 1, tf: 5, sym: "RELIANCE", sday: null, blind: false });
  const isC = (s) => !!(window.Crypto && Crypto.is(s));
  if (!IDX[cfg.inst] && cfg.inst !== "STOCK") cfg.inst = "NIFTY";

  const run = () => start().catch((e) => { if (!e.locked) N.toast(e.message, "err"); setup(); });
  window.Practice = { stock(sym) { cfg.inst = "STOCK"; cfg.sym = sym; if (!cfg.sday) cfg.sday = stkDates()[Math.max(0, stkDates().length - 40)]; N.save("pcfg2", cfg); if (el) run(); } };
  App.register("practice", {
    mount(root) { el = root; setup(); },
    show(arg) { if (arg && arg.pick && isC(arg.pick)) { const L = Crypto.dayList(); Object.assign(cfg, { mode: "replay", inst: arg.pick, cday: Crypto.isFx(arg.pick) ? Crypto.fxDay() : L.includes(cfg.cday) ? cfg.cday : (Crypto.lastFullDay(arg.pick) || L[L.length - 1]), tf: (Crypto.isFx(arg.pick) ? [5, 15] : [1, 3, 5, 15]).includes(cfg.tf) ? cfg.tf : 5 }); N.save("pcfg2", cfg); run(); return; }
      if (arg && arg.stock) { Object.assign(cfg, { mode: "replay", inst: "STOCK", sym: arg.stock, sday: arg.day, sopt: arg.opt || null, autoplay: true }); N.save("pcfg2", cfg); start().catch((e) => { if (!e.locked) N.toast(e.message, "err"); setup(); }); return; }
      if (arg && arg.inst) { const o = arg.opt || null, L = daysOf(arg.inst), left = o && o.exp ? L.filter((d) => d >= arg.day && d <= N.ymd(o.exp)).length : 1;
        Object.assign(cfg, { mode: "replay", inst: arg.inst, day: arg.day, days: 1, autoplay: true, blind: false, instr: o ? o.type : "FUT", off: o && o.off != null ? o.off : 0, optK: o && o.K ? o.K : null, optExp: o && o.exp ? o.exp : null });
        N.save("pcfg2", cfg); start().catch((e) => { if (!e.locked) N.toast(e.message, "err"); setup(); }); return; } if (chart) chart.resize(); },
    hide() { if (R) R.playing = false, syncPlay(); },
  });

  // ---------------- setup: pick an index, a day, then tap any option in that morning's chain ----------------
  // It then plays minute by minute like a live market. Nothing about what came later is shown.
  const isStk = () => cfg.inst === "STOCK";
  const SH = {}, stkBars = (sym) => SH[sym] || N.daily(sym);
  const needHist = (sym) => { if (SH[sym]) return false; N.hist(sym).then((b) => { SH[sym] = b; if (R == null && el && cfg.inst === "STOCK" && cfg.sym === sym) { setup(); } }); return true; };
  const stkDays = (sym) => stkBars(sym).map((b) => N.ymd(b.t)).filter((d) => d <= N.CUTOFF);
  const lastYear = (u) => { const L = u === "STOCK" ? stkDays(cfg.sym) : daysOf(u), lim = N.ymd(N.dayMs(L[L.length - 1]) - 5 * 366 * 864e5); return L.filter((d) => d >= lim); };
  function setup() {
    navOff(); stop(); if (chart) { chart.destroy(); chart = null; } R = null;
    if (!IDX[cfg.inst] && !isStk()) cfg.inst = "NIFTY";
    const fno = Opt.stocks().sort(); if (isStk() && !fno.includes(cfg.sym)) cfg.sym = fno.includes("RELIANCE") ? "RELIANCE" : fno[0];
    if (isStk()) needHist(cfg.sym);
    const D = lastYear(cfg.inst); if (!D.includes(cfg.day)) cfg.day = D[Math.max(0, D.length - (isStk() ? 22 : 1))]; // stocks move one candle a day: start a month back so there's something to play
    el.innerHTML = `<div class="pl">
      <div class="p-hero"><h1>Practice like it's live</h1><p class="lead">Pick an index or an F&O stock and a day. The market opens at 9:15 and runs minute by minute, just like a live day. Tap any option to trade it.</p></div>
      <div class="card pl-sebi"><b>📅 You can practise any market day from ${N.fmtDate(N.dayMs(D[0]), true)} to ${N.fmtDate(N.dayMs(D[D.length - 1]), true)}.</b>
        <span>SEBI doesn't allow education apps to show the most recent ${N.LAG_DAYS} days, so today's market and the last ${N.LAG_DAYS} days are not here. <a data-why="lag">Why?</a></span></div>
      <div class="pl-idx">${Object.entries(IDX).map(([k, x]) => { const L = daysOf(k), b = N.intraLoaded(k, cfg.day) ? N.intra(k, cfg.day, cfg.day)[0] : null;
        return `<button class="pl-i ${k === cfg.inst ? "on" : ""}" data-i="${k}"><b>${x.t}</b><small>${b ? N.px(b.o) + " at open" : "Lot " + x.lot}</small></button>`; }).join("")}
        <button class="pl-i ${isStk() ? "on" : ""}" data-i="STOCK"><b>F&O stocks</b><small>${fno.length} stocks with options</small></button></div>
      ${isStk() ? `<div class="card pl-day"><label for="pls">Stock</label><input id="pls" list="plsL" value="${N.esc(cfg.sym)}" autocomplete="off" placeholder="Search ${fno.length} F&O stocks"><datalist id="plsL">${fno.map((x) => `<option value="${x}">${N.esc(N.name(x))}</option>`).join("")}</datalist>
        <div class="chips">${["RELIANCE", "HDFCBANK", "ICICIBANK", "INFY", "TCS", "SBIN", "TATAMOTORS", "ITC"].filter((x) => fno.includes(x)).map((x) => `<button class="chip ${x === cfg.sym ? "on" : ""}" data-sy="${x}">${x}</button>`).join("")}</div>
        <p class="note">Stocks have daily candles here (one candle a day), and monthly expiries only.</p></div>` : ""}
      <div class="card pl-day"><label for="pld">Day</label><input type="date" id="pld" min="${D[0]}" max="${D[D.length - 1]}" value="${cfg.day}">
        <div class="chips"><button class="chip" data-q="0">Latest day</button><button class="chip" data-q="5">A week back</button><button class="chip" data-q="21">A month back</button><button class="chip" data-q="r">🎲 Random day</button></div></div>
      <div id="plCoach"></div><div id="plChain"></div></div>`;
    const pickSym = (v) => { v = v.trim().toUpperCase(); if (!fno.includes(v)) return N.toast("Pick an F&O stock from the list", "err"); cfg.sym = v; const L = lastYear("STOCK"); if (!L.includes(cfg.day)) cfg.day = L[Math.max(0, L.length - 22)]; N.save("pcfg2", cfg); setup(); toChain(); };
    const si = $("#pls", el); si && (si.onchange = () => pickSym(si.value)); $$("[data-sy]", el).forEach((b) => (b.onclick = () => pickSym(b.dataset.sy)));
    $$("[data-i]", el).forEach((b) => (b.onclick = () => { cfg.inst = b.dataset.i; const L = lastYear(cfg.inst); if (cfg.inst === "STOCK") cfg.day = L[Math.max(0, L.length - 22)]; else if (!L.includes(cfg.day)) cfg.day = L.find((d) => d >= cfg.day) || L[L.length - 1]; cfg.ei = 0; N.save("pcfg2", cfg); setup(); toChain(); }));
    $("#pld", el).onchange = (e) => { let v = e.target.value; if (!D.includes(v)) { const nx = D.find((d) => d >= v) || D[D.length - 1]; if (v) N.toast(`${N.fmtDate(N.dayMs(v), true)} was not a market day. Showing ${N.fmtDate(N.dayMs(nx), true)}.`); v = nx; }
      cfg.day = v; N.save("pcfg2", cfg); setup(); toChain(); };
    $$("[data-q]", el).forEach((b) => (b.onclick = () => { const q = b.dataset.q; cfg.day = q === "r" ? D[Math.floor(Math.random() * D.length)] : D[Math.max(0, D.length - 1 - +q)]; N.save("pcfg2", cfg); setup(); toChain(); }));
    $$("[data-why]", el).forEach((a) => (a.onclick = () => Why.open(a.dataset.why)));
    window.Coach && Coach.card($("#plCoach", el));
    pchain();
  }
  const refreshIdx = () => $$(".pl-i[data-i]", el).forEach((b) => { const k = b.dataset.i; if (!IDX[k] || !N.intraLoaded(k, cfg.day)) return; const x = N.intra(k, cfg.day, cfg.day)[0], sm = b.querySelector("small"); if (x && sm) sm.textContent = N.px(x.o) + " at open"; });
  const toChain = () => { const c = $("#plChain", el); c && requestAnimationFrame(() => c.scrollIntoView({ behavior: "smooth", block: "start" })); };
  // the option chain at the day's 9:15 open: underlying price and India VIX are real, option prices are estimated from them
  function pchain() {
    const box = $("#plChain", el), und = isStk() ? cfg.sym : cfg.inst, dBar = isStk() ? stkBars(cfg.sym).find((x) => N.ymd(x.t) === cfg.day) : null;
    const bars = isStk() ? (dBar ? [{ ...dBar, t: dBar.t + 555 * 6e4 }] : []) : N.intra(cfg.inst, cfg.day, cfg.day);
    if (!bars.length) { if (isStk() || !N.intraDays(cfg.inst).includes(cfg.day)) { box.innerHTML = `<div class="card"><div class="empty">No data for that day. Pick another day.</div></div>`; return; }
      box.innerHTML = `<div class="card"><div class="empty"><div class="spin"></div>Loading ${N.fmtDate(N.dayMs(cfg.day), true)}…</div></div>`;
      const want = cfg.inst + cfg.day; Ent.loadDays(cfg.inst, [cfg.day]).then(() => { if (want === cfg.inst + cfg.day && N.intra(cfg.inst, cfg.day, cfg.day).length) { pchain(); $$(".pl-i", el).length && refreshIdx(); } })
        .catch((e) => { box.innerHTML = `<div class="card"><div class="empty">${N.esc(e.message)}</div></div>`; }); return; }
    const b0 = bars[0], S = b0.o, t = b0.t, spec = Opt.spec(und), exps = Opt.exps(und, t, 2); if (!(cfg.ei >= 0 && cfg.ei < exps.length)) cfg.ei = 0;
    const exp = exps[cfg.ei], iv = Opt.ivAt(und, t), atm = NOpt.atmStrike(S, spec.step), dte = (exp - t) / 864e5;
    // compact like a live broker's chain: 5 strikes either side of ATM, "more strikes" opens 10 a side
    // in Basket mode the chain also widens to show every leg's strike (wings of an iron condor sit further out), up to 15 a side
    const legSpan = cfg.bmode && window.Basket && Basket.key === und + "|" + cfg.day ? Basket.legs.filter((l) => l.exp === exp).reduce((m, l) => Math.max(m, Math.ceil(Math.abs(l.K - atm) / spec.step)), 0) : 0;
    const span = Math.max(cfg.chainAll ? 10 : 5, Math.min(15, legSpan)), ks = []; for (let k = -span; k <= span; k++) ks.push(atm + k * spec.step);
    const gk = cfg.gk || "dt", bmode = !!cfg.bmode && !isStk() && !!window.Basket, pc = N.prevClose(und, cfg.day), ch = pc ? ((S - pc) / pc) * 100 : 0;
    const em = S * iv * Math.sqrt(Math.max(dte, 0.02) / 365); // one standard deviation move by expiry, from the volatility
    const G = { dt: [["d", "Δ", (x) => x.toFixed(2)], ["th", "θ", (x) => x.toFixed(1)]], gv: [["g", "Γ", (x) => x.toFixed(4)], ["vg", "Vega", (x) => x.toFixed(1)]], off: [] }[gk] || [];
    const gcells = (o, itm, rev) => (rev ? G.slice().reverse() : G).map(([k, , f]) => `<td class="gk${itm ? " itm" : ""}">${f(o[k])}</td>`).join("");
    let spotDone = false;
    const row = (K) => { const c = NOpt.price(S, K, t, exp, iv, "CE"), p = NOpt.price(S, K, t, exp, iv, "PE"), kiv = NOpt.smile(iv, S, K);
      let pre = ""; if (!spotDone && K > S) { spotDone = true; pre = `<tr class="spot"><td colspan="${3 + G.length * 2}"><span>Spot ${N.px(S)}</span></td></tr>`; }
      return pre + `<tr class="${K === atm ? "atm" : ""}">${gcells(c, K < S)}<td class="px ${K < S ? "itm" : ""}"><button data-k="${K}" data-t="CE">${N.px(NOpt.tick(c.p))}</button></td><td class="k">${K}<small>${K === atm ? "ATM · " : ""}IV ${(kiv * 100).toFixed(1)}</small></td><td class="px ${K > S ? "itm" : ""}"><button data-k="${K}" data-t="PE">${N.px(NOpt.tick(p.p))}</button></td>${gcells(p, K > S, true)}</tr>`; };
    const gh = (rev) => (rev ? G.slice().reverse() : G).map(([, n]) => `<th>${n}</th>`).join("");
    box.innerHTML = `<div class="card pl-chain pro-chain">
      <div class="pl-ch-head"><div><div class="k">${isStk() ? N.esc(N.name(und)) : IDX[cfg.inst].t} · ${N.fmtDate(t, true)} · 9:15 open</div><div class="big-v">${N.px(S)} <small class="${N.cls(ch)}">${N.pct(ch)}</small></div></div>
        <div class="seg sm" id="plE">${exps.map((e, i) => `<button data-v="${i}" class="${i === cfg.ei ? "on" : ""}">${i ? "Next" : "Nearest"} · ${NOpt.expName(e)}</button>`).join("")}</div></div>
      <div class="oc-stats"><span><small>To expiry</small><b>${dte.toFixed(1)}d</b></span><span><small>${isStk() ? "Volatility" : "India VIX"}</small><b>${(iv * 100).toFixed(1)}%</b></span><span><small>Expected move</small><b>±${Math.round(em).toLocaleString("en-IN")}</b></span><span><small>Lot</small><b>${spec.lot}</b></span></div>
      <div class="oc-tools"><div class="seg sm" id="plMode"><button data-v="0" class="${bmode ? "" : "on"}">Single option</button><button data-v="1" class="${bmode ? "on" : ""}">🧺 Basket</button></div>
        <div class="seg sm" id="plGk" title="Option Greeks"><button data-v="dt" class="${gk === "dt" ? "on" : ""}">Δ θ</button><button data-v="gv" class="${gk === "gv" ? "on" : ""}">Γ Vega</button><button data-v="off" class="${gk === "off" ? "on" : ""}">Price</button></div></div>
      ${bmode ? `<p class="note">Tap prices to add legs, or pick a ready-made strategy under the chain.</p>` : `<p class="note">Tap a price to trade that option, or switch to <b>Basket</b> to build a straddle, strangle or any multi-leg strategy.</p>`}
      <div class="oc-tbl pl-oc oc-compact"><table><tr class="hd"><th class="ce" colspan="${1 + G.length}">CALLS</th><th>Strike</th><th class="pe" colspan="${1 + G.length}">PUTS</th></tr>
        ${G.length ? `<tr class="hd2">${gh()}<th>LTP</th><th></th><th>LTP</th>${gh(true)}</tr>` : ""}${ks.map(row).join("")}</table></div>
      <button class="btn sm ghost full oc-more" id="plMore">${cfg.chainAll ? "Show fewer strikes" : "Show more strikes"}</button>
      ${bmode ? `<div id="plBasket"></div>` : ""}
      ${bmode ? "" : `<button class="btn big full" id="plFut">📈 Or trade ${isStk() ? N.esc(und) + " shares" : IDX[cfg.inst].t + " itself (futures)"}</button>`}
      <p class="note">${isStk() ? "Share prices are real." : "Index prices and India VIX are real."} Option prices and Greeks are estimated from them (Black-Scholes), not exchange quotes <a data-why="optdata">why?</a>. Δ = how much the option moves for a 1-point move · θ = time decay per day in ₹ per unit · Γ = how fast Δ changes · Vega = move for 1% more volatility.</p></div>`;
    $$("#plE button", box).forEach((b) => (b.onclick = () => { cfg.ei = +b.dataset.v; N.save("pcfg2", cfg); pchain(); }));
    $$("#plGk button", box).forEach((b) => (b.onclick = () => { cfg.gk = b.dataset.v; N.save("pcfg2", cfg); pchain(); }));
    $$("#plMode button", box).forEach((b) => (b.onclick = () => { if (b.dataset.v === "1" && isStk()) return N.toast("Basket orders work on Nifty, Bank Nifty and Sensex (they need minute data).", "err"); cfg.bmode = b.dataset.v === "1"; N.save("pcfg2", cfg); pchain(); }));
    $("#plMore", box).onclick = () => { cfg.chainAll = !cfg.chainAll; N.save("pcfg2", cfg); pchain(); };
    const ctx = { und, day: cfg.day, t, S, exp, iv, lot: spec.lot, step: spec.step, atm, title: IDX[cfg.inst] ? IDX[cfg.inst].t : und, span, redraw: () => pchain() };
    if (bmode) Basket.tray($("#plBasket", box), ctx);
    const go = (o) => { if (isStk()) { Object.assign(cfg, { sday: cfg.day, sopt: o ? { type: o.type, K: o.K, exp } : null, autoplay: true }); N.save("pcfg2", cfg);
        return start().catch((e) => { if (!e.locked) N.toast(e.message, "err"); setup(); }); }
      Object.assign(cfg, { days: 1, blind: false, instr: o ? o.type : "FUT", off: 0, optK: o ? o.K : null, optExp: o ? exp : null, autoplay: true }); N.save("pcfg2", cfg);
      start().catch((e) => { if (!e.locked) N.toast(e.message, "err"); setup(); }); };
    $$(".px button", box).forEach((b) => (b.onclick = () => { if (bmode) return Basket.add(ctx, +b.dataset.k, b.dataset.t); go({ K: +b.dataset.k, type: b.dataset.t }); }));
    const fb = $("#plFut", box); fb && (fb.onclick = () => go(null));
    $$("[data-why]", box).forEach((a) => (a.onclick = () => Why.open(a.dataset.why)));
  }
  function inst(id, t, sub, d) { return `<div class="icard tilt" data-i="${id}"><span class="badge free">FREE · REAL DATA</span><span class="sel">✓ Selected</span><h3>${t}</h3><div class="sub">${sub}</div><p>${d}</p></div>`; }
  function opts() {
    $$(".icard", el).forEach((c) => c.classList.toggle("on", c.dataset.i === cfg.inst));
    const o = $("#opts", el);
    if (isC(cfg.inst)) {
      const list = Crypto.dayList(), m = Crypto.LIST[cfg.inst], lf = Crypto.lastFullDay(cfg.inst);
      if (!list.includes(cfg.cday)) cfg.cday = m.fx ? Crypto.fxDay() : Crypto.inPreview && lf && list.includes(lf) ? lf : list[list.length - 1];
      const ctf = m.fx ? [5, 15] : [1, 3, 5, 15]; if (!ctf.includes(cfg.tf)) cfg.tf = 5;
      o.innerHTML = `<h2 class="sec">2. Pick a day</h2>
        <div class="row-opts">
          <div><label>Day (India time, 00:00 to 23:59)</label><input type="date" id="cday" min="${list[0]}" max="${list[list.length - 1]}" value="${cfg.cday}"></div>
          <div><label>Quick pick</label><div class="seg sm" id="cq"><button data-k="1">Yesterday</button><button data-k="7">A week ago</button><button data-k="r">🎲 Random</button></div></div>
          <div><label>Candle size</label><div class="seg sm" id="tf">${ctf.map((n) => `<button data-n="${n}" class="${n === cfg.tf ? "on" : ""}">${n}m</button>`).join("")}</div></div>
          <div><label>Blind mode</label><div class="seg sm" id="bl"><button data-b="0" class="${!cfg.blind ? "on" : ""}">Show date</button><button data-b="1" class="${cfg.blind ? "on" : ""}">Hide date</button></div></div>
          <div class="grow"></div><button class="btn primary big" id="start">▶ Start practice</button></div>
        <p class="note">${m.fx ? `Real 5-minute ${m.desc} candles from the forex market. The feed keeps about the last 2½ days, so pick today or a recent weekday (FX is closed on weekends).` : `Real 1-minute ${m.name} candles for the whole day, straight from the market.`} You trade contracts of ${m.cs.toLocaleString("en-US")} ${m.unit}; profit and loss is in rupees at ₹${Crypto.FX} per $. </p>`;
      $("#cday", o).onchange = (e) => { const v = e.target.value; if (!list.includes(v)) { e.target.value = cfg.cday; return N.toast("Pick a day within the last 5 years.", "err"); } cfg.cday = v; };
      $$("#cq button", o).forEach((b) => (b.onclick = () => { const k = b.dataset.k; cfg.cday = k === "r" ? list[Math.floor(Math.random() * list.length)] : list[Math.max(0, list.length - +k)]; if (k === "r") cfg.blind = !!Ent.p.multiDay; opts(); }));
      $$("#tf button", o).forEach((b) => (b.onclick = () => { cfg.tf = +b.dataset.n; opts(); }));
      $$("#bl button", o).forEach((b) => (b.onclick = () => { if (b.dataset.b === "1" && !Ent.p.multiDay) return App.premium("Blind replays (date hidden) are part of Pro."); cfg.blind = b.dataset.b === "1"; opts(); }));
    } else if (IDX[cfg.inst]) {
      const list = daysOf(cfg.inst), lot = IDX[cfg.inst].lot;
      if (!list.includes(cfg.day) || locked(list, cfg.day)) { const open = list.filter((d) => !locked(list, d)); cfg.day = open[Math.max(0, open.length - 10)] || list[list.length - 1]; }
      const byMonth = {}; list.forEach((d) => (byMonth[d.slice(0, 7)] = byMonth[d.slice(0, 7)] || []).push(d));
      o.innerHTML = `<h2 class="sec">2. Pick a day</h2>
        <div class="cal">${Object.entries(byMonth).map(([m, ds]) => `<div class="mon"><div class="mh">${monName(m)}${ds.every((d) => locked(list, d)) ? " 🔒" : ""}</div><div class="days">${ds.map((d) => `<button class="dy ${d === cfg.day ? "on" : ""} ${locked(list, d) ? "lockd" : ""}" data-d="${d}" title="${N.fmtDate(N.dayMs(d), true)}">${+d.slice(8)}</button>`).join("")}</div></div>`).join("")}</div>
        <div class="row-opts">
          <div><label>Days to play</label><div class="seg sm" id="nd">${[1, 2, 3, 5].map((n) => `<button data-n="${n}" class="${n === cfg.days ? "on" : ""}">${n}</button>`).join("")}</div></div>
          <div><label>Candle size</label><div class="seg sm" id="tf">${[1, 3, 5, 15].map((n) => `<button data-n="${n}" class="${n === cfg.tf ? "on" : ""}">${n}m</button>`).join("")}</div></div>
          <div><label>Blind mode</label><div class="seg sm" id="bl"><button data-b="0" class="${!cfg.blind ? "on" : ""}">Show date</button><button data-b="1" class="${cfg.blind ? "on" : ""}">Hide date</button></div></div>
          <div><label>Trade</label><div class="seg sm" id="instr">${[["FUT", "Futures"], ["CE", "Call (CE)"], ["PE", "Put (PE)"]].map(([v, n]) => `<button data-v="${v}" class="${v === (cfg.instr || "FUT") ? "on" : ""}">${v !== "FUT" && !Ent.p.optReplay ? "🔒 " : ""}${n}</button>`).join("")}</div></div>
          ${cfg.instr && cfg.instr !== "FUT" ? `<div><label>Strike</label><div class="seg sm" id="off">${[[-2, "ITM 2"], [-1, "ITM 1"], [0, "ATM"], [1, "OTM 1"], [2, "OTM 2"]].map(([v, n]) => `<button data-v="${v}" class="${v === (cfg.off || 0) ? "on" : ""}">${n}</button>`).join("")}</div></div>` : ""}
          <button class="btn" id="rnd">🎲 Random day</button>
          <div class="grow"></div><button class="btn primary big" id="start">▶ Start practice</button></div>
        <p class="note">Blind mode hides the date so you can't remember what happened that day. Each lot is ${lot} units. ${cfg.instr && cfg.instr !== "FUT" ? "Option prices move minute by minute with the real index that day, with the nearest expiry, so time decay is real." : `You trade it like ${IDX[cfg.inst].t} futures.`}</p>`;
      $$(".dy", o).forEach((b) => (b.onclick = () => { if (locked(list, b.dataset.d)) return App.premium(LOCKMSG()); cfg.day = b.dataset.d; opts(); }));
      $$("#nd button", o).forEach((b) => (b.onclick = () => { if (+b.dataset.n > 1 && !Ent.p.multiDay) return App.premium("Replaying several days in a row is part of Pro."); cfg.days = +b.dataset.n; opts(); }));
      $$("#tf button", o).forEach((b) => (b.onclick = () => { cfg.tf = +b.dataset.n; opts(); }));
      $$("#bl button", o).forEach((b) => (b.onclick = () => { if (b.dataset.b === "1" && !Ent.p.multiDay) return App.premium("Blind replays (date hidden) are part of Pro."); cfg.blind = b.dataset.b === "1"; opts(); }));
      $$("#instr button", o).forEach((b) => (b.onclick = () => { if (b.dataset.v !== "FUT" && !Ent.p.optReplay) return App.premium("Replaying Calls and Puts on past days is in Plus and Pro."); cfg.instr = b.dataset.v; opts(); }));
      $$("#off button", o).forEach((b) => (b.onclick = () => { cfg.off = +b.dataset.v; opts(); }));
      $("#rnd", o).onclick = () => { const open = list.filter((d, i) => !locked(list, d)); cfg.day = open[Math.floor(Math.random() * open.length)]; cfg.blind = !!Ent.p.multiDay; opts(); };
    } else {
      const all = stkDates(), ds = all.filter((d) => !locked(all, d)); if (!ds.includes(cfg.sday)) cfg.sday = ds[Math.max(0, ds.length - 40)];
      o.innerHTML = `<h2 class="sec">2. Pick a stock and a start day</h2>
        <div class="row-opts">
          <div><label>Stock</label><input id="ss" list="stkl" value="${N.esc(cfg.sym)}" autocomplete="off"><datalist id="stkl">${N.STOCKS.map((s) => `<option value="${s}">${N.esc(N.name(s))}</option>`).join("")}</datalist></div>
          <div><label>Start from</label><select id="sd">${ds.slice().reverse().map((d) => `<option value="${d}" ${d === cfg.sday ? "selected" : ""}>${N.fmtDate(N.dayMs(d), true)}</option>`).join("")}</select></div>
          <div class="grow"></div><button class="btn primary big" id="start">▶ Start practice</button></div>
        <p class="note">The chart shows the history before your start day, then plays one day per candle up to ${N.fmtDate(N.dayMs(N.LAST_DATE))}.</p>`;
      $("#ss", o).onchange = (e) => { const v = e.target.value.trim().toUpperCase(); if (N.STOCKS.includes(v)) cfg.sym = v; else { N.toast("Pick a stock from the list", "err"); e.target.value = cfg.sym; } };
      $("#sd", o).onchange = (e) => (cfg.sday = e.target.value);
    }
    $("#start", o).onclick = () => Learn.gate(() => { cfg.optK = cfg.optExp = cfg.sopt = null; N.save("pcfg2", cfg); start().catch((e) => { if (!e.locked) N.toast(e.message, "err"); setup(); }); });
  }
  // ---------------- strategy tester (Pro) ----------------
  const SP = N.load("strat", { mode: "opt", strikeOff: 0, inst: "NIFTY", tf: 5, entry: "emaX", fast: 9, slow: 21, lo: 30, hi: 70, mins: 15, dir: "both", sl: { type: "pts", v: 30 }, tp: { type: "pts", v: 60 }, lots: 1, sessions: 60, startTime: "09:20", lastEntry: "14:45", squareOff: "15:15", maxPerDay: 3 });
  if (!SP.mode) SP.mode = "opt";
  function strat() {
    const b = $("#pbody", el), can = Ent.can("strategy"), CX = isC(SP.inst), maxS = CX ? 365 : Math.min(Ent.p.replaySessions, daysOf(SP.inst).length), E = NStrat.ENTRIES;
    if (CX) { SP.mode = "fut"; if (SP.tf < 5) SP.tf = 5; }
    SP.sessions = Math.min(SP.sessions, maxS);
    const lv = (k) => `<div class="lvl"><input type="number" step="0.5" min="0" data-l="${k}" value="${SP[k] ? SP[k].v : 0}"><select data-lt="${k}"><option value="pts" ${SP[k] && SP[k].type === "pts" ? "selected" : ""}>points</option><option value="pct" ${SP[k] && SP[k].type === "pct" ? "selected" : ""}>%</option></select></div>`;
    b.innerHTML = `<h2 class="sec">Build your strategy</h2>
      <div class="card sform">
        <div class="sf wide"><label>Market</label><div class="seg sm" id="sInst"><button data-v="NIFTY">Nifty 50</button><button data-v="BANKNIFTY">Bank Nifty</button><button data-v="SENSEX">Sensex</button>${Crypto.SYMS.map((k) => `<button data-v="${k}">${k}</button>`).join("")}</div></div>
        ${CX ? "" : `<div class="sf"><label>Trade with</label><div class="seg sm" id="sMode"><button data-v="opt">Options (buy CE / PE)</button><button data-v="fut">Futures</button></div></div>`}
        ${SP.mode === "opt" ? `<div class="sf"><label>Strike</label><div class="seg sm" id="sOff"><button data-v="-1">ITM 1</button><button data-v="0">ATM</button><button data-v="1">OTM 1</button><button data-v="2">OTM 2</button></div></div>` : ""}
        <div class="sf"><label>Candles</label><div class="seg sm" id="sTf">${(CX ? [5, 15, 30, 60] : [1, 3, 5, 15, 30, 60]).map((n) => `<button data-v="${n}">${n >= 60 ? "1h" : n + "m"}</button>`).join("")}</div></div>
        <div class="sf"><label>Entry signal</label><select id="sEn">${Object.entries(E).map(([k, v]) => `<option value="${k}" ${k === SP.entry ? "selected" : ""}>${v.name}</option>`).join("")}</select></div>
        <div class="sf" id="sPar"></div>
        <div class="sf"><label>Direction</label><div class="seg sm" id="sDir"><button data-v="long">Long only</button><button data-v="short">Short only</button><button data-v="both">Both</button></div></div>
        <div class="sf"><label>Stop loss${SP.mode === "opt" ? " (premium)" : ""}</label>${lv("sl")}</div><div class="sf"><label>Target${SP.mode === "opt" ? " (premium)" : ""}</label>${lv("tp")}</div>
        <div class="sf"><label>${CX ? `Contracts (1 = ${Crypto.LIST[SP.inst].cs} ${Crypto.LIST[SP.inst].unit})` : `Lots (${SP.mode === "opt" ? NOpt.spec(SP.inst).lot : IDX[SP.inst].lot} each)`}</label><input type="number" min="1" max="${CX ? 1000 : 50}" id="sLots" value="${SP.lots}"></div>
        <div class="sf"><label>Max trades a day</label><input type="number" min="1" max="20" id="sMax" value="${SP.maxPerDay}"></div>
        <div class="sf"><label>No new trades after</label><input type="time" id="sLast" value="${SP.lastEntry}"></div>
        <div class="sf"><label>Square off at</label><input type="time" id="sSq" value="${SP.squareOff}"></div>
        <div class="sf wide"><label>Test on the last <b id="sSessN">${SP.sessions}</b> ${CX ? "days (24×7, India time)" : "market days"} <small class="note">(${CX ? "up to 1 year per run" : "your plan: up to " + maxS})</small></label><input type="range" id="sSess" min="1" max="${maxS}" value="${SP.sessions}"></div>
        <div class="sf wide sgo"><p class="note" id="sDesc"></p><button class="btn primary big" id="sRun">${can ? "▶ Run backtest" : "🔒 Run backtest (Pro)"}</button></div>
      </div><div id="sOut"></div>`;
    const seg = (id, key, num) => $$(`#${id} button`, b).forEach((x) => { x.classList.toggle("on", String(SP[key]) === x.dataset.v); x.onclick = () => { SP[key] = num ? +x.dataset.v : x.dataset.v; save(); strat(); }; });
    const save = () => N.save("strat", SP);
    $$("#sInst button", b).forEach((x) => { x.classList.toggle("on", SP.inst === x.dataset.v); x.onclick = () => { const was = isC(SP.inst); SP.inst = x.dataset.v; const now = isC(SP.inst);
      if (now !== was) Object.assign(SP, now ? { startTime: "00:05", lastEntry: "23:30", squareOff: "23:55", lots: 10 } : { startTime: "09:20", lastEntry: "14:45", squareOff: "15:15", lots: 1 }); save(); strat(); }; });
    seg("sTf", "tf", 1); seg("sDir", "dir"); seg("sMode", "mode"); seg("sOff", "strikeOff", 1);
    const par = { emaX: `<label>Fast / slow EMA</label><div class="two"><input type="number" data-p="fast" value="${SP.fast}"><input type="number" data-p="slow" value="${SP.slow}"></div>`,
      rsiX: `<label>RSI buy level / sell level</label><div class="two"><input type="number" data-p="lo" value="${SP.lo}"><input type="number" data-p="hi" value="${SP.hi}"></div>`,
      orb: `<label>Opening range (minutes)</label><input type="number" data-p="mins" value="${SP.mins}">`, stFlip: `<label>Supertrend</label><div class="note">10, 3 (standard)</div>`, vwapX: `<label>VWAP</label><div class="note">Resets every day</div>` }[SP.entry];
    $("#sPar", b).innerHTML = par;
    const desc = () => ($("#sDesc", b).textContent = `${E[SP.entry].desc(SP)} on ${SP.tf >= 60 ? "1-hour" : SP.tf + "-minute"} candles, ${SP.dir === "both" ? "long and short" : SP.dir + " only"}${SP.mode === "opt" ? ` (buy signal = buy ${["ITM 1","ATM","OTM 1","OTM 2"][(SP.strikeOff||0)+1]} call, sell signal = buy put, nearest expiry)` : ""}. Entry on the next candle's open. Stop loss ${SP.sl && SP.sl.v ? SP.sl.v + (SP.sl.type === "pct" ? "%" : " pts") : "none"}, target ${SP.tp && SP.tp.v ? SP.tp.v + (SP.tp.type === "pct" ? "%" : " pts") : "none"}. Charges included.`);
    desc();
    $("#sEn", b).onchange = (e) => { SP.entry = e.target.value; save(); strat(); };
    $$("[data-p]", b).forEach((x) => (x.onchange = () => { SP[x.dataset.p] = +x.value; save(); desc(); }));
    $$("[data-l]", b).forEach((x) => (x.onchange = () => { const k = x.dataset.l; SP[k] = { type: (SP[k] && SP[k].type) || "pts", v: +x.value }; save(); desc(); }));
    $$("[data-lt]", b).forEach((x) => (x.onchange = () => { const k = x.dataset.lt; SP[k] = { type: x.value, v: (SP[k] && SP[k].v) || 0 }; save(); desc(); }));
    $("#sLots", b).onchange = (e) => { SP.lots = Math.max(1, Math.min(CX ? 1000 : 50, Math.floor(+e.target.value || 1))); save(); };
    $("#sMax", b).onchange = (e) => { SP.maxPerDay = Math.max(1, +e.target.value || 1); save(); };
    $("#sLast", b).onchange = (e) => { SP.lastEntry = e.target.value; save(); };
    $("#sSq", b).onchange = (e) => { SP.squareOff = e.target.value; save(); };
    $("#sSess", b).oninput = (e) => { SP.sessions = +e.target.value; $("#sSessN", b).textContent = SP.sessions; save(); };
    $("#sRun", b).onclick = async () => {
      if (!can) return App.premium("The strategy backtester is part of Pro.");
      const out = $("#sOut", b); out.innerHTML = `<div class="card"><div class="empty big"><div class="spin"></div>Testing on ${SP.sessions} real market days…</div></div>`;
      try { const r = CX ? await cryptoTest() : await Ent.backtest(SP); stratResult(out, r); } catch (e) { out.innerHTML = ""; if (!e.locked) N.toast(e.message, "err"); }
    };
  }
  // crypto: candles come straight from the public market feed, and the same engine runs in the browser.
  // P&L per point = contracts × contract size × ₹ per $. Charges = ₹20 an order (the engine's futures model).
  async function cryptoTest() {
    const days = Math.max(1, Math.min(365, SP.sessions)), bars = await Crypto.backtestBars(SP.inst, SP.tf, days);
    if (bars.length < 50) throw new Error("Couldn't load enough candles. Try again.");
    const p = NStrat.clean(SP); Object.assign(p, { inst: SP.inst, mode: "fut", lots: Math.max(1, Math.min(1000, Math.floor(SP.lots))), lot: Crypto.mult(SP.inst, bars[bars.length - 1].c) });
    return NStrat.run(bars, p, null);
  }
  function stratResult(out, r) {
    const s = r.stats, gross = s.net + s.charges, lot = isC(SP.inst) ? `${Crypto.LIST[SP.inst].cs} ${Crypto.LIST[SP.inst].unit}` : SP.mode === "opt" ? NOpt.spec(SP.inst).lot : IDX[SP.inst].lot;
    const verdict = !s.n ? "No trades. The signal never fired with these settings." : s.net > 0 && s.pf >= 1.3 ? "Profitable on this data. Before you trust it, test other periods: a rule that fits one year often fails the next." : s.net > 0 ? "Barely profitable. One bad week could wipe this out." : gross > 0 ? `The rule made money before charges (${N.srs(gross)}), but charges of ${N.rs(s.charges)} turned it into a loss. This is how most intraday traders lose.` : "This rule lost money on real data. That's a cheap lesson here instead of an expensive one in the market.";
    out.innerHTML = `<div class="card sres">
      <div class="sres-top"><div><div class="k">Net result (after charges)</div><div class="big-v ${N.cls(s.net)}">${N.srs(s.net)}</div><div class="note">${s.n} trades over ${s.days} ${isC(SP.inst) ? "days" : "market days"} · ${SP.lots} ${isC(SP.inst) ? "contract" : "lot"}${SP.lots > 1 ? "s" : ""} of ${lot}</div></div>
        <div class="btg"><div><b>${s.winRate.toFixed(0)}%</b><small>win rate</small></div><div><b>${s.pf === Infinity ? "∞" : s.pf.toFixed(2)}</b><small>profit factor</small></div><div><b class="neg">${N.rs(s.maxDD)}</b><small>worst drawdown</small></div><div><b>${N.rs(s.charges)}</b><small>charges paid</small></div><div><b class="pos">${N.srs(s.avgWin)}</b><small>average win</small></div><div><b class="neg">${N.srs(s.avgLoss)}</b><small>average loss</small></div></div></div>
      <div class="eqbig">${r.equity.length > 2 ? N.spark([0, ...r.equity], 900, 120) : ""}</div>
      <p class="verdict">🥷 ${verdict}</p>
      ${s.n ? `<details><summary>All ${s.n} trades</summary><div class="stbl"><table class="tbl"><tr><th class="l">Day</th><th class="l">Side</th><th>In</th><th>Entry</th><th>Out</th><th>Exit</th><th class="l">Why</th><th>Points</th><th>P&L</th></tr>
        ${r.trades.slice().reverse().slice(0, 400).map((t) => `<tr><td class="l">${N.fmtDay(N.dayMs(t.day))}</td><td class="l${/\bCE\b/.test(t.side) ? " optce" : /\bPE\b/.test(t.side) ? " optpe" : ""}">${t.sym && t.sym !== SP.inst ? t.sym : t.side}</td><td>${N.fmtTime(t.entryT)}</td><td>${N.px(t.entry)}</td><td>${N.fmtTime(t.exitT)}</td><td>${N.px(t.exit)}</td><td class="l">${t.reason}</td><td class="${N.cls(t.pts)}">${t.pts}</td><td class="${N.cls(t.pnl)}">${N.srs(t.pnl)}</td></tr>`).join("")}</table></div></details>` : ""}
    </div>`;
  }
  const monName = (m) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m.slice(5) - 1] + " " + m.slice(0, 4);

  // ---------------- session ----------------
  const TFS_I = [[1, "1m"], [3, "3m"], [5, "5m"], [15, "15m"], [30, "30m"], [60, "1h"]], TFS_D = [["D", "1D"], ["W", "1W"]];
  const tfName = (tf) => (tf === "D" ? "1D" : tf === "W" ? "1W" : tf >= 60 ? tf / 60 + "h" : tf + "m");
  async function start() {
    let base, from, to, tfKey, title, lot, intr, mult = 1, crypto = false, optI = null;
    navOn();
    if (isC(cfg.inst)) {
      const m = Crypto.LIST[cfg.inst], d0 = N.ymd(N.dayMs(cfg.cday) - 864e5);
      el.innerHTML = `<div class="empty big"><div class="spin"></div>Loading ${m.name} ${m.fx ? "" : "1-minute "}candles for ${N.fmtDate(N.dayMs(cfg.cday), true)}…</div>`;
      const prev = await Crypto.day(cfg.inst, d0).catch(() => []), day = await Crypto.day(cfg.inst, cfg.cday);
      if (day.length < (m.fx ? 24 : 60)) throw new Error(`No ${m.name} candles for that day. Pick another day.`);
      base = prev.slice(-480).concat(day); from = base.length - day.length; to = base.length - 1; tfKey = cfg.tf; lot = 1; intr = true; mult = Crypto.mult(cfg.inst, day[day.length - 1].c); crypto = true;
      title = cfg.inst; R = { sym: cfg.inst, what: `${m.name} · ${cfg.blind ? "hidden day" : N.fmtDay(N.dayMs(cfg.cday))}` };
    } else if (IDX[cfg.inst]) {
      const L = daysOf(cfg.inst), i = L.indexOf(cfg.day), last = L[Math.min(L.length - 1, i + cfg.days - 1)];
      // up to 2 earlier days as chart history (only days your plan opens), then the replay days
      let ctx = cfg.day; for (let k = 1; k <= 2 && i - k >= 0; k++) if (Ent.dayOpen(cfg.inst, L[i - k])) ctx = L[i - k];
      const need = L.slice(L.indexOf(ctx), L.indexOf(last) + 1);
      if (need.some((d) => !N.intraLoaded(cfg.inst, d))) { el.innerHTML = `<div class="empty big"><div class="spin"></div>Loading ${need.length} real market day${need.length > 1 ? "s" : ""}…</div>`; await Ent.loadDays(cfg.inst, need); }
      base = N.intra(cfg.inst, ctx, last); from = base.findIndex((b) => N.ymd(b.t) === cfg.day); to = base.length - 1; tfKey = cfg.tf; lot = IDX[cfg.inst].lot; intr = true;
      let isOpt = false;
      if (cfg.instr && cfg.instr !== "FUT" && Ent.p.optReplay && window.Opt) { // calls / puts built from the real index minutes
        const lim = Ent.p.optReplayDay; if (lim) { const k = N.ymd(N.nowIST()); let c = N.load("optRep", { d: "", n: 0 }); if (c.d !== k) c = { d: k, n: 0 };
          if (c.n >= lim) { App.premium(`${Ent.p.name} includes ${lim} option replay${lim > 1 ? "s" : ""} a day (${lim > 1 ? "used up" : "used"} today). ${Ent.p.tier === "free" ? "Plus gives 5 a day, Pro is unlimited." : "Pro is unlimited."}`); throw Object.assign(new Error("limit"), { locked: true }); }
          c.n++; N.save("optRep", c); }
        const b0 = base[from], sp = Opt.spec(cfg.inst), atm = NOpt.atmStrike(b0.o, sp.step), K = cfg.optK || atm + (cfg.off || 0) * sp.step * (cfg.instr === "CE" ? 1 : -1);
        const exp = cfg.optExp || Opt.exps(cfg.inst, b0.t, 1)[0]; base = NOpt.optBars(base, K, cfg.instr, exp, (t) => Opt.ivAt(cfg.inst, t)); isOpt = NOpt.symbol(cfg.inst, K, cfg.instr, exp); optI = { und: cfg.inst, K, type: cfg.instr, exp };
      }
      title = isOpt || IDX[cfg.inst].t.toUpperCase(); R = { sym: isOpt || cfg.inst, isOpt: !!isOpt, what: `${IDX[cfg.inst].t} · ${cfg.blind ? "hidden day" : N.fmtDay(N.dayMs(cfg.day))}${cfg.days > 1 ? ` +${cfg.days - 1}d` : ""}` };
    } else {
      if (!SH[cfg.sym]) SH[cfg.sym] = await N.hist(cfg.sym);
      base = stkBars(cfg.sym); from = base.findIndex((b) => N.ymd(b.t) >= cfg.sday); to = base.length - 1; tfKey = "D"; lot = 1; intr = false;
      title = cfg.sym; R = { sym: cfg.sym, what: `${cfg.sym} daily from ${N.fmtDay(N.dayMs(cfg.sday))}` };
      if (cfg.sopt && window.Opt) { // a stock option from the time machine: daily candles of the option, from that day to expiry
        const o = cfg.sopt, ivOf = (t) => Opt.ivAt(cfg.sym, t); base = base.filter((b) => b.t <= o.exp && b.t >= o.exp - 75 * 864e5);
        from = Math.max(0, base.findIndex((b) => N.ymd(b.t) >= cfg.sday)); to = base.length - 1;
        base = NOpt.optBars(base.map((b) => ({ ...b, t: b.t + 929 * 6e4 })), o.K, o.type, o.exp, ivOf).map((b) => ({ ...b, t: Math.floor(b.t / 864e5) * 864e5 }));
        lot = Opt.spec(cfg.sym).lot; title = NOpt.symbol(cfg.sym, o.K, o.type, o.exp); optI = { und: cfg.sym, K: o.K, type: o.type, exp: o.exp, daily: true }; R = { sym: title, isOpt: true, what: `${title} daily from ${N.fmtDay(N.dayMs(cfg.sday))}` };
      }
    }
    Object.assign(R, { base, from, to, ci: from, k: 0, tf: tfKey, lot, intr, title, speed: N.load("pspeed", 2), playing: false, cash: N.CAPITAL, pos: null, orders: [], oid: 1, trades: [], eq: [], side: "B", qty: lot, otype: "MKT", tab: "pos",
      habits: { noSL: 0, widened: 0, revenge: 0, lastLossAt: -99 }, disp: [], snap: null, fresh: false, blind: (!!IDX[cfg.inst] || crypto) && cfg.blind, mult, crypto });
    R.disp = N.aggregate(base.slice(0, from), tfKey); R.opt = optI;
    const tfs = intr ? TFS_I : TFS_D;
    el.innerHTML = `
      <div class="p-run">
        <div class="p-bar card">
          <button class="btn sm ghost" id="back">← ${IDX[cfg.inst] || cfg.inst === "STOCK" ? "Option chain" : "Back"}</button>
          <div class="p-title"><b>${title}</b> <span class="tfb" id="pTf">${tfName(tfKey)}</span> <span id="pDate"></span> <span class="clock" id="pClock"></span></div>
          <div class="seg sm tfseg" id="ptf" title="Candle timeframe. You can change it while the replay runs.">${tfs.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join("")}</div>
          <div class="grow"></div>
          <div class="seg sm ind" id="pinds"><button data-i="e20">EMA 20</button><button data-i="e50">EMA 50</button><button data-i="vwap">VWAP</button><button data-i="st">Supertrend</button><button data-i="rsi">RSI</button></div>
        </div>
        <div class="p-prog"><i id="prog"></i></div>
        <div class="p-main">
          <div class="p-left">
            <div class="p-play" id="pplay" role="toolbar" aria-label="Replay controls">
              <div class="ctrl"><button class="btn pbtn play" id="play" title="Play / pause (space)" aria-label="Play">${NIco.play}<span>PLAY</span></button><button class="btn pbtn next" id="step" title="Next candle (→)" aria-label="Next candle">${NIco.next}<span>NEXT</span></button><button class="btn pbtn stopb" id="stopb" title="Stop and see your report" aria-label="Stop">${NIco.stop}<span>STOP</span></button>${R.intr ? `<button class="btn pbtn nday" id="nday" title="Jump to the next market day">${NIco.next}<span>NEXT DAY</span></button>` : ""}</div>
              <div class="spdw"><span class="spdl">Speed</span><div class="seg sm" id="spd">${[1, 2, 5, 10, 30].map((s) => `<button data-s="${s}">${s}x</button>`).join("")}</div></div>
            </div>
            <div class="chartbox card"><div class="chart" id="pchart"></div><div class="chint" id="phint">Press PLAY to start the replay. Space = play/pause, → = one candle.</div></div>
            <div class="card p-dock"><div class="seg sm" id="ptabs"><button data-t="pos">Position</button><button data-t="ord">Orders <span id="nOrd"></span></button><button data-t="hist">Trade history <span id="nTr"></span></button></div><div id="pDock"></div></div>
          </div>
          <aside class="p-side">
            <div class="card p-acct"><div class="kpis k3"><div><small>P&L</small><b id="pPL">₹0</b></div><div><small>Trades</small><b id="pN">0</b></div><div><small>Win rate</small><b id="pW">-</b></div></div><div class="eqline" id="eq"></div></div>
            <div class="card" id="pTicket"></div>
            <div class="card coach" id="coach"><div class="k">🥷 Coach</div><div id="coachMsg">Watch a few candles first. Decide where you'd be wrong (your stop loss) before you enter.</div></div>
          </aside>
        </div>
      </div>`;
    chart = new NChart($("#pchart", el), {
      title: `${title} · ${tfName(tfKey)}`, bw: R.intr ? 7 : 8, tick: tk, fmt: R.crypto ? (v) => (v == null || isNaN(v) ? "-" : Crypto.fmt(R.sym, v).replace("$", "")) : undefined,
      onBracket: (line, price) => { if (!R.pos) return; const g = Bracket.ghost(R.pos, price); if (g) setLevel(g.kind, tk(price)); lines(); },
      onLineDrag: (line, price) => { const id = line.id;
        if (id.startsWith("o:")) { const o = R.orders.find((x) => x.id === +id.slice(2)); if (o) o.price = tk(price); dock(); }
        else if (id === "psl" || id === "ptp") R.plan[id.slice(1)] = tk(price); else setLevel(id, tk(price)); lines(); ticket(); },
      ghostSide: (line, price) => Bracket.ghost(R.pos, price),
    });
    chart.setFsTrade({ play: { on: () => !!(R && R.playing), toggle: () => { if (!R) return; R.playing = !R.playing; syncPlay(); }, next: () => { if (!R) return; R.playing = false; syncPlay(); stepBar(); } }, info: (n) => { const q = n * R.lot, px = R.px || R.base[Math.min(R.ci, R.to)].o; return { unit: R.crypto ? "contract" + (n > 1 ? "s" : "") : R.lot > 1 ? (n > 1 ? "lots" : "lot") : n > 1 ? "shares" : "share", need: px * q * R.mult * (R.isOpt || R.lot === 1 ? 1 : 0.15), label: R.lot > 1 ? `${q} qty (lot ${R.lot})` : "" }; },
      buy: (n) => { if (R.ci > R.to) return "Replay finished"; const px = R.px || R.base[R.ci].o; R.t = R.t || R.base[R.ci].t; exec("B", n * R.lot, px, null, null); render(); return `✓ Bought ${n * R.lot} @ ${N.px(px)}`; },
      sell: (n) => { if (R.ci > R.to) return "Replay finished"; const px = R.px || R.base[R.ci].o; R.t = R.t || R.base[R.ci].t; exec("S", n * R.lot, px, null, null); render(); return `✓ Sold ${n * R.lot} @ ${N.px(px)}`; } });
    window.__pc = chart; R.plan = { sl: null, tp: null };
    const ov = N.load("pov", { ema: [20], vwap: R.intr, st: false, rsi: false }); R.ov = ov; applyOv();
    $$("#pinds button", el).forEach((b) => (b.onclick = () => { const i = b.dataset.i; if (i[0] === "e") { const n = +i.slice(1); ov.ema = ov.ema.includes(n) ? ov.ema.filter((x) => x !== n) : [...ov.ema, n]; } else ov[i] = !ov[i]; N.save("pov", ov); applyOv(); }));
    $$("#ptf button", el).forEach((b) => (b.onclick = () => setTf(R.intr ? +b.dataset.v : b.dataset.v)));
    $$("#ptabs button", el).forEach((b) => (b.onclick = () => { R.tab = b.dataset.t; dock(); }));
    $("#back", el).onclick = () => { if (R.trades.length || R.pos) report(true); else setup(); };
    $("#play", el).onclick = () => { R.playing = !R.playing; syncPlay(); };
    $("#step", el).onclick = () => { R.playing = false; syncPlay(); stepBar(); };
    const nd = $("#nday", el); nd && (nd.onclick = () => { const d0 = N.ymd(R.base[R.ci].t); let guard = 0; while (R.ci <= R.to && N.ymd(R.base[R.ci].t) === d0 && guard++ < 2000) tick(); render(); });
    $$("#spd button", el).forEach((b) => (b.onclick = () => { R.speed = +b.dataset.s; N.save("pspeed", R.speed); syncPlay(); }));
    $("#stopb", el).onclick = () => report(false);
    document.onkeydown = (e) => { if (App.cur !== "practice" || !R || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.code === "Space") { e.preventDefault(); R.playing = !R.playing; syncPlay(); } if (e.code === "ArrowRight") { R.playing = false; syncPlay(); stepBar(); } };
    chart.setDrawKey("p:" + R.sym); chart.setBars(R.disp); syncTf(); window.scrollTo(0, 0); quickBar(); if (cfg.autoplay) { cfg.autoplay = false; R.playing = true; const hn = $("#phint", el); hn && (hn.textContent = "The market is running. Buy or sell any time; PAUSE stops the clock."); } syncPlay(); ticket(); dock(); render(); loop();
  }
  // phone: Buy / Sell / Exit always under your thumb, right above the tab bar
  function quickBar() {
    const q = N.h(`<div class="p-quick"><button class="btn qb buy" data-q="B">BUY</button><div class="qp"><small id="qLot"></small><b id="qPx">-</b></div><button class="btn qb sell" data-q="S">SELL</button><button class="btn qb exit" data-q="X">EXIT</button></div>`);
    $(".p-run", el).appendChild(q);
    const px = () => R.px || R.base[Math.min(R.ci, R.to)].o;
    $$("[data-q]", q).forEach((b) => (b.onclick = () => { if (!R || R.ci > R.to) return N.toast("Replay finished");
      const k = b.dataset.q; if (k === "X") { if (!R.pos) return N.toast("No open position"); closeQty(Math.abs(R.pos.qty), px(), "Exit"); }
      else { R.t = R.t || R.base[R.ci].t; exec(k, R.qty || R.lot, px(), null, null); N.toast(`${k === "B" ? "Bought" : "Sold"} ${R.qty || R.lot} @ ${N.px(px())}`, "ok"); }
      render(); }));
  }
  // change candle size in the middle of a replay: rebuild finished candles, then replay the current one's sub-ticks quietly
  function setTf(tf) {
    if (!R || tf === R.tf) return; R.tf = tf; cfg.tf = R.intr ? tf : cfg.tf; N.save("pcfg2", cfg);
    const k = R.k; R.disp = N.aggregate(R.base.slice(0, R.ci), tf); R.snap = null; R.fresh = false; R.k = 0;
    for (let j = 0; j < k; j++) tick(true);
    chart.o.title = `${R.title} · ${tfName(tf)}`; chart.setBars(R.disp); syncTf(); render();
    N.toast(`Candles: ${tfName(tf)}`);
  }
  function syncTf() { $$("#ptf button", el).forEach((b) => b.classList.toggle("on", String(b.dataset.v) === String(R.tf))); $("#pTf", el).textContent = tfName(R.tf); }
  function applyOv() { chart.setOverlays({ ema: R.ov.ema, vwap: R.ov.vwap, st: R.ov.st, rsi: R.ov.rsi });
    $$("#pinds button", el).forEach((b) => { const i = b.dataset.i; b.classList.toggle("on", i[0] === "e" ? R.ov.ema.includes(+i.slice(1)) : !!R.ov[i]); }); }
  function syncPlay() { if (!R || !el.querySelector("#play")) return; chart && chart.fsUpd && chart.fsUpd(); const pb = $("#play", el); pb.innerHTML = R.playing ? NIco.pause + "<span>PAUSE</span>" : NIco.play + "<span>PLAY</span>"; pb.setAttribute("aria-label", R.playing ? "Pause" : "Play"); pb.className = "btn pbtn " + (R.playing ? "pause" : "play");
    $$("#spd button", el).forEach((b) => b.classList.toggle("on", +b.dataset.s === R.speed)); }
  function stop() { cancelAnimationFrame(raf); raf = null; document.onkeydown = null; }
  function loop() {
    let last = performance.now(), acc = 0;
    const f = (now) => { raf = requestAnimationFrame(f); const dt = Math.min(0.25, (now - last) / 1000); last = now;
      if (!R || !R.playing || App.cur !== "practice") return;
      acc += dt * R.speed * 4; let n = 0; while (acc >= 1 && n < 400) { acc -= 1; n++; if (!tick()) break; }
      if (n) render(); };
    raf = requestAnimationFrame(f);
  }
  // price path inside one candle: open → low/high → high/low → close
  const path = (b) => (b.c >= b.o ? [b.o, b.l, b.h, b.c] : [b.o, b.h, b.l, b.c]);
  function stepBar() { const ci = R.ci; let g = 0; while (R.ci === ci && g++ < 10) if (!tick()) break; render(); }
  // one sub-tick of the replay; quiet = rebuild only (no fills, no time moving forward)
  function tick(quiet) {
    if (R.ci > R.to) { if (R.playing) { R.playing = false; syncPlay(); setTimeout(() => report(false), 300); } return false; }
    const b = R.base[R.ci], P = path(b), px = P[R.k], partial = { t: b.t, o: b.o, h: Math.max(b.o, ...P.slice(0, R.k + 1)), l: Math.min(b.o, ...P.slice(0, R.k + 1)), c: px, v: (b.v || 0) * ((R.k + 1) / 4) };
    const D = R.disp; if (R.snap) D[D.length - 1] = R.snap; else if (R.fresh) D.pop();
    const key = bucket(b.t), lastD = D[D.length - 1];
    if (lastD && lastD.t === key) { R.snap = { ...lastD }; R.fresh = false; D[D.length - 1] = { t: lastD.t, o: lastD.o, h: Math.max(lastD.h, partial.h), l: Math.min(lastD.l, partial.l), c: partial.c, v: lastD.v + partial.v }; }
    else { R.snap = null; R.fresh = true; D.push({ ...partial, t: key }); }
    R.px = px; R.t = b.t;
    if (!quiet) fills(px, R.k === 0);
    R.k++; if (R.k > 3) { R.k = 0; R.ci++; R.snap = null; R.fresh = false; if (!quiet) R.eq.push(equity()); }
    return true;
  }
  // price rounding: crypto / FX use their own tick (FX has 5 decimals), NSE the 0.05 tick
  const tk = (p) => (R && R.crypto ? Crypto.tk(R.sym, p) : N.tick(p));
  const bucket = (t) => { const tf = R.tf; if (tf === "D") return t; if (tf === "W") { const d = new Date(t), wd = (d.getUTCDay() + 6) % 7; return t - wd * 864e5; }
    const off = R.crypto ? 0 : 555, day = Math.floor(t / 864e5) * 864e5, m = (t - day) / 6e4 - off; return day + (off + Math.floor(m / tf) * tf) * 6e4; };
  const equity = () => R.cash + (R.pos ? (R.px - R.pos.avg) * R.pos.qty * (R.pos.side === "B" ? 1 : -1) * R.mult : 0);
  const fee = (v) => R && R.crypto ? v * R.mult * Crypto.feeRate(R.sym) : R && R.isOpt ? 20 + v * 0.0012 : Math.min(20, v * 0.0003) + v * (R && R.lot > 1 ? 0.0001 : 0.00035);
  const sideName = (s) => (s === "B" ? "Buy" : "Sell"), typeName = { MKT: "Market", LMT: "Limit", SLM: "Stop (SL-M)" };
  // pending orders: Limit buys fill at/below price, Limit sells at/above. Stop buys trigger at/above, Stop sells at/below.
  function fills(px, gap) {
    for (const o of R.orders.slice()) {
      const hit = o.type === "LMT" ? (o.side === "B" ? px <= o.price : px >= o.price) : (o.side === "B" ? px >= o.price : px <= o.price);
      if (!hit) continue; R.orders = R.orders.filter((x) => x !== o);
      exec(o.side, o.qty, gap ? px : o.price, o.sl, o.tp, `${typeName[o.type]} order filled`);
    }
    const p = R.pos; if (!p) return; const long = p.side === "B";
    if (p.sl != null && (long ? px <= p.sl : px >= p.sl)) closeQty(p.qty, gap ? px : p.sl, "Stop loss");
    else if (p.tp != null && (long ? px >= p.tp : px <= p.tp)) closeQty(p.qty, gap ? px : p.tp, "Target");
  }
  // net an order into the position: same side adds, opposite side reduces, closes or reverses
  function exec(side, qty, price, sl, tp, why) {
    const p = R.pos;
    if (p && p.side !== side) { const c = Math.min(qty, p.qty); closeQty(c, price, why || "Opposite order"); qty -= c; if (qty <= 0) return; }
    const idx = R.ci; if (idx - R.habits.lastLossAt <= 3) { R.habits.revenge++; coach("You jumped back in right after a loss. Take a breath: revenge trades are how small losses grow.", "warn"); }
    R.cash -= fee(price * qty);
    if (R.pos) { const q = R.pos; q.avg = (q.avg * q.qty + price * qty) / (q.qty + qty); q.qty += qty; if (sl != null) q.sl = sl, q.hadSL = true; if (tp != null) q.tp = tp; }
    else { R.pos = { side, qty, avg: price, sl: sl ?? null, tp: tp ?? null, sl0: sl ?? null, tp0: tp ?? null, i: idx, t: R.t, hadSL: sl != null, widened: 0, mult: R.mult, rev: idx - R.habits.lastLossAt <= 3 }; }
    R.plan = { sl: null, tp: null };
    if (R.pos.sl == null) setTimeout(() => { if (R && R.pos && R.pos.sl == null) coach("No stop loss yet. Drag the gold entry line down (for a buy) to set one.", "warn"); }, 1200);
    if (why) coach(why + ".");
    flash(side === "B" ? "BUY" : "SELL", side === "B" ? "pos" : "neg"); lines(); ticket(); dock();
  }
  function closeQty(qty, price, reason) {
    const p = R.pos; if (!p) return; qty = Math.min(qty, p.qty);
    const pnl = (price - p.avg) * qty * (p.side === "B" ? 1 : -1) * R.mult; R.cash += pnl - fee(price * qty);
    R.trades.unshift({ side: p.side, qty, entry: p.avg, exit: price, pnl, reason, i1: p.i, i2: R.ci, t1: p.t, t: R.t, hadSL: p.hadSL, widened: p.widened });
    window.Coach && Coach.add(coachRec(p, qty, price, pnl, reason), { pause: () => { if (R) { R.playing = false; syncPlay(); } } });
    window.Journal && Journal.add({ src: "Replay", sym: R.title, side: p.side, qty, entry: p.avg, exit: price, pnl, fees: fee(p.avg * qty) + fee(price * qty), sl: p.sl0 ?? p.sl, tp: p.tp0 ?? p.tp, tIn: p.t, tOut: R.t, reason, hadSL: p.hadSL });
    if (!p.hadSL) R.habits.noSL++; if (pnl < 0) R.habits.lastLossAt = R.ci;
    p.qty -= qty; if (p.qty <= 0) R.pos = null;
    flash(N.srs(pnl), pnl >= 0 ? "pos" : "neg");
    coach(pnl >= 0 ? (reason === "Target" ? "Target hit. You planned the trade and the plan worked. 🎯" : "Profit booked. Nice.") : reason === "Stop loss" ? "Stopped out. That's fine: a small planned loss is part of the game." : "Loss booked.", pnl >= 0 ? "ok" : "");
    lines(); ticket(); dock();
  }
  const close = (price, reason) => R.pos && closeQty(R.pos.qty, price, reason);
  // what the trade looked like while it was open (best / worst / close P&L of every candle), for the coach's what-ifs.
  // Only candles that have already played are used, so nothing about the future of the replay leaks out.
  function coachRec(p, qty, price, pnl, reason) {
    const s = p.side === "B" ? 1 : -1, m = qty * R.mult * s, path = [], end = Math.min(R.ci, R.to);
    for (let i = p.i; i <= end; i++) { const b = R.base[i], live = i === R.ci; const hi = live ? R.px : b.h, lo = live ? R.px : b.l, c = live ? R.px : b.c;
      const a = (hi - p.avg) * m, z = (lo - p.avg) * m; path.push([Math.min(a, z), Math.max(a, z), (c - p.avg) * m]); }
    if (path.length) path[path.length - 1][2] = (price - p.avg) * m;
    return { src: "Replay", sym: R.title, side: p.side, qty, entry: p.avg, exit: price, pnl, fees: fee(p.avg * qty) + fee(price * qty), reason, hadSL: p.hadSL, sl0: p.sl0, tp0: p.tp0, widened: p.widened,
      revenge: !!p.rev, bars: end - p.i + 1, tIn: p.t, tOut: R.t, path, mult: R.mult, opt: !!R.isOpt, intr: R.intr };
  }
  // live Greeks of the option you are replaying (Black-Scholes from the real index minute and India VIX)
  function greeksUpd() {
    const box = $("#pGk", el); if (!box) return; const o = R && R.opt; if (!o) { box.innerHTML = ""; return; }
    const b = R.base[Math.min(R.ci, R.to)], S = b.u || b.c, t = o.daily ? Math.floor((R.t || b.t) / 864e5) * 864e5 + 929 * 6e4 : R.t || b.t, iv = Opt.ivAt(o.und, t);
    const g = NOpt.price(S, o.K, t, o.exp, iv, o.type), left = Math.max(0, o.exp - t) / 864e5, p = R.pos, q = p ? p.qty * (p.side === "B" ? 1 : -1) : 0;
    const html = `<div class="gk-card"><div class="k">Greeks · live</div><div class="gk-grid"><div><small>Delta</small><b>${g.d.toFixed(2)}</b></div><div><small>Theta /day</small><b class="neg">${g.th.toFixed(1)}</b></div><div><small>Gamma</small><b>${g.g.toFixed(4)}</b></div><div><small>Vega</small><b>${g.vg.toFixed(1)}</b></div><div><small>IV</small><b>${(NOpt.smile(iv, S, o.K) * 100).toFixed(1)}%</b></div><div><small>Expiry in</small><b>${left >= 1 ? left.toFixed(1) + "d" : Math.round(left * 24 * 60) + "m"}</b></div></div>
      ${p ? `<div class="gk-pos">Your position: <b>${q > 0 ? "+" : ""}${Math.round(q * g.d)}</b> delta (moves like ${Math.abs(Math.round(q * g.d))} ${N.esc(o.und)} units) · time decay <b class="${N.cls(q * g.th)}">${N.srs(q * g.th)}</b> a day</div>` : `<div class="gk-pos">θ is what one unit loses to time each day if nothing else moves.</div>`}</div>`;
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
  }
  function setLevel(kind, price) {
    const p = R.pos; if (!p) return; const err = Bracket.check(p, kind, price, R.px); if (err) return N.toast(err, "err");
    if (kind === "sl" && p.sl != null && (p.side === "B" ? price < p.sl : price > p.sl)) { p.widened++; R.habits.widened++; coach("You moved your stop loss further away. That turns a small loss into a big one. Most losing traders do exactly this.", "warn"); }
    if (kind === "sl") p.hadSL = true; if (p[kind + "0"] == null) p[kind + "0"] = price; p[kind] = price; lines(); ticket(); dock();
  }
  function flash(text, cls) { N.floatNum($("#pPL", el), text, cls); }
  function coach(msg, cls = "") { const c = $("#coachMsg", el); if (!c) return; c.textContent = msg; const box = $("#coach", el); box.className = "card coach " + cls; box.classList.remove("pop"); void box.offsetWidth; box.classList.add("pop"); }
  function lines() {
    if (!chart || !R) return; const L = Bracket.lines(R.pos, R.px);
    for (const o of R.orders) L.push({ id: "o:" + o.id, price: o.price, color: "#facc15", draggable: true, dash: true, label: `${sideName(o.side)} ${o.type === "LMT" ? "limit" : "stop"} ${o.qty} · drag to move` });
    if (R.plan.sl != null) L.push({ id: "psl", price: R.plan.sl, color: "#f05252", draggable: true, dash: true, label: "Planned SL" });
    if (R.plan.tp != null) L.push({ id: "ptp", price: R.plan.tp, color: "#22c55e", draggable: true, dash: true, label: "Planned target" });
    chart.setLines(L);
    const m = [], D = R.disp, find = (i) => { const t = bucket(R.base[Math.min(i, R.base.length - 1)].t); for (let k = D.length - 1; k >= 0; k--) if (D[k].t === t) return k; return -1; };
    for (const t of R.trades.slice(0, 30)) { const a = find(t.i1), b = find(t.i2); if (a >= 0) m.push({ i: a, side: t.side }); if (b >= 0) m.push({ i: b, side: t.side === "B" ? "S" : "B", text: N.srs(t.pnl) }); }
    if (R.pos) { const a = find(R.pos.i); if (a >= 0) m.push({ i: a, side: R.pos.side }); }
    chart.setMarkers(m);
    $("#phint", el).innerHTML = R.pos ? "Drag the <b class='am'>gold entry line</b> down for a stop loss or up for a target. Drag red/green lines to adjust." : R.orders.length ? "Drag a dashed order line to change its price." : "Space = play/pause · → = one candle · scroll to zoom · drag to move";
  }
  function render() {
    if (!R || !chart) return;
    chart.setBars(R.disp, true); lines();
    const t = R.t || R.base[R.from].t; $("#pDate", el).textContent = R.blind ? "· hidden day" : "· " + N.fmtDate(t, true); $("#pClock", el).textContent = R.intr ? N.fmtTime(t) : ""; const qp = $("#qPx", el); if (qp) { const v = N.px(R.px || R.base[Math.min(R.ci, R.to)].o); if (qp.textContent !== v) qp.textContent = v; const ql = $("#qLot", el), lt = R.pos ? `${R.pos.side === "B" ? "Long" : "Short"} ${R.pos.qty}` : `${R.qty || R.lot} qty`; if (ql.textContent !== lt) ql.textContent = lt; }
    $("#prog", el).style.width = ((R.ci - R.from) / (R.to - R.from + 1)) * 100 + "%";
    const net = equity() - N.CAPITAL, pl = $("#pPL", el); pl.textContent = N.srs(net); pl.className = N.cls(net);
    const s = Acct.stats(R.trades); $("#pN", el).textContent = s.n; $("#pW", el).textContent = s.n ? s.win.toFixed(0) + "%" : "-";
    $("#eq", el).innerHTML = R.eq.length > 2 ? N.spark(R.eq.filter((_, i) => i % Math.ceil(R.eq.length / 200) === 0).concat(equity()), 260, 40) : "";
    $$(".livepl", el).forEach((x) => { if (!R.pos) return; const v = (R.px - R.pos.avg) * R.pos.qty * (R.pos.side === "B" ? 1 : -1); x.textContent = N.srs(v * R.mult); x.className = "livepl " + N.cls(v); });
    $$(".ltpx", el).forEach((x) => (x.textContent = N.px(R.px || R.base[R.from].o)));
    greeksUpd();
  }
  // order ticket: always available, even with an open position (a Sell reduces / closes / reverses a long)
  function ticket() {
    const t = $("#pTicket", el); if (!t || !R) return; const px = R.px || R.base[R.from].o, side = R.side, p = R.pos, ty = R.otype;
    const unit = tk(px * (R.intr ? 0.002 : 0.02));
    if (ty !== "MKT" && R.oprice == null) R.oprice = tk(ty === "LMT" ? (side === "B" ? px - unit : px + unit) : side === "B" ? px + unit : px - unit);
    const hint = p && p.side !== side ? `<div class="note am">This ${sideName(side).toLowerCase()} order will reduce or close your ${p.side === "B" ? "long" : "short"} of ${p.qty}.</div>` : "";
    t.innerHTML = `<div class="bs ${side === "B" ? "buy" : "sell"}"><button data-s="B">BUY</button><button data-s="S">SELL</button></div>
      <div class="tk-sym"><b>${R.title}</b> <span class="ltpx mono">${N.px(px)}</span></div>
      <label>Order type</label><div class="seg sm full" id="oty">${Object.entries(typeName).map(([k, n]) => `<button data-t="${k}" class="${k === ty ? "on" : ""}">${n}</button>`).join("")}</div>
      ${ty !== "MKT" ? `<label>${ty === "LMT" ? "Limit price" : "Trigger price"}</label><input id="opx" type="number" step="${R.crypto ? Math.pow(10, -(Crypto.LIST[R.sym].dp || 2)) : 0.05}" value="${R.oprice}">` : ""}
      <label>${R.crypto ? `Contracts (1 = ${Crypto.LIST[R.sym].cs} ${Crypto.LIST[R.sym].unit})` : R.lot > 1 ? `Lots (${R.lot} units each)` : "Quantity"}</label><div class="stepper"><button data-q="-">−</button><input id="pq" type="number" value="${R.lot > 1 ? R.qty / R.lot : R.qty}" min="1"><button data-q="+">+</button></div>
      <div class="pl2"><button class="chip ${R.plan.sl != null ? "r" : ""}" id="pSL">${R.plan.sl != null ? "SL " + N.px(R.plan.sl) + " ✕" : "+ Stop loss"}</button><button class="chip ${R.plan.tp != null ? "g" : ""}" id="pTP">${R.plan.tp != null ? "Target " + N.px(R.plan.tp) + " ✕" : "+ Target"}</button></div>
      ${hint}
      <button class="btn big full ${side === "B" ? "buy" : "sell"}" id="place">${ty === "MKT" ? `${sideName(side)} at market` : `Place ${sideName(side).toLowerCase()} ${ty === "LMT" ? "limit" : "stop"} order`}</button>
      ${p ? `<div class="two" style="margin-top:8px"><button class="btn sm danger" id="xall">Exit all</button>${p.qty >= 2 * (R.lot > 1 ? R.lot : 1) ? `<button class="btn sm" id="xhalf">Exit half</button>` : ""}<button class="btn sm" id="rev">Reverse</button></div>` : ""}<div id="pGk"></div>`; greeksUpd();
    const q = $("#pq", t), getQ = () => Math.max(1, Math.round(+q.value || 1)) * (R.lot > 1 ? R.lot : 1);
    q.oninput = () => (R.qty = getQ());
    $$(".bs button", t).forEach((b) => (b.onclick = () => { R.side = b.dataset.s; R.plan = { sl: null, tp: null }; R.oprice = null; ticket(); lines(); }));
    $$("#oty button", t).forEach((b) => (b.onclick = () => { R.otype = b.dataset.t; R.oprice = null; ticket(); }));
    const op = $("#opx", t); op && (op.oninput = () => (R.oprice = tk(+op.value)));
    $$("[data-q]", t).forEach((b) => (b.onclick = () => { const step = R.lot > 1 || R.crypto ? 1 : Math.max(1, Math.round((+q.value || 1) * 0.1)); q.value = Math.max(1, (+q.value || 1) + (b.dataset.q === "+" ? step : -step)); R.qty = getQ(); }));
    const ref = () => (ty === "MKT" ? px : R.oprice);
    $("#pSL", t).onclick = () => { R.plan.sl = R.plan.sl != null ? null : tk(side === "B" ? ref() - unit : ref() + unit); ticket(); lines(); };
    $("#pTP", t).onclick = () => { R.plan.tp = R.plan.tp != null ? null : tk(side === "B" ? ref() + unit * 2 : ref() - unit * 2); ticket(); lines(); };
    $("#place", t).onclick = () => { if (R.ci > R.to) return N.toast("Replay finished", "err"); R.qty = getQ(); R.px = R.px || px; R.t = R.t || R.base[R.ci].t;
      const e0 = ty === "MKT" ? R.px : R.oprice;
      if (R.plan.sl != null) { const e = Bracket.check({ side }, "sl", R.plan.sl, e0); if (e) return N.toast(e, "err"); }
      if (R.plan.tp != null) { const e = Bracket.check({ side }, "tp", R.plan.tp, e0); if (e) return N.toast(e, "err"); }
      if (ty === "MKT") { exec(side, R.qty, R.px, R.plan.sl, R.plan.tp); render(); return; }
      if (!(R.oprice > 0)) return N.toast("Enter a price", "err");
      if (ty === "LMT" && (side === "B" ? R.oprice >= R.px : R.oprice <= R.px)) return N.toast(`A ${sideName(side).toLowerCase()} limit must be ${side === "B" ? "below" : "above"} the current price. Use Market to trade now.`, "err");
      if (ty === "SLM" && (side === "B" ? R.oprice <= R.px : R.oprice >= R.px)) return N.toast(`A ${sideName(side).toLowerCase()} stop must be ${side === "B" ? "above" : "below"} the current price.`, "err");
      R.orders.push({ id: R.oid++, side, type: ty, price: R.oprice, qty: R.qty, sl: R.plan.sl, tp: R.plan.tp, at: R.t });
      coach(`${typeName[ty]} order placed. Drag its dashed line to change the price.`); R.plan = { sl: null, tp: null }; R.oprice = null; R.tab = "ord"; lines(); ticket(); dock(); };
    if (p) { $("#xall", t).onclick = () => { close(R.px, "Manual exit"); render(); }; $("#rev", t).onclick = () => { const q2 = p.qty, s2 = p.side === "B" ? "S" : "B"; exec(s2, q2 * 2, R.px, null, null, "Reversed"); render(); };
      const xh = $("#xhalf", t); xh && (xh.onclick = () => { const u = R.lot > 1 ? R.lot : 1; closeQty(Math.max(u, Math.floor(p.qty / 2 / u) * u), R.px, "Partial exit"); render(); }); }
  }
  // dock under the chart: Position | Orders | Trade history
  function dock() {
    const d = $("#pDock", el); if (!d || !R) return; const p = R.pos;
    $$("#ptabs button", el).forEach((b) => b.classList.toggle("on", b.dataset.t === R.tab));
    $("#nOrd", el).textContent = R.orders.length ? `(${R.orders.length})` : ""; $("#nTr", el).textContent = R.trades.length ? `(${R.trades.length})` : "";
    if (R.tab === "pos") d.innerHTML = p ? `<table class="tbl"><tr><th class="l">Side</th><th>Qty</th><th>Avg price</th><th>LTP</th><th>Stop loss</th><th>Target</th><th>P&L</th><th></th></tr>
        <tr><td class="l"><b class="${p.side === "B" ? "pos" : "neg"}">${p.side === "B" ? "LONG" : "SHORT"}</b></td><td>${p.qty}${R.lot > 1 ? ` <small>(${p.qty / R.lot} lot)</small>` : ""}</td><td>${N.px(p.avg)}</td><td class="ltpx">${N.px(R.px)}</td>
        <td>${p.sl != null ? N.px(p.sl) : '<span class="am">none</span>'}</td><td>${p.tp != null ? N.px(p.tp) : "-"}</td><td><b class="livepl"></b></td><td><button class="btn sm danger" data-x="1">Exit</button></td></tr></table>`
      : `<div class="empty">No open position. Use the ticket on the right: Buy or Sell, at market or with a limit / stop order.</div>`;
    else if (R.tab === "ord") d.innerHTML = R.orders.length ? `<table class="tbl"><tr><th class="l">Side</th><th class="l">Type</th><th>Qty</th><th>Price</th><th>SL</th><th>Target</th><th></th></tr>${R.orders.map((o) => `<tr><td class="l"><b class="${o.side === "B" ? "pos" : "neg"}">${sideName(o.side).toUpperCase()}</b></td><td class="l">${typeName[o.type]}</td><td>${o.qty}</td><td>${N.px(o.price)}</td><td>${o.sl != null ? N.px(o.sl) : "-"}</td><td>${o.tp != null ? N.px(o.tp) : "-"}</td><td><button class="btn sm" data-c="${o.id}">Cancel</button></td></tr>`).join("")}</table>`
      : `<div class="empty">No pending orders. Pick Limit or Stop in the ticket to place one.</div>`;
    else d.innerHTML = R.trades.length ? `<table class="tbl"><tr><th class="l">#</th><th class="l">Side</th><th>Qty</th><th>Entry</th><th>Exit</th><th class="l">Exit by</th><th>${R.intr ? "Time" : "Date"}</th><th>P&L</th></tr>${R.trades.map((t, i) => `<tr><td class="l">${R.trades.length - i}</td><td class="l">${t.side === "B" ? "Long" : "Short"}</td><td>${t.qty}</td><td>${N.px(t.entry)}</td><td>${N.px(t.exit)}</td><td class="l">${t.reason}</td><td>${R.intr ? N.fmtTime(t.t) : N.fmtDay(t.t)}</td><td class="${N.cls(t.pnl)}">${N.srs(t.pnl)}</td></tr>`).join("")}</table>`
      : `<div class="empty">No closed trades yet.</div>`;
    const x = $("[data-x]", d); x && (x.onclick = () => { close(R.px, "Manual exit"); render(); });
    $$("[data-c]", d).forEach((b) => (b.onclick = () => { R.orders = R.orders.filter((o) => o.id !== +b.dataset.c); coach("Order cancelled."); lines(); dock(); }));
    render();
  }
  function trList() { dock(); }

  // ---------------- report ----------------
  function report(leaving) {
    if (!R) return; R.playing = false; syncPlay();
    if (R.pos) close(R.px, "Session end");
    const s = Acct.stats(R.trades), H = R.habits, net = equity() - N.CAPITAL;
    let score = 100; score -= H.noSL * 15; score -= H.widened * 15; score -= H.revenge * 10; if (s.n > 25) score -= 15; if (s.n && s.avgL > s.avgW * 1.5) score -= 10; if (!s.n) score = 0;
    const grade = !s.n ? "-" : score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D";
    const tips = [];
    if (!s.n) tips.push("You didn't take a trade. That's allowed! Next time try one small trade with a stop loss.");
    if (H.noSL) tips.push(`${H.noSL} trade${H.noSL > 1 ? "s" : ""} had no stop loss. Always decide your exit before you enter.`);
    if (H.widened) tips.push(`You moved a stop loss further away ${H.widened} time${H.widened > 1 ? "s" : ""}. Move stops only to lock profit, never to "give it room".`);
    if (H.revenge) tips.push(`${H.revenge} revenge trade${H.revenge > 1 ? "s" : ""} right after a loss. Pause after a loss.`);
    if (s.n > 25) tips.push("That's a lot of trades. Charges add up fast, and more trades rarely means more profit.");
    if (s.n && s.avgL > s.avgW) tips.push(`Your average loss (${N.rs(s.avgL)}) is bigger than your average win (${N.rs(s.avgW)}). Aim for targets at least as big as your stop.`);
    if (s.n && !tips.length) tips.push("Clean session: every trade had a plan. Keep doing exactly this.");
    if (s.n) { const hist = N.load("practiceHist", []); hist.unshift({ at: N.nowIST(), what: R.what, n: s.n, win: s.win, net, grade }); N.save("practiceHist", hist.slice(0, 50)); }
    const m = N.modal(`<div class="report"><div class="k">Practice report · ${N.esc(R.what)}${R.blind ? ` (it was ${N.fmtDate(N.dayMs(R.crypto ? cfg.cday : cfg.day), true)})` : ""}</div>
      <div class="rep-top"><div class="gwrap"><div class="grade big g${grade}">${grade}</div><small>Habit grade</small></div><div><div class="k">Result</div><div class="big-v ${N.cls(net)}">${N.srs(net)}</div><div class="note">${s.n} trade${s.n === 1 ? "" : "s"} · win rate ${s.n ? s.win.toFixed(0) + "%" : "-"} · profit factor ${s.n ? (isFinite(s.pf) ? s.pf.toFixed(2) : "∞") : "-"}</div></div></div>
      <div class="eqbig">${R.eq.length > 2 ? N.spark(R.eq.filter((_, i) => i % Math.ceil(R.eq.length / 300) === 0), 520, 90) : ""}</div>
      <div class="k">Coach notes <small class="note">(the grade is for your habits, not your profit)</small></div><ul class="tips">${tips.map((t) => `<li>${t}</li>`).join("")}</ul>
      ${R.trades.length ? `<table class="tbl"><tr><th class="l">#</th><th>Side</th><th>Qty</th><th>Entry</th><th>Exit</th><th class="l">Exit by</th><th>P&L</th></tr>${R.trades.slice().reverse().map((t, i) => `<tr><td class="l">${i + 1}</td><td>${t.side === "B" ? "Long" : "Short"}</td><td>${t.qty}</td><td>${N.px(t.entry)}</td><td>${N.px(t.exit)}</td><td class="l">${t.reason}</td><td class="${N.cls(t.pnl)}">${N.srs(t.pnl)}</td></tr>`).join("")}</table>` : ""}
      <div class="two"><button class="btn primary" id="again">↻ Replay the same ${R.intr ? "day" : "period"}</button><button class="btn" id="newp">Pick another</button>${leaving ? "" : `<button class="btn ghost" id="keep">Keep looking at the chart</button>`}</div></div>`, { cls: "wide", onClose: leaving ? () => setup() : null });
    $("#again", m.el).onclick = () => { m.close(); start(); };
    $("#newp", m.el).onclick = () => { m.close(); setup(); };
    const k = $("#keep", m.el); k && (k.onclick = () => m.close());
    if (s.n) Learn.afterTrade && Learn.afterTrade();
  }
})();

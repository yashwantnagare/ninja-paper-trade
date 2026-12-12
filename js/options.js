// Options: option chain for indices and F&O stocks, live paper trading in options, and option prices on past days.
// There is no free archive of past option prices, so premiums are CALCULATED (Black-Scholes) from the real underlying
// price, India VIX (indices) or the stock's own recent volatility, and the exact time left to expiry.
(function () {
  const { $, $$ } = N, O = NOpt, DAY = 864e5;
  const meta = N.load("optMeta", {}); // sym -> {und, K, type, exp}
  const Opt = (window.Opt = { meta });
  Opt.meta = meta; Opt.is = (s) => !!meta[s];
  Opt.UNDS = ["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY"];
  Opt.stocks = () => Object.keys(window.NFO || {}).filter((s) => Feed.P[s]);
  Opt.spec = (und) => O.spec(und, Feed.ltp(und), window.NFO);
  Opt.exps = (und, t, n) => O.expiries(und, t, n, N.HOLIDAYS);

  // implied volatility. Indices: India VIX of that day (or live). Stocks: last 30 days of real closes.
  const vixD = () => N.dailyLong("INDIAVIX");
  const vixAt = (t) => { const d = vixD(); let lo = 0, hi = d.length - 1; if (t >= d[hi].t) return d[hi].c; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m].t <= t) lo = m; else hi = m; } return d[lo].c; };
  const ivCache = {};
  Opt.ivAt = (und, t) => {
    if (O.SPEC[und]) return O.atmIV(und, t >= N.nowIST() - DAY ? Feed.ltp("INDIAVIX") || vixAt(t) : vixAt(t));
    const day = Math.floor(t / DAY), k = und + day + ":" + N.dailyLong(und).length; if (ivCache[k]) return ivCache[k];
    const d = N.dailyLong(und), closes = []; for (const b of d) { if (b.t > t) break; closes.push(b.c); }
    return (ivCache[k] = O.atmIV(und, 0, closes));
  };
  Opt.price = (und, K, type, exp, S, t) => O.price(S, K, t, exp, Opt.ivAt(und, t), type);

  // register an option contract as a paper-tradable instrument (works with the Trade screen, orders, SL/target)
  Opt.reg = (und, K, type, exp) => {
    const sym = O.symbol(und, K, type, exp);
    if (!meta[sym]) { meta[sym] = { und, K, type, exp }; N.save("optMeta", meta); }
    if (!Feed.P[sym]) {
      const now = N.nowIST(), S = Feed.ltp(und), d = N.daily(und), prevC = d.length > 1 ? (Feed.P[und].prev || d[d.length - 2].c) : S;
      const ltp = val(sym, S, now), prev = O.tick(Opt.price(und, K, type, exp, prevC, Math.min(now, exp) - DAY).p);
      Feed.P[sym] = { ltp, prev, o: prev, h: Math.max(ltp, prev), l: Math.min(ltp, prev), v: 0, asOf: Feed.P[und].asOf, vol: 0.05, opt: true };
    }
    return sym;
  };
  // live option prices from Dhan (only when "Start Live (Dhan).bat" runs during market hours); otherwise the formula
  Opt.live = {}; // und|exp -> {t, rows}
  const ymdE = (e) => new Date(e).toISOString().slice(0, 10);
  Opt.liveRow = (und, exp, K) => { const L = Opt.live[und + "|" + exp]; if (!L || Date.now() - L.t > 20000) return null; return L.rows[String(K)] || null; };
  Opt.fetchLive = async (und, exp) => {
    if (!Feed.dhan || !Feed.status().open) return null;
    try { const j = await Brokers.chain(und, ymdE(exp));
      if (!j.rows || !Object.keys(j.rows).length) return null; Opt.live[und + "|" + exp] = { t: Date.now(), rows: j.rows }; return j; } catch (e) { return null; }
  };
  // keep live prices for contracts you hold, even when the chain screen is closed
  setInterval(() => { if (!Feed.dhan || !Feed.status().open) return; const seen = new Set();
    for (const s of live()) { const m = meta[s]; if (!m) continue; const k = m.und + "|" + m.exp; if (seen.has(k)) continue; seen.add(k); Opt.fetchLive(m.und, m.exp); } }, 6000);
  const val = (sym, S, t) => { const m = meta[sym]; const lr = t < m.exp && Opt.liveRow(m.und, m.exp, m.K), lo = lr && lr[m.type === "CE" ? "ce" : "pe"]; if (lo && lo.ltp > 0) return O.tick(lo.ltp); if (t >= m.exp) return O.tick(Math.max(0.05, m.type === "CE" ? S - m.K : m.K - S)); return O.tick(Opt.price(m.und, m.K, m.type, m.exp, S, t).p); };
  Opt.value = (sym, S, t) => val(sym, S, t);
  // re-register contracts that still have open positions or orders after a reload
  const live = () => { const s = new Set(Object.keys(Acct.pos)); Acct.orders.forEach((o) => (o.status === "OPEN" || o.status === "AMO") && s.add(o.sym)); return s; };
  for (const s of live()) if (meta[s]) Opt.reg(meta[s].und, meta[s].K, meta[s].type, meta[s].exp);

  // every price update: option prices follow their underlying and the clock
  Feed.on(() => {
    const now = N.nowIST();
    for (const s in Feed.P) { const p = Feed.P[s]; if (!p.opt) continue; const m = meta[s], v = val(s, Feed.ltp(m.und), now);
      if (v !== p.ltp) { p.ltp = v; p.h = Math.max(p.h, v); p.l = Math.min(p.l, v); } }
  });

  // charts for an option: built from the underlying's real candles (1-minute days or daily)
  const baseBars = Feed.bars;
  Feed.bars = (s, tf) => {
    const m = meta[s]; if (!m) return baseBars(s, tf);
    const u = baseBars(m.und, tf).filter((b) => b.t <= m.exp && b.t >= m.exp - (typeof tf === "number" ? 20 : 120) * DAY);
    return O.optBars(u, m.K, m.type, m.exp, (t) => Opt.ivAt(m.und, t));
  };
  const baseLot = N.lot; N.lot = (s) => (meta[s] ? Opt.spec(meta[s].und).lot : baseLot(s));
  const baseName = N.name; N.name = (s) => (meta[s] ? `${baseName(meta[s].und)} ${meta[s].K} ${meta[s].type === "CE" ? "Call" : "Put"} · expiry ${O.expName(meta[s].exp)}` : baseName(s));
  // margin: buying an option needs the premium; selling one needs about 15% of the underlying value
  const baseMR = Acct.marginRate; Acct.marginRate = (s, product, side) => { const m = meta[s]; if (!m) return baseMR(s, product); if (side !== "S") return 1;
    return Math.max(1, (Feed.ltp(m.und) * 0.15) / Math.max(0.05, Feed.ltp(s))); };

  // ---------------- screen ----------------
  // two screens share this code: "options" = Trade tab (indices), "stocks" = Stocks tab (F&O stocks + all stocks)
  function screen(ID, MODE) {
  const STK = MODE === "stk";
  let el, S = { und: STK ? N.load("stkUnd", "HDFCBANK") : N.load("ocUnd", "NIFTY"), exp: null, n: 10, bk: N.load("ocBk", false), asOf: null, list: N.load("stkList", "fno"), q: "", pick: N.load("stkPick", "RELIANCE"), pq: 1, pp: "MIS" };
  let pChart = null;
  if (!STK && !Opt.UNDS.includes(S.und)) S.und = "NIFTY";
  App.register(ID, {
    mount(root) { el = root; draw(); Feed.on((ch) => { if (App.cur !== ID) return; if (STK && S.list === "all") { listPx(); pickLive(ch); return; } if (!S.asOf) refresh(); if (STK) listPx(); else ixPx(); });
      Acct.on(() => { if (App.cur === ID && STK && S.list === "all") pickPos(); }); },
    show(arg) { if (arg && arg.und) { S.und = arg.und; S.exp = null; S.asOf = null; } draw(); },
  });
  const can = (und) => (Opt.UNDS.includes(und) ? Ent.p.optIdx.includes(und) : Ent.p.optStocks);
  // ---- Stocks tab: list of F&O stocks / all stocks ----
  function stockList() {
    const fno = Opt.stocks(), all = N.STOCKS, q = S.q.trim().toUpperCase();
    let L = S.list === "fno" ? fno : all; if (q) L = L.filter((x) => x.includes(q) || N.name(x).toUpperCase().includes(q));
    return `<div class="seg full" id="stTab"><button data-l="fno" class="${S.list === "fno" ? "on" : ""}">F&O stocks <small>${fno.length}</small></button><button data-l="all" class="${S.list === "all" ? "on" : ""}">All stocks <small>${all.length}</small></button></div>
      <input id="stQ" placeholder="Search ${S.list === "fno" ? "F&O" : "all"} stocks…" value="${N.esc(S.q)}" autocomplete="off">
      <p class="note">${S.list === "fno" ? "Tap a stock to open its option chain." : "Tap a stock to see its chart and buy or sell shares."}</p>
      <div class="st-list" id="stL">${L.map((x) => `<button class="st-row ${(S.list === "fno" ? x === S.und : x === S.pick) ? "on" : ""}" data-s="${x}"><span><b>${x}</b><small>${N.esc(N.name(x))}</small></span><span class="r"><b data-p="${x}">${N.px(Feed.ltp(x))}</b><small data-c="${x}" class="${N.cls(Feed.chgPct(x))}">${N.pct ? N.pct(Feed.chgPct(x)) : Feed.chgPct(x).toFixed(2) + "%"}</small></span></button>`).join("") || `<div class="empty">No stock matches.</div>`}</div>`;
  }
  function listPx() { if (!el) return; $$("#stL [data-p]", el).forEach((b) => { const x = b.dataset.p; b.textContent = N.px(Feed.ltp(x)); const c = b.nextElementSibling; if (c) { const v = Feed.chgPct(x); c.className = N.cls(v); c.textContent = (v >= 0 ? "+" : "") + v.toFixed(2) + "%"; } }); }
  function wireList() {
    $$("#stTab button", el).forEach((b) => (b.onclick = () => { S.list = b.dataset.l; N.save("stkList", S.list); S.q = ""; draw(); }));
    const q = $("#stQ", el); q.oninput = () => { S.q = q.value; const c = q.selectionStart; $("#stLeft", el).innerHTML = stockList(); wireList(); const n = $("#stQ", el); n.focus(); n.setSelectionRange(c, c); };
    $$("#stL .st-row", el).forEach((b) => (b.onclick = () => { const x = b.dataset.s;
      if (S.list === "all") { S.pick = x; N.save("stkPick", x); draw(); if (innerWidth < 900) { const r = $("#stRight", el); r && r.scrollIntoView({ behavior: "smooth" }); } return; }
      S.und = x; S.exp = null; S.asOf = null; N.save("stkUnd", x); draw(); if (innerWidth < 900) { const r = $("#stRight", el); r && r.scrollIntoView({ behavior: "smooth" }); } }));
  }
  function draw() {
    if (pChart) { pChart.destroy(); pChart = null; }
    if (STK && S.list === "all") return drawPick();
    if (STK) { if (!Opt.stocks().includes(S.und)) S.und = Opt.stocks()[0]; }
    else if (!can(S.und)) S.und = "NIFTY";
    const now = S.asOf ? S.asOf + 930 * 6e4 : N.nowIST(), exps = Opt.exps(S.und, now, O.SPEC[S.und] ? 6 : 3), maxE = Ent.p.optExpiries;
    if (!S.exp || !exps.includes(S.exp)) S.exp = exps[0];
    const histDays = N.daily(S.und).map((b) => N.ymd(b.t)).slice(-260).reverse();
    el.innerHTML = `
      ${STK ? `<div class="st-head"><div><h1>Stocks</h1><p class="lead">F&O stocks with their option chains, and all ${N.STOCKS.length} NSE stocks.</p></div></div><div class="st-wrap"><div class="card st-left" id="stLeft">${stockList()}</div><div id="stRight">` : `<div class="st-head"><div><h1>Trade</h1><p class="lead">Index options: Nifty, Bank Nifty, Sensex and Fin Nifty. Tap a price to buy or sell, or open the chart.</p></div></div>`}
      ${!STK ? `<div class="ix-tiles" id="ocU">${Opt.UNDS.map((u) => { const c = Feed.chgPct(u); return `<button data-u="${u}" class="ix-tile ${u === S.und ? "on" : ""} ${c >= 0 ? "up" : "dn"}"><span class="ixn">${can(u) ? "" : "🔒 "}${N.name(u).replace("Nifty Fin Service", "Fin Nifty")}</span><b data-ip="${u}">${N.px(Feed.ltp(u))}</b><small data-ic="${u}" class="${N.cls(c)}">${c >= 0 ? "+" : ""}${c.toFixed(2)}%</small></button>`; }).join("")}</div>` : ""}
      <div class="oc-top card ${STK ? "" : "idx"}">
        <div class="oc-und">${STK ? `<label>Option chain</label><div class="st-title"><b>${S.und}</b><span>${N.esc(N.name(S.und))}</span></div>` : `<div class="st-title"><b>${N.name(S.und).replace("Nifty Fin Service", "Fin Nifty")}</b><span>option chain</span></div>`}
          <button class="btn sm" id="ocChart">📈 ${STK ? "Stock" : "Index"} chart</button></div>
        <div><label>Chain as of</label><select id="ocD"><option value="">Now (latest prices)</option>${histDays.slice(1).map((d) => `<option value="${d}" ${S.asOf && N.ymd(S.asOf) === d ? "selected" : ""}>${Ent.p.optHist ? "" : "🔒 "}${N.fmtDate(N.dayMs(d), true)} close</option>`).join("")}</select></div>
      </div>
      <div class="oc-sum" id="ocSum"></div>
      <div class="oc-box card"><div class="oc-exp"><label>Expiry</label><div class="seg sm" id="ocE">${exps.map((e, i) => `<button data-e="${e}" class="${e === S.exp ? "on" : ""}">${i >= maxE ? "🔒 " : ""}${O.expName(e)}</button>`).join("")}</div>
        ${window.Basket ? `<div class="seg sm" id="ocMode"><button data-v="0" class="${S.bk ? "" : "on"}">Single option</button><button data-v="1" class="${S.bk ? "on" : ""}">🧺 Basket</button></div>` : ""}</div>
      <div class="oc-wrap"><table class="oc" id="oc"></table></div><div id="ocBk"></div></div>
      <h2 class="sec">Your option positions</h2><div class="card" id="ocPos"></div>${App.adSlot()}${STK ? "</div></div>" : ""}`;
    $$(".adslot", el).forEach((x) => (x.onclick = () => Ent.showPlans()));
    if (STK) { wireList(); if (!Ent.p.optStocks) { const w = $(".oc-wrap", el); w.innerHTML = `<div class="jlock" style="position:static;padding:40px 20px"><b>🔒 Stock option chains are in Plus and Pro</b><p>Free covers Nifty options. Stock charts and share trading stay free.</p><button class="btn primary" id="ocUp">See plans</button></div>`; $("#ocUp", el).onclick = () => Ent.showPlans(); } }
    $("#ocChart", el).onclick = () => App.go("trade", { sym: S.und });
    $$("#ocU button", el).forEach((b) => (b.onclick = () => { const u = b.dataset.u; if (!can(u)) return App.premium("Bank Nifty, Sensex and Fin Nifty option chains are in Plus and Pro."); S.und = u; S.exp = null; N.save("ocUnd", u); draw(); }));
    $$("#ocE button", el).forEach((b, i) => (b.onclick = () => { if (i >= maxE) return App.premium("More expiries are in Plus and Pro."); S.exp = +b.dataset.e; draw(); }));
    $$("#ocMode button", el).forEach((b) => (b.onclick = () => { S.bk = b.dataset.v === "1"; N.save("ocBk", S.bk); if (S.bk && S.asOf) { S.asOf = null; S.exp = null; } draw(); }));
    $("#ocD", el).onchange = (e) => { const v = e.target.value; if (v && !Ent.p.optHist) { e.target.value = ""; return App.premium("Option chains on any past day are part of Pro."); } S.asOf = v ? N.dayMs(v) : null; S.exp = null; draw(); };
    refresh();
  }
  function ixPx() { $$("[data-ip]", el).forEach((b) => { const u = b.dataset.ip, c = Feed.chgPct(u); b.textContent = N.px(Feed.ltp(u)); const sm = $(`[data-ic="${u}"]`, el); if (sm) { sm.className = N.cls(c); sm.textContent = (c >= 0 ? "+" : "") + c.toFixed(2) + "%"; } }); }
  // ---- Stocks tab, "All stocks": the stock opens right here (chart + buy/sell), no page change ----
  function drawPick() {
    if (!N.STOCKS.includes(S.pick)) S.pick = N.STOCKS[0];
    const x = S.pick, fno = Opt.stocks().includes(x);
    el.innerHTML = `<div class="st-head"><div><h1>Stocks</h1><p class="lead">F&O stocks with their option chains, and all ${N.STOCKS.length} NSE stocks.</p></div></div>
      <div class="st-wrap"><div class="card st-left" id="stLeft">${stockList()}</div><div id="stRight">
        <div class="card pk-head"><div><div class="st-title"><b>${x}</b><span>${N.esc(N.name(x))}</span></div><div class="cp"><b id="pkPx"></b> <span id="pkCh"></span></div></div>
          <div class="grow"></div><div class="pk-btns">${fno ? `<button class="btn sm" id="pkOc">⛓ Option chain</button>` : ""}<button class="btn sm" id="pkFull">⤢ Full chart & tools</button></div></div>
        <div class="card pk-chart"><div class="chart" id="pkC"></div></div>
        <div class="card pk-buy">
          <div class="pk-row"><div><label>Quantity (shares)</label><div class="stepper"><button data-q="-">−</button><input id="pkQ" type="number" min="1" value="${S.pq}"><button data-q="+">+</button></div></div>
          <div><label>Product</label><div class="seg sm" id="pkP"><button data-p="MIS" class="${S.pp === "MIS" ? "on" : ""}">Intraday</button><button data-p="CNC" class="${S.pp === "CNC" ? "on" : ""}">Delivery</button></div></div></div>
          <div class="pk-go"><button class="btn big buy" id="pkB">BUY</button><div class="pk-need"><small>Money needed</small><b id="pkN"></b></div><button class="btn big sell" id="pkS">SELL</button></div>
          <div id="pkPos"></div>
        </div>${App.adSlot()}</div></div>`;
    wireList(); $$(".adslot", el).forEach((a) => (a.onclick = () => Ent.showPlans()));
    pChart = new NChart($("#pkC", el), {}); pChart.o.title = `${x} · 1D`; pChart.setOverlays({ ema: [20, 50], vwap: false, st: false, rsi: false }); pChart.setBars(Feed.bars(x, "D"));
    const Q = $("#pkQ", el), need = () => { S.pq = Math.max(1, +Q.value || 1); $("#pkN", el).textContent = N.rs(Feed.ltp(x) * S.pq * Acct.marginRate(x, S.pp, "B")); };
    $$("[data-q]", el).forEach((b) => (b.onclick = () => { Q.value = Math.max(1, (+Q.value || 1) + (b.dataset.q === "+" ? 1 : -1)); need(); })); Q.oninput = need;
    $$("#pkP button", el).forEach((b) => (b.onclick = () => { S.pp = b.dataset.p; $$("#pkP button", el).forEach((y) => y.classList.toggle("on", y === b)); need(); }));
    const place = (side) => Learn.gate(() => { const o = Acct.place({ sym: x, side, qty: S.pq, type: "MKT", product: S.pp });
      if (o) N.toast(`${Feed.status().open ? "" : "AMO placed · "}${side === "B" ? "Bought" : "Sold"} ${S.pq} ${x}`, "ok"); });
    $("#pkB", el).onclick = () => place("B"); $("#pkS", el).onclick = () => place("S");
    $("#pkFull", el).onclick = () => App.go("trade", { sym: x });
    const oc = $("#pkOc", el); oc && (oc.onclick = () => { S.list = "fno"; N.save("stkList", "fno"); S.und = x; S.exp = null; S.asOf = null; N.save("stkUnd", x); draw(); });
    need(); pickHead(); pickPos();
  }
  function pickHead() { const x = S.pick, p = $("#pkPx", el); if (!p) return; const P = Feed.P[x] || {}, c = P.prev ? P.ltp - P.prev : 0; p.textContent = N.px(Feed.ltp(x)); const ch = $("#pkCh", el); ch.className = N.cls(c); ch.textContent = `${c >= 0 ? "+" : ""}${N.px(c)} (${N.pct(Feed.chgPct(x))})`; }
  function pickLive(ch) { if (!pChart || !ch || !ch.includes(S.pick)) return; pChart.setBars(Feed.bars(S.pick, "D"), true); pickHead(); pickPos(); }
  function pickPos() { const box = $("#pkPos", el); if (!box) return; const x = S.pick, p = Acct.pos[x];
    if (!p) { box.innerHTML = `<p class="note">No position in ${x} yet. For stop loss, target and drawing tools, open "Full chart & tools".</p>`; return; }
    const l = Feed.ltp(x), pl = (l - p.avg) * p.qty * (p.side === "B" ? 1 : -1);
    box.innerHTML = `<div class="pk-pos"><span>${p.side === "B" ? "Holding" : "Short"} <b>${p.qty}</b> @ ${N.px(p.avg)}</span><b class="${N.cls(pl)}">${N.srs(pl)}</b><button class="btn sm danger" id="pkX">Exit</button></div>`;
    $("#pkX", box).onclick = () => Acct.exit(x, "Manual"); }
  function refresh() {
    if (!el || !$("#oc", el)) { positions(); return; }
    const t = S.asOf ? S.asOf + 930 * 6e4 : N.nowIST();
    const spot = S.asOf ? (N.daily(S.und).find((b) => b.t === S.asOf) || {}).c : Feed.ltp(S.und); if (!spot) return;
    const sp = Opt.spec(S.und), atm = O.atmStrike(spot, sp.step), iv = Opt.ivAt(S.und, t), dte = Math.max(0, (S.exp - t) / DAY);
    const g = (K, ty) => { const r = O.price(spot, K, t, S.exp, iv, ty), lr = !S.asOf && Opt.liveRow(S.und, S.exp, K), lo = lr && lr[ty === "CE" ? "ce" : "pe"];
      if (lo && lo.ltp > 0) return { p: O.tick(lo.ltp), d: lo.d != null ? lo.d : r.d, iv: lo.iv ? lo.iv / 100 : O.smile(iv, spot, K), th: lo.th != null ? lo.th : r.th, live: true };
      return { p: O.tick(r.p), d: r.d, iv: O.smile(iv, spot, K), th: r.th }; };
    if (!S.asOf && Feed.dhan && Feed.status().open && (!S.lt || Date.now() - S.lt > 3000)) { S.lt = Date.now(); Opt.fetchLive(S.und, S.exp).then((j) => j && App.cur === ID && refresh()); }
    const isLive = !S.asOf && !!Opt.liveRow(S.und, S.exp, atm);
    $("#ocSum", el).innerHTML = `<div><small>${N.esc(N.name(S.und))}${S.asOf ? " close" : ""}</small><b>${N.px(spot)}</b></div><div><small>ATM IV</small><b>${(iv * 100).toFixed(1)}%</b></div>
      <div><small>Days to expiry</small><b>${dte < 1 ? (dte * 24).toFixed(1) + " h" : dte.toFixed(1)}</b></div><div><small>Lot size</small><b>${sp.lot}</b></div><div><small>Strike gap</small><b>${sp.step}</b></div><div><small>Prices</small><b class="${isLive ? "pos" : ""}">${isLive ? "● LIVE" : S.asOf ? "Past day" : Feed.status().open ? "Market" : "Last close"}</b></div>
      ${S.asOf ? `<div class="oc-hist">Past day view · <button class="btn sm" id="ocBack">Back to now</button>${Opt.UNDS.includes(S.und) && N.intraDays(S.und).includes(N.ymd(S.asOf)) ? ` <button class="btn sm primary" id="ocRep">⏪ Replay this day with options</button>` : ""}</div>` : ""}`;
    const bkOn = S.bk && !S.asOf && !!window.Basket;
    const sm = innerWidth <= 820, rows = []; for (let k = -S.n; k <= S.n; k++) rows.push(atm + k * sp.step);
    $("#oc", el).innerHTML = `<thead><tr><th colspan="${sm ? 2 : 4}" class="ce">CALLS (CE)</th><th class="k">Strike<small class="kexp">${O.expName(S.exp)}</small></th><th colspan="${sm ? 2 : 4}" class="pe">PUTS (PE)</th></tr>
      <tr><th class="hm">Theta</th><th>Delta</th><th class="hm">IV</th><th>LTP</th><th></th><th>LTP</th><th class="hm">IV</th><th>Delta</th><th class="hm">Theta</th></tr></thead><tbody>${rows.map((K) => {
        const c = g(K, "CE"), p = g(K, "PE"), itmC = K < spot, itmP = K > spot;
        return `<tr class="${K === atm ? "atm" : ""}"><td class="hm ${itmC ? "itm" : ""}">${c.th.toFixed(1)}</td><td class="${itmC ? "itm" : ""}">${c.d.toFixed(2)}</td><td class="hm ${itmC ? "itm" : ""}">${(c.iv * 100).toFixed(1)}</td>
          <td class="ltp ${itmC ? "itm" : ""}" data-k="${K}" data-t="CE"><b>${N.px(c.p)}</b><span class="bsx"><i data-sd="B">B</i><i data-sd="S">S</i></span></td>
          <td class="k">${K}${K === atm ? "<small>ATM</small>" : ""}</td>
          <td class="ltp ${itmP ? "itm" : ""}" data-k="${K}" data-t="PE"><b>${N.px(p.p)}</b><span class="bsx"><i data-sd="B">B</i><i data-sd="S">S</i></span></td>
          <td class="hm ${itmP ? "itm" : ""}">${(p.iv * 100).toFixed(1)}</td><td class="${itmP ? "itm" : ""}">${p.d.toFixed(2)}</td><td class="hm ${itmP ? "itm" : ""}">${p.th.toFixed(1)}</td></tr>`; }).join("")}</tbody>`;
    // basket mode: a tap adds a leg (B / S on hover picks the side); the basket and its payoff sit under the chain
    const ctx = { und: S.und, exp: S.exp, S: spot, t, lot: sp.lot, step: sp.step, atm, iv, span: S.n, px: (K, ty) => g(K, ty).p,
      chain: () => $("#oc", el), widen: (n) => { S.n = Math.min(25, Math.max(S.n, n)); refresh(); }, redraw: () => setTimeout(refresh, 50) };
    $$("#oc td.ltp", el).forEach((td) => (td.onclick = (e) => { const sd = e.target.dataset.sd; if (S.asOf) return N.toast("This is a past day. Use Replay to trade it, or go back to now.", "err");
      if (bkOn) return Basket.liveAdd(ctx, +td.dataset.k, td.dataset.t, sd); ticket(+td.dataset.k, td.dataset.t, sd || "B"); }));
    const bb = $("#ocBk", el);
    if (bb) { if (!bkOn) { bb.innerHTML = ""; bb.dataset.on = ""; } else if (bb.dataset.on !== S.und + "|" + S.exp) { bb.dataset.on = S.und + "|" + S.exp; Basket.liveTray(bb, ctx); } else Basket.liveRefresh(ctx); }
    // the chain shows what you hold like a broker's: bought = green +lots, sold = red -lots (in Basket mode: the legs you're building)
    if (window.Basket) Basket.mark($("#oc", el), bkOn ? Basket.lv.legs : Object.entries(Acct.pos).filter(([s]) => meta[s] && meta[s].und === S.und && meta[s].exp === S.exp)
      .map(([s, p]) => ({ K: meta[s].K, type: meta[s].type, exp: S.exp, side: p.side, lots: Math.round(p.qty / sp.lot) || 1 })), S.exp);
    const bk = $("#ocBack", el); bk && (bk.onclick = () => { S.asOf = null; S.exp = null; draw(); });
    const rp = $("#ocRep", el); rp && (rp.onclick = () => { if (!Ent.p.optReplay) return App.premium("Replaying options on past days is in Plus and Pro."); App.go("practice", { inst: S.und, day: N.ymd(S.asOf), opt: { type: "CE", off: 0 } }); });
    positions();
  }
  function positions() {
    const box = $("#ocPos", el); if (!box) return;
    const ps = Object.entries(Acct.pos).filter(([s]) => meta[s]);
    box.innerHTML = ps.length ? `<table class="tbl"><tr><th class="l">Contract</th><th>Qty</th><th>Avg</th><th>LTP</th><th>P&L</th><th></th></tr>${ps.map(([s, p]) => { const l = Feed.ltp(s), pl = (l - p.avg) * p.qty * (p.side === "B" ? 1 : -1);
      return `<tr><td class="l"><b>${N.esc(s)}</b></td><td class="${p.side === "B" ? "pos" : "neg"}">${p.side === "B" ? "+" : "-"}${p.qty}</td><td>${N.px(p.avg)}</td><td>${N.px(l)}</td><td class="${N.cls(pl)}">${N.srs(pl)}</td>
        <td><button class="btn sm" data-ch="${N.esc(s)}">Chart</button> <button class="btn sm danger" data-x="${N.esc(s)}">Exit</button></td></tr>`; }).join("")}</table>`
      : `<div class="empty">No option positions. Tap a price in the chain to buy or sell a Call or Put.</div>`;
    $$("[data-x]", box).forEach((b) => (b.onclick = () => { Acct.exit(b.dataset.x, "Manual"); setTimeout(refresh, 50); }));
    $$("[data-ch]", box).forEach((b) => (b.onclick = () => App.go("trade", { sym: b.dataset.ch })));
  }
  function ticket(K, type, side) {
    const sym = Opt.reg(S.und, K, type, S.exp), lot = N.lot(sym), ltp = Feed.ltp(sym);
    const m = N.modal(`<h2>${side === "B" ? "Buy" : "Sell"} ${N.esc(sym)}</h2><p class="note">${N.esc(N.name(sym))} · premium ${N.px(ltp)} · lot ${lot}</p>
      <div class="bs ${side === "B" ? "buy" : "sell"}" id="otS"><button data-s="B">BUY</button><button data-s="S">SELL</button></div>
      <label>Lots</label><div class="stepper"><button data-q="-">−</button><input id="otL" type="number" min="1" value="1"><button data-q="+">+</button></div>
      <label>Order type</label><select id="otT"><option value="MKT">Market</option><option value="LMT">Limit</option></select>
      <div id="otPB" class="hide"><label>Limit price</label><input id="otP" type="number" step="0.05" value="${ltp}"></div>
      <div class="two"><div><label>Stop loss (premium)</label><input id="otSL" type="number" step="0.05" placeholder="optional"></div><div><label>Target (premium)</label><input id="otTP" type="number" step="0.05" placeholder="optional"></div></div>
      <div class="tk-sum"><div><small id="otNl">Premium to pay</small><b id="otN"></b></div><div><small>Max loss</small><b id="otML"></b></div></div>
      <button class="btn big full" id="otGo"></button><button class="btn full ghost" id="otCh" style="margin-top:8px">Open on chart (drag SL / target)</button>`, { cls: "narrow" });
    let sd = side; const L = $("#otL", m.el), T = $("#otT", m.el), P = $("#otP", m.el);
    const calc = () => { const q = Math.max(1, +L.value || 1) * lot, px = T.value === "LMT" ? +P.value : ltp, sl = +$("#otSL", m.el).value;
      $("#otS", m.el).className = "bs " + (sd === "B" ? "buy" : "sell"); $("#otPB", m.el).classList.toggle("hide", T.value !== "LMT");
      $("#otNl", m.el).textContent = sd === "B" ? "Premium to pay" : "Margin blocked"; $("#otN", m.el).textContent = N.rs(px * q * Acct.marginRate(sym, "MIS", sd));
      $("#otML", m.el).textContent = sd === "B" ? N.rs(sl ? (px - sl) * q : px * q) : sl ? N.rs((sl - px) * q) : "Unlimited (add a stop loss)";
      const go = $("#otGo", m.el); go.className = "btn big full " + (sd === "B" ? "buy" : "sell"); go.textContent = `${Feed.status().open ? "" : "Place AMO · "}${sd === "B" ? "Buy" : "Sell"} ${Math.max(1, +L.value || 1)} lot${+L.value > 1 ? "s" : ""}`; };
    $$("#otS button", m.el).forEach((b) => (b.onclick = () => { sd = b.dataset.s; calc(); }));
    $$("[data-q]", m.el).forEach((b) => (b.onclick = () => { L.value = Math.max(1, (+L.value || 1) + (b.dataset.q === "+" ? 1 : -1)); calc(); }));
    L.oninput = T.onchange = P.oninput = calc; $("#otSL", m.el).oninput = calc; calc();
    $("#otGo", m.el).onclick = () => Learn.gate(() => { const sl = +$("#otSL", m.el).value || null, tp = +$("#otTP", m.el).value || null;
      const o = Acct.place({ sym, side: sd, qty: Math.max(1, +L.value || 1) * lot, type: T.value, price: T.value === "LMT" ? +P.value : undefined, product: "MIS", sl, tp });
      if (o) { m.close(); N.toast(`${sd === "B" ? "Bought" : "Sold"} ${sym}`, "ok"); setTimeout(refresh, 50); } });
    $("#otCh", m.el).onclick = () => { m.close(); App.go("trade", { sym }); };
  }
  }
  screen("options", "idx"); screen("stocks", "stk");
})();

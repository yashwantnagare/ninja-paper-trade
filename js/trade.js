// Trade simulator: watchlist, chart with draggable SL/target, order ticket, positions
(function () {
  const { $, $$, h } = N;
  const S = { sym: N.load("sym", "NIFTY"), tf: null, side: "B", wl: N.load("wl", ["RELIANCE", "HDFCBANK", "ICICIBANK", "INFY", "TCS", "SBIN", "BHARTIARTL", "ITC", "LT", "TATASTEEL", "MARUTI", "AXISBANK"]), wtab: "idx", ov: N.load("ov", { ema: [20, 50], vwap: false, st: false, rsi: false }), plan: { sl: null, tp: null } };
  let chart, el, rowsOn = new Map();
  const defTf = (s) => (window.Opt && Opt.is(s) ? (N.INTRA.includes(Opt.meta[s].und) ? 5 : "D") : Feed.today[s] && Feed.today[s].length > 5 ? 5 : "D");
  const TFS = (s) => (N.INTRA.includes(s) || (window.Opt && Opt.is(s) && N.INTRA.includes(Opt.meta[s].und)) || Feed.today[s] && Feed.today[s].length ? [[1, "1m"], [5, "5m"], [15, "15m"], [60, "1h"], ["D", "1D"], ["W", "1W"]] : [["D", "1D"], ["W", "1W"]]);

  App.register("trade", {
    mount(root) {
      el = root;
      root.innerHTML = `
      <div class="trade">
        <aside class="wl card" hidden>
          <div class="search"><input id="q" placeholder="Search 285 NSE stocks…" autocomplete="off"></div>
          <div class="seg" id="wtabs"><button data-w="idx">Indices</button><button data-w="my">My list</button><button data-w="all">All stocks</button></div>
          <div class="wlist" id="wlist"></div>
        </aside>
        <div class="center">
          <div class="chead card">
            <div><div class="cs"><button class="btn sm ghost cback" id="cBack" title="Back to the list">‹ Back</button><b id="cSym"></b><span id="cName"></span><button class="star" id="star" title="Add to my list">☆</button></div><div class="cp"><b id="cPx"></b> <span id="cCh"></span></div></div>
            <div class="grow"></div>
            <div class="seg sm" id="tfs"></div>
            <div class="seg sm ind" id="inds"><button data-i="e20">EMA 20</button><button data-i="e50">EMA 50</button><button data-i="e200">EMA 200</button><button data-i="vwap">VWAP</button><button data-i="st">Supertrend</button><button data-i="rsi">RSI</button></div>
          </div>
          <div class="banner" id="banner"></div>
          <div class="chartbox card"><div class="chart" id="chart"></div><div class="chint" id="chint"></div></div>
          <div class="dock card">
            <div class="seg" id="dtabs"><button data-d="pos">Positions</button><button data-d="ord">Orders</button><button data-d="hist">History</button><button data-d="funds">Funds</button></div>
            <div id="dock"></div>
          </div>
        </div>
        <aside class="ticket card" id="ticket"></aside>
      </div>`;
      chart = new NChart($("#chart", root), {
        onBracket: (line, price) => { const g = Bracket.ghost(Acct.pos[S.sym], price); if (g) Acct.setLevel(S.sym, g.kind, N.tick(price)); refreshLines(); },
        onLineDrag: (line, price) => { if (line.id === "psl" || line.id === "ptp") { S.plan[line.id.slice(1)] = price; ticket(); refreshLines(); return; }
          if (line.id === "ord") { const o = Acct.orders.find((x) => x.id === line.oid); if (o) { if (o.type === "LMT") o.price = price; else o.trigger = price; N.save("acct", Acct); } refreshLines(); return; }
          Acct.setLevel(S.sym, line.id, price); refreshLines(); },
        ghostSide: (line, price) => Bracket.ghost(Acct.pos[S.sym], price),
        onTap: () => {},
      });
      window.__tc = chart;
      $("#q", root).oninput = () => wlist();
      $$("#wtabs button", root).forEach((b) => (b.onclick = () => { S.wtab = b.dataset.w; $("#q", root).value = ""; wlist(); }));
      $$("#dtabs button", root).forEach((b) => (b.onclick = () => { S.dtab = b.dataset.d; dock(); }));
      $$("#inds button", root).forEach((b) => (b.onclick = () => { const i = b.dataset.i, o = S.ov;
        if (i[0] === "e") { const n = +i.slice(1); o.ema = o.ema.includes(n) ? o.ema.filter((x) => x !== n) : [...o.ema, n].sort((a, b) => a - b); } else o[i] = !o[i];
        N.save("ov", o); applyOv(); }));
      $("#cBack", root).onclick = () => { const s = S.sym, m = window.Opt && Opt.is(s) ? Opt.meta[s] : null, und = m ? m.und : s;
        if (N.INDICES[und]) return App.go("options", m ? { und } : null);
        App.go("stocks", m || (window.NFO && NFO[und] && Opt.stocks().includes(und)) ? { und } : null); };
      $("#star", root).onclick = () => { S.wl = S.wl.includes(S.sym) ? S.wl.filter((x) => x !== S.sym) : [S.sym, ...S.wl]; N.save("wl", S.wl); head(); if (S.wtab === "my") wlist(); };
      S.dtab = "pos";
      Feed.on((ch) => { if (App.cur !== "trade") return; tickRows(ch); if (!ch.length) { banner(); return; } if (ch.includes(S.sym)) { liveBar(); head(); } dockLive(); });
      Acct.on((ev) => { if (!el) return; dock(); refreshLines(); ticket(); if (ev && ev.type === "fill") { const m = N.$("#funds"); N.floatNum(m, ev.sgn > 0 ? "BUY" : "SELL", ev.sgn > 0 ? "pos" : "neg"); }
        if (ev && ev.type === "closed") { N.floatNum($("#dock", el), N.srs(ev.pnl), ev.pnl >= 0 ? "pos" : "neg"); Learn.afterTrade && Learn.afterTrade(); } });
      select(S.sym);
    },
    show(arg) { if (arg && arg.sym) select(arg.sym); if (arg && arg.tab) { S.dtab = arg.tab; dock(); } chart && chart.resize(); banner(); wlist(); },
  });

  function select(s) {
    if (!Feed.P[s]) s = "NIFTY"; S.sym = s; N.save("sym", s); S.tf = defTf(s); S.plan = { sl: null, tp: null };
    Feed.want.add(s); head(); tfs(); load(); Feed.fill(s).then((ok) => ok && S.sym === s && load()); ticket(); dock(); wlist(); applyOv(false);
  }
  function fsOrder(side, lots) { let msg = null; Learn.gate(() => { const s = S.sym, isIdx = N.isIndex(s) || (window.Opt && Opt.is(s)), q = lots * (isIdx ? N.lot(s) : 1);
      const plan = S.side === side ? S.plan : { sl: null, tp: null }, o = { sym: s, side, qty: q, type: "MKT", product: "MIS", sl: plan.sl, tp: plan.tp };
      if (Acct.place(o)) { msg = `✓ ${Feed.status().open ? "" : "AMO placed · "}${side === "B" ? "Buy" : "Sell"} ${q} ${s}`; N.toast(msg, "ok"); S.plan = { sl: null, tp: null }; ticket(); refreshLines(); } }); return msg; }
  function load() { chart.setDrawKey("t:" + S.sym);
    chart.setFsTrade({ info: (n) => { const s = S.sym, isIdx = N.isIndex(s) || (window.Opt && Opt.is(s)), lot = isIdx ? N.lot(s) : 1, q = n * lot;
        return { unit: isIdx ? (n > 1 ? "lots" : "lot") : n > 1 ? "shares" : "share", need: Feed.ltp(s) * q * Acct.marginRate(s, "MIS", "B"), label: isIdx ? `${q} qty (lot ${lot})` : "" }; },
      buy: (n) => fsOrder("B", n), sell: (n) => fsOrder("S", n) }); chart.o.title = `${S.sym} · ${TFS(S.sym).find((x) => x[0] === S.tf)[1]}`; chart.setBars(Feed.bars(S.sym, S.tf)); refreshLines(); hint(); }
  function liveBar() { const b = Feed.bars(S.sym, S.tf); chart.setBars(b, true); refreshLines(); }
  function applyOv(save) { chart.setOverlays({ ema: S.ov.ema, vwap: S.ov.vwap, st: S.ov.st, rsi: S.ov.rsi });
    $$("#inds button", el).forEach((b) => { const i = b.dataset.i; b.classList.toggle("on", i[0] === "e" ? S.ov.ema.includes(+i.slice(1)) : !!S.ov[i]); }); }
  function tfs() { $("#tfs", el).innerHTML = TFS(S.sym).map(([v, t]) => `<button data-v="${v}" class="${v === S.tf ? "on" : ""}">${t}</button>`).join("");
    $$("#tfs button", el).forEach((b) => (b.onclick = () => { const v = b.dataset.v; S.tf = isNaN(+v) ? v : +v; tfs(); load(); })); }
  function head() {
    const p = Feed.P[S.sym], c = Feed.chg(S.sym);
    $("#cSym", el).textContent = S.sym; $("#cName", el).textContent = N.name(S.sym) + ((N.isIndex(S.sym) && N.tradable(S.sym)) || (window.Opt && Opt.is(S.sym)) ? ` · lot ${N.lot(S.sym)}` : "");
    const px = $("#cPx", el), old = +px.dataset.v; px.textContent = N.px(p.ltp); px.dataset.v = p.ltp;
    if (old && old !== p.ltp) { px.classList.remove("fu", "fd"); void px.offsetWidth; px.classList.add(p.ltp > old ? "fu" : "fd"); }
    const ce = $("#cCh", el); ce.textContent = `${c >= 0 ? "+" : ""}${N.px(c)} (${N.pct(Feed.chgPct(S.sym))})`; ce.className = N.cls(c);
    $("#star", el).textContent = S.wl.includes(S.sym) ? "★" : "☆";
  }
  function banner() {
    const st = Feed.status(), b = $("#banner", el), last = N.fmtDate(N.dayMs(N.LAST_DATE));
    const stale = Feed.stale() ? ` <b class="warn">These prices are from ${last}. Double-click <i>Update prices.bat</i> in the app folder to load the newest closes.</b>` : "";
    if (st.open && Feed.dhan) { b.className = "banner live"; b.innerHTML = "● Live prices from your Dhan feed."; return; }
    if (st.open) { b.className = "banner demo"; b.innerHTML = `<b>NSE is open, but this copy has no live feed.</b> You see the last real close (${last}), and orders fill at that price. For live prices, start <i>Start Live (Dhan).bat</i>.${stale}`; return; }
    b.className = "banner closed";
    b.innerHTML = `<b>Market closed.</b> Nothing moves until NSE opens ${N.fmtNext(st.m.next)}. You see the real last close${Feed.dhan ? "" : ` (${last})`}. Orders you place now wait as AMO.${stale} <a data-go="practice">Want to trade right now? Practise on a past day →</a>`;
    b.querySelector("a").onclick = () => App.go("practice");
  }
  function hint() {
    const p = Acct.pos[S.sym];
    $("#chint", el).innerHTML = p ? "Drag the <b class='am'>gold entry line</b> down for a stop loss or up for a target. Drag the red/green lines to move them." : "Scroll to zoom · drag to move · drag the price scale to stretch · double-click to reset";
  }
  function refreshLines() {
    if (!chart) return; const pos = Acct.pos[S.sym], ltp = Feed.ltp(S.sym); let L = Bracket.lines(pos, ltp);
    if (!pos) { if (S.plan.sl != null) L.push({ id: "psl", price: S.plan.sl, color: "#f05252", draggable: true, dash: true, label: "Planned SL" });
      if (S.plan.tp != null) L.push({ id: "ptp", price: S.plan.tp, color: "#22c55e", draggable: true, dash: true, label: "Planned target" }); }
    for (const o of Acct.orders) if (o.sym === S.sym && (o.status === "OPEN" || o.status === "AMO") && o.type !== "MKT") L.push({ id: "ord", oid: o.id, price: o.type === "LMT" ? o.price : o.trigger, color: "#facc15", draggable: true, dash: true, label: `${o.side === "B" ? "Buy" : "Sell"} ${o.type === "LMT" ? "limit" : "stop"} ${o.qty}` });
    chart.setLines(L);
    const m = []; const bars = chart.bars; // trade markers for this symbol
    for (const t of Acct.trades.slice(0, 40)) if (t.sym === S.sym) { const i1 = idxAt(bars, t.tIn), i2 = idxAt(bars, t.tOut); if (i1 >= 0) m.push({ i: i1, side: t.side }); if (i2 >= 0) m.push({ i: i2, side: t.side === "B" ? "S" : "B", text: N.srs(t.pnl) }); }
    chart.setMarkers(m); hint();
  }
  const idxAt = (bars, t) => { if (!bars.length || t < bars[0].t) return -1; let lo = 0, hi = bars.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (bars[mid].t <= t) lo = mid; else hi = mid - 1; } return lo; };

  // ----- watchlist -----
  function wlist() {
    if (!el) return; const q = $("#q", el).value.trim().toUpperCase();
    $$("#wtabs button", el).forEach((b) => b.classList.toggle("on", !q && b.dataset.w === S.wtab));
    let list = q ? [...Object.keys(N.INDICES), ...N.STOCKS].filter((s) => s.includes(q) || N.name(s).toUpperCase().includes(q)).slice(0, 60)
      : S.wtab === "idx" ? Object.keys(N.INDICES) : S.wtab === "my" ? S.wl : N.STOCKS;
    rowsOn = new Map();
    $("#wlist", el).innerHTML = list.length ? list.map((s) => `<div class="wr ${s === S.sym ? "on" : ""}" data-s="${N.esc(s)}"><div><b>${N.esc(s)}</b><small>${N.esc(N.name(s))}</small></div><div class="r"><span class="p"></span><small class="c"></small></div>
      ${N.tradable(s) ? `<div class="qb"><button class="b" data-a="B">B</button><button class="s" data-a="S">S</button></div>` : ""}</div>`).join("") : `<div class="empty">Your list is empty. Search a stock and tap ☆ to add it.</div>`;
    $$(".wr", el).forEach((r) => { rowsOn.set(r.dataset.s, r); r.onclick = (e) => { const a = e.target.dataset.a; select(r.dataset.s); if (a) { S.side = a; ticket(); $("#qty", el) && $("#qty", el).focus(); } }; list.forEach(() => {}); });
    list.forEach((s) => Feed.want.add(s)); tickRows(list, true);
  }
  function tickRows(ch, init) {
    for (const s of ch) { const r = rowsOn.get(s); if (!r) continue; const p = Feed.P[s], pe = r.querySelector(".p"), old = +pe.dataset.v;
      pe.textContent = N.px(p.ltp); pe.dataset.v = p.ltp; const c = Feed.chgPct(s), ce = r.querySelector(".c"); ce.textContent = N.pct(c); ce.className = "c " + N.cls(c);
      if (!init && old && old !== p.ltp) { r.classList.remove("fu", "fd"); void r.offsetWidth; r.classList.add(p.ltp > old ? "fu" : "fd"); } }
  }

  // ----- order ticket -----
  function ticket() {
    if (!el) return; const t = $("#ticket", el), s = S.sym, ltp = Feed.ltp(s), lot = N.lot(s), isIdx = N.isIndex(s) || (window.Opt && Opt.is(s)), st = Feed.status(), pos = Acct.pos[s];
    if (!N.tradable(s)) { t.innerHTML = `<h3>${s}</h3><p class="note">${N.name(s)} is shown for reference. You can't trade it directly. Pick Nifty, Bank Nifty, Fin Nifty or any stock.</p>`; return; }
    const prev = t.querySelector("#qty") ? { qty: +t.querySelector("#qty").value, type: t.querySelector("#otype").value, product: t.querySelector("#prod") ? t.querySelector("#prod").value : "MIS", price: t.querySelector("#oprice").value } : null;
    const keep = prev && t.dataset.s === s;
    const qty = keep ? prev.qty : isIdx ? lot : Math.max(1, Math.floor(100000 / ltp));
    t.dataset.s = s;
    t.innerHTML = `
      <div class="bs ${S.side === "B" ? "buy" : "sell"}"><button data-s="B">BUY</button><button data-s="S">SELL</button></div>
      <div class="tk-sym"><b>${s}</b> <span>${N.px(ltp)}</span></div>
      <label>Quantity ${isIdx ? `<small>(${qty / lot || 1} lot × ${lot})</small>` : ""}</label>
      <div class="stepper"><button data-q="-">−</button><input id="qty" type="number" min="${lot}" step="${lot}" value="${qty}"><button data-q="+">+</button></div>
      ${isIdx ? `<input type="hidden" id="prod" value="MIS">` : `<label>Product</label><div class="seg sm full" id="prodSeg"><button data-p="MIS">Intraday</button><button data-p="CNC">Delivery</button></div><input type="hidden" id="prod" value="${keep ? prev.product : "MIS"}">`}
      <label>Order type</label><select id="otype"><option value="MKT">Market</option><option value="LMT">Limit</option><option value="SLM">Stop (SL-M)</option></select>
      <div id="pbox" class="hide"><label id="plab">Price</label><input id="oprice" type="number" step="0.05" value="${keep && prev.price ? prev.price : N.px(ltp).replace(/,/g, "")}"></div>
      <div class="plan"><label>Stop loss & target <small>(optional, you can drag them on the chart)</small></label>
        <div class="pl2"><button class="chip ${S.plan.sl != null ? "r" : ""}" id="pSL">${S.plan.sl != null ? "SL " + N.px(S.plan.sl) + " ✕" : "+ Stop loss"}</button><button class="chip ${S.plan.tp != null ? "g" : ""}" id="pTP">${S.plan.tp != null ? "Target " + N.px(S.plan.tp) + " ✕" : "+ Target"}</button></div>
        <div class="rr" id="rr"></div></div>
      <div class="tk-sum"><div><small>Margin needed</small><b id="need"></b></div><div><small>Free</small><b>${N.rs(Acct.free())}</b></div></div>
      <button class="btn big full ${S.side === "B" ? "buy" : "sell"}" id="go">${st.open ? "" : "Place AMO · "}${S.side === "B" ? "Buy" : "Sell"} ${s}</button>
      ${pos ? `<div class="tk-pos">You hold <b class="${pos.side === "B" ? "pos" : "neg"}">${pos.side === "B" ? "LONG" : "SHORT"} ${pos.qty}</b> @ ${N.px(pos.avg)} <button class="btn sm" id="exitP">Exit</button></div>` : ""}
      <p class="note tiny">Paper trading only. Charges: ₹20 per order max + about 0.035% taxes, like a discount broker.</p>`;
    if (keep) t.querySelector("#otype").value = prev.type;
    const qEl = $("#qty", t), typ = $("#otype", t), pr = $("#oprice", t);
    const calc = () => { const q = +qEl.value || 0, p = typ.value === "LMT" ? +pr.value : ltp, prod = $("#prod", t).value;
      $("#need", t).textContent = N.rs(p * q * Acct.marginRate(s, prod, S.side)); $("#pbox", t).classList.toggle("hide", typ.value === "MKT"); $("#plab", t).textContent = typ.value === "LMT" ? "Limit price" : "Trigger price";
      $$("#prodSeg button", t).forEach((b) => b.classList.toggle("on", b.dataset.p === prod));
      const rr = $("#rr", t), long = S.side === "B", e = p;
      if (S.plan.sl != null || S.plan.tp != null) { const risk = S.plan.sl != null ? Math.abs(e - S.plan.sl) * q : null, rew = S.plan.tp != null ? Math.abs(S.plan.tp - e) * q : null;
        rr.innerHTML = `${risk != null ? `Risk <b class="neg">${N.rs(risk)}</b> (${((risk / Acct.value()) * 100).toFixed(2)}% of account)` : ""}${rew != null ? ` · Reward <b class="pos">${N.rs(rew)}</b>` : ""}${risk && rew ? ` · R:R <b>1 : ${(rew / risk).toFixed(1)}</b>` : ""}`;
      } else rr.innerHTML = `<span class="warn">No stop loss yet. Most losing traders skip this step.</span>`; };
    $$(".bs button", t).forEach((b) => (b.onclick = () => { S.side = b.dataset.s; S.plan = { sl: null, tp: null }; ticket(); refreshLines(); }));
    $$("[data-q]", t).forEach((b) => (b.onclick = () => { const st2 = isIdx ? lot : Math.max(1, Math.round(+qEl.value * 0.1) || 1); qEl.value = Math.max(isIdx ? lot : 1, +qEl.value + (b.dataset.q === "+" ? st2 : -st2)); calc(); }));
    $$("#prodSeg button", t).forEach((b) => (b.onclick = () => { $("#prod", t).value = b.dataset.p; calc(); }));
    qEl.oninput = calc; typ.onchange = calc; pr.oninput = calc;
    const unit = Math.max(0.05, N.tick(ltp * 0.005));
    $("#pSL", t).onclick = () => { S.plan.sl = S.plan.sl != null ? null : N.tick(S.side === "B" ? ltp - unit * 2 : ltp + unit * 2); ticket(); refreshLines(); };
    $("#pTP", t).onclick = () => { S.plan.tp = S.plan.tp != null ? null : N.tick(S.side === "B" ? ltp + unit * 4 : ltp - unit * 4); ticket(); refreshLines(); };
    $("#go", t).onclick = () => Learn.gate(() => {
      const q = +qEl.value; if (isIdx && q % lot) return N.toast(`Quantity must be a multiple of the lot size ${lot}`, "err");
      const type = typ.value, o = { sym: s, side: S.side, qty: q, type, product: $("#prod", t).value, sl: S.plan.sl, tp: S.plan.tp };
      if (type === "LMT") o.price = N.tick(+pr.value); if (type === "SLM") o.trigger = N.tick(+pr.value);
      if (o.sl != null) { const err = Bracket.check({ side: S.side }, "sl", o.sl, ltp); if (err) return N.toast(err, "err"); }
      if (o.tp != null) { const err = Bracket.check({ side: S.side }, "tp", o.tp, ltp); if (err) return N.toast(err, "err"); }
      if (Acct.place(o)) { S.plan = { sl: null, tp: null }; ticket(); refreshLines(); }
    });
    const ex = $("#exitP", t); ex && (ex.onclick = () => Acct.exit(s));
    calc();
  }

  // ----- bottom dock -----
  function dock() {
    if (!el) return; $$("#dtabs button", el).forEach((b) => b.classList.toggle("on", b.dataset.d === S.dtab));
    const d = $("#dock", el), P = Object.entries(Acct.pos);
    if (S.dtab === "pos") {
      d.innerHTML = P.length ? `<table class="tbl"><tr><th class="l">Symbol</th><th>Qty</th><th>Avg</th><th>LTP</th><th>Stop loss</th><th>Target</th><th>P&L</th><th></th></tr>${P.map(([s, p]) => `
        <tr data-s="${s}"><td class="l"><a class="sym">${s}</a> <span class="tag ${p.side === "B" ? "g" : "r"}">${p.side === "B" ? "LONG" : "SHORT"}</span></td><td>${p.qty}</td><td>${N.px(p.avg)}</td><td class="ltp"></td>
        <td>${p.sl != null ? `<span class="neg">${N.px(p.sl)}</span> <button class="lnk" data-c="sl">✕</button>` : `<span class="warn">none</span>`}</td><td>${p.tp != null ? `<span class="pos">${N.px(p.tp)}</span> <button class="lnk" data-c="tp">✕</button>` : "-"}</td>
        <td class="pnl"></td><td><button class="btn sm" data-x="${s}">Exit</button></td></tr>`).join("")}</table>
        <div class="dock-foot"><span>Open P&L <b id="uP"></b></span><button class="btn sm danger" id="exAll">Exit all</button></div>`
        : `<div class="empty">No open positions. Pick a symbol, choose Buy or Sell on the right, and place a paper order.</div>`;
      $$("[data-x]", d).forEach((b) => (b.onclick = () => Acct.exit(b.dataset.x)));
      $$("[data-c]", d).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); Acct.clearLevel(b.closest("tr").dataset.s, b.dataset.c); }));
      $$("a.sym", d).forEach((a) => (a.onclick = () => select(a.closest("tr").dataset.s)));
      const ea = $("#exAll", d); ea && (ea.onclick = () => { if (ea.dataset.c) { Object.keys(Acct.pos).forEach((s) => Acct.exit(s)); } else { ea.dataset.c = 1; ea.textContent = "Tap again to exit all"; setTimeout(() => { ea.dataset.c = ""; ea.textContent = "Exit all"; }, 2500); } });
      dockLive();
    } else if (S.dtab === "ord") {
      const O = Acct.orders.slice(0, 60);
      d.innerHTML = O.length ? `<table class="tbl"><tr><th class="l">Time</th><th class="l">Symbol</th><th>Side</th><th>Qty</th><th>Type</th><th>Price</th><th>Status</th><th></th></tr>${O.map((o) => `
        <tr><td class="l">${N.fmtDay(o.t)} ${N.fmtTime(o.t)}</td><td class="l">${o.sym}</td><td class="${o.side === "B" ? "pos" : "neg"}">${o.side === "B" ? "BUY" : "SELL"}</td><td>${o.qty}</td><td>${o.type}</td>
        <td>${o.fill ? N.px(o.fill) : o.price ? N.px(o.price) : o.trigger ? N.px(o.trigger) : "MKT"}</td><td><span class="tag ${o.status === "DONE" ? "g" : o.status === "CANCELLED" ? "" : "a"}">${o.status}</span></td>
        <td>${o.status === "OPEN" || o.status === "AMO" ? `<button class="lnk" data-cx="${o.id}">Cancel</button>` : ""}</td></tr>`).join("")}</table>` : `<div class="empty">No orders yet.</div>`;
      $$("[data-cx]", d).forEach((b) => (b.onclick = () => Acct.cancel(+b.dataset.cx)));
    } else if (S.dtab === "hist") {
      const s = Acct.stats(), T = Acct.trades.slice(0, 100);
      d.innerHTML = `<div class="kpis"><div><small>Trades</small><b>${s.n}</b></div><div><small>Win rate</small><b>${s.n ? s.win.toFixed(0) + "%" : "-"}</b></div><div><small>Net P&L</small><b class="${N.cls(s.net)}">${N.srs(s.net)}</b></div>
        <div><small>Avg win / loss</small><b>${N.rs(s.avgW)} / ${N.rs(s.avgL)}</b></div><div><small>Trades without SL</small><b class="${s.noSL ? "warn" : ""}">${s.noSL}</b></div><div><small>Charges paid</small><b>${N.rs(Acct.charges)}</b></div></div>
        ${T.length ? `<table class="tbl"><tr><th class="l">Closed</th><th class="l">Symbol</th><th>Side</th><th>Qty</th><th>Entry</th><th>Exit</th><th class="l">How</th><th>P&L</th></tr>${T.map((t) => `<tr><td class="l">${N.fmtDay(t.tOut)} ${N.fmtTime(t.tOut)}</td><td class="l">${t.sym}</td><td>${t.side === "B" ? "Long" : "Short"}</td><td>${t.qty}</td><td>${N.px(t.entry)}</td><td>${N.px(t.exit)}</td><td class="l">${t.reason}${t.hadSL ? "" : ' <span class="tag a">no SL</span>'}</td><td class="${N.cls(t.pnl)}">${N.srs(t.pnl)}</td></tr>`).join("")}</table>` : `<div class="empty">Closed trades will show here.</div>`}`;
    } else {
      d.innerHTML = `<div class="kpis"><div><small>Account value</small><b>${N.rs(Acct.value())}</b></div><div><small>Free cash</small><b>${N.rs(Acct.free())}</b></div><div><small>Margin used</small><b>${N.rs(Acct.used())}</b></div>
        <div><small>Booked P&L</small><b class="${N.cls(Acct.realized())}">${N.srs(Acct.realized())}</b></div><div><small>Open P&L</small><b class="${N.cls(Acct.unreal())}">${N.srs(Acct.unreal())}</b></div><div><small>Charges</small><b>${N.rs(Acct.charges)}</b></div></div>
        <p class="note">Margin: intraday stocks 20%, delivery 100%, index futures about 12% of the value. <button class="lnk" id="rst">Reset paper account to ₹10,00,000</button></p>`;
      $("#rst", d).onclick = (e) => { if (e.target.dataset.c) { Acct.reset(); N.toast("Account reset", "ok"); } else { e.target.dataset.c = 1; e.target.textContent = "Tap again to reset everything"; } };
    }
  }
  function dockLive() {
    if (S.dtab !== "pos" || !el) return; let tot = 0;
    $$("#dock tr[data-s]", el).forEach((r) => { const s = r.dataset.s, p = Acct.pos[s]; if (!p) return; const l = Feed.ltp(s), pl = (l - p.avg) * p.qty * (p.side === "B" ? 1 : -1); tot += pl;
      r.querySelector(".ltp").textContent = N.px(l); const c = r.querySelector(".pnl"); c.textContent = N.srs(pl); c.className = "pnl " + N.cls(pl); });
    const u = $("#uP", el); if (u) { u.textContent = N.srs(tot); u.className = N.cls(tot); }
    if (Acct.pos[S.sym]) refreshLines();
  }
})();

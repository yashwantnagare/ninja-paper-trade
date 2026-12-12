// Screener: scan NSE stocks with EMA / VWAP / Supertrend / RSI / volume rules, learn what each signal means
(function () {
  const { $, $$, h } = N;
  const TOP50 = N.STOCKS.slice(0, 50);
  const C = [
    { id: "x20", e: "🚀", t: "Price crossed above EMA 20", g: "trend", f: (x, i) => x.c[i] > x.e20[i] && x.c[i - 1] <= x.e20[i - 1], what: "Today's close moved above the 20-candle average. Short-term buyers took control.", trap: "In a sideways market price crosses the EMA up and down all the time. Many crosses fail." },
    { id: "x20d", e: "🪂", t: "Price crossed below EMA 20", g: "trend", f: (x, i) => x.c[i] < x.e20[i] && x.c[i - 1] >= x.e20[i - 1], what: "The close fell under the 20-candle average. Short-term sellers took control.", trap: "Strong stocks often dip under EMA 20 and bounce right back." },
    { id: "a200", e: "⛰️", t: "Above EMA 200 (long-term uptrend)", g: "trend", f: (x, i) => x.e200[i] != null && x.c[i] > x.e200[i], what: "Price is above its 200-candle average. Big investors usually treat this as an uptrend.", trap: "It says nothing about timing. A stock can be above EMA 200 and still fall 15%." },
    { id: "gc", e: "✨", t: "Golden cross (EMA 50 above EMA 200)", g: "trend", f: (x, i) => { for (let k = 0; k < 5; k++) if (x.e200[i - k - 1] != null && x.e50[i - k] > x.e200[i - k] && x.e50[i - k - 1] <= x.e200[i - k - 1]) return true; return false; }, what: "The 50 average crossed above the 200 average in the last 5 candles. A classic 'trend is turning up' signal.", trap: "It's slow. By the time it happens, a big part of the move is often already done." },
    { id: "dc", e: "☠️", t: "Death cross (EMA 50 below EMA 200)", g: "trend", f: (x, i) => { for (let k = 0; k < 5; k++) if (x.e200[i - k - 1] != null && x.e50[i - k] < x.e200[i - k] && x.e50[i - k - 1] >= x.e200[i - k - 1]) return true; return false; }, what: "The 50 average crossed below the 200 average. The trend may be turning down.", trap: "Also slow. It often appears near a bottom, not a top." },
    { id: "stg", e: "🟢", t: "Supertrend just turned green", g: "st", f: (x, i) => { for (let k = 0; k < 3; k++) if (x.st.dir[i - k] === 1 && x.st.dir[i - k - 1] === -1) return true; return false; }, what: "Supertrend (10, 3) flipped from red to green in the last 3 candles: price broke above its volatility band.", trap: "In choppy markets Supertrend flips back and forth and you pay for every flip." },
    { id: "str", e: "🔴", t: "Supertrend just turned red", g: "st", f: (x, i) => { for (let k = 0; k < 3; k++) if (x.st.dir[i - k] === -1 && x.st.dir[i - k - 1] === 1) return true; return false; }, what: "Supertrend flipped from green to red in the last 3 candles.", trap: "One red flip isn't a crash. Check the bigger trend too." },
    { id: "stu", e: "📗", t: "In a Supertrend uptrend", g: "st", f: (x, i) => x.st.dir[i] === 1, what: "Supertrend is green: price is above its trailing volatility stop.", trap: "Being in an uptrend doesn't mean it's a good price to buy right now." },
    { id: "r30", e: "💜", t: "RSI below 30 (oversold)", g: "rsi", f: (x, i) => x.rsi[i] < 30, what: "RSI (14) under 30 means the stock fell hard and fast recently.", trap: "Oversold can get MORE oversold. Buying only because RSI is low is a common way to catch a falling knife." },
    { id: "r70", e: "🔥", t: "RSI above 70 (overbought)", g: "rsi", f: (x, i) => x.rsi[i] > 70, what: "RSI (14) over 70 means strong buying recently.", trap: "Strong stocks can stay above 70 for weeks. Shorting just because RSI is high is risky." },
    { id: "r50", e: "📈", t: "RSI crossed above 50", g: "rsi", f: (x, i) => x.rsi[i] > 50 && x.rsi[i - 1] <= 50, what: "Momentum moved from weak to strong side.", trap: "Around 50 RSI wobbles a lot. Combine with trend." },
    { id: "vw", e: "🧲", t: "Price above VWAP", g: "vwap", f: (x, i) => x.c[i] > x.vw[i], what: "Close is above the volume-weighted average price (20 candles on daily, today's VWAP intraday). Buyers are paying up.", trap: "Price can sit around VWAP for a long time. Above VWAP alone isn't an entry." },
    { id: "vwd", e: "🧊", t: "Price below VWAP", g: "vwap", f: (x, i) => x.c[i] < x.vw[i], what: "Close is below the volume-weighted average price. Sellers have the upper hand.", trap: "Big stocks often mean-revert to VWAP, so shorts far below it can get squeezed." },
    { id: "vol2", e: "📊", t: "Volume 2× the 20-candle average", g: "vol", f: (x, i) => x.va[i] && x.v[i] > 2 * x.va[i], what: "Unusually heavy trading. Something is happening: news, results, or big players.", trap: "High volume tells you activity, not direction. Check whether the candle closed up or down." },
    { id: "hi", e: "🏔️", t: "Highest close of the past year", g: "brk", f: (x, i) => { const n = Math.min(i, 250); if (n < 100) return false; for (let k = i - n; k < i; k++) if (x.c[k] >= x.c[i]) return false; return true; }, what: "Today's close is the highest in about a year. Breakout traders love this.", trap: "Breakouts often pull back. Have a stop below the breakout level." },
    { id: "ib", e: "📦", t: "Inside candle", g: "brk", f: (x, i) => x.b[i].h < x.b[i - 1].h && x.b[i].l > x.b[i - 1].l, what: "Today's range is inside yesterday's. The market is pausing, and a bigger move often follows.", trap: "You don't know the direction. Wait for the break and keep the stop on the other side." },
  ];
  const PREM = (g) => (Ent.p.scrLocked || NPlans.PREMIUM_RULE_GROUPS).includes(g);
  const LOCKMSG = "RSI, VWAP and custom rules are in Plus. EMA and Supertrend screeners are Pro only. Volume and breakout rules stay free.";
  const S = N.load("scan", { uni: "top", tf: "D", sel: ["a200", "stu"], custom: [], auto: false });
  let el, last = null, timer = null;

  App.register("scan", {
    mount(root) { el = root; draw(); },
    show() { if (!!Feed.dhan !== !!el.querySelector(".scan-build")) draw(); },
    hide() { },
  });

  function draw() {
    if (!Feed.dhan) { el.innerHTML = `<div class="scan"><div class="scan-head"><div><div class="k">Live · your own broker</div><h1>Live screener</h1>
        <p class="lead">The screener runs on today's prices, so it needs your broker connected. SEBI keeps our own NSE data at least ${N.LAG_DAYS} days old, and scanning old prices doesn't help anyone.</p></div></div>
        <div class="card"><button class="btn primary big full" id="toLive">🔌 Connect your broker in 3 steps</button></div></div>`;
      $("#toLive", el).onclick = () => App.go("live"); return; }
    el.innerHTML = `
    <div class="scan">
      <div class="scan-head"><div><div class="k">Live · ${N.esc(Feed.broker || "your broker")}</div><h1>Live screener</h1><p class="lead">Pick a timeframe and some rules. Ninja scans the market and tells you what each signal really means, and how often it worked before.</p></div></div>
      <div class="scan-grid">
        <div class="card scan-build">
          <div class="stepn"><span>1</span>Which stocks?</div>
          <div class="seg full" id="uni"><button data-u="top">Top 50 most traded</button><button data-u="all">All 285 stocks</button><button data-u="idx">Indices</button></div>
          <div class="stepn"><span>2</span>Timeframe</div>
          <div class="seg full" id="tf"><button data-t="D">Daily</button><button data-t="W">Weekly</button><button data-t="15">15 min ${Feed.dhan ? "" : "🔌"}</button><button data-t="60">1 hour ${Feed.dhan ? "" : "🔌"}</button></div>
          <div class="stepn"><span>3</span>Rules <small>(stocks must match all of them)</small></div>
          <div class="rules">${["trend", "st", "rsi", "vwap", "vol", "brk"].map((g) => `<div class="rg"><div class="rgh">${{ trend: "Trend · EMA", st: "Supertrend", rsi: "RSI", vwap: "VWAP", vol: "Volume", brk: "Breakouts" }[g]}</div>${C.filter((c) => c.g === g).map((c) => `<button class="rule ${S.sel.includes(c.id) && !PREM(c.g) ? "on" : ""} ${PREM(c.g) ? "lk" : ""}" data-c="${c.id}"><span>${c.e}</span>${c.t}${PREM(c.g) ? " 🔒" : ""}</button>`).join("")}</div>`).join("")}</div>
          <div class="stepn"><span>4</span>Your own rule <small>(optional)</small></div>
          <div id="custom"></div><button class="btn sm ghost" id="addc">+ Add a rule</button>
          <div class="scan-go"><label class="sw"><input type="checkbox" id="auto" ${S.auto ? "checked" : ""}> Re-scan every minute while NSE is open</label><button class="btn primary big" id="run">🔍 Scan now</button></div>
        </div>
        <div class="scan-right">
          <div class="card learnbox" id="learn"></div>
          <div class="card" id="res"><div class="empty big">Pick your rules and press <b>Scan now</b>.</div></div>
        </div>
      </div>
    </div>`;
    $$("#uni button", el).forEach((b) => { b.classList.toggle("on", b.dataset.u === S.uni); b.onclick = () => { S.uni = b.dataset.u; persist(); draw(); }; });
    $$("#tf button", el).forEach((b) => { b.classList.toggle("on", b.dataset.t === String(S.tf)); b.onclick = () => {
      const v = b.dataset.t; if ((v === "15" || v === "60") && !Feed.dhan) return N.modal(`<h2>Intraday scans need the live feed</h2><p>Your saved data has daily candles for every stock, so Daily and Weekly scans work offline.</p><p>For 15-minute and 1-hour scans, open the app with <b>Start Live (Dhan).bat</b> after adding your Dhan keys. The screener then pulls fresh intraday candles for the stocks you scan.</p>`, { cls: "narrow" });
      S.tf = isNaN(+v) ? v : +v; persist(); draw(); }; });
    $$(".rule", el).forEach((b) => (b.onclick = () => { const id = b.dataset.c; if (PREM(C.find((c) => c.id === id).g)) { teach(id); return App.premium(LOCKMSG); } S.sel = S.sel.includes(id) ? S.sel.filter((x) => x !== id) : [...S.sel, id]; b.classList.toggle("on"); persist(); teach(id); }));
    $("#addc", el).onclick = () => { if (PREM("custom")) return App.premium(LOCKMSG); S.custom.push({ a: "close", op: ">", b: "ema50", v: 0 }); persist(); custom(); };
    $("#auto", el).onchange = (e) => { S.auto = e.target.checked; persist(); };
    $("#run", el).onclick = run;
    custom(); teach(S.sel[S.sel.length - 1]);
    clearInterval(timer); timer = setInterval(() => { if (S.auto && N.market().open && App.cur === "scan") run(true); }, 60000);
  }
  const persist = () => N.save("scan", S);
  const SRC = [["close", "Close price"], ["ema9", "EMA 9"], ["ema20", "EMA 20"], ["ema50", "EMA 50"], ["ema200", "EMA 200"], ["vwap", "VWAP"], ["st", "Supertrend line"], ["rsi", "RSI 14"], ["chg", "Change % (1 candle)"], ["num", "a number"]];
  const OPS = [[">", "is above"], ["<", "is below"], ["xa", "crosses above"], ["xb", "crosses below"]];
  function custom() {
    $("#custom", el).innerHTML = S.custom.map((r, k) => `<div class="crow" data-k="${k}"><select data-f="a">${SRC.filter((s) => s[0] !== "num").map(([v, t]) => `<option value="${v}" ${v === r.a ? "selected" : ""}>${t}</option>`).join("")}</select>
      <select data-f="op">${OPS.map(([v, t]) => `<option value="${v}" ${v === r.op ? "selected" : ""}>${t}</option>`).join("")}</select>
      <select data-f="b">${SRC.map(([v, t]) => `<option value="${v}" ${v === r.b ? "selected" : ""}>${t}</option>`).join("")}</select>
      ${r.b === "num" ? `<input type="number" data-f="v" value="${r.v}">` : ""}<button class="lnk" data-x="${k}">✕</button></div>`).join("");
    $$(".crow select, .crow input", el).forEach((s) => (s.onchange = () => { const r = S.custom[+s.closest(".crow").dataset.k]; r[s.dataset.f] = s.dataset.f === "v" ? +s.value : s.value; persist(); custom(); }));
    $$("[data-x]", el).forEach((b) => (b.onclick = () => { S.custom.splice(+b.dataset.x, 1); persist(); custom(); }));
  }
  function teach(id) {
    const c = C.find((x) => x.id === id), box = $("#learn", el);
    if (!c) { box.innerHTML = `<div class="k">🎓 Learn while you scan</div><p>Tap any rule to see what it means and the trap most beginners fall into.</p>`; return; }
    box.innerHTML = `<div class="k">🎓 ${c.e} ${c.t}</div><div class="lb2"><div><b class="pos">What it means</b><p>${c.what}</p></div><div><b class="warn">The trap</b><p>${c.trap}</p></div></div>`;
    box.classList.remove("pop"); void box.offsetWidth; box.classList.add("pop");
  }

  // ---------- indicator bundle per symbol ----------
  function bundle(sym, bars) {
    const c = bars.map((b) => b.c), v = bars.map((b) => b.v || 0), I = N.ind;
    return { sym, b: bars, c, v, e9: I.ema(c, 9), e20: I.ema(c, 20), e50: I.ema(c, 50), e200: I.ema(c, 200), rsi: I.rsi(c, 14), st: I.supertrend(bars, 10, 3),
      vw: typeof S.tf === "number" ? I.vwap(bars) : I.rvwap(bars, 20), va: (() => { const sm = I.sma(v, 20); return sm.map((x, i) => (i ? sm[i - 1] : null)); })() };
  }
  function src(x, s, i, r) { switch (s) { case "close": return x.c[i]; case "ema9": return x.e9[i]; case "ema20": return x.e20[i]; case "ema50": return x.e50[i]; case "ema200": return x.e200[i];
      case "vwap": return x.vw[i]; case "st": return x.st.line[i]; case "rsi": return x.rsi[i]; case "chg": return i ? ((x.c[i] - x.c[i - 1]) / x.c[i - 1]) * 100 : null; case "num": return r.v; } }
  function customOk(x, i, r) { const a = src(x, r.a, i, r), b = src(x, r.b, i, r), a0 = src(x, r.a, i - 1, r), b0 = src(x, r.b, i - 1, r); if (a == null || b == null) return false;
    if (r.op === ">") return a > b; if (r.op === "<") return a < b; if (a0 == null || b0 == null) return false; if (r.op === "xa") return a > b && a0 <= b0; return a < b && a0 >= b0; }
  const match = (x, i) => i > 2 && S.sel.every((id) => C.find((c) => c.id === id).f(x, i)) && S.custom.every((r) => customOk(x, i, r));

  async function getBars(sym) {
    if (typeof S.tf !== "number") { await Feed.fill(sym); return Feed.bars(sym, S.tf); }
    if (!Brokers.ready()) throw new Error("Intraday scans need your broker connected (Live tab)");
    return Brokers.candles(sym, S.tf, 20);
  }
  async function run(quiet) {
    { S.sel = S.sel.filter((id) => !PREM(C.find((c) => c.id === id).g)); if (PREM("custom")) S.custom = []; persist(); }
    if (!S.sel.length && !S.custom.length) return N.toast("Pick at least one rule", "err");
    const uni = S.uni === "idx" ? Object.keys(N.INDICES).filter((s) => s !== "INDIAVIX") : S.uni === "top" ? TOP50 : N.STOCKS;
    const res = $("#res", el);
    if (!quiet) res.innerHTML = `<div class="radar"><div class="sweep"></div><div class="rc"><b id="scN">0</b><small>of ${uni.length} scanned</small><div id="scS"></div></div></div>`;
    const out = [], X = []; let done = 0, fail = 0;
    const t0 = performance.now();
    for (const s of uni) {
      try { const b = await getBars(s); if (b.length > 30) { const x = bundle(s, b); X.push(x); if (match(x, b.length - 1)) out.push(x); } } catch (e) { fail++; }
      done++; if (!quiet && done % 5 === 0) { $("#scN", el).textContent = done; $("#scS", el).textContent = s; await new Promise((r) => setTimeout(r, 12)); }
    }
    if (!quiet) { const wait = 1100 - (performance.now() - t0); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); }
    last = { out, X, uni };
    results(out, X, fail);
  }
  function results(out, X, fail) {
    const res = $("#res", el), rules = [...S.sel.map((id) => C.find((c) => c.id === id).e + " " + C.find((c) => c.id === id).t), ...S.custom.map((r) => `${SRC.find((x) => x[0] === r.a)[1]} ${OPS.find((x) => x[0] === r.op)[1]} ${r.b === "num" ? r.v : SRC.find((x) => x[0] === r.b)[1]}`)];
    const bt = history(X);
    const tfl = { D: "daily", W: "weekly", 15: "15-minute", 60: "1-hour" }[S.tf];
    res.innerHTML = `<div class="res-head"><div><div class="big-v">${out.length} <small>match${out.length === 1 ? "" : "es"}</small></div><div class="note">${rules.join(" + ")} · ${tfl} candles${Feed.status().open ? " · live" : ` · as of ${N.fmtDate(Feed.P.NIFTY.asOf)}`}${fail ? ` · ${fail} failed to load` : ""}</div></div></div>
      ${bt ? `<div class="bt"><div class="k">📜 How did this signal do before? (all ${X.length} symbols, about a year of ${tfl} candles)</div>
        <div class="btg"><div><b>${bt.n}</b><small>times it fired</small></div><div><b class="${bt.up5 >= 50 ? "pos" : "neg"}">${bt.up5.toFixed(0)}%</b><small>higher after 5 candles</small></div><div><b class="${N.cls(bt.avg5)}">${bt.avg5 >= 0 ? "+" : ""}${bt.avg5.toFixed(2)}%</b><small>average move after 5</small></div><div><b class="${bt.up10 >= 50 ? "pos" : "neg"}">${bt.up10.toFixed(0)}%</b><small>higher after 10 candles</small></div></div>
        <p class="note">${bt.up10 >= 58 ? "That's better than a coin flip (50%), but it still failed " + (100 - bt.up10).toFixed(0) + "% of the time. A stop loss is not optional." : bt.up10 >= 45 ? "That's close to a coin flip (50%). On its own this signal is not an edge. Combine it with a trend filter and a stop loss." : "Price went DOWN more often than up after this signal. Interesting for shorts, or a reason to avoid buying here."}</p></div>` : ""}
      ${out.length ? `<div class="rlist">${out.map((x, k) => { const i = x.c.length - 1, ch = ((x.c[i] - x.c[i - 1]) / x.c[i - 1]) * 100;
          return `<div class="ritem plain" style="animation-delay:${Math.min(k, 20) * 30}ms" data-s="${x.sym}"><div class="ri-n"><b>${x.sym}</b><small>${N.esc(N.name(x.sym))}</small></div>
            <div class="ri-p"><b>${N.px(x.c[i])}</b><small class="${N.cls(ch)}">${N.pct(ch)}</small></div>
            <div class="ri-a"><button class="btn sm" data-a="chart">Preview</button><button class="btn sm buy" data-a="trade">Trade</button></div></div>`; }).join("")}</div>`
        : `<div class="empty">Nothing matches all of these rules right now. Try removing one rule, or switch to "All 285 stocks".</div>`}`;
    $$(".ritem", res).forEach((r) => r.querySelectorAll("button").forEach((b) => (b.onclick = () => { const s = r.dataset.s; if (b.dataset.a === "trade") App.go("trade", { sym: s }); else preview(s); })));
  }
  // signal history: when the full rule set turns true (fresh), what happened next
  function history(X) {
    let n = 0, u5 = 0, u10 = 0, s5 = 0, n10 = 0;
    for (const x of X) { let prev = false; for (let i = 5; i < x.c.length - 5; i++) { const m = match(x, i); if (m && !prev) { n++; const r5 = (x.c[i + 5] - x.c[i]) / x.c[i]; s5 += r5; if (r5 > 0) u5++; if (i + 10 < x.c.length) { n10++; if (x.c[i + 10] > x.c[i]) u10++; } } prev = m; } }
    if (n < 5) return null; return { n, up5: (u5 / n) * 100, avg5: (s5 / n) * 100, up10: n10 ? (u10 / n10) * 100 : 0 };
  }
  function preview(sym) {
    const x = last.X.find((q) => q.sym === sym); if (!x) return;
    const i = x.c.length - 1, d20 = x.e20[i] ? ((x.c[i] - x.e20[i]) / x.e20[i]) * 100 : 0;
    const chips = `<div class="ri-t pv-t"><span class="chip ${x.rsi[i] > 70 ? "r" : x.rsi[i] < 30 ? "c" : ""}">RSI ${x.rsi[i] ? x.rsi[i].toFixed(0) : "-"}</span><span class="chip ${x.st.dir[i] > 0 ? "g" : "r"}">Supertrend ${x.st.dir[i] > 0 ? "up" : "down"}</span><span class="chip">${d20 >= 0 ? "+" : ""}${d20.toFixed(1)}% vs EMA20</span>${x.va[i] ? `<span class="chip">Volume ${(x.v[i] / x.va[i]).toFixed(1)}×</span>` : ""}</div>`;
    const m = N.modal(`<div class="pv-h"><b>${sym}</b> <span class="note">${N.esc(N.name(sym))}</span><div class="grow"></div><button class="btn sm buy" id="pvT">Trade</button><button class="btn sm" id="pvP">Practise it</button></div>${chips}<div class="pv-c"></div>`, { cls: "wide chartmodal" });
    const g = new Set(S.sel.map((id) => C.find((c) => c.id === id).g)), ch = new NChart($(".pv-c", m.el), { title: sym });
    ch.setOverlays({ ema: g.has("trend") ? [20, 50, 200] : [20], st: g.has("st"), rsi: g.has("rsi"), vwap: g.has("vwap") }); ch.setBars(x.b);
    const mk = []; let prev = false; for (let i = 5; i < x.c.length; i++) { const ok = match(x, i); if (ok && !prev) mk.push({ i, side: "B", color: "#38bdf8" }); prev = ok; } ch.setMarkers(mk);
    $("#pvT", m.el).onclick = () => { m.close(); App.go("trade", { sym }); };
    $("#pvP", m.el).onclick = () => { m.close(); Practice.stock(sym); App.go("practice"); };
  }
})();

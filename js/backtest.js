// Backtest Lab: the heart of NINJA PAPER TRADE. Pick a market, pick (or build) a rule, run it on years of real
// past candles, then see honestly how it would have done: equity curve vs buy & hold, every trade on the chart,
// a calendar of good and bad months, coach insights, an "is it luck?" test, a robustness check and an optimiser.
(function () {
  const { $, $$ } = N, S = () => NBT.STRATS, DAY = 864e5;
  const IDX1M = { NIFTY: "Nifty 50", BANKNIFTY: "Bank Nifty", SENSEX: "Sensex" };
  const IDXD = { NIFTY: "Nifty 50", BANKNIFTY: "Bank Nifty", FINNIFTY: "Fin Nifty", NIFTYIT: "Nifty IT", MIDCAP100: "Midcap 100" };
  const POPULAR = ["RELIANCE", "HDFCBANK", "TCS", "INFY", "ICICIBANK", "SBIN", "TATASTEEL", "ITC", "BAJFINANCE", "ETERNAL"];
  const DEF = { group: "idx", mkt: "NIFTY", tf: 5, mode: "fut", strikeOff: 0, strat: "emaX", fast: 9, slow: 21, stLen: 10, stMul: 3, lo: 30, hi: 70, n: 20, k: 2, mins: 15,
    ca: "close", can: 20, cop: "xup", cb: "ema", cbn: 50, and: 0, da: "adx", dan: 14, dop: "gt", db: "num", dbn: 25, sellOwn: 0, sa: "close", san: 20, sop: "xdn", sb: "ema", sbn: 50, dir: "both", sl: { type: "pts", v: 30 }, tp: { type: "pts", v: 60 }, trail: false, filter: 0, maxBars: 0, exitOpp: true,
    lots: 1, capital: 1000000, alloc: 100, days: 120, years: 3, startTime: "09:20", lastEntry: "14:45", squareOff: "15:15", maxPerDay: 3 };
  const BT = Object.assign({}, DEF, N.load("bt", {}));
  const save = () => N.save("bt", BT);
  let el, chart = null, last = null, busy = false;

  const isC = () => BT.group === "crypto", isIdx1m = () => BT.group === "idx" && typeof BT.tf === "number" && IDX1M[BT.mkt];
  const intraday = () => !!isIdx1m();
  const fnoStk = () => BT.group === "stk" && window.Opt && Opt.stocks().includes(BT.mkt);
  const optOk = () => intraday() || fnoStk();
  const mktName = () => isC() ? Crypto.LIST[BT.mkt].name : N.name(BT.mkt);
  const QUESTS = [
    ["first", "🧪", "First experiment", "Run any backtest"],
    ["five", "🔭", "Explorer", "Test 5 different strategies"],
    ["beat", "🏁", "Beat the market", "Make more than buy & hold (10+ trades)"],
    ["pf", "🛡️", "Steady hands", "Profit factor 1.5+ with 30+ trades"],
    ["lowdd", "🧘", "Calm curve", "Profitable with drawdown under 5%"],
    ["robust", "🧱", "Holds up", "Profitable on both the first 70% and the last 30% of the data"],
    ["luck", "🎲", "Not luck", "Beat 90% of random traders"],
    ["opt", "🧮", "Optimiser", "Run an optimisation (and read the warning!)"],
    ["battle", "⚔️", "Strategy battle", "Run a strategy battle"],
    ["gradeA", "🥇", "Grade A", "Earn an A grade"],
  ];
  const Q = N.load("btQuests", {}), tried = new Set(N.load("btTried", []));
  function quest(id) { if (Q[id]) return; Q[id] = Date.now(); N.save("btQuests", Q); const q = QUESTS.find((x) => x[0] === id); N.toast(`${q[1]} Badge unlocked: ${q[2]}`, "ok"); confetti(); paintQuests(); }

  App.register("backtest", { mount(root) { el = root; draw(); }, show() { if (chart) chart.resize(); }, hide() {} });

  // ---------------- form ----------------
  function draw() {
    const runs = N.load("btRuns", []);
    el.innerHTML = `<div class="bt">
      <div class="bt-hero"><div><div class="k">Free · real past data · 30+ days old</div><h1>Backtest Lab <span class="grad">test before you trust</span></h1>
        <p class="lead">Pick a market and a rule. In a second you see how it would really have done on years of real candles, every trade, every rupee of charges. Then try to beat it.</p></div>
        <div class="bt-chips"><div><b id="runN">${runs.length}</b><small>runs saved</small></div><div><b id="qCount">0/${QUESTS.length}</b><small>badges</small></div><div><b>${N.fmtDay(N.dayMs(N.CUTOFF))}</b><small>data up to <a data-why="lag">why?</a></small></div></div></div>
      <div class="bt-grid"><div class="bt-form card" id="btForm"></div><div class="bt-out" id="btOut"></div></div>
      <h2 class="sec">Badges</h2><div class="quests" id="quests"></div>
      <h2 class="sec">Your lab notebook <small class="note">every run is saved here; tap one to load it</small></h2><div id="btRuns"></div></div>`;
    form(); empty(); paintQuests(); paintRuns();
    $$("[data-why]", el).forEach((a) => (a.onclick = () => Why.open(a.dataset.why)));
  }
  function form() {
    const f = $("#btForm", el), st = S()[BT.strat];
    if (st.intraday && !intraday()) BT.strat = "emaX";
    const tfs = BT.group === "idx" && IDX1M[BT.mkt] ? [[1, "1m"], [3, "3m"], [5, "5m"], [15, "15m"], [30, "30m"], [60, "1h"], ["D", "1D"], ["W", "1W"]] : isC() ? (Crypto.isFx(BT.mkt) ? [[15, "15m"], [60, "1h"], [240, "4h"], ["D", "1D"]] : [[15, "15m"], [60, "1h"], [240, "4h"]]) : [["D", "1D"], ["W", "1W"]];
    if (!tfs.some(([v]) => v === BT.tf)) BT.tf = tfs[0][0] === 1 ? 5 : tfs[0][0];
    if (!optOk()) BT.mode = "fut";
    const lvl = (k, lab) => `<div class="sf"><label>${lab}</label><div class="lvl"><input type="number" min="0" step="0.5" data-l="${k}" value="${BT[k] ? BT[k].v : 0}"><select data-lt="${k}">${[["pts", BT.mode === "opt" ? "₹ premium" : "points"], ["pct", "%"], ...(BT.mode === "opt" ? [] : [["atr", "× ATR"]])].map(([v, t]) => `<option value="${v}" ${BT[k] && BT[k].type === v ? "selected" : ""}>${t}</option>`).join("")}</select></div></div>`;
    const sl = (k, [def, lo, hi, step, lab]) => `<div class="sf"><label>${lab}: <b data-pv="${k}">${BT[k] ?? def}</b></label><input type="range" min="${lo}" max="${hi}" step="${step}" data-p="${k}" value="${BT[k] ?? def}"></div>`;
    const visible = Object.entries(S()).filter(([, s]) => !s.intraday || intraday()).sort(([a], [b]) => (b === "custom") - (a === "custom"));
    f.innerHTML = `
      <div class="step"><span>1</span>Market</div>
      <div class="seg sm grp">${[["idx", "📊 Indices"], ["stk", "🏦 Stocks"], ["crypto", "₿ Crypto, gold & FX"]].map(([v, t]) => `<button data-g="${v}" class="${BT.group === v ? "on" : ""}">${t}</button>`).join("")}</div>
      <div class="mk">${BT.group === "idx" ? Object.entries({ ...IDX1M, ...IDXD }).map(([k, t]) => `<button class="chip ${BT.mkt === k ? "on" : ""}" data-m="${k}">${t}${IDX1M[k] ? "" : " <small>daily</small>"}</button>`).join("")
        : BT.group === "stk" ? `<input id="stIn" list="btStk" placeholder="Search 285 NSE stocks" value="${N.STOCKS.includes(BT.mkt) ? BT.mkt : ""}" autocomplete="off"><datalist id="btStk">${N.STOCKS.map((s) => `<option value="${s}">${N.esc(N.name(s))}</option>`).join("")}</datalist>
          ${fnoStk() ? `<p class="note">✓ ${BT.mkt} is an F&O stock: you can test it with its options.</p>` : ""}<div class="chips">${POPULAR.filter((s) => N.STOCKS.includes(s)).map((s) => `<button class="chip ${BT.mkt === s ? "on" : ""}" data-m="${s}">${s}</button>`).join("")}</div>`
        : Crypto.SYMS.map((k) => `<button class="chip ${BT.mkt === k ? "on" : ""}" data-m="${k}">${Crypto.LIST[k].name}</button>`).join("")}</div>
      <div class="sf"><label>Candle size</label><div class="seg sm" id="tf">${tfs.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(BT.tf) ? "on" : ""}">${t}</button>`).join("")}</div></div>
      ${optOk() ? `<div class="sf"><label>Trade with</label><div class="seg sm" id="mode"><button data-v="fut" class="${BT.mode === "fut" ? "on" : ""}">${intraday() ? "Futures" : "Shares"}</button><button data-v="opt" class="${BT.mode === "opt" ? "on" : ""}">Options (buy <span class="tag-ce">CE</span> / <span class="tag-pe">PE</span>)</button></div></div>
        ${BT.mode === "opt" ? `<div class="sf"><label>Strike</label><div class="seg sm" id="off">${[[-1, "ITM 1"], [0, "ATM"], [1, "OTM 1"], [2, "OTM 2"]].map(([v, t]) => `<button data-v="${v}" class="${v === BT.strikeOff ? "on" : ""}">${t}</button>`).join("")}</div><p class="note">Buy signal buys a Call, sell signal buys a Put, nearest ${intraday() ? "" : "monthly "}expiry${intraday() ? "" : ", held at most until expiry"}. Past premiums are estimated from the real index and India VIX <a data-why="optdata">why?</a></p></div>` : ""}` : ""}
      <div class="step"><span>2</span>Strategy</div>
      <div class="sgal">${visible.map(([k, s]) => `<button class="scard ${k === "custom" ? "own" : ""} ${BT.strat === k ? "on" : ""}" data-s="${k}"><span class="se">${s.emo}</span><b>${s.name}</b><small>${s.kind} · ${s.level}</small>${tried.has(k) ? '<i class="tick">✓</i>' : ""}</button>`).join("")}</div>
      <div class="sidea"><b>${st.emo} ${st.name}.</b> ${st.idea}</div>
      ${BT.strat === "custom" ? custom() : `<div class="params">${Object.entries(st.p).map(([k, v]) => sl(k, v)).join("")}</div>`}
      <div class="step"><span>3</span>Rules & risk</div>
      <div class="sf"><label>Direction</label><div class="seg sm" id="dir">${[["long", "Buy only"], ["short", "Sell only"], ["both", "Both"]].map(([v, t]) => `<button data-v="${v}" class="${BT.dir === v ? "on" : ""}">${t}</button>`).join("")}</div>${BT.group === "stk" && BT.dir !== "long" ? `<p class="note">Shares can't be sold short overnight in India. Sell trades here act like stock futures.</p>` : ""}</div>
      <div class="two">${lvl("sl", "Stop loss")}${lvl("tp", "Target")}</div>
      <div class="two"><div class="sf"><label>Trailing stop</label><div class="seg sm" id="trail"><button data-v="0" class="${!BT.trail ? "on" : ""}">Off</button><button data-v="1" class="${BT.trail ? "on" : ""}">Trail it</button></div></div>
        <div class="sf"><label>Trend filter</label><select id="flt">${[[0, "Off"], [50, "Trade with 50 EMA"], [100, "Trade with 100 EMA"], [200, "Trade with 200 EMA"]].map(([v, t]) => `<option value="${v}" ${+BT.filter === v ? "selected" : ""}>${t}</option>`).join("")}</select></div></div>
      <details class="more"><summary>More settings</summary>
        <div class="two"><div class="sf"><label>Exit after (candles, 0 = off)</label><input type="number" min="0" max="500" id="mb" value="${BT.maxBars}"></div>
          <div class="sf"><label>Exit on opposite signal</label><div class="seg sm" id="eo"><button data-v="1" class="${BT.exitOpp ? "on" : ""}">Yes</button><button data-v="0" class="${!BT.exitOpp ? "on" : ""}">No</button></div></div></div>
        ${intraday() ? `<div class="two"><div class="sf"><label>First entry</label><input type="time" id="t1" value="${BT.startTime}"></div><div class="sf"><label>No entries after</label><input type="time" id="t2" value="${BT.lastEntry}"></div><div class="sf"><label>Square off</label><input type="time" id="t3" value="${BT.squareOff}"></div><div class="sf"><label>Max trades a day</label><input type="number" id="mpd" min="1" max="20" value="${BT.maxPerDay}"></div></div>` : ""}
      </details>
      <div class="two"><div class="sf"><label>${BT.group === "stk" && BT.mode !== "opt" ? "Money per trade" : isC() ? `Contracts (1 = ${Crypto.LIST[BT.mkt].cs} ${Crypto.LIST[BT.mkt].unit})` : `Lots (${lotSize()} each)`}</label>${BT.group === "stk" && BT.mode !== "opt" ? `<select id="cap">${[100000, 250000, 500000, 1000000].map((v) => `<option value="${v}" ${BT.capital === v ? "selected" : ""}>${N.rs(v)}</option>`).join("")}</select>` : `<input type="number" id="lots" min="1" max="${isC() ? 1000 : 50}" value="${BT.lots}">`}</div>
        <div class="sf"><label>Test period</label><div class="seg sm" id="per">${periods().map(([v, t]) => `<button data-v="${v}" class="${!BT.range && v === (intraday() || isC() ? BT.days : BT.years) ? "on" : ""}">${t}</button>`).join("")}<button data-v="dates" class="${BT.range ? "on" : ""}">📅 Dates</button></div>
          ${BT.range ? `<div class="two dr"><input type="date" id="d1" value="${BT.d1 || ""}" max="${N.CUTOFF}"><input type="date" id="d2" value="${BT.d2 || N.CUTOFF}" max="${N.CUTOFF}"></div><p class="note">Pick any start and end date. NSE data stops at ${N.fmtDate(N.dayMs(N.CUTOFF), true)} (30-day rule).</p>` : ""}</div></div>
      <div class="plain" id="plain"></div>
      <button class="btn primary big full run" id="run">▶ Run backtest</button>
      <div class="extra"><button class="btn sm ghost" id="battle">⚔️ Strategy battle</button><button class="btn sm ghost" id="optB">🧮 Optimise</button><button class="btn sm ghost" id="reset">↺ Reset</button></div>`;
    wire(f); plain();
  }
  function custom() {
    const groups = {}; Object.entries(NBT.SRC).forEach(([k, d]) => (groups[d[2]] = groups[d[2]] || []).push([k, d]));
    const src = (k, nk) => { const d = NBT.SRC[BT[k]] || NBT.SRC.close;
      return `<select data-c="${k}">${Object.entries(groups).map(([g, xs]) => `<optgroup label="${g}">${xs.map(([v, x]) => `<option value="${v}" ${BT[k] === v ? "selected" : ""}>${x[0]}</option>`).join("")}</optgroup>`).join("")}</select>${d[1] != null ? `<input type="number" data-c="${nk}" value="${BT[nk] ?? d[1]}" step="any" class="cn" aria-label="${BT[k] === "num" ? "number" : "length"}">` : ""}`; };
    const ops = (k, only) => `<select data-c="${k}">${Object.entries(NBT.OPS).filter(([v]) => !only || only.includes(v)).map(([v, t]) => `<option value="${v}" ${BT[k] === v ? "selected" : ""}>${t}</option>`).join("")}</select>`;
    return `<div class="cbox">
      <div class="tpls"><small>Quick ideas, tap to load:</small>${NBT.TEMPLATES.map(([t], i) => `<button class="chip" data-tpl="${i}">${t}</button>`).join("")}</div>
      <div class="cust"><span class="ck buy">BUY when</span>${src("ca", "can")}${ops("cop")}${src("cb", "cbn")}</div>
      ${BT.and ? `<div class="cust"><span class="ck">AND</span>${src("da", "dan")}${ops("dop", ["gt", "lt"])}${src("db", "dbn")}<button class="btn sm ghost" data-and="0">✕</button></div>` : `<button class="btn sm ghost" data-and="1">+ Add a second condition (AND)</button>`}
      <div class="sf"><label>Sell / exit rule</label><div class="seg sm" id="sown"><button data-v="0" class="${!BT.sellOwn ? "on" : ""}">Mirror of my buy rule</button><button data-v="1" class="${BT.sellOwn ? "on" : ""}">Write my own</button></div></div>
      ${BT.sellOwn ? `<div class="cust"><span class="ck sell">SELL when</span>${src("sa", "san")}${ops("sop")}${src("sb", "sbn")}</div>` : ""}
      <p class="note">Mirror means support ↔ resistance, oversold 30 ↔ overbought 70, crosses above ↔ crosses below. Stop loss, target and direction below still apply.</p></div>`;
  }
  const lotSize = () => (BT.mode === "opt" ? NOpt.spec(BT.mkt).lot : N.lot(BT.mkt) || 1);
  const periods = () => intraday() ? [[20, "1M"], [60, "3M"], [120, "6M"], [250, "1Y"], [500, "2Y"], [1250, "5Y"]] : isC() ? [[30, "1M"], [90, "3M"], [180, "6M"], [365, "1Y"]] : [[1, "1Y"], [3, "3Y"], [5, "5Y"], [11, "Since 2016"]];
  function wire(f) {
    const re = () => { save(); form(); };
    $$("[data-g]", f).forEach((b) => (b.onclick = () => { BT.group = b.dataset.g; BT.mkt = BT.group === "idx" ? "NIFTY" : BT.group === "stk" ? "RELIANCE" : Crypto.SYMS[0];
      if (BT.group === "stk") { BT.tf = "D"; BT.sl = { type: "pct", v: 5 }; BT.tp = { type: "pct", v: 15 }; BT.dir = "long"; }
      if (BT.group === "crypto") { BT.tf = 60; BT.sl = { type: "pct", v: 2 }; BT.tp = { type: "pct", v: 4 }; BT.lots = 10; BT.days = 180; }
      if (BT.group === "idx") { BT.tf = 5; BT.sl = { type: "pts", v: 30 }; BT.tp = { type: "pts", v: 60 }; BT.lots = 1; }
      re(); }));
    $$("[data-m]", f).forEach((b) => (b.onclick = () => { BT.mkt = b.dataset.m; if (BT.group === "idx" && !IDX1M[BT.mkt]) { BT.tf = "D"; BT.sl = { type: "pct", v: 2 }; BT.tp = { type: "pct", v: 6 }; } re(); }));
    const si = $("#stIn", f); si && (si.onchange = () => { const v = si.value.trim().toUpperCase(); if (N.STOCKS.includes(v)) { BT.mkt = v; re(); } else N.toast("Pick a stock from the list", "err"); });
    const seg = (id, fn) => $$(`#${id} button`, f).forEach((b) => (b.onclick = () => { fn(b.dataset.v); re(); }));
    seg("tf", (v) => { const was = intraday(); BT.tf = isNaN(+v) ? v : +v; if (was !== intraday()) Object.assign(BT, intraday() ? { sl: { type: "pts", v: 30 }, tp: { type: "pts", v: 60 } } : { sl: { type: "pct", v: 2 }, tp: { type: "pct", v: 6 }, mode: "fut" }); });
    seg("mode", (v) => { BT.mode = v; Object.assign(BT, v === "opt" ? { sl: { type: "pct", v: 30 }, tp: { type: "pct", v: 60 } } : BT.group === "stk" ? { sl: { type: "pct", v: 5 }, tp: { type: "pct", v: 15 } } : { sl: { type: "pts", v: 30 }, tp: { type: "pts", v: 60 } }); });
    seg("off", (v) => (BT.strikeOff = +v)); seg("dir", (v) => (BT.dir = v)); seg("trail", (v) => (BT.trail = v === "1")); seg("eo", (v) => (BT.exitOpp = v === "1"));
    seg("per", (v) => { if (v === "dates") { BT.range = 1; if (!BT.d1) BT.d1 = N.ymd(N.dayMs(N.CUTOFF) - (intraday() ? 60 : isC() ? 180 : 730) * DAY); return; } BT.range = 0; intraday() || isC() ? (BT.days = +v) : (BT.years = +v); });
    for (const id of ["d1", "d2"]) { const x = $("#" + id, f); x && (x.onchange = () => { BT[id] = x.value; if (BT.d1 && BT.d2 && BT.d1 > BT.d2) [BT.d1, BT.d2] = [BT.d2, BT.d1]; re(); }); }
    $$("[data-s]", f).forEach((b) => (b.onclick = () => { BT.strat = b.dataset.s; const st = S()[BT.strat]; for (const [k, v] of Object.entries(st.p)) BT[k] = v[0]; re(); }));
    $$("[data-p]", f).forEach((x) => (x.oninput = () => { BT[x.dataset.p] = +x.value; $(`[data-pv="${x.dataset.p}"]`, f).textContent = x.value; save(); plain(); }));
    $$("[data-l]", f).forEach((x) => (x.onchange = () => { const k = x.dataset.l; BT[k] = { type: (BT[k] && BT[k].type) || "pct", v: Math.max(0, +x.value || 0) }; save(); plain(); }));
    $$("[data-lt]", f).forEach((x) => (x.onchange = () => { const k = x.dataset.lt; BT[k] = { type: x.value, v: (BT[k] && BT[k].v) || 0 }; save(); plain(); }));
    $$("[data-c]", f).forEach((x) => (x.onchange = () => { const k = x.dataset.c; BT[k] = x.type === "number" ? +x.value : x.value;
      if (x.tagName === "SELECT" && NBT.SRC[x.value]) { const nk = { ca: "can", cb: "cbn", da: "dan", db: "dbn", sa: "san", sb: "sbn" }[k]; if (nk) BT[nk] = NBT.SRC[x.value][1] ?? BT[nk]; }
      re(); }));
    $$("[data-tpl]", f).forEach((x) => (x.onclick = () => { const t = NBT.TEMPLATES[+x.dataset.tpl][1]; Object.assign(BT, { and: 0, sellOwn: 0, can: null, cbn: null }, t);
      for (const [a, nk] of [["ca", "can"], ["cb", "cbn"], ["da", "dan"], ["db", "dbn"]]) if (BT[nk] == null) BT[nk] = NBT.SRC[BT[a]][1]; N.toast("Loaded: " + NBT.TEMPLATES[+x.dataset.tpl][0], "ok"); re(); }));
    $$("[data-and]", f).forEach((x) => (x.onclick = () => { BT.and = +x.dataset.and; re(); }));
    seg("sown", (v) => (BT.sellOwn = +v));
    const num = (id, k, lo, hi) => { const x = $("#" + id, f); x && (x.onchange = () => { BT[k] = Math.max(lo, Math.min(hi, Math.floor(+x.value || lo))); x.value = BT[k]; save(); plain(); }); };
    num("lots", "lots", 1, isC() ? 1000 : 50); num("mb", "maxBars", 0, 500); num("mpd", "maxPerDay", 1, 20);
    const tm = (id, k) => { const x = $("#" + id, f); x && (x.onchange = () => { BT[k] = x.value; save(); plain(); }); }; tm("t1", "startTime"); tm("t2", "lastEntry"); tm("t3", "squareOff");
    const cap = $("#cap", f); cap && (cap.onchange = () => { BT.capital = +cap.value; save(); plain(); });
    $("#flt", f).onchange = (e) => { BT.filter = +e.target.value; save(); plain(); };
    $("#run", f).onclick = () => go();
    $("#battle", f).onclick = () => battle();
    $("#optB", f).onclick = () => optimise();
    $("#reset", f).onclick = () => { const g = BT.group, m = BT.mkt; Object.assign(BT, DEF, { group: g, mkt: m }); re(); };
    $$("[data-why]", f).forEach((a) => (a.onclick = () => Why.open(a.dataset.why)));
  }
  const lvTxt = (x) => (x && x.v ? `${x.v}${x.type === "pct" ? "%" : x.type === "atr" ? "× ATR" : BT.mode === "opt" ? " ₹" : " pts"}` : "none");
  function plain() {
    const st = S()[BT.strat], tf = typeof BT.tf === "number" ? (BT.tf >= 60 ? BT.tf / 60 + "-hour" : BT.tf + "-minute") : BT.tf === "W" ? "weekly" : "daily";
    const per = BT.range && BT.d1 ? `${N.fmtDate(N.dayMs(BT.d1), true)} to ${N.fmtDate(N.dayMs(BT.d2 || N.CUTOFF), true)}` : intraday() || isC() ? `the last ${BT.days} ${isC() ? "days" : "market days"}` : BT.years >= 11 ? "all data since 2016" : `the last ${BT.years} year${BT.years > 1 ? "s" : ""}`;
    $("#plain", el).innerHTML = `<b>In plain English:</b> On ${mktName()} ${tf} candles over ${per}: ${st.text(BT)}${BT.dir !== "both" ? ` Only ${BT.dir === "long" ? "buy" : "sell"} trades.` : ""}${BT.mode === "opt" ? ` Trade it by buying ${["ITM 1", "ATM", "OTM 1", "OTM 2"][BT.strikeOff + 1]} options.` : ""}
      Stop loss ${lvTxt(BT.sl)}${BT.trail ? " (trailing)" : ""}, target ${lvTxt(BT.tp)}.${BT.filter ? ` Only trade in the direction of the ${BT.filter} EMA.` : ""}${intraday() ? ` Everything closes by ${BT.squareOff}.` : ""} Orders fill at the next candle's open, with real charges.`;
  }

  // ---------------- data ----------------
  async function data() {
    if (isIdx1m()) {
      const all = N.intraDays(BT.mkt), days = BT.range && BT.d1 ? all.filter((d) => d >= BT.d1 && d <= (BT.d2 || "9")) : all.slice(-BT.days); if (!days.length) throw new Error("No market days between those dates. Pick other dates.");
      const warm = all.slice(Math.max(0, all.indexOf(days[0]) - 5), all.indexOf(days[0]));
      await N.loadIntra(BT.mkt, warm[0] || days[0], days[days.length - 1]);
      const raw = N.intra(BT.mkt, (warm[0] || days[0]), days[days.length - 1]), B = N.aggregate(raw, BT.tf), from = N.dayMs(days[0]);
      return { B, from, ctx: { intraday: true, cost: BT.mode === "opt" ? "opt" : "fut", lot: lotSize(), und: BT.mkt, ivOf: (t) => Opt.ivAt(BT.mkt, t) }, note: `${days.length} real market days of 1-minute candles` };
    }
    if (isC()) {
      const back = BT.range && BT.d1 ? Math.ceil((N.nowIST() - N.dayMs(BT.d1)) / DAY) + 20 : BT.days + 20;
      let B = await Crypto.backtestBars(BT.mkt, BT.tf, back), from = B.length ? B[B.length - 1].t - BT.days * DAY : 0;
      if (BT.range && BT.d1) { from = N.dayMs(BT.d1); const e = N.dayMs(BT.d2 || N.ymd(N.nowIST())) + DAY; B = B.filter((b) => b.t < e); }
      const fx = Crypto.isFx(BT.mkt), got = B.length > 1 ? Math.round((B[B.length - 1].t - B[0].t) / DAY) : 0;
      return { B, from, ctx: { intraday: false, cost: fx ? "fx" : "crypto", lot: 1, mult: Crypto.mult(BT.mkt, B.length ? B[B.length - 1].c : null) },
        note: fx ? `${Crypto.LIST[BT.mkt].desc} candles from Kraken's FX market (money shown in ₹ at ₹${Crypto.FX}/$). The feed keeps the latest 720 candles, so this covers ${got} days${got + 2 < BT.days ? `; for a longer test pick a bigger candle size (4h ≈ 4 months, 1D ≈ 2 years)` : ""}.` : `${Crypto.LIST[BT.mkt].name} candles from the public market feed (US$, shown in ₹ at ₹${Crypto.FX}/$)` };
    }
    let d = await N.hist(BT.mkt); if (BT.tf === "W") d = N.aggregate(d, "W");
    if (BT.range && BT.d2) { const e = N.dayMs(BT.d2) + DAY; d = d.filter((b) => b.t < e); }
    const end = d.length ? d[d.length - 1].t : 0, from = BT.range && BT.d1 ? N.dayMs(BT.d1) : BT.years >= 11 ? (d[0] ? d[0].t : 0) : end - BT.years * 365 * DAY;
    const idx = N.isIndex(BT.mkt);
    if (BT.mode === "opt" && fnoStk()) return { B: d, from, ctx: { intraday: false, cost: "opt", lot: NOpt.spec(BT.mkt).lot, und: BT.mkt, ivOf: (t) => Opt.ivAt(BT.mkt, t) }, note: `share daily candles; option premiums estimated from them` };
    return { B: d, from, ctx: { intraday: false, cost: idx ? "fut" : "eq", lot: idx ? N.lot(BT.mkt) || 1 : 1 }, note: `${idx ? "index" : "share"} daily candles since ${N.fmtDate(d[0] ? d[0].t : 0)}` };
  }
  // signals use all history (so long averages are warmed up), trades only start inside the test period
  function runOn(D, p, sig) {
    p = { ...p, entry: p.strat };
    const k = Math.max(0, D.B.findIndex((b) => b.t >= D.from)), B = D.B.slice(k), s = (sig || NBT.signals(D.B, p)).slice(k);
    const prm = { ...p, sl: p.sl && p.sl.v ? p.sl : null, tp: p.tp && p.tp.v ? p.tp : null };
    return { B, r: NBT.run(B, prm, D.ctx, s), prm };
  }

  // ---------------- run ----------------
  async function go(silent) {
    if (busy) return; busy = true; const out = $("#btOut", el);
    out.innerHTML = `<div class="card bt-load"><div class="spin"></div><b>Testing ${S()[BT.strat].name} on ${mktName()}…</b><small>Real candles, real charges, no peeking at the future.</small></div>`;
    if (!silent && innerWidth < 900) out.scrollIntoView({ behavior: "smooth", block: "start" });
    await new Promise((r) => setTimeout(r, 30));
    try {
      const D = await data(); if (D.B.length < 30) throw new Error("Not enough candles for this period. Pick a longer period.");
      const { B, r, prm } = runOn(D, BT), sp = NBT.split(r, B), lk = await NBT.luckAsync(B, prm, D.ctx, r, 50), gr = NBT.grade(r.stats, sp, lk);
      last = { D, B, r, sp, lk, gr, p: { ...BT } };
      tried.add(BT.strat); N.save("btTried", [...tried]);
      const runs = N.load("btRuns", []); runs.unshift({ at: Date.now(), p: { ...BT }, mkt: mktName(), strat: S()[BT.strat].name, g: gr.g, net: r.stats.net, n: r.stats.n, wr: r.stats.winRate, dd: r.stats.maxDDPct, bh: r.stats.bhNet });
      N.save("btRuns", runs.slice(0, 30));
      results(); paintRuns();
      const s = r.stats; quest("first"); if (tried.size >= 5) quest("five"); if (s.n >= 10 && s.net > s.bhNet) quest("beat"); if (s.n >= 30 && s.pf >= 1.5) quest("pf");
      if (s.net > 0 && s.maxDDPct < 5 && s.n >= 5) quest("lowdd"); if (sp.a.net > 0 && sp.b.net > 0 && s.n >= 10) quest("robust"); if (lk.beat >= 90 && s.n >= 10 && s.net > 0) quest("luck"); if (gr.g === "A") quest("gradeA");
    } catch (e) { out.innerHTML = `<div class="card"><div class="empty">⚠️ ${N.esc(e.message)}</div></div>`; }
    busy = false;
  }

  function empty() {
    $("#btOut", el).innerHTML = `<div class="card bt-empty"><div class="emo-big">🧪</div><h2>Your results appear here</h2><p class="note">Not sure where to start? Try a famous one:</p>
      <div class="famous">${[["Golden cross on Nifty, 5 years", { group: "idx", mkt: "NIFTY", tf: "D", strat: "golden", fast: 50, slow: 200, years: 5, dir: "long", sl: { type: "pct", v: 0 }, tp: { type: "pct", v: 0 } }],
        ["Opening range breakout, Bank Nifty", { group: "idx", mkt: "BANKNIFTY", tf: 5, strat: "orb", mins: 15, days: 120, mode: "fut", sl: { type: "pts", v: 80 }, tp: { type: "pts", v: 160 } }],
        ["Supertrend on Reliance, 3 years", { group: "stk", mkt: "RELIANCE", tf: "D", strat: "stFlip", stLen: 10, stMul: 3, years: 3, dir: "long", sl: { type: "pct", v: 8 }, tp: { type: "pct", v: 0 } }],
        ["RSI bounce on Bitcoin, 1 hour", { group: "crypto", mkt: "BTCUSD", tf: 60, strat: "rsiX", lo: 30, hi: 70, days: 180, lots: 10, sl: { type: "pct", v: 2 }, tp: { type: "pct", v: 4 } }],
        ["EMA 9/21 with Nifty options", { group: "idx", mkt: "NIFTY", tf: 5, strat: "emaX", fast: 9, slow: 21, mode: "opt", strikeOff: 0, days: 60, sl: { type: "pct", v: 30 }, tp: { type: "pct", v: 60 } }]]
        .map(([t, p], i) => `<button class="btn" data-f="${i}">${t}</button>`).join("")}</div></div>`;
    const F = [{ group: "idx", mkt: "NIFTY", tf: "D", strat: "golden", fast: 50, slow: 200, years: 5, dir: "long", sl: { type: "pct", v: 0 }, tp: { type: "pct", v: 0 }, filter: 0, trail: false },
      { group: "idx", mkt: "BANKNIFTY", tf: 5, strat: "orb", mins: 15, days: 120, mode: "fut", dir: "both", sl: { type: "pts", v: 80 }, tp: { type: "pts", v: 160 }, filter: 0, trail: false },
      { group: "stk", mkt: "RELIANCE", tf: "D", strat: "stFlip", stLen: 10, stMul: 3, years: 3, dir: "long", sl: { type: "pct", v: 8 }, tp: { type: "pct", v: 0 }, filter: 0, trail: false, capital: 1000000 },
      { group: "crypto", mkt: "BTCUSD", tf: 60, strat: "rsiX", lo: 30, hi: 70, days: 180, lots: 10, dir: "both", sl: { type: "pct", v: 2 }, tp: { type: "pct", v: 4 }, filter: 0, trail: false },
      { group: "idx", mkt: "NIFTY", tf: 5, strat: "emaX", fast: 9, slow: 21, mode: "opt", strikeOff: 0, days: 60, dir: "both", sl: { type: "pct", v: 30 }, tp: { type: "pct", v: 60 }, filter: 0, trail: false }];
    $$("[data-f]", el).forEach((b) => (b.onclick = () => { Object.assign(BT, F[+b.dataset.f]); if (BT.group === "crypto" && !Crypto.LIST[BT.mkt]) BT.mkt = Crypto.SYMS[0]; save(); form(); go(); }));
  }

  // ---------------- results ----------------
  const tip = (t) => ` title="${N.esc(t)}"`;
  function results() {
    const { r, B, sp, lk, gr, D } = last, s = r.stats, out = $("#btOut", el), cap = s.cap;
    const kpi = (v, l, t, c = "") => `<div class="kpi"${tip(t)}><b class="${c}">${v}</b><small>${l} <i>?</i></small></div>`;
    out.innerHTML = `<div class="card res">
      <div class="res-top"><div class="grade g${gr.g === "–" ? "F" : gr.g}"><b>${gr.g}</b><small>grade</small></div>
        <div class="res-main"><div class="k">${N.esc(S()[BT.strat].name)} · ${N.esc(mktName())} · ${N.fmtDate(s.from)} to ${N.fmtDate(s.to)}</div>
          <div class="big-v ${N.cls(s.net)}" id="rNet">₹0</div>
          <div class="vs"><span class="${N.cls(s.retPct)}">${s.retPct >= 0 ? "+" : ""}${s.retPct.toFixed(1)}% on ${N.rs(cap)}</span> · Buy & hold: <span class="${N.cls(s.bhNet)}">${N.srs(s.bhNet)}</span> ${s.net > s.bhNet ? '<em class="pos">you beat it 🏁</em>' : '<em class="neg">buy & hold won</em>'}</div>
          <p class="why-g">${gr.why}</p></div></div>
      <div class="kpis">${kpi(s.n, "trades", "How many trades the rule took.")}${kpi(s.winRate.toFixed(0) + "%", "win rate", "Share of trades that made money after charges. A high win rate alone means nothing if the losses are big.")}
        ${kpi(s.pf === Infinity ? "∞" : s.pf.toFixed(2), "profit factor", "Money made on winners ÷ money lost on losers. Above 1 is profitable, above 1.5 is good.", s.pf >= 1 ? "pos" : "neg")}
        ${kpi(N.srs(s.expectancy), "per trade", "Average result of one trade after charges. This is your 'edge'.", N.cls(s.expectancy))}
        ${kpi(s.maxDDPct.toFixed(1) + "%", "worst drop", `Biggest fall from a high point: ${N.rs(s.maxDD)}. Could you sit through this without quitting?`, "neg")}
        ${kpi(N.rs(s.charges), "charges", "Brokerage, STT, exchange fees, stamp duty and GST on every order.")}
        ${kpi(s.loseStreak, "losses in a row", "The longest losing streak. Most people abandon a rule here, right before it recovers (or not).")}
        ${kpi(s.exposure.toFixed(0) + "%", "time in market", "Share of candles with an open position.")}</div>
      <div class="eqwrap"><div class="eqleg"><span class="l1"><i></i>Your strategy</span><span class="l2"><i></i>Buy & hold</span><span class="l3"><i></i>Drawdown (how far below its best)</span></div><canvas id="eq"></canvas><div class="eqtip" id="eqTip" hidden></div></div>
      <div class="next" id="next"></div>
      <div class="rtabs seg"><button data-t="chart" class="on">📈 Trades on chart</button><button data-t="list">📋 Trade list</button><button data-t="cal">🗓️ Calendar</button><button data-t="ins">🥷 Coach</button><button data-t="rob">🧱 Is it real?</button></div>
      <div id="rtab"></div>
      <p class="note disc">Education only: a past result does not predict the future and is not advice. ${N.esc(D.note)}. ${D.ctx.cost === "opt" ? "Option premiums are estimated from the real underlying and India VIX. " : ""}Data is at least ${N.LAG_DAYS} days old (SEBI rule for education).</p></div>`;
    N.countTo($("#rNet", out), s.net, N.srs, 1100);
    drawEq($("#eq", out), r.eq, s.bh, s.maxDD);
    nextSteps();
    $$(".rtabs button", out).forEach((b) => (b.onclick = () => tab(b.dataset.t)));
    tab("chart");
    if (gr.g === "A" || gr.g === "B") confetti();
  }
  function tab(t) {
    const box = $("#rtab", el); $$(".rtabs button", el).forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    if (chart) { chart.destroy(); chart = null; }
    const { r, B, sp, lk, D } = last, s = r.stats;
    if (t === "chart") {
      box.innerHTML = `<div class="tnav"><button class="btn sm" id="tp">‹ Previous trade</button><span id="tinfo" class="note">${r.trades.length ? "Tap a trade arrow or use the buttons" : "No trades"}</span><button class="btn sm" id="tn">Next trade ›</button></div><div class="btchart" id="btc"></div>`;
      chart = new NChart($("#btc", box), { tools: false }); chart.setBars(B);
      const ov = { ema: [] }; const p = last.p;
      if (p.strat === "emaX") ov.ema = [p.fast, p.slow]; if (p.strat === "stFlip") ov.st = true; if (p.strat === "vwapX") ov.vwap = true; if (p.strat === "rsiX") ov.rsi = true; if (p.filter) ov.ema = [...ov.ema, p.filter];
      chart.setOverlays(ov);
      chart.setMarkers(r.trades.flatMap((x) => [{ i: x.i0, side: x.dir > 0 ? "B" : "S", text: x.dir > 0 ? "BUY" : "SELL" }, { i: x.i1, side: x.dir > 0 ? "S" : "B", text: (x.pnl >= 0 ? "+" : "") + N.short(x.pnl), color: x.pnl >= 0 ? "#35d39a" : "#ff647c" }]));
      let k = r.trades.length - 1; const focus = () => { const x = r.trades[k]; if (!x) return; chart.right = Math.min(B.length + 5, x.i1 + 25); chart.auto = true; chart.dirty = true;
        $("#tinfo", box).innerHTML = `Trade ${k + 1} of ${r.trades.length}: <b>${x.side}</b> ${N.fmtDate(x.t0)} ${intraday() ? N.fmtTime(x.t0) : ""} at ${N.px(x.entry)} → ${N.px(x.exit)} (${x.why}) <b class="${N.cls(x.pnl)}">${N.srs(x.pnl)}</b>`; };
      $("#tp", box).onclick = () => { k = Math.max(0, k - 1); focus(); }; $("#tn", box).onclick = () => { k = Math.min(r.trades.length - 1, k + 1); focus(); };
      if (last.focus != null) { k = last.focus; last.focus = null; focus(); }
    } else if (t === "list") {
      const can = intraday();
      box.innerHTML = r.trades.length ? `<div class="stbl"><table class="tbl"><tr><th class="l">#</th><th class="l">Opened</th><th class="l">Side</th><th>Entry</th><th>Exit</th><th class="l">Why it closed</th><th>Held</th><th>Best</th><th>Worst</th><th>P&L</th>${can ? "<th></th>" : ""}</tr>
        ${r.trades.map((x, i) => `<tr data-i="${i}"><td class="l">${i + 1}</td><td class="l">${N.fmtDate(x.t0)}${intraday() || isC() ? " " + N.fmtTime(x.t0) : ""}</td><td class="l${/\bCE\b/.test(x.side) ? " optce" : /\bPE\b/.test(x.side) ? " optpe" : ""}">${N.esc(x.side)}</td><td>${N.px(x.entry)}</td><td>${N.px(x.exit)}</td><td class="l">${x.why}</td><td>${x.bars}</td><td class="pos">${N.short(x.mfe)}</td><td class="neg">${N.short(x.mae)}</td><td class="${N.cls(x.pnl)}">${N.srs(x.pnl)}</td>${can ? `<td><button class="btn sm ghost" data-rp="${i}">⏪ Replay day</button></td>` : ""}</tr>`).reverse().join("")}</table></div>
        <p class="note">Best / Worst = how far the trade went in your favour / against you before it closed. Tap a row to see it on the chart.</p>` : `<div class="empty">No trades fired with these settings.</div>`;
      $$("tr[data-i]", box).forEach((row) => (row.onclick = (e) => { if (e.target.closest("[data-rp]")) return; last.focus = +row.dataset.i; tab("chart"); }));
      $$("[data-rp]", box).forEach((b) => (b.onclick = () => { const x = r.trades[+b.dataset.rp]; App.go("practice", { inst: last.p.mkt, day: N.ymd(x.t0), opt: last.p.mode === "opt" ? { type: x.dir > 0 ? "CE" : "PE", off: last.p.strikeOff } : null }); }));
    } else if (t === "cal") {
      const yrs = {}; for (const [k, v] of Object.entries(s.byMonth)) (yrs[k.slice(0, 4)] = yrs[k.slice(0, 4)] || {})[+k.slice(5) - 1] = v;
      const mx = Math.max(1, ...Object.values(s.byMonth).map(Math.abs)), col = (v) => v == null ? "" : `background:${v >= 0 ? `rgba(53,211,154,${0.15 + 0.75 * Math.abs(v) / mx})` : `rgba(255,100,124,${0.15 + 0.75 * Math.abs(v) / mx})`}`;
      const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], D5 = ["Mon", "Tue", "Wed", "Thu", "Fri"];
      const dmx = Math.max(1, ...s.byDow.map(Math.abs)), hrs = Object.keys(s.byHour).sort((a, b) => a - b), hmx = Math.max(1, ...hrs.map((h) => Math.abs(s.byHour[h].pnl)));
      const bar = (lab, v, m, n) => `<div class="hb"><span>${lab}</span><div class="hbar"><i class="${v >= 0 ? "p" : "n"}" style="width:${(Math.abs(v) / m) * 100}%"></i></div><b class="${N.cls(v)}">${N.srs(v)}</b>${n != null ? `<small>${n} trades</small>` : ""}</div>`;
      box.innerHTML = `<div class="heat"><div class="hrow head"><span></span>${M.map((m) => `<span>${m}</span>`).join("")}</div>
        ${Object.keys(yrs).sort().map((y) => `<div class="hrow"><span>${y}</span>${M.map((_, i) => { const v = yrs[y][i]; return `<span class="cell" style="${col(v)}" title="${M[i]} ${y}: ${v == null ? "no trades" : N.srs(v)}">${v == null ? "" : N.short(v)}</span>`; }).join("")}</div>`).join("")}</div>
        <div class="grid2"><div><div class="k">By weekday (trade opened)</div>${D5.map((d, i) => bar(d, s.byDow[i + 1], dmx, s.byDowN[i + 1])).join("")}</div>
        ${hrs.length ? `<div><div class="k">By hour of entry</div>${hrs.map((h) => bar(`${h}:00`, s.byHour[h].pnl, hmx, s.byHour[h].n)).join("")}</div>` : `<div><div class="k">Long vs short</div>${bar("Buys", s.longs.net, Math.max(1, Math.abs(s.longs.net), Math.abs(s.shorts.net)), s.longs.n)}${bar("Sells", s.shorts.net, Math.max(1, Math.abs(s.longs.net), Math.abs(s.shorts.net)), s.shorts.n)}</div>`}</div>`;
    } else if (t === "ins") {
      box.innerHTML = `<ul class="insights">${insights().map(([e, h, p]) => `<li><span>${e}</span><div><b>${h}</b><p>${p}</p></div></li>`).join("")}</ul>`;
    } else if (t === "rob") {
      const hist = lk.all, lo = hist[0], hi = hist[hist.length - 1], bins = new Array(16).fill(0), bw = (hi - lo) / 16 || 1;
      hist.forEach((v) => bins[Math.min(15, Math.floor((v - lo) / bw))]++); const bm = Math.max(...bins), you = Math.min(15, Math.max(0, Math.floor((s.net - lo) / bw)));
      box.innerHTML = `<div class="grid2"><div class="card sub"><div class="k">1. Did it hold up on data it never saw?</div>
          <div class="split"><div><small>First 70% (until ${N.fmtDate(sp.cut)})</small><b class="${N.cls(sp.a.net)}">${N.srs(sp.a.net)}</b><span>${sp.a.n} trades</span></div><div><small>Last 30%</small><b class="${N.cls(sp.b.net)}">${N.srs(sp.b.net)}</b><span>${sp.b.n} trades</span></div></div>
          <p class="note">${sp.a.net > 0 && sp.b.net > 0 ? "✅ It made money in both parts. A good sign." : sp.a.net > 0 ? "⚠️ It worked early and then stopped. Markets change; rules tuned on the past often fail later." : sp.b.net > 0 ? "It only worked recently. Could be a new regime, could be luck." : "❌ It lost in both parts."}</p></div>
        <div class="card sub"><div class="k">2. Is it better than luck?</div>
          <div class="luck">${bins.map((c, i) => `<i style="height:${(c / bm) * 100}%" class="${i === you ? "you" : ""}"></i>`).join("")}</div>
          <p class="note">We ran 50 "coin-flip traders" on the same market with the same stops, taking random trades. Your rule beat <b>${lk.beat.toFixed(0)}%</b> of them (median random result ${N.srs(lk.median)}). ${lk.beat >= 90 ? "✅ Unlikely to be pure luck." : lk.beat >= 60 ? "Somewhat better than random." : "⚠️ A monkey with a coin did about as well."}</p></div></div>
        <div class="card sub"><div class="k">3. Is it fragile?</div><p class="note">Try the <b>🧮 Optimise</b> button: it tests many settings at once. If only one exact setting works and its neighbours lose, the rule is fitted to the past, not to the market.</p><button class="btn sm" id="goOpt">🧮 Optimise now</button></div>`;
      $("#goOpt", box).onclick = optimise;
    }
  }
  function insights() {
    const { r, sp, lk } = last, s = r.stats, out = [];
    if (s.n < 30) out.push(["⚠️", `Only ${s.n} trades`, "That is too few to trust any statistic. Test a longer period or a smaller candle size to get 30+ trades."]);
    if (s.gross > 0 && s.charges > s.gross * 0.4) out.push(["💸", `Charges ate ${((s.charges / Math.max(1, s.gross)) * 100).toFixed(0)}% of the profit`, `You paid ${N.rs(s.charges)} in charges. Fewer, better trades usually beat many small ones.`]);
    else out.push(["💸", `Charges: ${N.rs(s.charges)}`, "Every order pays brokerage, STT, exchange fees, stamp duty and GST. Beginners forget them; the market doesn't."]);
    if (s.avgLoss) { const rr = Math.abs(s.avgWin / s.avgLoss), be = 100 / (1 + rr); out.push(["⚖️", `Average win is ${rr.toFixed(2)}× the average loss`, `With that ratio you need to win more than ${be.toFixed(0)}% of trades to break even. You won ${s.winRate.toFixed(0)}%.`]); }
    out.push(["😬", `${s.loseStreak} losses in a row at worst`, `The deepest fall was ${N.rs(s.maxDD)} (${s.maxDDPct.toFixed(1)}%). Ask yourself honestly: would you still follow the rule after that?`]);
    const D5 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], dd = s.byDow.map((v, i) => [v, i]).filter(([, i]) => s.byDowN[i]).sort((a, b) => a[0] - b[0]);
    if (dd.length > 2) out.push(["📅", `Best day ${D5[dd[dd.length - 1][1]]}, worst day ${D5[dd[0][1]]}`, `${D5[dd[0][1]]} trades lost ${N.srs(dd[0][0])} in total. Patterns like this are often random; check again on another period before acting on it.`]);
    const hrs = Object.entries(s.byHour).sort((a, b) => a[1].pnl - b[1].pnl);
    if (hrs.length > 2) out.push(["⏰", `Worst hour to enter: ${hrs[0][0]}:00`, `Trades opened then lost ${N.srs(hrs[0][1].pnl)}. Try "First entry" or "No entries after" under More settings.`]);
    if (s.longs.n && s.shorts.n) out.push(["↕️", `Buys ${N.srs(s.longs.net)} · Sells ${N.srs(s.shorts.net)}`, s.longs.net > 0 && s.shorts.net < 0 ? "The buy side carried it. Try Direction: Buy only." : s.shorts.net > 0 && s.longs.net < 0 ? "The sell side carried it. Try Direction: Sell only." : "Both sides behaved alike."]);
    out.push([s.net > s.bhNet ? "🏁" : "🐢", s.net > s.bhNet ? "You beat simply buying and holding" : "Buying and holding did better", `Buy & hold of the same size made ${N.srs(s.bhNet)}. ${s.net > s.bhNet ? "Nice, but check the drawdown too." : "Doing less is often a strategy."}`]);
    out.push(["🎲", `Better than ${lk.beat.toFixed(0)}% of random traders`, "If a coin-flip trader does as well, there is no real edge, just noise."]);
    if (sp.a.net > 0 && sp.b.net <= 0) out.push(["🧱", "It stopped working in the last 30% of the data", "This is the classic sign of a rule that fits the past. Real traders test on unseen data before trusting anything."]);
    return out;
  }
  function nextSteps() {
    const s = last.r.stats, ideas = [];
    if (!BT.sl || !BT.sl.v) ideas.push(["Add a stop loss", () => (BT.sl = intraday() ? (BT.mode === "opt" ? { type: "pct", v: 30 } : { type: "pts", v: 30 }) : { type: "pct", v: 5 })]);
    if (!BT.filter && !intraday()) ideas.push(["Add a 200 EMA trend filter", () => (BT.filter = 200)]); else if (!BT.filter) ideas.push(["Add a 50 EMA trend filter", () => (BT.filter = 50)]);
    if (!BT.trail && BT.sl && BT.sl.v) ideas.push(["Trail the stop", () => (BT.trail = true)]);
    if (BT.dir === "both" && s.longs.n && s.shorts.n) ideas.push([s.longs.net >= s.shorts.net ? "Buy trades only" : "Sell trades only", () => (BT.dir = s.longs.net >= s.shorts.net ? "long" : "short")]);
    if (intraday() && BT.tf < 15) ideas.push(["Bigger candles (15m)", () => (BT.tf = 15)]);
    if (BT.group === "idx" && IDX1M[BT.mkt]) { const o = BT.mkt === "NIFTY" ? "BANKNIFTY" : "NIFTY"; ideas.push([`Same rule on ${IDX1M[o]}`, () => (BT.mkt = o)]); }
    if (!intraday() && !isC() && BT.years < 11) ideas.push(["Test since 2016", () => (BT.years = 11)]);
    $("#next", el).innerHTML = `<span class="note">Try next:</span>${ideas.slice(0, 5).map(([t], i) => `<button class="chip" data-n="${i}">${t}</button>`).join("")}<button class="chip" id="nOpt">🧮 Find better settings</button>`;
    $$("#next [data-n]", el).forEach((b) => (b.onclick = () => { ideas[+b.dataset.n][1](); save(); form(); go(true); }));
    $("#nOpt", el).onclick = optimise;
  }

  // equity curve: strategy vs buy & hold, drawdown shaded, animated
  function drawEq(cv, eq, bh, maxDD) {
    const W = cv.parentElement.clientWidth, H = innerWidth < 700 ? 190 : 240, d = devicePixelRatio || 1; cv.width = W * d; cv.height = H * d; cv.style.width = W + "px"; cv.style.height = H + "px";
    const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0);
    const n = eq.length, step = Math.max(1, Math.floor(n / 1200)), idx = []; for (let i = 0; i < n; i += step) idx.push(i); if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
    const dd = []; let pk = 0; for (const i of idx) { pk = Math.max(pk, eq[i]); dd.push(pk - eq[i]); }
    const all = [...idx.map((i) => eq[i]), ...idx.map((i) => bh[i]), 0], mn = Math.min(...all), mx = Math.max(...all), pad = (mx - mn) * 0.08 || 1;
    const top = 10, bot = H - 46, y = (v) => top + (1 - (v - mn + pad) / (mx - mn + 2 * pad)) * (bot - top), x = (k) => 56 + (k / Math.max(1, idx.length - 1)) * (W - 66);
    const ddMax = Math.max(1, ...dd), ddy = (v) => H - 4 - (v / ddMax) * 30;
    let t0 = performance.now();
    const frame = (t) => {
      const kk = Math.min(1, (t - t0) / 1100), upto = Math.max(1, Math.floor(kk * (idx.length - 1)));
      g.clearRect(0, 0, W, H); g.font = "11px ui-sans-serif,system-ui"; g.fillStyle = "#8b95a7"; g.textBaseline = "middle";
      for (let j = 0; j <= 4; j++) { const v = mn - pad + ((mx - mn + 2 * pad) * j) / 4, yy = y(v); g.strokeStyle = "rgba(148,169,198,.09)"; g.beginPath(); g.moveTo(56, yy); g.lineTo(W, yy); g.stroke(); g.fillText(N.short(v), 4, yy); }
      g.strokeStyle = "rgba(148,169,198,.35)"; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(56, y(0)); g.lineTo(W, y(0)); g.stroke(); g.setLineDash([]);
      // drawdown
      g.fillStyle = "rgba(255,100,124,.25)"; g.beginPath(); g.moveTo(x(0), H - 4); for (let k = 0; k <= upto; k++) g.lineTo(x(k), ddy(dd[k])); g.lineTo(x(upto), H - 4); g.fill();
      // buy & hold
      g.strokeStyle = "rgba(244,189,98,.85)"; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k <= upto; k++) { const v = bh[idx[k]]; k ? g.lineTo(x(k), y(v)) : g.moveTo(x(k), y(v)); } g.stroke(); g.setLineDash([]);
      // strategy with fill
      const end = eq[idx[upto]], c = "56,189,248";
      const gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, `rgba(${c},.35)`); gr.addColorStop(1, `rgba(${c},0)`);
      g.beginPath(); g.moveTo(x(0), y(0)); for (let k = 0; k <= upto; k++) g.lineTo(x(k), y(eq[idx[k]])); g.lineTo(x(upto), y(0)); g.closePath(); g.fillStyle = gr; g.fill();
      g.strokeStyle = `rgb(${c})`; g.lineWidth = 2.2; g.beginPath(); for (let k = 0; k <= upto; k++) { const v = eq[idx[k]]; k ? g.lineTo(x(k), y(v)) : g.moveTo(x(k), y(v)); } g.stroke(); g.lineWidth = 1;
      g.fillStyle = `rgb(${c})`; g.beginPath(); g.arc(x(upto), y(end), 4, 0, 7); g.fill();
      if (kk >= 1) { // name each line at its right end so nobody has to match colours
        const bEnd = bh[idx[upto]], lab = (txt, col, yy) => { g.font = "600 11px ui-sans-serif,system-ui"; const w = g.measureText(txt).width + 10, xx = Math.max(58, x(upto) - w - 8);
          g.fillStyle = "rgba(8,13,22,.85)"; g.fillRect(xx, yy - 9, w, 18); g.fillStyle = col; g.fillText(txt, xx + 5, yy); };
        let ys = y(end), yb = y(bEnd); if (Math.abs(ys - yb) < 20) { if (ys <= yb) { ys -= 10; yb += 10; } else { ys += 10; yb -= 10; } }
        lab("You " + N.srs(end), "#38bdf8", Math.min(bot - 8, Math.max(top + 9, ys))); lab("Buy & hold " + N.srs(bEnd), "#f4bd62", Math.min(bot - 8, Math.max(top + 9, yb)));
        g.font = "10px ui-sans-serif,system-ui"; g.fillStyle = "rgba(255,100,124,.9)"; g.fillText("drawdown", 60, H - 30);
      }
      if (kk < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    const tipEl = cv.parentElement.querySelector(".eqtip"), B = last.B;
    cv.onpointermove = (e) => { const r = cv.getBoundingClientRect(), k = Math.round(((e.clientX - r.left - 56) / (W - 66)) * (idx.length - 1)); if (k < 0 || k >= idx.length) return (tipEl.hidden = true);
      const i = idx[k]; tipEl.hidden = false; tipEl.style.left = Math.min(W - 170, e.clientX - r.left + 10) + "px"; tipEl.innerHTML = `${N.fmtDate(B[i].t)}<br>Strategy <b class="${N.cls(eq[i])}">${N.srs(eq[i])}</b><br>Buy & hold <b>${N.srs(bh[i])}</b>`; };
    cv.onpointerleave = () => (tipEl.hidden = true);
  }

  // ---------------- strategy battle: every rule, same market, same risk ----------------
  async function battle() {
    if (busy) return; busy = true; const out = $("#btOut", el);
    out.innerHTML = `<div class="card"><h2>⚔️ Strategy battle on ${N.esc(mktName())}</h2><p class="note">Every strategy with its standard settings, same market, same stops, same period. Who wins?</p><div id="bat" class="bat"></div></div>`;
    try {
      const D = await data(), list = Object.entries(S()).filter(([k, s]) => k !== "custom" && (!s.intraday || intraday())), rows = [];
      for (const [k, s] of list) { const p = { ...BT, strat: k }; for (const [pk, v] of Object.entries(s.p)) p[pk] = v[0]; const { r } = runOn(D, p);
        rows.push({ k, s, net: r.stats.net, n: r.stats.n, wr: r.stats.winRate, dd: r.stats.maxDDPct }); rows.sort((a, b) => b.net - a.net);
        const mx = Math.max(1, ...rows.map((x) => Math.abs(x.net)));
        $("#bat", out).innerHTML = rows.map((x, i) => `<div class="brow" data-k="${x.k}"><span class="rk">${i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}</span><span class="bn">${x.s.emo} ${x.s.name}</span><div class="hbar"><i class="${x.net >= 0 ? "p" : "n"}" style="width:${(Math.abs(x.net) / mx) * 100}%"></i></div><b class="${N.cls(x.net)}">${N.srs(x.net)}</b><small>${x.n} trades · ${x.wr.toFixed(0)}% wins</small></div>`).join("")
          + `<p class="note">Bonus: buy & hold made <b class="${N.cls(r.stats.bhNet)}">${N.srs(r.stats.bhNet)}</b>. Tap a strategy to open it.</p>`;
        $$(".brow", out).forEach((b) => (b.onclick = () => { BT.strat = b.dataset.k; for (const [pk, v] of Object.entries(S()[BT.strat].p)) BT[pk] = v[0]; save(); form(); go(); }));
        await new Promise((res) => setTimeout(res, 120));
      }
      quest("battle");
    } catch (e) { out.innerHTML = `<div class="card"><div class="empty">⚠️ ${N.esc(e.message)}</div></div>`; }
    busy = false;
  }

  // ---------------- optimiser: a grid of settings, with an honest overfitting warning ----------------
  async function optimise() {
    const st = S()[BT.strat]; if (!st.sweep) return N.toast(`${st.name} has no settings to optimise. Pick another strategy.`, "err");
    if (busy) return; busy = true; const out = $("#btOut", el), keys = Object.keys(st.sweep), A = st.sweep[keys[0]], Bv = keys[1] ? st.sweep[keys[1]] : [null];
    out.innerHTML = `<div class="card"><h2>🧮 Optimiser: ${st.name} on ${N.esc(mktName())}</h2><p class="note">Testing ${A.length * Bv.length} combinations of ${st.p[keys[0]][4]}${keys[1] ? " × " + st.p[keys[1]][4] : ""}. Green = profit, red = loss. Tap a square to use it.</p>
      <div class="opt" style="grid-template-columns:90px repeat(${Bv.length},1fr)"><span></span>${Bv.map((b) => `<span class="oh">${keys[1] ? st.p[keys[1]][4] + " " + b : "Result"}</span>`).join("")}
      ${A.map((a, i) => `<span class="oh">${st.p[keys[0]][4]} ${a}</span>${Bv.map((b, j) => `<button class="oc" id="oc${i}_${j}" disabled>…</button>`).join("")}`).join("")}</div>
      <div class="warnbox">⚠️ <b>The optimiser's trap:</b> the best square is always the best <i>on the past</i>. If its neighbours are red, it got lucky. Prefer a setting surrounded by green: that's a rule, not a coincidence.</div></div>`;
    try {
      const D = await data(), res = []; let best = null;
      for (let i = 0; i < A.length; i++) for (let j = 0; j < Bv.length; j++) {
        const p = { ...BT, [keys[0]]: A[i] }; if (keys[1]) p[keys[1]] = Bv[j]; const c = $(`#oc${i}_${j}`, out);
        if (keys[1] === "slow" && A[i] >= Bv[j]) { c.textContent = "–"; continue; }
        const { r } = runOn(D, p); res.push([i, j, r.stats.net, r.stats.n]); if (!best || r.stats.net > best[2]) best = [i, j, r.stats.net];
        c.textContent = N.short(r.stats.net); c.dataset.v = r.stats.net; c.title = `${r.stats.n} trades, ${r.stats.winRate.toFixed(0)}% wins`; c.disabled = false;
        c.onclick = () => { BT[keys[0]] = A[i]; if (keys[1]) BT[keys[1]] = Bv[j]; save(); form(); go(); };
        const mx = Math.max(1, ...res.map((x) => Math.abs(x[2]))); res.forEach(([a, b, v]) => { const e = $(`#oc${a}_${b}`, out); e.style.background = v >= 0 ? `rgba(53,211,154,${0.15 + 0.7 * v / mx})` : `rgba(255,100,124,${0.15 + 0.7 * -v / mx})`; });
        await new Promise((r2) => setTimeout(r2, 16));
      }
      if (best) $(`#oc${best[0]}_${best[1]}`, out).classList.add("best");
      quest("opt");
    } catch (e) { out.innerHTML = `<div class="card"><div class="empty">⚠️ ${N.esc(e.message)}</div></div>`; }
    busy = false;
  }

  // ---------------- badges + notebook ----------------
  function paintQuests() {
    const q = $("#quests", el); if (!q) return; const done = QUESTS.filter(([id]) => Q[id]).length; $("#qCount", el).textContent = `${done}/${QUESTS.length}`;
    q.innerHTML = QUESTS.map(([id, e, t, d]) => `<div class="quest ${Q[id] ? "done" : ""}"><span>${e}</span><b>${t}</b><small>${d}</small>${Q[id] ? "<i>✓</i>" : ""}</div>`).join("");
  }
  function paintRuns() {
    const runs = N.load("btRuns", []), box = $("#btRuns", el); if (!box) return; const rn = $("#runN", el); if (rn) rn.textContent = runs.length;
    box.innerHTML = runs.length ? `<div class="card"><div class="stbl"><table class="tbl"><tr><th class="l">When</th><th class="l">Strategy</th><th class="l">Market</th><th>Grade</th><th>Trades</th><th>Win rate</th><th>Worst drop</th><th>Result</th><th>Buy & hold</th></tr>
      ${runs.map((x, i) => `<tr data-r="${i}" class="click"><td class="l">${N.fmtDay(x.at + 19800000)}</td><td class="l">${N.esc(x.strat)}</td><td class="l">${N.esc(x.mkt)}</td><td><span class="grade-s g${x.g === "–" ? "F" : x.g}">${x.g}</span></td><td>${x.n}</td><td>${x.wr.toFixed(0)}%</td><td>${x.dd.toFixed(1)}%</td><td class="${N.cls(x.net)}">${N.srs(x.net)}</td><td class="${N.cls(x.bh)}">${N.srs(x.bh)}</td></tr>`).join("")}</table></div></div>`
      : `<div class="card"><div class="empty">Your runs will be listed here so you can compare ideas.</div></div>`;
    $$("tr[data-r]", box).forEach((tr) => (tr.onclick = () => { Object.assign(BT, runs[+tr.dataset.r].p); save(); form(); go(); window.scrollTo({ top: 0, behavior: "smooth" }); }));
  }
  function confetti() {
    const box = document.body.appendChild(N.h('<div class="confetti"></div>')), C = ["#35d39a", "#62c8ff", "#f4bd62", "#9d9bff", "#ff647c"];
    for (let i = 0; i < 70; i++) { const p = document.createElement("i"); p.style.left = Math.random() * 100 + "%"; p.style.background = C[i % 5]; p.style.animationDelay = Math.random() * 0.4 + "s"; p.style.transform = `rotate(${Math.random() * 360}deg)`; box.appendChild(p); }
    setTimeout(() => box.remove(), 2600);
  }
  window.Backtest = { open(p) { Object.assign(BT, p || {}); save(); App.go("backtest"); if (el) { form(); go(); } } };
})();

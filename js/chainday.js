// Option chain time machine: pick any F&O underlying and any past date (at least 30 days old), choose that week's or the
// next expiry, and see the whole option chain as it stood. Tap any price to see what happened to that option next,
// then replay it candle by candle with paper money.
(function () {
  const { $, $$ } = N, O = NOpt, DAY = 864e5;
  const ST = Object.assign({ und: "NIFTY", day: null, min: 615, ei: 0, side: null }, N.load("tm", {}));
  const save = () => N.save("tm", ST);
  let el, mini = null;
  const IDXN = { NIFTY: "Nifty 50", BANKNIFTY: "Bank Nifty", SENSEX: "Sensex", FINNIFTY: "Fin Nifty" };
  const has1m = (u) => N.intraDays(u).length > 0;
  const isFno = (s) => !!IDXN[s] || !!(window.NFO || {})[s];
  // days you can pick: the last year of real data that is at least 30 days old
  function days(u) {
    const lim = N.ymd(N.dayMs(N.CUTOFF) - 5 * 366 * DAY);
    return (has1m(u) ? N.intraDays(u) : N.daily(u).map((b) => N.ymd(b.t))).filter((d) => d >= lim && d <= N.CUTOFF);
  }
  App.register("chain", { mount(root) { el = root; draw(); }, show(arg) { if (arg && arg.und) { ST.und = arg.und; save(); } draw(); }, hide() { if (mini) { mini.destroy(); mini = null; } } });

  function draw() {
    if (!isFno(ST.und)) ST.und = "NIFTY";
    const D = days(ST.und); if (!D.includes(ST.day)) ST.day = D[Math.max(0, D.length - 25)];
    const intr = has1m(ST.und), stocks = Opt.stocks().sort();
    el.innerHTML = `<div class="tm">
      <div class="st-head"><div><div class="k">Practice · option chain time machine</div><h1>Option chain on any past day</h1>
        <p class="lead">Pick a stock or index and a date in the last 5 years. See the full option chain as it was that day, for that week's or the next expiry. Tap any price to start trading it from that moment.</p></div></div>
      <div class="card tm-form">
        <div class="sf"><label>Index or F&O stock</label><div class="chips">${Object.entries(IDXN).map(([k, t]) => `<button class="chip ${ST.und === k ? "on" : ""}" data-u="${k}">${t}</button>`).join("")}</div>
          <input id="tmU" list="tmL" placeholder="…or search any of ${stocks.length} F&O stocks" value="${IDXN[ST.und] ? "" : ST.und}" autocomplete="off"><datalist id="tmL">${N.STOCKS.map((s) => `<option value="${s}">${N.esc(N.name(s))}${isFno(s) ? "" : " (no options)"}</option>`).join("")}</datalist></div>
        <div class="sf"><label>Date</label><div class="two"><input type="date" id="tmD" min="${D[0]}" max="${D[D.length - 1]}" value="${ST.day}"><button class="btn" id="tmR">🎲 Random day</button></div>
          <p class="note">Any market day from ${N.fmtDate(N.dayMs(D[0]))} to ${N.fmtDate(N.dayMs(D[D.length - 1]))}. Newer days unlock daily (30-day rule) <a data-why="lag">why?</a></p></div>
        <div class="sf"><label>${intr ? "Time of day" : "Price of the day"}</label>${intr ? `<input type="range" id="tmT" min="555" max="929" step="5" value="${ST.min}"><b id="tmTv">${hm(ST.min)}</b>` : `<div class="seg sm" id="tmOC"><button data-v="555" class="${ST.min < 700 ? "on" : ""}">At open</button><button data-v="929" class="${ST.min >= 700 ? "on" : ""}">At close</button></div>`}</div>
        <div class="sf"><label>Expiry</label><div class="seg sm" id="tmE"></div><p class="note" id="tmEn"></p></div>
      </div>
      <div id="tmChain"></div><div id="tmNext"></div></div>`;
    $$("[data-u]", el).forEach((b) => (b.onclick = () => { ST.und = b.dataset.u; ST.side = null; save(); draw(); }));
    $("#tmU", el).onchange = (e) => { const v = e.target.value.trim().toUpperCase(); if (!N.STOCKS.includes(v)) return N.toast("Pick a stock from the list", "err");
      if (!isFno(v)) { e.target.value = ""; return noOpt(v); } ST.und = v; ST.side = null; save(); draw(); };
    $("#tmD", el).onchange = (e) => { let v = e.target.value; if (!D.includes(v)) { const nx = D.find((d) => d >= v) || D[D.length - 1]; N.toast(`${N.fmtDate(N.dayMs(v), true)} was not a market day. Showing ${N.fmtDate(N.dayMs(nx), true)}.`); v = nx; } ST.day = v; ST.side = null; save(); draw(); };
    $("#tmR", el).onclick = () => { ST.day = D[Math.floor(Math.random() * D.length)]; ST.side = null; save(); draw(); };
    const tr = $("#tmT", el); tr && (tr.oninput = () => { ST.min = +tr.value; $("#tmTv", el).textContent = hm(ST.min); save(); chain(); });
    $$("#tmOC button", el).forEach((b) => (b.onclick = () => { ST.min = +b.dataset.v; save(); draw(); }));
    chain();
  }
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  function noOpt(s) {
    N.modal(`<h2>${N.esc(N.name(s))} has no options</h2><p class="note">On NSE only about 200 large, liquid stocks are in the F&O segment and have options. ${N.esc(s)} isn't one of them, so there is no option chain for it.</p>
      <p class="note">You can still backtest it or replay its chart.</p><div class="two"><button class="btn primary" id="nb">🧪 Backtest ${N.esc(s)}</button><button class="btn" id="np">⏪ Replay its chart</button></div>`, { cls: "narrow" });
    $("#nb").onclick = () => { document.querySelectorAll(".modal-wrap .x").forEach((x) => x.click()); Backtest.open({ group: "stk", mkt: s, tf: "D" }); };
    $("#np").onclick = () => { document.querySelectorAll(".modal-wrap .x").forEach((x) => x.click()); Practice.stock(s); App.go("practice"); };
  }
  // the underlying's price at the chosen moment (real 1-minute candle for indices, real daily open/close otherwise)
  function spotAt() {
    const t = N.dayMs(ST.day) + ST.min * 6e4;
    if (has1m(ST.und)) { const bars = N.intra(ST.und, ST.day, ST.day); let b = bars[0]; for (const x of bars) { if (x.t > t) break; b = x; } return b ? { S: b.c, t: b.t } : null; }
    const b = N.daily(ST.und).find((x) => N.ymd(x.t) === ST.day); return b ? { S: ST.min < 700 ? b.o : b.c, t } : null;
  }
  function chain() {
    const box = $("#tmChain", el);
    if (has1m(ST.und) && !N.intraLoaded(ST.und, ST.day)) { box.innerHTML = `<div class="card"><div class="empty"><div class="spin"></div>Loading…</div></div>`; const k = ST.und + ST.day;
      N.loadIntra(ST.und, ST.day, ST.day).then(() => k === ST.und + ST.day && chain()).catch((e) => (box.innerHTML = `<div class="card"><div class="empty">${N.esc(e.message)}</div></div>`)); return; }
    const sp = spotAt(); if (!sp) { box.innerHTML = `<div class="card"><div class="empty">No data for that day.</div></div>`; return; }
    const { S, t } = sp, spec = Opt.spec(ST.und), exps = Opt.exps(ST.und, t, 2), wk = !!O.SPEC[ST.und] && O.SPEC[ST.und].wk;
    if (ST.ei > 1) ST.ei = 0; const exp = exps[ST.ei];
    $("#tmE", el).innerHTML = exps.map((e, i) => `<button data-v="${i}" class="${i === ST.ei ? "on" : ""}">${wk ? (i ? "Next week" : "This week") : (i ? "Next month" : "This month")} · ${O.expName(e)}</button>`).join("");
    $("#tmEn", el).innerHTML = wk ? "Weekly expiries" : `Monthly expiries only <a data-why="expiry">why?</a>`;
    $$("#tmE button", el).forEach((b) => (b.onclick = () => { ST.ei = +b.dataset.v; ST.side = null; save(); chain(); }));
    const atm = O.atmStrike(S, spec.step), iv = Opt.ivAt(ST.und, t), dte = (exp - t) / DAY, strikes = []; for (let k = -12; k <= 12; k++) strikes.push(atm + k * spec.step);
    const pc = N.prevClose(ST.und, ST.day), ch = pc ? ((S - pc) / pc) * 100 : 0;
    const row = (K) => { const c = O.price(S, K, t, exp, iv, "CE"), p = O.price(S, K, t, exp, iv, "PE"), sm = O.smile(iv, S, K) * 100;
      return `<tr class="${K === atm ? "atm" : ""}"><td class="${K < S ? "itm" : ""}">${sm.toFixed(1)}</td><td class="${K < S ? "itm" : ""}">${c.d.toFixed(2)}</td><td class="px ${K < S ? "itm" : ""}"><button data-k="${K}" data-t="CE">${N.px(O.tick(c.p))}</button></td>
        <td class="k">${K}${K === atm ? "<small>ATM</small>" : ""}</td><td class="px ${K > S ? "itm" : ""}"><button data-k="${K}" data-t="PE">${N.px(O.tick(p.p))}</button></td><td class="${K > S ? "itm" : ""}">${p.d.toFixed(2)}</td><td class="${K > S ? "itm" : ""}">${sm.toFixed(1)}</td></tr>`; };
    box.innerHTML = `<div class="card">
      <div class="tm-head"><div><div class="k">${N.esc(N.name(ST.und))} · ${N.fmtDate(t, true)} ${has1m(ST.und) ? hm(ST.min) : ST.min < 700 ? "open" : "close"}</div><div class="big-v">${N.px(S)} <small class="${N.cls(ch)}">${N.pct(ch)}</small></div></div>
        <div class="tm-meta"><div><small>Expiry</small><b>${N.fmtDate(exp, true)}</b></div><div><small>Days left</small><b>${dte.toFixed(1)}</b></div><div><small>${O.SPEC[ST.und] ? "India VIX" : "Volatility"}</small><b>${(iv * 100).toFixed(1)}%</b></div><div><small>Lot</small><b>${spec.lot}</b></div></div></div>
      <div class="oc-tbl"><table><tr class="hd"><th colspan="3" class="ce">CALLS</th><th></th><th colspan="3" class="pe">PUTS</th></tr><tr class="hd2"><th>IV%</th><th>Delta</th><th>Price</th><th>Strike</th><th>Price</th><th>Delta</th><th>IV%</th></tr>${strikes.map(row).join("")}</table></div>
      <p class="note">Underlying price and India VIX are real. Option prices are <b>estimated</b> from them (Black-Scholes), not exchange quotes, and there is no open interest <a data-why="optdata">why?</a>. Shaded = in the money. Tap any price to trade it.</p></div>`;
    $$(".px button", box).forEach((b) => (b.onclick = () => { const K = +b.dataset.k, type = b.dataset.t;
      App.go("practice", has1m(ST.und) ? { inst: ST.und, day: ST.day, opt: { type, K, exp } } : { stock: ST.und, day: ST.day, opt: { type, K, exp } }); }));
    $("#tmNext", el).innerHTML = "";
    App.tilt(el);
  }
  // what happened to that option afterwards, with the real underlying, up to expiry (or the 30-day line)
  function next() {
    const box = $("#tmNext", el), sp = spotAt(), { K, type } = ST.side, exp = Opt.exps(ST.und, sp.t, 2)[ST.ei], spec = Opt.spec(ST.und), endDay = N.ymd(exp);
    let ub; if (has1m(ST.und)) ub = N.aggregate(N.intra(ST.und, ST.day, endDay), 15).filter((b) => b.t >= sp.t - 15 * 6e4);
    else ub = N.daily(ST.und).filter((b) => N.ymd(b.t) >= ST.day && b.t <= exp);
    if (ub.length < 1) { box.innerHTML = ""; return; }
    // daily candles carry the close of each day
    const ob = has1m(ST.und) ? O.optBars(ub, K, type, exp, (t) => Opt.ivAt(ST.und, t)) : O.optBars(ub.map((b) => ({ ...b, t: b.t + 930 * 6e4 - 1 })), K, type, exp, (t) => Opt.ivAt(ST.und, t)).map((b, i) => ({ ...b, t: ub[i].t }));
    const entry = O.tick(Opt.price(ST.und, K, type, exp, sp.S, sp.t).p), endB = ob[ob.length - 1], reached = N.ymd(ub[ub.length - 1].t) >= endDay;
    const end = reached ? O.tick(Math.max(0.05, type === "CE" ? ub[ub.length - 1].c - K : K - ub[ub.length - 1].c)) : endB.c;
    const hi = Math.max(...ob.map((b) => b.h)), lo = Math.min(...ob.map((b) => b.l)), lot = spec.lot, pnlB = (end - entry) * lot, ret = ((end - entry) / entry) * 100;
    const label = `${N.name(ST.und)} ${K} ${type === "CE" ? "Call" : "Put"} · ${O.expName(exp)}`;
    box.innerHTML = `<div class="card tm-next"><div class="k">What happened next</div><h2>${N.esc(label)}</h2>
      <div class="tm-path"><div><small>You'd pay</small><b>₹${N.px(entry)}</b><span>${N.fmtDate(sp.t)}</span></div><div class="arrow">→</div>
        <div><small>${reached ? "At expiry it was worth" : "Last day we can show"}</small><b class="${N.cls(end - entry)}">₹${N.px(end)}</b><span>${reached ? N.fmtDate(exp) : N.fmtDate(ub[ub.length - 1].t) + " (30-day line)"}</span></div>
        <div><small>Buyer of 1 lot (${lot})</small><b class="${N.cls(pnlB)}">${N.srs(pnlB)}</b><span class="${N.cls(ret)}">${ret >= 0 ? "+" : ""}${ret.toFixed(0)}%</span></div>
        <div><small>Seller of 1 lot</small><b class="${N.cls(-pnlB)}">${N.srs(-pnlB)}</b><span>kept the premium${-pnlB > 0 ? " ✓" : ""}</span></div></div>
      <div class="tm-hl note">Along the way it went as high as <b>₹${N.px(hi)}</b> and as low as <b>₹${N.px(lo)}</b>. ${end < entry * 0.2 ? "Most of the premium melted away: that's time decay (theta) at work, the reason most option buyers lose." : end > entry * 2 ? "It more than doubled. These moves are rare, and that's why people keep buying cheap options." : ""}</div>
      <div class="tm-chart" id="tmC"></div>
      <div class="hero-cta"><button class="btn primary big" id="tmGo">▶ Trade it candle by candle</button><button class="btn" id="tmBt">🧪 Backtest a rule on ${N.esc(N.name(ST.und))}</button></div></div>`;
    if (mini) mini.destroy(); mini = new NChart($("#tmC", box), { tools: false }); mini.setBars(ob);
    if (ub.length < 3 || N.ymd(ub[ub.length - 1].t) <= ST.day) { const g = $("#tmGo", box); g.disabled = true; g.textContent = "Pick an earlier date to trade it: the days after this one are still inside the 30-day window"; }
    $("#tmGo", box).onclick = () => App.go("practice", has1m(ST.und) ? { inst: ST.und, day: ST.day, opt: { type, K, exp } } : { stock: ST.und, day: ST.day, opt: { type, K, exp } });
    $("#tmBt", box).onclick = () => Backtest.open(IDXN[ST.und] ? { group: "idx", mkt: ST.und } : { group: "stk", mkt: ST.und, tf: "D" });
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  window.TimeMachine = { open(und) { App.go("chain", { und }); } };
})();

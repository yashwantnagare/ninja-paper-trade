// Backtest Lab engine. Pure maths, no DOM. Runs any rule over real past candles and returns every trade,
// a mark-to-market equity curve, and the statistics a trader needs to judge a rule honestly.
// Signals are taken on a candle's CLOSE and filled at the NEXT candle's open (no peeking into the future).
// If a stop loss and a target are both touched inside one candle, the stop is assumed first (worst case).
(function (root) {
  const I = root.NInd, O = root.NOpt, DAY = 864e5;
  const hhmm = (t) => { const m = Math.round(((t % DAY) + DAY) % DAY / 6e4); return Math.floor(m / 60) * 100 + (m % 60); };
  const toNum = (s) => +String(s || "0").replace(":", "");

  // ---------- strategy library (plain-English names, the idea behind each, and which settings can be optimised) ----------
  const STRATS = {
    emaX: { name: "EMA crossover", emo: "〰️", level: "Beginner", kind: "Trend", p: { fast: [9, 2, 100, 1, "Fast EMA"], slow: [21, 3, 300, 1, "Slow EMA"] },
      text: (p) => `Buy when the ${p.fast} EMA crosses above the ${p.slow} EMA; sell when it crosses below.`,
      idea: "A fast average reacts quickly, a slow one is calm. When fast crosses above slow, a new up-move may be starting.", sweep: { fast: [5, 9, 13, 20, 30, 50], slow: [21, 34, 50, 100, 150, 200] } },
    golden: { name: "Golden cross", emo: "✨", level: "Beginner", kind: "Trend", p: { fast: [50, 5, 150, 1, "Fast SMA"], slow: [200, 20, 400, 1, "Slow SMA"] },
      text: (p) => `Buy when the ${p.fast}-candle average crosses above the ${p.slow}-candle average (golden cross); sell on the death cross.`,
      idea: "The classic long-term trend signal used by fund managers. Few trades, big moves.", sweep: { fast: [20, 30, 50, 75, 100], slow: [100, 150, 200, 250] } },
    stFlip: { name: "Supertrend", emo: "🚦", level: "Beginner", kind: "Trend", p: { stLen: [10, 3, 50, 1, "ATR length"], stMul: [3, 0.5, 10, 0.5, "Multiplier"] },
      text: (p) => `Buy when Supertrend (${p.stLen}, ${p.stMul}) turns green; sell when it turns red.`,
      idea: "A line that trails price by a few ATRs. It flips only when price moves against it strongly.", sweep: { stLen: [7, 10, 14, 20], stMul: [1.5, 2, 2.5, 3, 4] } },
    breakout: { name: "Breakout", emo: "🚀", level: "Intermediate", kind: "Trend", p: { n: [20, 3, 200, 1, "Look-back candles"] },
      text: (p) => `Buy when price closes above the highest high of the last ${p.n} candles; sell below the lowest low.`,
      idea: "The 'Turtle traders' rule. New highs often lead to more new highs.", sweep: { n: [10, 20, 30, 55, 80, 100] } },
    rsiX: { name: "RSI bounce", emo: "🎯", level: "Intermediate", kind: "Reversal", p: { lo: [30, 5, 50, 1, "Buy level"], hi: [70, 50, 95, 1, "Sell level"] },
      text: (p) => `Buy when RSI climbs back above ${p.lo} (was oversold); sell when it drops back below ${p.hi}.`,
      idea: "Prices that fall too fast often bounce. RSI measures how stretched the move is.", sweep: { lo: [20, 25, 30, 35, 40], hi: [60, 65, 70, 75, 80] } },
    bbRev: { name: "Bollinger bounce", emo: "🎢", level: "Intermediate", kind: "Reversal", p: { n: [20, 5, 100, 1, "Length"], k: [2, 1, 4, 0.5, "Band width (σ)"] },
      text: (p) => `Buy when price closes back inside the lower Bollinger band (${p.n}, ${p.k}σ); sell when it closes back inside the upper band.`,
      idea: "Most of the time price stays inside its bands. A push outside that fails often snaps back.", sweep: { n: [10, 15, 20, 30, 50], k: [1.5, 2, 2.5, 3] } },
    macdX: { name: "MACD cross", emo: "📶", level: "Intermediate", kind: "Momentum", p: {},
      text: () => "Buy when the MACD line crosses above its signal line; sell when it crosses below.", idea: "Momentum turning up or down, measured by the gap between two EMAs." },
    vwapX: { name: "VWAP cross", emo: "🧲", level: "Intraday", kind: "Intraday", intraday: true, p: {},
      text: () => "Buy when price crosses above the day's VWAP; sell when it crosses below.", idea: "VWAP is the day's average traded price. Big players use it as fair value." },
    orb: { name: "Opening range breakout", emo: "🔔", level: "Intraday", kind: "Intraday", intraday: true, p: { mins: [15, 5, 120, 5, "Range minutes"] },
      text: (p) => `Mark the high and low of the first ${p.mins} minutes. Buy a break above, sell a break below. One trade a day.`,
      idea: "The first minutes set the day's battle lines. A clean break often runs.", sweep: { mins: [5, 10, 15, 30, 45, 60] } },
    custom: { name: "Build your own", emo: "🧩", level: "Creator", kind: "Your rule", p: {}, text: (p) => customText(p), idea: "Make your own rule from 25+ indicators: averages, VWAP, RSI, Stochastic, MACD, Bollinger, support and resistance, channels, pivots, ADX and more." },
  };
  // [label, default length or null, group]
  const SRC = {
    close: ["Price (close)", null, "Price"], open: ["Open", null, "Price"], high: ["High", null, "Price"], low: ["Low", null, "Price"],
    ema: ["EMA", 20, "Moving averages"], sma: ["SMA", 50, "Moving averages"], wma: ["WMA", 20, "Moving averages"], vwap: ["VWAP", null, "Moving averages"], st: ["Supertrend (10, 3)", null, "Moving averages"],
    dch: ["Resistance: highest high of last", 20, "Support & resistance"], dcl: ["Support: lowest low of last", 20, "Support & resistance"],
    pdh: ["Previous day high", null, "Support & resistance"], pdl: ["Previous day low", null, "Support & resistance"],
    pp: ["Pivot point", null, "Support & resistance"], r1: ["Pivot resistance R1", null, "Support & resistance"], s1: ["Pivot support S1", null, "Support & resistance"],
    bbu: ["Bollinger upper", 20, "Channels & bands"], bbm: ["Bollinger middle", 20, "Channels & bands"], bbl: ["Bollinger lower", 20, "Channels & bands"],
    kcu: ["Keltner upper", 20, "Channels & bands"], kcl: ["Keltner lower", 20, "Channels & bands"],
    rsi: ["RSI", 14, "Overbought / oversold"], stoch: ["Stochastic %K", 14, "Overbought / oversold"], wr: ["Williams %R", 14, "Overbought / oversold"], cci: ["CCI", 20, "Overbought / oversold"],
    macd: ["MACD line", null, "Momentum & trend strength"], macds: ["MACD signal", null, "Momentum & trend strength"], macdh: ["MACD histogram", null, "Momentum & trend strength"],
    roc: ["Rate of change %", 10, "Momentum & trend strength"], adx: ["ADX (trend strength)", 14, "Momentum & trend strength"], atr: ["ATR (volatility)", 14, "Momentum & trend strength"],
    num: ["Number", 0, "Number"],
  };
  const OPS = { xup: "crosses above", xdn: "crosses below", gt: "is above", lt: "is below" };
  const srcName = (s, n) => { const d = SRC[s] || SRC.close; return s === "num" ? String(+n || 0) : d[1] != null ? `${d[0]} ${n || d[1]}` : d[0]; };
  // ready-made ideas people ask for; each one is just a filled-in rule
  const TEMPLATES = [
    ["Oversold bounce (RSI)", { ca: "rsi", can: 14, cop: "xup", cb: "num", cbn: 30 }],
    ["Stochastic oversold", { ca: "stoch", can: 14, cop: "xup", cb: "num", cbn: 20 }],
    ["Breakout above resistance", { ca: "close", cop: "xup", cb: "dch", cbn: 20 }],
    ["Bounce off support (S1)", { ca: "close", cop: "xup", cb: "s1" }],
    ["Previous day high break", { ca: "close", cop: "xup", cb: "pdh" }],
    ["VWAP reclaim", { ca: "close", cop: "xup", cb: "vwap" }],
    ["EMA 9 / 21 cross", { ca: "ema", can: 9, cop: "xup", cb: "ema", cbn: 21 }],
    ["Price above SMA 200", { ca: "close", cop: "xup", cb: "sma", cbn: 200 }],
    ["Bollinger lower band bounce", { ca: "close", cop: "xup", cb: "bbl", cbn: 20 }],
    ["Keltner channel breakout", { ca: "close", cop: "xup", cb: "kcu", cbn: 20 }],
    ["MACD above zero", { ca: "macd", cop: "xup", cb: "num", cbn: 0 }],
    ["Supertrend + strong trend (ADX > 25)", { ca: "close", cop: "xup", cb: "st", and: 1, da: "adx", dan: 14, dop: "gt", db: "num", dbn: 25 }],
    ["Oversold, but only in an uptrend", { ca: "rsi", can: 14, cop: "xup", cb: "num", cbn: 30, and: 1, da: "close", dop: "gt", db: "sma", dbn: 200 }],
  ];
  // sell side when the user doesn't write one: the mirror image (support <-> resistance, oversold 30 <-> overbought 70)
  const SWAP = { dch: "dcl", dcl: "dch", pdh: "pdl", pdl: "pdh", r1: "s1", s1: "r1", bbu: "bbl", bbl: "bbu", kcu: "kcl", kcl: "kcu", high: "low", low: "high" };
  const FLIP = { xup: "xdn", xdn: "xup", gt: "lt", lt: "gt" };
  function mirrorNum(a, v) { v = +v || 0; return a === "rsi" || a === "stoch" ? 100 - v : a === "wr" ? -100 - v : a === "adx" || a === "atr" ? v : -v; }
  function mirror(a, an, op, b, bn) {
    if (b === "num") return [a, an, a === "adx" || a === "atr" ? op : FLIP[op], b, mirrorNum(a, bn)];
    if (a === "num") return [a, mirrorNum(b, an), b === "adx" || b === "atr" ? op : FLIP[op], b, bn];
    return [SWAP[a] || a, an, FLIP[op], SWAP[b] || b, bn];
  }
  function customText(p) {
    const r = (a, an, op, b, bn) => `${srcName(a, an)} ${OPS[op] || "crosses above"} ${srcName(b, bn)}`;
    let t = `Buy when ${r(p.ca, p.can, p.cop, p.cb, p.cbn)}${p.and ? ` and ${r(p.da, p.dan, p.dop === "lt" || p.dop === "xdn" ? "lt" : "gt", p.db, p.dbn)}` : ""}. `;
    if (p.sellOwn) t += `Sell when ${r(p.sa, p.san, p.sop, p.sb, p.sbn)}.`;
    else { const m = mirror(p.ca, p.can, p.cop, p.cb, p.cbn); t += `Sell when ${r(...m)}${p.and ? ` and ${r(...mirror(p.da, p.dan, p.dop === "lt" || p.dop === "xdn" ? "lt" : "gt", p.db, p.dbn))}` : ""}.`; }
    return t;
  }

  function series(B, c, s, n, cache) {
    const key = s + ":" + n; if (cache && cache[key]) return cache[key];
    const d = SRC[s] || SRC.close, len = +n || d[1] || 14, at = (k) => B.map((b) => b[k]);
    let o;
    if (s === "close") o = c; else if (s === "open") o = at("o"); else if (s === "high") o = at("h"); else if (s === "low") o = at("l");
    else if (s === "ema") o = I.ema(c, len); else if (s === "sma") o = I.sma(c, len); else if (s === "wma") o = I.wma(c, len);
    else if (s === "vwap") o = B.length > 1 && B[1].t - B[0].t < DAY * 0.9 ? I.vwap(B) : I.rvwap(B, 20);
    else if (s === "st") o = I.supertrend(B, 10, 3).line;
    else if (s === "dch" || s === "dcl") o = I.donchian(B, len)[s === "dch" ? "u" : "l"];
    else if (s === "pdh" || s === "pdl" || s === "pp" || s === "r1" || s === "s1") o = I.prevDay(B)[{ pdh: "h", pdl: "l", pp: "pp", r1: "r1", s1: "s1" }[s]];
    else if (s === "bbu" || s === "bbm" || s === "bbl") o = I.bb(c, len, 2)[s[2]];
    else if (s === "kcu" || s === "kcl") o = I.keltner(B, len, 2)[s[2]];
    else if (s === "rsi") o = I.rsi(c, len); else if (s === "stoch") o = I.stoch(B, len); else if (s === "wr") o = I.willr(B, len); else if (s === "cci") o = I.cci(B, len);
    else if (s === "macd" || s === "macds" || s === "macdh") { const m = I.macd(c); o = s === "macd" ? m.m : s === "macds" ? m.s : m.m.map((x, i) => (x == null || m.s[i] == null ? null : x - m.s[i])); }
    else if (s === "roc") o = I.roc(c, len); else if (s === "adx") o = I.adx(B, len); else if (s === "atr") o = I.atr(B, len);
    else o = c.map(() => +n || 0);
    if (cache) cache[key] = o; return o;
  }
  // true at i when the rule fires: crosses = the moment it happens; is above/below = the moment it becomes true
  function ruleHits(B, c, a, an, op, b, bn, cache) {
    const A = series(B, c, a, an, cache), Bv = series(B, c, b, bn, cache), n = B.length, hit = new Uint8Array(n), up = op === "xup" || op === "gt";
    for (let i = 1; i < n; i++) { if (A[i] == null || Bv[i] == null || A[i - 1] == null || Bv[i - 1] == null) continue;
      if (up ? A[i] > Bv[i] && A[i - 1] <= Bv[i - 1] : A[i] < Bv[i] && A[i - 1] >= Bv[i - 1]) hit[i] = 1; }
    return hit;
  }
  function ruleState(B, c, a, an, op, b, bn, cache) {
    const A = series(B, c, a, an, cache), Bv = series(B, c, b, bn, cache), up = op === "xup" || op === "gt";
    return B.map((_, i) => A[i] != null && Bv[i] != null && (up ? A[i] > Bv[i] : A[i] < Bv[i]));
  }

  // +1 = buy signal, -1 = sell signal, 0 = nothing (decided at candle i close)
  function signals(B, p) {
    const c = B.map((b) => b.c), n = B.length, sig = new Array(n).fill(0), X = (f, s, i) => f[i] != null && s[i] != null && f[i - 1] != null && s[i - 1] != null;
    const cross = (f, s) => { for (let i = 1; i < n; i++) if (X(f, s, i)) { if (f[i] > s[i] && f[i - 1] <= s[i - 1]) sig[i] = 1; else if (f[i] < s[i] && f[i - 1] >= s[i - 1]) sig[i] = -1; } };
    const e = p.entry;
    if (e === "emaX") cross(I.ema(c, p.fast), I.ema(c, p.slow));
    else if (e === "golden") cross(I.sma(c, p.fast), I.sma(c, p.slow));
    else if (e === "macdX") { const m = I.macd(c); cross(m.m, m.s); }
    else if (e === "stFlip") { const st = I.supertrend(B, p.stLen, p.stMul); for (let i = 1; i < n; i++) if (st.dir[i - 1] && st.dir[i] !== st.dir[i - 1]) sig[i] = st.dir[i]; }
    else if (e === "rsiX") { const r = I.rsi(c, 14); for (let i = 1; i < n; i++) if (r[i] != null && r[i - 1] != null) { if (r[i] > p.lo && r[i - 1] <= p.lo) sig[i] = 1; else if (r[i] < p.hi && r[i - 1] >= p.hi) sig[i] = -1; } }
    else if (e === "breakout") { for (let i = p.n; i < n; i++) { let hh = -Infinity, ll = Infinity; for (let j = i - p.n; j < i; j++) { hh = Math.max(hh, B[j].h); ll = Math.min(ll, B[j].l); } if (c[i] > hh) sig[i] = 1; else if (c[i] < ll) sig[i] = -1; } }
    else if (e === "bbRev") { const m = I.sma(c, p.n); for (let i = p.n; i < n; i++) { let v = 0; for (let j = i - p.n + 1; j <= i; j++) v += (c[j] - m[i]) ** 2; const sd = Math.sqrt(v / p.n), lo = m[i] - p.k * sd, hi = m[i] + p.k * sd;
        let v0 = 0; for (let j = i - p.n; j < i; j++) v0 += (c[j] - m[i - 1]) ** 2; const sd0 = Math.sqrt(v0 / p.n), lo0 = m[i - 1] - p.k * sd0, hi0 = m[i - 1] + p.k * sd0;
        if (c[i - 1] < lo0 && c[i] >= lo) sig[i] = 1; else if (c[i - 1] > hi0 && c[i] <= hi) sig[i] = -1; } }
    else if (e === "vwapX") { const v = I.vwap(B); for (let i = 1; i < n; i++) { if (Math.floor(B[i].t / DAY) !== Math.floor(B[i - 1].t / DAY)) continue; if (c[i] > v[i] && c[i - 1] <= v[i - 1]) sig[i] = 1; else if (c[i] < v[i] && c[i - 1] >= v[i - 1]) sig[i] = -1; } }
    else if (e === "orb") { let day = -1, rh = 0, rl = 0, used = false;
      for (let i = 0; i < n; i++) { const d = Math.floor(B[i].t / DAY), m = hhmm(B[i].t), mm = Math.floor(m / 100) * 60 + (m % 100) - 555; if (d !== day) { day = d; rh = -Infinity; rl = Infinity; used = false; }
        if (mm < p.mins) { rh = Math.max(rh, B[i].h); rl = Math.min(rl, B[i].l); continue; }
        if (!used && c[i] > rh) { sig[i] = 1; used = true; } else if (!used && c[i] < rl) { sig[i] = -1; used = true; } } }
    else if (e === "custom") { const cache = {}, and = !!p.and, dop = p.dop === "lt" || p.dop === "xdn" ? "lt" : "gt";
      const buy = ruleHits(B, c, p.ca, p.can, p.cop, p.cb, p.cbn, cache), bOk = and ? ruleState(B, c, p.da, p.dan, dop, p.db, p.dbn, cache) : null;
      let sell, sOk = null;
      if (p.sellOwn) sell = ruleHits(B, c, p.sa, p.san, p.sop, p.sb, p.sbn, cache);
      else { sell = ruleHits(B, c, ...mirror(p.ca, p.can, p.cop, p.cb, p.cbn), cache); if (and) sOk = ruleState(B, c, ...mirror(p.da, p.dan, dop, p.db, p.dbn), cache); }
      for (let i = 1; i < n; i++) { if (buy[i] && (!bOk || bOk[i])) sig[i] = 1; else if (sell[i] && (!sOk || sOk[i])) sig[i] = -1; } }
    // trend filter: buys only above the long EMA, sells only below it
    if (p.filter > 0) { const f = I.ema(c, p.filter); for (let i = 0; i < n; i++) if (sig[i] && (f[i] == null || (sig[i] > 0 ? c[i] < f[i] : c[i] > f[i]))) sig[i] = 0; }
    return sig;
  }

  // ---------- costs (Indian rates, rounded, per order) ----------
  const COST = {
    fut: (v) => 20 + v * 0.00015,          // index futures: ₹20 brokerage + STT/exchange/stamp/GST ≈ 0.015%
    opt: (v) => 20 + v * 0.0012,           // options (on premium): ₹20 + STT 0.1% on sell + exchange + GST
    eq: (v) => 8 + v * 0.0011,             // delivery shares: STT 0.1% each side + exchange + stamp + DP
    crypto: (v) => v * 0.001,              // crypto exchange fee ≈ 0.1%
    fx: (v) => v * 0.0001,                 // forex: about one pip of spread ≈ 0.01%
  };

  // ctx: { intraday, lot (units per lot), cost: "fut"|"opt"|"eq"|"crypto"|"fx", mult (₹ per price point per unit), und, ivOf }
  function run(B, p, ctx, sigOverride) {
    const n = B.length, sig = sigOverride || signals(B, p), mult = ctx.mult || 1, cost = COST[ctx.cost] || COST.fut, intr = !!ctx.intraday;
    const OPT = ctx.cost === "opt" && O && ctx.und, sp = OPT ? O.spec(ctx.und) : null;
    const atr = (p.sl && p.sl.type === "atr") || (p.tp && p.tp.type === "atr") ? I.atr(B, 14) : null;
    const startT = toNum(p.startTime || "09:20"), lastT = toNum(p.lastEntry || "14:45"), sqT = toNum(p.squareOff || "15:15"), maxPerDay = p.maxPerDay || 3;
    const dirOk = (s) => (p.dir === "long" ? s > 0 : p.dir === "short" ? s < 0 : s !== 0);
    const trades = [], eq = new Float64Array(n), inPos = new Uint8Array(n); let pos = null, realized = 0, perDay = {};
    const qtyFor = (px) => ctx.cost === "eq" ? Math.max(1, Math.floor((p.capital * (p.alloc || 100) / 100) / px)) : (p.lots || 1) * (ctx.lot || 1);
    const optBar = (b) => O.optBars([intr ? b : { ...b, t: b.t + 929 * 6e4 }], pos.K, pos.type, pos.exp, ctx.ivOf)[0]; // daily candles: price at the close
    const view = (b) => (OPT && pos ? optBar(b) : b);
    const lvl = (x, e, side, sign, a) => !x || !x.v ? null : x.type === "pct" ? e * (1 + sign * side * x.v / 100) : x.type === "atr" ? (a ? e + sign * side * x.v * a : null) : e + sign * side * x.v;
    const exit = (i, px, why) => {
      const side = pos.side, pts = (px - pos.entry) * side, gross = pts * pos.qty * mult, ch = cost(pos.entry * pos.qty * mult) + cost(px * pos.qty * mult);
      realized += gross - ch;
      trades.push({ i0: pos.i, i1: i, t0: B[pos.i].t, t1: B[i].t, dir: pos.dir, side: pos.label ? pos.label : pos.dir > 0 ? "Long" : "Short", entry: +pos.entry.toFixed(2), exit: +px.toFixed(2),
        qty: pos.qty, why, pts: +pts.toFixed(2), pnl: +(gross - ch).toFixed(2), charges: +ch.toFixed(2), bars: i - pos.i, mfe: +(pos.mfe * pos.qty * mult).toFixed(0), mae: +(pos.mae * pos.qty * mult).toFixed(0) });
      pos = null;
    };
    let pending = 0, pendT = 0;
    for (let i = 0; i < n; i++) {
      const b = B[i], m = hhmm(b.t), dkey = Math.floor(b.t / DAY);
      if (pending) { // fill the previous candle's signal at this candle's open
        const s = pending; pending = 0;
        if (!(intr && (Math.floor(pendT / DAY) !== dkey || m > sqT))) {
          pos = { i, dir: s, side: s, pending: false, mfe: 0, mae: 0 };
          if (OPT) { const type = s > 0 ? "CE" : "PE", K = O.atmStrike(b.o, sp.step) + (s > 0 ? 1 : -1) * (p.strikeOff || 0) * sp.step, exp = O.expiries(ctx.und, b.t, 1)[0];
            Object.assign(pos, { type, K, exp, side: 1, label: O.symbol(ctx.und, K, type, exp) }); pos.entry = optBar(b).o; }
          else pos.entry = b.o;
          pos.qty = qtyFor(pos.entry); const a = atr ? atr[i - 1] : null;
          pos.sl = lvl(p.sl, pos.entry, pos.side, -1, a && OPT ? null : a); pos.tp = lvl(p.tp, pos.entry, pos.side, 1, a && OPT ? null : a); pos.slDist = pos.sl != null ? Math.abs(pos.entry - pos.sl) : null; pos.best = pos.entry;
        }
      }
      if (pos) {
        if (intr && Math.floor(B[pos.i].t / DAY) !== dkey) exit(i - 1, view(B[i - 1]).c, "Day end");
        else if (OPT && !intr && b.t > pos.exp) exit(i - 1, view(B[i - 1]).c, "Expiry");
        else {
          const v = view(b), L = pos.side > 0;
          pos.mfe = Math.max(pos.mfe, ((L ? v.h : v.l) - pos.entry) * pos.side); pos.mae = Math.min(pos.mae, ((L ? v.l : v.h) - pos.entry) * pos.side);
          const hitSL = pos.sl != null && (L ? v.l <= pos.sl : v.h >= pos.sl), hitTP = pos.tp != null && (L ? v.h >= pos.tp : v.l <= pos.tp);
          if (hitSL) exit(i, L ? Math.min(v.o, pos.sl) : Math.max(v.o, pos.sl), pos.trailed ? "Trailing stop" : "Stop loss");
          else if (hitTP) exit(i, L ? Math.max(v.o, pos.tp) : Math.min(v.o, pos.tp), "Target");
          else if (intr && m >= sqT) exit(i, v.c, "Square-off");
          else if (p.maxBars > 0 && i - pos.i >= p.maxBars) exit(i, v.c, "Time exit");
          else if (p.exitOpp !== false && sig[i] === -pos.dir) exit(i, v.c, "Opposite signal");
          else if (p.trail && pos.slDist) { const best = L ? Math.max(pos.best, v.c) : Math.min(pos.best, v.c); if (best !== pos.best) { pos.best = best; const ns = L ? best - pos.slDist : best + pos.slDist; if (L ? ns > pos.sl : ns < pos.sl) { pos.sl = ns; pos.trailed = true; } } }
        }
      }
      if (!pos && sig[i] && dirOk(sig[i]) && i + 1 < n && (!intr || (m >= startT && m <= lastT && (perDay[dkey] || 0) < maxPerDay))) { perDay[dkey] = (perDay[dkey] || 0) + 1; pending = sig[i]; pendT = b.t; }
      // mark to market
      if (pos) { inPos[i] = 1; const v = view(b); eq[i] = realized + (v.c - pos.entry) * pos.side * pos.qty * mult; } else eq[i] = realized;
    }
    if (pos) { exit(n - 1, view(B[n - 1]).c, "Data end"); eq[n - 1] = realized; }
    return { trades, eq: Array.from(eq), inPos, sig, stats: stats(B, trades, Array.from(eq), inPos, p, ctx) };
  }

  function stats(B, T, eq, inPos, p, ctx) {
    const n = T.length, w = T.filter((t) => t.pnl > 0), l = T.filter((t) => t.pnl <= 0), sum = (a) => a.reduce((s, t) => s + t.pnl, 0);
    const net = sum(T), charges = T.reduce((s, t) => s + t.charges, 0), cap = p.capital || 1000000;
    let peak = 0, dd = 0, ddPct = 0, ddAt = 0; for (let i = 0; i < eq.length; i++) { if (eq[i] > peak) peak = eq[i]; const d = peak - eq[i]; if (d > dd) { dd = d; ddAt = i; ddPct = (d / (cap + peak)) * 100; } }
    let ls = 0, ws = 0, cl = 0, cw = 0; for (const t of T) { if (t.pnl > 0) { cw++; cl = 0; } else { cl++; cw = 0; } ls = Math.max(ls, cl); ws = Math.max(ws, cw); }
    // buy & hold the same market with the same size, for comparison
    const c0 = B.length ? B[0].o : 0, cN = B.length ? B[B.length - 1].c : 0, bhQty = ctx.cost === "eq" ? Math.floor(cap * (p.alloc || 100) / 100 / Math.max(1e-9, c0)) : (p.lots || 1) * (ctx.lot || 1);
    const bh = B.map((b) => (b.c - c0) * bhQty * (ctx.mult || 1)), bhNet = bh.length ? bh[bh.length - 1] : 0;
    // daily returns for a Sharpe-style score
    const byDay = new Map(); for (let i = 0; i < B.length; i++) byDay.set(Math.floor(B[i].t / DAY), eq[i]);
    const dv = [...byDay.values()], r = []; for (let i = 1; i < dv.length; i++) r.push((dv[i] - dv[i - 1]) / cap);
    const mu = r.reduce((a, b) => a + b, 0) / (r.length || 1), sd = Math.sqrt(r.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, r.length - 1));
    const per = B.length > 1 && B[1].t - B[0].t >= DAY * 0.9 ? 252 : 252; const sharpe = sd > 0 ? (mu / sd) * Math.sqrt(per) : 0;
    const byMonth = {}, byDow = [0, 0, 0, 0, 0, 0, 0], byDowN = [0, 0, 0, 0, 0, 0, 0], byHour = {};
    for (const t of T) { const d = new Date(t.t1), k = d.toISOString().slice(0, 7); byMonth[k] = (byMonth[k] || 0) + t.pnl; const wd = new Date(t.t0).getUTCDay(); byDow[wd] += t.pnl; byDowN[wd]++;
      if (ctx.intraday) { const h = new Date(t.t0).getUTCHours(); (byHour[h] = byHour[h] || { pnl: 0, n: 0 }).pnl += t.pnl; byHour[h].n++; } }
    const longs = T.filter((t) => t.dir > 0), shorts = T.filter((t) => t.dir < 0);
    const expo = inPos.length ? (inPos.reduce((a, b) => a + b, 0) / inPos.length) * 100 : 0;
    const days = new Set(B.map((b) => Math.floor(b.t / DAY))).size;
    return { n, wins: w.length, winRate: n ? (w.length / n) * 100 : 0, net: +net.toFixed(2), gross: +(net + charges).toFixed(2), charges: +charges.toFixed(2),
      avgWin: w.length ? sum(w) / w.length : 0, avgLoss: l.length ? sum(l) / l.length : 0, pf: l.length && sum(l) !== 0 ? Math.abs(sum(w) / sum(l)) : w.length ? Infinity : 0,
      expectancy: n ? net / n : 0, maxDD: +dd.toFixed(2), maxDDPct: ddPct, ddAt, loseStreak: ls, winStreak: ws, retPct: (net / cap) * 100, bhNet, bhPct: (bhNet / cap) * 100, bh,
      sharpe, best: n ? Math.max(...T.map((t) => t.pnl)) : 0, worst: n ? Math.min(...T.map((t) => t.pnl)) : 0, byMonth, byDow, byDowN, byHour,
      longs: { n: longs.length, net: sum(longs) }, shorts: { n: shorts.length, net: sum(shorts) }, exposure: expo, days, avgBars: n ? T.reduce((s, t) => s + t.bars, 0) / n : 0, cap,
      from: B.length ? B[0].t : 0, to: B.length ? B[B.length - 1].t : 0 };
  }

  // honest checks a pro would run
  // 1) does it still work on data it was not tuned on? (first 70% vs last 30%)
  function split(res, B) { const cut = B.length ? B[Math.floor(B.length * 0.7)].t : 0, a = res.trades.filter((t) => t.t0 < cut), b = res.trades.filter((t) => t.t0 >= cut), s = (x) => x.reduce((m, t) => m + t.pnl, 0);
    return { cut, a: { n: a.length, net: s(a) }, b: { n: b.length, net: s(b) } }; }
  // 2) is it better than luck? Same market, same exits, same number of trades, but random entries.
  function luck(B, p, ctx, res, runs = 60) {
    const n = B.length, k = Math.max(1, res.stats.n), prob = Math.min(0.5, (k * 1.3) / Math.max(1, n)), out = []; let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let r = 0; r < runs; r++) { const sig = new Array(n).fill(0); for (let i = 0; i < n; i++) if (rnd() < prob) sig[i] = rnd() < 0.5 ? 1 : -1; out.push(run(B, { ...p, exitOpp: false, maxBars: p.maxBars || (ctx.intraday ? 0 : 20) }, ctx, sig).stats.net); }
    out.sort((a, b) => a - b); const beat = out.filter((x) => res.stats.net > x).length / runs * 100;
    return { beat, median: out[Math.floor(runs / 2)], best: out[runs - 1], worst: out[0], all: out };
  }
  // same as luck() but gives the screen a frame every few milliseconds (same random sequence, same answer)
  async function luckAsync(B, p, ctx, res, runs = 60) {
    const n = B.length, k = Math.max(1, res.stats.n), prob = Math.min(0.5, (k * 1.3) / Math.max(1, n)), out = []; let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now()); let t0 = now();
    for (let r = 0; r < runs; r++) { const sig = new Array(n).fill(0); for (let i = 0; i < n; i++) if (rnd() < prob) sig[i] = rnd() < 0.5 ? 1 : -1; out.push(run(B, { ...p, exitOpp: false, maxBars: p.maxBars || (ctx.intraday ? 0 : 20) }, ctx, sig).stats.net);
      if (now() - t0 > 10) { await new Promise((r) => setTimeout(r, 0)); t0 = now(); } }
    out.sort((a, b) => a - b); const beat = out.filter((x) => res.stats.net > x).length / runs * 100;
    return { beat, median: out[Math.floor(runs / 2)], best: out[runs - 1], worst: out[0], all: out };
  }
  // letter grade with the reason
  function grade(s, sp, lk) {
    if (!s.n) return { g: "–", why: "No trades fired." };
    const robust = sp && sp.a.net > 0 && sp.b.net > 0, lucky = lk ? lk.beat : 50;
    if (s.net > 0 && s.pf >= 1.5 && s.n >= 30 && robust && lucky >= 80) return { g: "A", why: "Profitable, enough trades, held up on unseen data and beat most random traders." };
    if (s.net > 0 && s.pf >= 1.2 && s.n >= 15 && (robust || lucky >= 70)) return { g: "B", why: "Profitable with a decent edge, but check it on other markets and periods." };
    if (s.net > 0) return { g: "C", why: s.n < 15 ? "Profitable, but too few trades to trust." : "Barely profitable. A bad month could erase it." };
    if (s.gross > 0) return { g: "D", why: "It made money before costs; charges turned it into a loss." };
    return { g: "F", why: "It lost money on real data. A cheap lesson here instead of in the market." };
  }
  const api = { STRATS, SRC, OPS, TEMPLATES, signals, run, split, luck, luckAsync, grade, COST, customText, srcName };
  root.NBT = api;
})(typeof self !== "undefined" ? self : this);

// Strategy backtester. Shared by the app (offline mode) and the server (website/app, where the 1-year data lives).
// bars: 1-minute candles {t,o,h,l,c,v} (t = IST wall clock as UTC ms). Returns trades + stats.
(function (root) {
  const I = typeof module === "object" && module.exports ? require("./ind.js") : root.NInd;
  const O = typeof module === "object" && module.exports ? (() => { try { return require("./opt.js"); } catch (e) { return null; } })() : root.NOpt;
  const DAY = 864e5;
  const hhmm = (t) => { const m = Math.round((t % DAY) / 6e4); return Math.floor(m / 60) * 100 + (m % 60); };
  const toNum = (s) => +String(s || "0").replace(":", "");
  function aggregate(bars, tf) {
    if (tf === 1) return bars.slice(); const out = []; let cur = null;
    for (const b of bars) { const day = Math.floor(b.t / DAY) * DAY, m = (b.t - day) / 6e4 - 555, k = day + (555 + Math.floor(m / tf) * tf) * 6e4;
      if (!cur || cur.t !== k) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; out.push(cur); } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; } }
    return out;
  }
  const ENTRIES = {
    emaX: { name: "EMA crossover", desc: (p) => `EMA ${p.fast} crosses EMA ${p.slow}` },
    vwapX: { name: "VWAP cross", desc: () => "Price crosses VWAP" },
    stFlip: { name: "Supertrend flip", desc: (p) => `Supertrend (${p.stLen || 10}, ${p.stMul || 3}) changes colour` },
    rsiX: { name: "RSI reversal", desc: (p) => `RSI crosses back above ${p.lo} / below ${p.hi}` },
    orb: { name: "Opening range breakout", desc: (p) => `Break of the first ${p.mins} minutes' high / low` },
  };
  // +1 = long signal, -1 = short signal, 0 = nothing, at bar i close
  function signals(B, p) {
    const c = B.map((b) => b.c), n = B.length, sig = new Array(n).fill(0);
    if (p.entry === "emaX") { const f = I.ema(c, p.fast || 9), s = I.ema(c, p.slow || 21);
      for (let i = 1; i < n; i++) if (f[i] != null && s[i] != null && f[i - 1] != null && s[i - 1] != null) { if (f[i] > s[i] && f[i - 1] <= s[i - 1]) sig[i] = 1; else if (f[i] < s[i] && f[i - 1] >= s[i - 1]) sig[i] = -1; } }
    else if (p.entry === "vwapX") { const v = I.vwap(B);
      for (let i = 1; i < n; i++) { if (Math.floor(B[i].t / DAY) !== Math.floor(B[i - 1].t / DAY)) continue; if (c[i] > v[i] && c[i - 1] <= v[i - 1]) sig[i] = 1; else if (c[i] < v[i] && c[i - 1] >= v[i - 1]) sig[i] = -1; } }
    else if (p.entry === "stFlip") { const st = I.supertrend(B, p.stLen || 10, p.stMul || 3);
      for (let i = 1; i < n; i++) if (st.dir[i - 1] && st.dir[i] !== st.dir[i - 1]) sig[i] = st.dir[i]; }
    else if (p.entry === "rsiX") { const r = I.rsi(c, 14), lo = p.lo || 30, hi = p.hi || 70;
      for (let i = 1; i < n; i++) if (r[i] != null && r[i - 1] != null) { if (r[i] > lo && r[i - 1] <= lo) sig[i] = 1; else if (r[i] < hi && r[i - 1] >= hi) sig[i] = -1; } }
    else if (p.entry === "orb") { const mins = p.mins || 15; let day = -1, rh = 0, rl = 0, done = false, used = false;
      for (let i = 0; i < n; i++) { const d = Math.floor(B[i].t / DAY), m = hhmm(B[i].t); if (d !== day) { day = d; rh = -1e18; rl = 1e18; done = false; used = false; }
        const mm = Math.floor(m / 100) * 60 + (m % 100) - 555;
        if (mm < mins) { rh = Math.max(rh, B[i].h); rl = Math.min(rl, B[i].l); continue; } if (!done) done = true;
        if (!used && c[i] > rh) { sig[i] = 1; used = true; } else if (!used && c[i] < rl) { sig[i] = -1; used = true; } } }
    return sig;
  }
  // ivOf(t) -> ATM implied vol for that moment (optional; falls back to p.iv)
  function run(bars1m, p, ivOf) {
    const tf = +p.tf || 5, B = aggregate(bars1m, tf), sig = signals(B, p);
    const OPT = p.mode === "opt" && O, sp = OPT ? O.spec(p.inst) : null, lot = sp ? sp.lot : (p.lot || 65), qty = lot * (p.lots || 1);
    const iv = ivOf || (() => p.iv || 0.13);
    // in options mode a long signal buys a call, a short signal buys a put; levels are in premium
    const optOpen = (b, side) => { const type = side > 0 ? "CE" : "PE", step = sp.step, K = O.atmStrike(b.o, step) + (side > 0 ? 1 : -1) * (p.strikeOff || 0) * step,
      exp = O.expiries(p.inst, b.t, 1)[0]; return { type, K, exp, label: O.symbol(p.inst, K, type, exp) }; };
    const optBar = (b) => { const o = O.optBars([b], pos.K, pos.type, pos.exp, iv)[0]; return o; };
    const view = (b) => (OPT && pos && !pos.pending ? optBar(b) : b);
    const startT = toNum(p.startTime || "09:20"), lastT = toNum(p.lastEntry || "14:45"), sqT = toNum(p.squareOff || "15:15"), maxPerDay = p.maxPerDay || 3;
    const dirOk = (s) => (p.dir === "long" ? s > 0 : p.dir === "short" ? s < 0 : s !== 0);
    const fee = (px) => (OPT ? 20 + px * qty * 0.0012 : 20 + px * qty * 0.0001);
    const lvl = (x, e, side, sign) => (x && x.v ? (x.type === "pct" ? e * (1 + sign * side * x.v / 100) : e + sign * side * x.v) : null);
    const trades = []; let pos = null, perDay = {}, eq = 0, peak = 0, dd = 0; const equity = [];
    const exit = (i, px, reason) => { const side = pos.side, pts = (px - pos.entry) * side, gross = pts * qty, ch = fee(pos.entry) + fee(px);
      const tr = { day: new Date(B[i].t).toISOString().slice(0, 10), side: pos.label ? (pos.type === "CE" ? "Buy CE" : "Buy PE") : side > 0 ? "Long" : "Short", sym: pos.label || p.inst, entryT: pos.t, entry: +pos.entry.toFixed(2), exitT: B[i].t, exit: +px.toFixed(2), reason, pts: +pts.toFixed(2), pnl: +(gross - ch).toFixed(2), charges: +ch.toFixed(2) };
      trades.push(tr); eq += tr.pnl; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); equity.push(+eq.toFixed(2)); pos = null; };
    for (let i = 0; i < B.length; i++) {
      const b = B[i], m = hhmm(b.t), dkey = Math.floor(b.t / DAY);
      // a pending entry from the previous bar's signal fills at this bar's open
      if (pos && pos.pending) { if (Math.floor(pos.t / DAY) !== dkey || m > sqT) pos = null; else { pos.pending = false; pos.t = b.t; pos.dir = pos.side;
        if (OPT) { Object.assign(pos, optOpen(b, pos.side)); pos.side = 1; pos.entry = optBar(b).o; } else pos.entry = b.o;
        pos.sl = lvl(p.sl, pos.entry, pos.side, -1); pos.tp = lvl(p.tp, pos.entry, pos.side, 1); } }
      if (pos && !pos.pending) {
        if (Math.floor(pos.t / DAY) !== dkey) { exit(i - 1, view(B[i - 1]).c, "Day end"); }
        else {
          const b = view(B[i]), L = pos.side > 0, hitSL = pos.sl != null && (L ? b.l <= pos.sl : b.h >= pos.sl), hitTP = pos.tp != null && (L ? b.h >= pos.tp : b.l <= pos.tp);
          if (hitSL) exit(i, L ? Math.min(b.o, pos.sl) : Math.max(b.o, pos.sl), "Stop loss"); // if both touch in one candle we assume the stop came first (worst case)
          else if (hitTP) exit(i, L ? Math.max(b.o, pos.tp) : Math.min(b.o, pos.tp), "Target");
          else if (m >= sqT) exit(i, b.c, "Square-off");
          else if (p.exitOnOpposite !== false && sig[i] === -pos.dir) exit(i, b.c, "Opposite signal");
        }
      }
      if (!pos && sig[i] && dirOk(sig[i]) && m >= startT && m <= lastT && (perDay[dkey] || 0) < maxPerDay && i + 1 < B.length) {
        perDay[dkey] = (perDay[dkey] || 0) + 1; pos = { side: sig[i], pending: true, t: b.t };
      }
    }
    if (pos && !pos.pending) exit(B.length - 1, view(B[B.length - 1]).c, "Data end");
    const w = trades.filter((t) => t.pnl > 0), l = trades.filter((t) => t.pnl <= 0), sum = (a) => a.reduce((s, t) => s + t.pnl, 0);
    const days = new Set(B.map((b) => Math.floor(b.t / DAY))).size;
    return { trades, equity, stats: { n: trades.length, days, wins: w.length, winRate: trades.length ? (w.length / trades.length) * 100 : 0, net: +sum(trades).toFixed(2),
      charges: +trades.reduce((s, t) => s + t.charges, 0).toFixed(2), avgWin: w.length ? sum(w) / w.length : 0, avgLoss: l.length ? sum(l) / l.length : 0,
      pf: l.length && sum(l) !== 0 ? Math.abs(sum(w) / sum(l)) : w.length ? Infinity : 0, maxDD: +dd.toFixed(2), best: trades.length ? Math.max(...trades.map((t) => t.pnl)) : 0, worst: trades.length ? Math.min(...trades.map((t) => t.pnl)) : 0 } };
  }
  // keep user input inside safe limits (the server runs this on every request)
  function clean(p) {
    const num = (v, lo, hi, d) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
    const lv = (x) => (x && (x.type === "pct" || x.type === "pts") ? { type: x.type, v: num(x.v, 0, x.type === "pct" ? 20 : 5000, 0) } : null);
    const time = (s, d) => (/^\d{2}:\d{2}$/.test(s || "") ? s : d);
    return { inst: ["BANKNIFTY", "SENSEX"].includes(p.inst) ? p.inst : "NIFTY", mode: p.mode === "opt" ? "opt" : "fut", strikeOff: num(p.strikeOff, -2, 2, 0), iv: num(p.iv, 0.05, 1, 0.13), tf: [1, 3, 5, 15, 30, 60].includes(+p.tf) ? +p.tf : 5, entry: ENTRIES[p.entry] ? p.entry : "emaX",
      fast: num(p.fast, 2, 100, 9), slow: num(p.slow, 3, 300, 21), lo: num(p.lo, 5, 50, 30), hi: num(p.hi, 50, 95, 70), mins: num(p.mins, 5, 120, 15), stLen: num(p.stLen, 3, 50, 10), stMul: num(p.stMul, 0.5, 10, 3),
      dir: ["long", "short", "both"].includes(p.dir) ? p.dir : "both", sl: lv(p.sl), tp: lv(p.tp), lots: num(p.lots, 1, 50, 1), sessions: num(p.sessions, 1, 400, 20),
      startTime: time(p.startTime, "09:20"), lastEntry: time(p.lastEntry, "14:45"), squareOff: time(p.squareOff, "15:15"), maxPerDay: num(p.maxPerDay, 1, 20, 3), exitOnOpposite: p.exitOnOpposite !== false };
  }
  // one compact day ["YYYY-MM-DD","09:15",[c,o-c,h-c,l-c, ...] x100] -> 1-minute candles
  function decode(entry) { const [day, st, a] = entry, [hh, mm] = st.split(":").map(Number), t0 = Date.parse(day + "T00:00:00Z") + (hh * 60 + mm) * 6e4, out = [];
    for (let i = 0, j = 0; i < a.length; i += 4, j++) { const c = a[i] / 100; out.push({ t: t0 + j * 6e4, o: c + a[i + 1] / 100, h: c + a[i + 2] / 100, l: c + a[i + 3] / 100, c, v: 0 }); } return out; }
  const api = { run, clean, ENTRIES, aggregate, decode };
  if (typeof module === "object" && module.exports) module.exports = api; else root.NStrat = api;
})(typeof self !== "undefined" ? self : this);

// Indicators shared by the app (browser) and the server (Node). No DOM, no globals except the export.
(function (root) {
  const I = {};
  I.ema = (v, n) => { const o = new Array(v.length); const k = 2 / (n + 1); let e = null; for (let i = 0; i < v.length; i++) { e = e == null ? v[i] : v[i] * k + e * (1 - k); o[i] = i >= n - 1 ? e : null; } return o; };
  I.sma = (v, n) => { const o = new Array(v.length); let s = 0; for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; o[i] = i >= n - 1 ? s / n : null; } return o; };
  I.rsi = (v, n = 14) => { const o = new Array(v.length).fill(null); let g = 0, l = 0;
    for (let i = 1; i < v.length; i++) { const d = v[i] - v[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
      if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } }
      else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; };
  I.atr = (b, n = 14) => { const o = new Array(b.length).fill(null); let a = null;
    for (let i = 0; i < b.length; i++) { const tr = i ? Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c)) : b[i].h - b[i].l;
      a = a == null ? tr : i < n ? (a * i + tr) / (i + 1) : (a * (n - 1) + tr) / n; o[i] = i >= n - 1 ? a : null; } return o; };
  I.supertrend = (b, n = 10, m = 3) => { const at = I.atr(b, n), line = new Array(b.length).fill(null), dir = new Array(b.length).fill(0);
    let fu = 0, fl = 0, d = 1;
    for (let i = 0; i < b.length; i++) { if (at[i] == null) continue; const hl = (b[i].h + b[i].l) / 2, bu = hl + m * at[i], bl = hl - m * at[i];
      const pc = i ? b[i - 1].c : b[i].c;
      fu = line[i - 1] == null ? bu : bu < fu || pc > fu ? bu : fu;
      fl = line[i - 1] == null ? bl : bl > fl || pc < fl ? bl : fl;
      if (d === 1 && b[i].c < fl) d = -1; else if (d === -1 && b[i].c > fu) d = 1;
      dir[i] = d; line[i] = d === 1 ? fl : fu; }
    return { line, dir }; };
  // intraday VWAP resets each day; index has no volume so typical price is weighted equally
  I.vwap = (b) => { const o = new Array(b.length); let pv = 0, vv = 0, day = -1;
    for (let i = 0; i < b.length; i++) { const d = Math.floor(b[i].t / 864e5); if (d !== day) { day = d; pv = 0; vv = 0; }
      const w = b[i].v || 1, tp = (b[i].h + b[i].l + b[i].c) / 3; pv += tp * w; vv += w; o[i] = pv / vv; } return o; };
  // rolling VWAP for daily/weekly bars
  I.rvwap = (b, n = 20) => { const o = new Array(b.length).fill(null); for (let i = n - 1; i < b.length; i++) { let pv = 0, vv = 0;
      for (let j = i - n + 1; j <= i; j++) { const w = b[j].v || 1; pv += ((b[j].h + b[j].l + b[j].c) / 3) * w; vv += w; } o[i] = pv / vv; } return o; };
  I.macd = (v) => { const a = I.ema(v, 12), b = I.ema(v, 26), m = v.map((_, i) => (a[i] != null && b[i] != null ? a[i] - b[i] : null));
    const s = I.ema(m.map((x) => x || 0), 9); return { m, s: s.map((x, i) => (m[i] == null || i < 34 ? null : x)) }; };

  // ---- more indicators for "Build your own" ----
  I.wma = (v, n) => { const o = new Array(v.length).fill(null), d = (n * (n + 1)) / 2; for (let i = n - 1; i < v.length; i++) { let s = 0; for (let j = 0; j < n; j++) s += v[i - j] * (n - j); o[i] = s / d; } return o; };
  I.sd = (v, n) => { const m = I.sma(v, n), o = new Array(v.length).fill(null); for (let i = n - 1; i < v.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += (v[j] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return o; };
  I.bb = (v, n = 20, k = 2) => { const m = I.sma(v, n), d = I.sd(v, n); return { u: m.map((x, i) => (x == null ? null : x + k * d[i])), m, l: m.map((x, i) => (x == null ? null : x - k * d[i])) }; };
  // channel of the PREVIOUS n candles (so a close above it is a real breakout): resistance = highest high, support = lowest low
  I.donchian = (b, n = 20) => { const u = new Array(b.length).fill(null), l = new Array(b.length).fill(null);
    for (let i = n; i < b.length; i++) { let hh = -Infinity, ll = Infinity; for (let j = i - n; j < i; j++) { if (b[j].h > hh) hh = b[j].h; if (b[j].l < ll) ll = b[j].l; } u[i] = hh; l[i] = ll; } return { u, l }; };
  I.keltner = (b, n = 20, k = 2) => { const e = I.ema(b.map((x) => x.c), n), a = I.atr(b, n); return { u: e.map((x, i) => (x == null || a[i] == null ? null : x + k * a[i])), l: e.map((x, i) => (x == null || a[i] == null ? null : x - k * a[i])) }; };
  I.stoch = (b, n = 14) => { const o = new Array(b.length).fill(null); for (let i = n - 1; i < b.length; i++) { let hh = -Infinity, ll = Infinity; for (let j = i - n + 1; j <= i; j++) { hh = Math.max(hh, b[j].h); ll = Math.min(ll, b[j].l); } o[i] = hh === ll ? 50 : ((b[i].c - ll) / (hh - ll)) * 100; }
    const k = I.sma(o.map((x) => (x == null ? 50 : x)), 3); return k.map((x, i) => (o[i] == null || i < n + 2 ? null : x)); };
  I.willr = (b, n = 14) => { const o = new Array(b.length).fill(null); for (let i = n - 1; i < b.length; i++) { let hh = -Infinity, ll = Infinity; for (let j = i - n + 1; j <= i; j++) { hh = Math.max(hh, b[j].h); ll = Math.min(ll, b[j].l); } o[i] = hh === ll ? -50 : ((hh - b[i].c) / (hh - ll)) * -100; } return o; };
  I.cci = (b, n = 20) => { const tp = b.map((x) => (x.h + x.l + x.c) / 3), m = I.sma(tp, n), o = new Array(b.length).fill(null);
    for (let i = n - 1; i < b.length; i++) { let md = 0; for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= n; o[i] = md ? (tp[i] - m[i]) / (0.015 * md) : 0; } return o; };
  I.roc = (v, n = 10) => v.map((x, i) => (i >= n && v[i - n] ? ((x - v[i - n]) / v[i - n]) * 100 : null));
  I.adx = (b, n = 14) => { const L = b.length, o = new Array(L).fill(null); if (L < 2 * n + 1) return o; let tr = 0, pd = 0, md = 0, adx = null, dxs = [];
    for (let i = 1; i < L; i++) { const up = b[i].h - b[i - 1].h, dn = b[i - 1].l - b[i].l, t = Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c));
      const p = up > dn && up > 0 ? up : 0, m = dn > up && dn > 0 ? dn : 0;
      if (i <= n) { tr += t; pd += p; md += m; } else { tr = tr - tr / n + t; pd = pd - pd / n + p; md = md - md / n + m; }
      if (i >= n) { const pdi = tr ? (100 * pd) / tr : 0, mdi = tr ? (100 * md) / tr : 0, dx = pdi + mdi ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0;
        if (adx == null) { dxs.push(dx); if (dxs.length === n) adx = dxs.reduce((a, c) => a + c, 0) / n; } else adx = (adx * (n - 1) + dx) / n; o[i] = adx; } } return o; };
  // previous session's levels: high, low, classic pivot, R1, S1 (for daily candles: the previous candle)
  I.prevDay = (b) => { const L = b.length, out = { h: new Array(L).fill(null), l: new Array(L).fill(null), pp: new Array(L).fill(null), r1: new Array(L).fill(null), s1: new Array(L).fill(null) };
    const intra = L > 1 && b[1].t - b[0].t < 864e5 * 0.9; let day = -1, ch = -Infinity, cl = Infinity, cc = 0, ph = null, pl = null, pc = null;
    for (let i = 0; i < L; i++) { const d = intra ? Math.floor((b[i].t + 19800000) / 864e5) : i;
      if (d !== day) { if (day !== -1) { ph = ch; pl = cl; pc = cc; } day = d; ch = -Infinity; cl = Infinity; }
      if (ph != null) { const pp = (ph + pl + pc) / 3; out.h[i] = ph; out.l[i] = pl; out.pp[i] = pp; out.r1[i] = 2 * pp - pl; out.s1[i] = 2 * pp - ph; }
      ch = Math.max(ch, b[i].h); cl = Math.min(cl, b[i].l); cc = b[i].c; } return out; };

  if (typeof module === "object" && module.exports) module.exports = I; else root.NInd = I;
})(typeof self !== "undefined" ? self : this);

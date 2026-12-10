// Options maths: Black-Scholes prices and Greeks, NSE/BSE expiry calendar, strike steps, implied volatility estimates.
// Past option premiums are not in any free archive, so they are CALCULATED from the real underlying price,
// the real India VIX (for indices) or the stock's own recent volatility, and the time left to expiry.
// They are close to the real market but not exact (no bid/ask, no demand spikes). Works in the browser and in Node.
(function (root, f) { const m = f(); if (typeof module === "object" && module.exports) module.exports = m; else root.NOpt = m; })(this, function () {
  const R = 0.065, YEAR = 365 * 864e5, DAY = 864e5;
  const cnd = (x) => { const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    const s = x < 0 ? -1 : 1, z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + p * z), y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-z * z); return 0.5 * (1 + s * y); };
  const pdf = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);

  // price + greeks. S spot, K strike, T years, v volatility (0.15 = 15%), type "CE" | "PE"
  function bs(S, K, T, v, type) {
    if (T <= 0 || v <= 0) { const iv = type === "CE" ? Math.max(0, S - K) : Math.max(0, K - S); return { p: iv, d: type === "CE" ? (S > K ? 1 : 0) : (S < K ? -1 : 0), g: 0, th: 0, vg: 0 }; }
    const st = v * Math.sqrt(T), d1 = (Math.log(S / K) + (R + v * v / 2) * T) / st, d2 = d1 - st, df = Math.exp(-R * T);
    const p = type === "CE" ? S * cnd(d1) - K * df * cnd(d2) : K * df * cnd(-d2) - S * cnd(-d1);
    const th = (-(S * pdf(d1) * v) / (2 * Math.sqrt(T)) - (type === "CE" ? R * K * df * cnd(d2) : -R * K * df * cnd(-d2))) / 365;
    return { p: Math.max(0.05, p), d: type === "CE" ? cnd(d1) : cnd(d1) - 1, g: pdf(d1) / (S * st), th, vg: S * pdf(d1) * Math.sqrt(T) / 100 };
  }
  const tick = (p) => Math.max(0.05, Math.round(p * 20) / 20);

  // contracts: weekly or monthly, expiry weekday, strike step
  const SPEC = {
    NIFTY: { lot: 65, step: 50, wk: true, dow: 2 },        // Nifty: weekly, Tuesday (NSE moved to Tuesday from Sep 2025)
    SENSEX: { lot: 20, step: 100, wk: true, dow: 4 },      // Sensex: weekly, Thursday (BSE)
    BANKNIFTY: { lot: 30, step: 100, wk: false, dow: 2 },  // monthly only, last Tuesday
    FINNIFTY: { lot: 60, step: 50, wk: false, dow: 2 },
  };
  const stockStep = (S) => S < 100 ? 1 : S < 250 ? 2.5 : S < 500 ? 5 : S < 1000 ? 10 : S < 2500 ? 20 : S < 5000 ? 50 : S < 10000 ? 100 : 250;
  function spec(und, S, lots) {
    if (SPEC[und]) return SPEC[und];
    return { lot: (lots && lots[und]) || Math.max(1, Math.round(1500000 / Math.max(1, S) / 25) * 25), step: stockStep(S), wk: false, dow: 2, stock: true };
  }
  const ymd = (t) => new Date(t).toISOString().slice(0, 10);
  const SEP25 = Date.UTC(2025, 8, 1), JAN25 = Date.UTC(2025, 0, 1);
  const dowAt = (und, t) => und === "SENSEX" ? (t >= SEP25 ? 4 : t >= JAN25 ? 2 : 5) : t >= SEP25 ? 2 : 4;
  // expiry moments (IST wall clock as UTC ms, 15:30) on or after t; holidays move it to the previous trading day
  function expiries(und, t, n = 4, holidays = []) {
    const sp0 = SPEC[und] || { wk: false, dow: 2 }, out = [], day0 = Math.floor(t / DAY) * DAY, H = new Set(holidays);
    // expiry weekday changed over time: NSE moved from Thursday to Tuesday on 1 Sep 2025; BSE Sensex went Friday -> Tuesday (2025) -> Thursday (Sep 2025)
    const sp = { ...sp0, dow: dowAt(und, t) };
    const adj = (d) => { while (H.has(ymd(d)) || [0, 6].includes(new Date(d).getUTCDay())) d -= DAY; return d; };
    if (sp.wk) {
      for (let d = day0; out.length < n; d += DAY) if (new Date(d).getUTCDay() === sp.dow) { const e = adj(d) + 930 * 6e4; if (e >= t) out.push(e); }
    } else {
      const dt = new Date(day0);
      for (let k = 0; out.length < n && k < 24; k++) {
        const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + k, last = Date.UTC(y, m + 1, 0);
        let d = last; while (new Date(d).getUTCDay() !== sp.dow) d -= DAY;
        const e = adj(d) + 930 * 6e4; if (e >= t) out.push(e);
      }
    }
    return out;
  }
  // implied vol: indices from India VIX on that day; stocks from their own last-30-day volatility. Then a mild smile/skew.
  function atmIV(und, vix, dailyCloses) {
    if (SPEC[und]) { const base = (vix || 14) / 100; return base * (und === "BANKNIFTY" ? 1.2 : und === "FINNIFTY" ? 1.1 : und === "SENSEX" ? 1.0 : 1); }
    const c = dailyCloses || [], r = []; for (let i = Math.max(1, c.length - 30); i < c.length; i++) r.push(Math.log(c[i] / c[i - 1]));
    const m = r.reduce((a, b) => a + b, 0) / (r.length || 1), sd = Math.sqrt(r.reduce((a, b) => a + (b - m) * (b - m), 0) / Math.max(1, r.length - 1));
    return Math.min(0.9, Math.max(0.15, sd * Math.sqrt(252) * 1.15));
  }
  const smile = (atm, S, K) => { const m = Math.log(K / S); return atm * Math.min(2, Math.max(0.7, 1 - 0.9 * m + 4 * m * m)); };
  const yrs = (from, exp) => Math.max(60e3, exp - from) / YEAR;
  const price = (S, K, t, exp, atm, type) => bs(S, K, yrs(t, exp), smile(atm, S, K), type);

  // option candles from underlying candles (call highs come from the underlying high, put highs from its low)
  function optBars(ubars, K, type, exp, ivOf) {
    return ubars.map((b) => { const v = ivOf(b.t), T = yrs(b.t, exp), f = (S) => tick(bs(S, K, T, smile(v, S, K), type).p);
      const o = f(b.o), c = f(b.c), x = f(b.h), y = f(b.l); return { t: b.t, o, c, h: Math.max(o, c, x, y), l: Math.min(o, c, x, y), v: 0, u: b.c }; });
  }
  const atmStrike = (S, step) => Math.round(S / step) * step;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const expName = (e) => { const d = new Date(e); return `${String(d.getUTCDate()).padStart(2, "0")} ${MON[d.getUTCMonth()]}`; };
  const symbol = (und, K, type, exp) => `${und} ${K} ${type} ${expName(exp)}`;
  return { dowAt, bs, tick, SPEC, spec, expiries, atmIV, smile, price, optBars, atmStrike, expName, symbol, yrs, R };
});

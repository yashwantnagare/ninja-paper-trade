// Ninja Paper Trade - core helpers: time (IST), market hours, data, indicators, storage, UI bits
(function () {
  const N = (window.N = {});
  const IST = 5.5 * 3600e3;
  N.CAPITAL = 1000000;

  // ---------- time: we keep "IST wall-clock as UTC ms" so getUTC* gives IST fields ----------
  N.nowIST = () => Date.now() + IST;
  N.HOLIDAYS = ["2026-01-15", "2026-01-26", "2026-03-03", "2026-03-26", "2026-03-31", "2026-04-03", "2026-04-14", "2026-05-01",
    "2026-05-28", "2026-06-26", "2026-09-14", "2026-10-02", "2026-10-20", "2026-11-10", "2026-11-24", "2026-12-25"];
  const ymd = (t) => new Date(t).toISOString().slice(0, 10);
  N.ymd = ymd;
  N.isTradingDay = (t) => { const d = new Date(t).getUTCDay(); return d > 0 && d < 6 && !N.HOLIDAYS.includes(ymd(t)); };
  N.market = function (t = N.nowIST()) {
    const day0 = Math.floor(t / 864e5) * 864e5, mins = (t - day0) / 6e4;
    const open = N.isTradingDay(t) && mins >= 555 && mins < 930;
    let next = null;
    if (!open) {
      let d = day0 + (mins < 555 ? 0 : 864e5);
      for (let i = 0; i < 15 && !N.isTradingDay(d); i++) d += 864e5;
      next = d + 555 * 6e4;
    }
    const pre = N.isTradingDay(t) && mins >= 540 && mins < 555;
    return { open, pre, next, closeAt: day0 + 930 * 6e4 };
  };
  N.lastSession = (t = N.nowIST()) => { let d = Math.floor(t / 864e5) * 864e5; if ((t - d) / 6e4 < 930) d -= 864e5;
    for (let i = 0; i < 15 && !N.isTradingDay(d); i++) d -= 864e5; return ymd(d); };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  N.fmtDate = (t, withDay) => { const d = new Date(t); return (withDay ? DAYS[d.getUTCDay()] + " " : "") + d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear(); };
  N.fmtDay = (t) => { const d = new Date(t); return d.getUTCDate() + " " + MON[d.getUTCMonth()]; };
  N.fmtTime = (t) => { const d = new Date(t); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
  N.fmtNext = (t) => { const now = N.nowIST(), same = ymd(t) === ymd(now), tom = ymd(t) === ymd(now + 864e5);
    const h = new Date(t).getUTCHours(), m = new Date(t).getUTCMinutes(), tm = (h % 12 || 12) + ":" + String(m).padStart(2, "0") + (h < 12 ? " AM" : " PM");
    return (same ? "today" : tom ? "tomorrow" : DAYS[new Date(t).getUTCDay()] + " " + N.fmtDay(t)) + ", " + tm; };

  // ---------- number formats ----------
  const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
  const inr5 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 5, minimumFractionDigits: 2 });
  // prices under 10 (forex like 1.08345) keep up to 5 decimals; NSE prices on 0.05 ticks still show 2
  N.px = (v) => (v == null || isNaN(v) ? "-" : (Math.abs(v) < 10 ? inr5 : inr).format(Math.abs(v) < 10 ? +(+v).toFixed(5) : v));
  N.rs = (v, dec) => (v < 0 ? "-" : "") + "₹" + (dec ? inr : inr0).format(Math.abs(v));
  N.srs = (v) => (v > 0 ? "+" : v < 0 ? "-" : "") + "₹" + inr0.format(Math.abs(Math.round(v)));
  N.pct = (v) => (v > 0 ? "+" : "") + (v || 0).toFixed(2) + "%";
  N.cls = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
  N.short = (v) => { const a = Math.abs(v); return a >= 1e7 ? (v / 1e7).toFixed(2) + " Cr" : a >= 1e5 ? (v / 1e5).toFixed(2) + " L" : a >= 1e3 ? (v / 1e3).toFixed(1) + "K" : String(Math.round(v)); };
  N.tick = (p) => Math.max(0.05, +(Math.round(p / 0.05) * 0.05).toFixed(2));

  // ---------- data ----------
  const ND = window.ND, NI = window.NI || (window.NI = {}), NL = window.NL || { d: {} }, NM2 = window.NM2 || {};
  // SEBI (circular of 8 May 2026, in force from 1 Jul 2026): market price data used for education must be at least
  // 30 days old. So every NSE/BSE price bundled with this app stops at N.CUTOFF. Live prices only come from the
  // user's OWN broker account (Live tab), straight to their own device. Crypto is not NSE data and stays live.
  N.LAG_DAYS = 30;
  N.CUTOFF = ymd(N.nowIST() - N.LAG_DAYS * 864e5);
  N.LAST_DATE = [ND.dates[ND.dates.length - 1], NL.asOf || ""].sort().pop();
  if (N.LAST_DATE > N.CUTOFF) N.LAST_DATE = N.CUTOFF;
  N.cut = (bars) => { const lim = N.dayMs(N.CUTOFF) + 864e5; let k = bars.length; while (k && bars[k - 1].t >= lim) k--; return k === bars.length ? bars : bars.slice(0, k); };
  N.dayMs = (s) => Date.parse(s + "T00:00:00Z");
  const decodeDaily = (pack) => {
    const [start, a] = pack, out = [];
    for (let i = 0, k = start; i < a.length; i += 5, k++) {
      const c = a[i] / 100;
      out.push({ t: N.dayMs(ND.dates[k]), o: c + a[i + 1] / 100, h: c + a[i + 2] / 100, l: c + a[i + 3] / 100, c, v: a[i + 4] * 100 });
    }
    return out;
  };
  // newer days downloaded by "Update prices.bat" (data/latest.js)
  const withLatest = (sym, out) => { const add = NL.d[sym] || [], last = out.length ? out[out.length - 1].t : 0;
    for (const [d, o, h, l, c, v] of add) { const t = N.dayMs(d); if (t > last) out.push({ t, o, h, l, c, v: v || 0 }); } return out; };
  const cache = {};
  N.INDICES = {
    NIFTY: { name: "Nifty 50", lot: 65, trade: true }, BANKNIFTY: { name: "Nifty Bank", lot: 30, trade: true }, SENSEX: { name: "BSE Sensex", lot: 20, trade: true }, FINNIFTY: { name: "Nifty Fin Service", lot: 60, trade: true },
    MIDCAP100: { name: "Nifty Midcap 100", lot: 0 }, NIFTYIT: { name: "Nifty IT", lot: 0 }, NIFTYAUTO: { name: "Nifty Auto", lot: 0 }, NIFTYPHARMA: { name: "Nifty Pharma", lot: 0 },
    NIFTYFMCG: { name: "Nifty FMCG", lot: 0 }, NIFTYMETAL: { name: "Nifty Metal", lot: 0 }, NIFTYENERGY: { name: "Nifty Energy", lot: 0 }, NIFTYREALTY: { name: "Nifty Realty", lot: 0 }, INDIAVIX: { name: "India VIX", lot: 0 },
  };
  N.STOCKS = Object.keys(ND.stk);
  N.isIndex = (s) => !!N.INDICES[s];
  N.name = (s) => (N.INDICES[s] ? N.INDICES[s].name : N.NAMES[s] || (window.NFON || {})[s] || s);
  N.lot = (s) => (N.INDICES[s] ? N.INDICES[s].lot : 1);
  N.tradable = (s) => !N.INDICES[s] || N.INDICES[s].trade;
  // indices that only exist as 1-minute data (Sensex) get daily candles built from their minutes
  const dailyFromIntra = (s) => { if (window.NI1MD && NI1MD[s]) return NI1MD[s].map(([d, o, h, l, c]) => ({ t: N.dayMs(d), o, h, l, c, v: 0 }));
    const out = []; for (const [day, , a] of NI[s] ? NI[s].days : []) { let o = (a[0] + a[1]) / 100, h = -Infinity, l = Infinity, c = 0;
      for (let i = 0; i < a.length; i += 4) { const cc = a[i] / 100; h = Math.max(h, cc + a[i + 2] / 100); l = Math.min(l, cc + a[i + 3] / 100); c = cc; } out.push({ t: N.dayMs(day), o, h, l, c, v: 0 }); } return out; };
  N.daily = (s) => cache[s] || (cache[s] = N.cut(withLatest(s, ND.idx[s] || ND.stk[s] ? decodeDaily(N.INDICES[s] ? ND.idx[s] : ND.stk[s]) : dailyFromIntra(s))));
  // long daily history (from 2016) for the Backtest Lab: one small file per symbol in data/hist, loaded only when needed
  const histCache = {}, HI = () => window.NH_INDEX || {};
  N.hasHist = (s) => !!HI()[s];
  N.loadScript = (src) => new Promise((ok, no) => { const el = document.createElement("script"); el.src = src; el.onload = ok; el.onerror = () => no(new Error("Could not load " + src)); document.head.appendChild(el); });
  // last close before a day: from the day candles built from the 1-minute files (indices), else the daily files
  N.prevClose = (s, day) => { const L = (window.NI1MD && NI1MD[s]) || null; if (L) { let lo = 0, hi = L.length - 1, ans = null; while (lo <= hi) { const m = (lo + hi) >> 1; if (L[m][0] < day) { ans = L[m][4]; lo = m + 1; } else hi = m - 1; } if (ans != null) return ans; }
    const p = N.dailyLong(s).filter((b) => N.ymd(b.t) < day).pop(); return p ? p.c : null; };
  N.dailyLong = (s) => histCache[s] || N.daily(s); // the 10-year daily file once it's loaded, else the recent daily
  N.hist = async (s) => {
    if (histCache[s]) return histCache[s];
    const meta = HI()[s]; if (!meta) return N.daily(s);
    if (!(window.NH && window.NH[s])) await N.loadScript("data/hist/" + meta[0] + ".js");
    const [d0, a] = window.NH[s], out = []; let d = d0;
    for (let i = 0; i < a.length; i += 6) { d += a[i]; const c = a[i + 1] / 100; out.push({ t: d * 864e5, o: c + a[i + 2] / 100, h: c + a[i + 3] / 100, l: c + a[i + 4] / 100, c, v: a[i + 5] * 100 }); }
    // newer saved days (data/daily.js, latest.js) are added after the long file ends
    const last = out.length ? out[out.length - 1].t : 0; for (const b of N.daily(s)) if (b.t > last) out.push(b);
    delete window.NH[s]; return (histCache[s] = N.cut(out));
  };
  // real 1-minute candles for Nifty and Bank Nifty: one year in data/intraday.js,
  // plus newer days from "Update prices.bat" (data/live1m.js, raw rows ["YYYY-MM-DDTHH:MM", o, h, l, c])
  N.INTRA = Object.keys(NI);
  const extra = {};
  for (const s in NM2) { if (!Array.isArray(NM2[s])) continue; const have = new Set((NI[s] ? NI[s].days : []).map((d) => d[0]));
    for (const [ts, o, h, l, c] of NM2[s]) { const day = ts.slice(0, 10); if (have.has(day)) continue; (extra[s] = extra[s] || {}); (extra[s][day] = extra[s][day] || []).push({ t: Date.parse(ts.slice(0, 16) + ":00Z"), o, h, l, c, v: 0 }); } }
  // 5 years of 1-minute candles live in data/i1m/<SYM>_<YYYY-MM>.js (about 170 KB a month). data/i1m/index.js lists every day,
  // and a month is loaded only when a screen needs it (N.loadIntra). Works from a website and from a file on the Desktop.
  const IX = window.NI1M || {}, dayCache = {}, monthLoad = {};
  for (const s in IX) NI[s] = NI[s] || { days: [] };
  window.NIP = (s, mo, L) => { const D = (NI[s] = NI[s] || { days: [] }), have = new Set(D.days.map((d) => d[0])); for (const d of L) if (!have.has(d[0])) D.days.push(d);
    D.days.sort((a, b) => (a[0] < b[0] ? -1 : 1)); };
  N.loadIntra = (s, fromDay, toDay) => {
    const ms = Object.keys(IX[s] || {}).filter((m) => (!fromDay || m >= fromDay.slice(0, 7)) && (!toDay || m <= toDay.slice(0, 7)));
    return Promise.all(ms.map((m) => monthLoad[s + m] || (monthLoad[s + m] = new Promise((res, rej) => {
      const sc = document.createElement("script"); sc.src = `data/i1m/${s}_${m}.js`; sc.async = true;
      sc.onload = () => res(); sc.onerror = () => { delete monthLoad[s + m]; rej(new Error("Couldn't load " + s + " " + m + ". Check your connection.")); }; document.head.appendChild(sc); })))).then(() => true);
  };
  N.intraLoaded = (s, day) => !!(NI[s] && NI[s].days.some((d) => d[0] === day));
  N.intraDays = (s) => dayCache[s] || (dayCache[s] = [...new Set([...Object.values(IX[s] || {}).flat(), ...(NI[s] ? NI[s].days.map((d) => d[0]) : []), ...Object.keys(extra[s] || {})])].sort().filter((d) => d <= N.CUTOFF));
  N.intra = (s, fromDay, toDay) => {
    const out = [], ok = (day) => day <= N.CUTOFF && !((fromDay && day < fromDay) || (toDay && day > toDay));
    for (const [day, st, a] of NI[s] ? NI[s].days : []) {
      if (!ok(day)) continue;
      const [hh, mm] = st.split(":").map(Number), t0 = N.dayMs(day) + (hh * 60 + mm) * 6e4;
      for (let i = 0, j = 0; i < a.length; i += 4, j++) { const c = a[i] / 100; out.push({ t: t0 + j * 6e4, o: c + a[i + 1] / 100, h: c + a[i + 2] / 100, l: c + a[i + 3] / 100, c, v: 0 }); }
    }
    for (const day of Object.keys(extra[s] || {}).sort()) if (ok(day)) out.push(...extra[s][day].sort((a, b) => a.t - b.t));
    return out;
  };
  N.niftyDays = N.intraDays("NIFTY");
  N.nifty1m = (a, b) => N.intra("NIFTY", a, b);
  // aggregate bars to timeframe (minutes for intraday; "D","W" for daily)
  N.aggregate = function (bars, tf) {
    if (tf === 1 || tf === "D" || !bars.length) return bars.slice();
    const key = tf === "W" ? (t) => { const d = new Date(t), wd = (d.getUTCDay() + 6) % 7; return t - wd * 864e5; }
      : (t) => { const day = Math.floor(t / 864e5) * 864e5, m = (t - day) / 6e4 - 555; return day + (555 + Math.floor(m / tf) * tf) * 6e4; };
    const out = []; let cur = null;
    for (const b of bars) {
      const k = key(b.t);
      if (!cur || cur.t !== k) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; out.push(cur); }
      else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; }
    }
    return out;
  };

  // ---------- indicators ----------
  // indicators live in js/ind.js (shared with the server)
  const I = (N.ind = window.NInd);

  // ---------- storage ----------
  N.load = (k, d) => { try { const v = JSON.parse(localStorage.getItem("ninja4_" + k)); return v == null ? d : v; } catch (e) { return d; } };
  N.save = (k, v) => { try { localStorage.setItem("ninja4_" + k, JSON.stringify(v)); } catch (e) {} };

  // ---------- small UI helpers ----------
  N.$ = (s, r = document) => r.querySelector(s);
  N.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  N.h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  N.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let toastBox;
  N.toast = (msg, kind = "") => {
    toastBox = toastBox || document.body.appendChild(N.h('<div class="toasts"></div>'));
    if ([...toastBox.children].some((c) => c.dataset.m === msg)) return;
    while (toastBox.children.length >= 3) toastBox.firstChild.remove();
    const el = N.h(`<div class="toast ${kind}"></div>`); el.textContent = msg; el.dataset.m = msg; toastBox.appendChild(el);
    setTimeout(() => el.classList.add("out"), 2600); setTimeout(() => el.remove(), 3000);
  };
  N.modal = (html, opts = {}) => {
    const wrap = N.h(`<div class="modal-wrap"><div class="modal ${opts.cls || ""}">${opts.noClose ? "" : '<button class="x" aria-label="Close">✕</button>'}${html}</div></div>`);
    const close = () => { wrap.classList.add("out"); setTimeout(() => wrap.remove(), 200); opts.onClose && opts.onClose(); };
    wrap.addEventListener("pointerdown", (e) => { if (e.target === wrap && !opts.noClose) close(); });
    const x = wrap.querySelector(".x"); x && (x.onclick = close);
    // every new box sits above the ones already open, so the newest one can always be clicked and typed in
    wrap.style.zIndex = 60 + Math.min(15, document.querySelectorAll(".modal-wrap").length);
    document.body.appendChild(wrap); requestAnimationFrame(() => wrap.classList.add("in"));
    return { el: wrap.querySelector(".modal"), close };
  };
  // count-up animation on a number element
  N.countTo = (el, to, fmt = N.rs, ms = 900) => {
    const from = +el.dataset.v || 0; el.dataset.v = to; const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  // floating "+₹" number that rises and fades
  N.floatNum = (anchor, text, cls) => {
    if (!anchor) return; const r = anchor.getBoundingClientRect(); if (!r.width) return;
    const f = N.h(`<div class="floater ${cls}">${text}</div>`); f.style.left = r.left + r.width / 2 + "px"; f.style.top = r.top + "px";
    document.body.appendChild(f); setTimeout(() => f.remove(), 1300);
  };
  N.spark = (vals, w = 90, h = 26, color) => {
    const v = vals.filter((x) => x != null); if (v.length < 2) return "";
    const mn = Math.min(...v), mx = Math.max(...v), r = mx - mn || 1;
    const pts = v.map((x, i) => `${((i / (v.length - 1)) * w).toFixed(1)},${(h - 2 - ((x - mn) / r) * (h - 4)).toFixed(1)}`).join(" ");
    const c = color || (v[v.length - 1] >= v[0] ? "var(--green)" : "var(--red)");
    return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="${c}" stroke-width="1.5" points="${pts}"/></svg>`;
  };

  // nicer names for well-known symbols (others show the NSE symbol)
  N.NAMES = { HDFCBANK: "HDFC Bank", RELIANCE: "Reliance Industries", ICICIBANK: "ICICI Bank", BHARTIARTL: "Bharti Airtel", INFY: "Infosys", SBIN: "State Bank of India",
    ETERNAL: "Eternal (Zomato)", TCS: "Tata Consultancy", PAYTM: "Paytm", AXISBANK: "Axis Bank", BAJFINANCE: "Bajaj Finance", MCX: "MCX India", KOTAKBANK: "Kotak Mahindra Bank",
    "M&M": "Mahindra & Mahindra", LT: "Larsen & Toubro", IDEA: "Vodafone Idea", MARUTI: "Maruti Suzuki", SWIGGY: "Swiggy", DIVISLAB: "Divi's Labs", LICI: "LIC", TECHM: "Tech Mahindra",
    TATASTEEL: "Tata Steel", ADANIENT: "Adani Enterprises", SHRIRAMFIN: "Shriram Finance", DIXON: "Dixon Tech", HAL: "Hindustan Aeronautics", ITC: "ITC", COFORGE: "Coforge",
    ADANIPORTS: "Adani Ports", HCLTECH: "HCL Tech", APOLLOHOSP: "Apollo Hospitals", HINDALCO: "Hindalco", BEL: "Bharat Electronics", BHEL: "BHEL", TITAN: "Titan", SAIL: "SAIL",
    TVSMOTOR: "TVS Motor", POLYCAB: "Polycab", PFC: "Power Finance Corp", COALINDIA: "Coal India", JIOFIN: "Jio Financial", HEROMOTOCO: "Hero MotoCorp", PERSISTENT: "Persistent",
    EICHERMOT: "Eicher Motors", INDIGO: "IndiGo", HINDZINC: "Hindustan Zinc", SUNPHARMA: "Sun Pharma", ULTRACEMCO: "UltraTech Cement", VEDL: "Vedanta", "BAJAJ-AUTO": "Bajaj Auto",
    TRENT: "Trent", WIPRO: "Wipro", NTPC: "NTPC", GRASIM: "Grasim", ONGC: "ONGC", HINDUNILVR: "Hindustan Unilever", POWERGRID: "Power Grid", NESTLEIND: "Nestle India",
    DLF: "DLF", DRREDDY: "Dr Reddy's", JSWSTEEL: "JSW Steel", DMART: "DMart", CANBK: "Canara Bank", HDFCLIFE: "HDFC Life", SBILIFE: "SBI Life", BAJAJFINSV: "Bajaj Finserv",
    INDUSINDBK: "IndusInd Bank", ASIANPAINT: "Asian Paints", TATAPOWER: "Tata Power", BPCL: "BPCL", BRITANNIA: "Britannia", CIPLA: "Cipla", IOC: "Indian Oil", TATACONSUM: "Tata Consumer",
    BSE: "BSE Ltd", PNB: "Punjab National Bank", YESBANK: "Yes Bank", SUZLON: "Suzlon", GAIL: "GAIL", HAVELLS: "Havells", TMPV: "Tata Motors PV" };
})();

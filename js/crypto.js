// Crypto & gold: BTCUSD, ETHUSD, XAUUSD. Paper trading on live prices, plus 1-minute candles for replays and backtests.
// Prices come straight from Binance's free public market-data API (no account, no key, no fees): spot BTCUSDT / ETHUSDT,
// and the XAUUSDT gold perpetual (PAXGUSDT, a token backed by 1 oz of gold, for days before XAUUSDT existed).
// Nothing is ever sent to Binance except public price requests: no orders, no keys, no user data.
// P&L is in rupees: price move × contract size × a fixed ₹ per $ rate, so it lands in the same paper money as everything else.
(function () {
  const { $, $$ } = N, IST = 5.5 * 36e5, DAY = 864e5;
  const FX = 88; // ₹ per US$, fixed, only used to turn dollar P&L into paper rupees
  const LIST = {
    BTCUSD: { name: "Bitcoin", unit: "BTC", pair: "BTCUSDT", cs: 0.001, hue: "#f7931a" },
    ETHUSD: { name: "Ethereum", unit: "ETH", pair: "ETHUSDT", cs: 0.01, hue: "#8b9cff" },
    XAUUSD: { name: "Gold", unit: "oz", pair: "XAUUSDT", fut: true, alt: "PAXGUSDT", cs: 0.1, hue: "#fbbf24" },
  };
  const SYMS = Object.keys(LIST);
  const SPOT = ["https://data-api.binance.vision", "https://api.binance.com", "https://api1.binance.com"], FUT = ["https://fapi.binance.com"];
  const WS_SPOT = ["wss://data-stream.binance.vision", "wss://stream.binance.com:9443"], WS_FUT = ["wss://fstream.binance.com"];
  const IV = { 1: "1m", 3: "3m", 5: "5m", 15: "15m", 30: "30m", 60: "1h", D: "1d" };
  const C = (window.Crypto = { LIST, SYMS, FX, is: (s) => !!LIST[s], mult: (s) => LIST[s].cs * FX, px: {}, chg: {} });

  // ---------- public price data ----------
  const dead = new Set(); // hosts that failed with a network error this session
  async function getJSON(url) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 9000);
    try { const r = await fetch(url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: ctl.signal }); if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { http: r.status }); return await r.json(); }
    finally { clearTimeout(tm); }
  }
  const pos = (x) => { const v = +x; return Number.isFinite(v) && v > 0 && v < 1e9 ? v : null; };
  // Binance kline rows -> our candles (time = IST wall clock, like the rest of the app). Bad rows are dropped.
  function parse(rows) { const out = []; if (!Array.isArray(rows)) return out;
    for (const k of rows) { if (!Array.isArray(k)) continue; const t = +k[0], o = pos(k[1]), h = pos(k[2]), l = pos(k[3]), c = pos(k[4]), v = Math.max(0, +k[5] || 0);
      if (!Number.isFinite(t) || !o || !h || !l || !c || h < l) continue; out.push({ t: t + IST, o, h, l, c, v }); } return out; }
  // candles from the first source that has them. start / end are real UTC ms.
  async function klines(sym, iv, start, end, limit = 1000) {
    const m = LIST[sym], tries = [];
    if (m.fut) FUT.forEach((b) => tries.push([b, `${b}/fapi/v1/klines`, m.pair]));
    SPOT.forEach((b) => tries.push([b, `${b}/api/v3/klines`, m.fut ? m.alt : m.pair]));
    let netErr = 0;
    for (const [host, url, pair] of tries) { if (dead.has(host)) continue;
      const q = `${url}?symbol=${pair}&interval=${IV[iv] || "1m"}&limit=${Math.min(1000, limit)}${start ? "&startTime=" + Math.floor(start) : ""}${end ? "&endTime=" + Math.floor(end) : ""}`;
      try { const rows = parse(await getJSON(q)); if (rows.length) { C.src = C.src || {}; C.src[sym] = pair; return rows; } }
      catch (e) { if (!e.http) { netErr++; dead.add(host); setTimeout(() => dead.delete(host), 60000); } } }
    if (netErr) throw new Error("Couldn't reach the crypto price feed. Check your internet and try again.");
    return [];
  }
  // every candle between two UTC times, page by page (max 120 pages)
  async function range(sym, iv, from, to) {
    const out = []; let s = from, g = 0; const step = (iv === "D" ? 1440 : iv * 1) * 6e4 || 6e4;
    while (s < to && g++ < 120) { const r = await klines(sym, iv, s, to, 1000); if (!r.length) break; for (const b of r) if (b.t - IST <= to && (!out.length || b.t > out[out.length - 1].t)) out.push(b);
      const last = r[r.length - 1].t - IST; if (last + step > to || r.length < 1000) break; s = last + step; }
    return out;
  }
  // ---------- saved candles (data/crypto, packed from your own Binance files; tools/crypto-update.js adds new days) ----------
  const NCR = (window.NCR = window.NCR || {}), packs = {}, loading = {};
  const INDEX = () => window.NCR_INDEX || {};
  function decodePack(p) { const [t0, a] = p, out = []; let t = t0, c = 0;
    for (let i = 0; i + 4 < a.length; i += 5) { t += a[i] * 6e4; c += a[i + 1]; out.push({ t: t + IST, o: (c + a[i + 2]) / 100, h: (c + a[i + 3]) / 100, l: (c + a[i + 4]) / 100, c: c / 100, v: 0 }); } return out; }
  function loadPack(key) {
    if (packs[key]) return Promise.resolve(packs[key]);
    if (NCR[key]) return Promise.resolve((packs[key] = decodePack(NCR[key])));
    return (loading[key] = loading[key] || new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = `data/crypto/${key}.js`;
      sc.onload = () => { delete loading[key]; NCR[key] ? ok((packs[key] = decodePack(NCR[key]))) : no(new Error("empty")); }; sc.onerror = () => { delete loading[key]; no(new Error("missing " + key)); }; document.head.appendChild(sc); }));
  }
  const ymOf = (utc) => new Date(utc).toISOString().slice(0, 7);
  // saved 1-minute candles between two UTC times (whole months are loaded as needed)
  C.saved = async (sym, from, to) => { const months = (INDEX()[sym] || {}).m || [], want = new Set(); for (let t = from; t <= to + 31 * DAY; t += 20 * DAY) { const k = ymOf(Math.min(t, to)); want.add(k); }
    let out = []; for (const k of [...want].sort()) if (months.includes(k)) { const b = await loadPack(`${sym}_1m_${k}`).catch(() => []); out = out.concat(b.filter((x) => x.t - IST >= from && x.t - IST <= to)); }
    return out; };
  C.savedHourly = async (sym) => (INDEX()[sym] && INDEX()[sym].h ? loadPack(`${sym}_1h`).catch(() => []) : []);
  C.savedLast = (sym) => (INDEX()[sym] || {}).last || 0;
  C.lastFullDay = (sym) => { const l = C.savedLast(sym); return l ? N.ymd(Math.floor((l + IST) / DAY) * DAY - DAY) : null; };
  C.lastSaved = {};
  // last saved close for the tiles when there is no live price
  C.loadLastSaved = async () => { for (const s of SYMS) { if (C.lastSaved[s]) continue; const m = (INDEX()[s] || {}).m || []; if (!m.length) continue;
    const b = await loadPack(`${s}_1m_${m[m.length - 1]}`).catch(() => []); if (b.length) C.lastSaved[s] = b[b.length - 1].c; } };
  // candles -> bigger candles (minutes, or "D" = India-time days)
  C.agg = (bars, tf) => { if (tf === 1) return bars; const out = []; let cur = null, size = tf === "D" ? DAY : tf * 6e4;
    for (const b of bars) { const k = Math.floor(b.t / size) * size; if (!cur || cur.t !== k) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }; out.push(cur); } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; } } return out; };
  C.inPreview = /claudeusercontent\.com$|claude\.ai$/.test(location.hostname);
  const dayCache = new Map();
  // one IST calendar day of 1-minute candles (00:00 to 23:59 IST)
  C.day = async (sym, ymd) => { const k = sym + ymd; if (dayCache.has(k)) return dayCache.get(k);
    const s = Date.parse(ymd + "T00:00:00Z") - IST, e = s + DAY - 1, saved = await C.saved(sym, s, e);
    let bars = saved;
    if (C.savedLast(sym) < e) { try { const live = await range(sym, 1, s, e); if (live.length > saved.length) bars = live; } catch (err) { if (saved.length < 60) throw new Error(C.inPreview ? "That day isn't saved in the app yet, and this online preview can't reach the live market. Open the app from your Desktop folder, or pick a day up to " + N.fmtDate(C.savedLast(sym) + IST) + "." : err.message); } }
    if (bars.length > 60) dayCache.set(k, bars); return bars; };
  C.days = async (sym, list) => { let all = []; for (const d of list) all = all.concat(await C.day(sym, d)); return all; };
  // the days a plan can replay: Free the last 2, Plus 15, Pro 5 years (yesterday and before; today is still running)
  C.maxDays = () => 1826; // everything is free: 5 years for everyone
  C.dayList = () => { const out = [], today = Math.floor(N.nowIST() / DAY) * DAY; for (let i = C.maxDays(); i >= 1; i--) out.push(N.ymd(today - i * DAY)); return out; };
  C.backtestBars = async (sym, tf, days) => { const today = Math.floor(N.nowIST() / DAY) * DAY, from = today - days * DAY - IST, to = today - IST - 1;
    try { const r = await range(sym, tf, from, to); if (r.length > 50) return r; } catch (e) {}
    const last = C.savedLast(sym); if (!last) throw new Error("Couldn't reach the crypto price feed. Check your internet and try again.");
    const end = Math.min(to, last), sv = await C.saved(sym, end - days * DAY, end); C.lastBacktestSaved = true; return C.agg(sv, tf); };

  // ---------- live prices ----------
  // tiles: 24-hour ticker every 5 s while the Crypto screen or a crypto position is open
  async function tick24() {
    await Promise.all(SYMS.map(async (s) => { const m = LIST[s];
      const urls = (m.fut ? FUT.map((b) => `${b}/fapi/v1/ticker/24hr?symbol=${m.pair}`) : []).concat(SPOT.map((b) => `${b}/api/v3/ticker/24hr?symbol=${m.fut ? m.alt : m.pair}`));
      for (const u of urls) { const host = u.split("/").slice(0, 3).join("/"); if (dead.has(host)) continue;
        try { const j = await getJSON(u), last = pos(j && j.lastPrice), open = pos(j && j.openPrice); if (last) { setPx(s, last); if (open) C.chg[s] = ((last - open) / open) * 100; break; } }
        catch (e) { if (!e.http) { dead.add(host); setTimeout(() => dead.delete(host), 60000); } } } }));
    C.emit();
  }
  const subs = new Set(); C.on = (fn) => (subs.add(fn), () => subs.delete(fn)); C.emit = () => subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  function setPx(s, p) { C.px[s] = p; check(s, p); }
  let poll = null; const needPoll = () => App.cur === "crypto" || Object.keys(CA.pos).length || CA.orders.length;
  C.startPoll = () => { if (poll) return; tick24(); poll = setInterval(() => { if (needPoll() && !document.hidden) tick24(); }, 5000); };

  // chart stream: WebSocket kline for the open chart; falls back to polling if sockets are blocked
  let ws = null, wsKey = "", wsTry = 0, wsPoll = null;
  C.stream = (sym, tf, onBar) => {
    C.unstream(); const m = LIST[sym], iv = IV[tf] || "1m", key = sym + iv; wsKey = key;
    const bases = m.fut ? WS_FUT : WS_SPOT, pair = (m.fut ? m.pair : m.pair).toLowerCase();
    const open = () => { if (wsKey !== key) return; const base = bases[wsTry % bases.length];
      try { ws = new WebSocket(`${base}/ws/${pair}@kline_${iv}`); } catch (e) { return fallback(); }
      let ok = false;
      ws.onmessage = (ev) => { ok = true; let j; try { j = JSON.parse(ev.data); } catch (e) { return; } const k = j && j.k; if (!k) return;
        const b = parse([[k.t, k.o, k.h, k.l, k.c, k.v]])[0]; if (b) { setPx(sym, b.c); onBar(b); C.emit(); } };
      ws.onclose = () => { if (wsKey !== key) return; wsTry++; if (!ok && wsTry >= bases.length * 2) return fallback(); setTimeout(open, Math.min(15000, 1000 * wsTry)); };
      ws.onerror = () => { try { ws.close(); } catch (e) {} }; };
    const fallback = () => { if (wsPoll || wsKey !== key) return; wsPoll = setInterval(async () => { if (document.hidden) return; try { const r = await klines(sym, tf, null, null, 2); const b = r[r.length - 1]; if (b) { setPx(sym, b.c); onBar(b); C.emit(); } } catch (e) {} }, 3000); };
    if (m.fut && !(C.src && C.src[sym] === m.pair)) { fallback(); return; } // gold came from PAXG spot: poll instead of the futures socket
    open();
  };
  C.unstream = () => { wsKey = ""; wsTry = 0; if (ws) { ws.onclose = null; try { ws.close(); } catch (e) {} ws = null; } if (wsPoll) { clearInterval(wsPoll); wsPoll = null; } };

  // ---------- crypto paper account (positions here, money in the main paper balance) ----------
  const CA = (C.acct = N.load("cacct", null) || { pos: {}, orders: [], seq: 1 });
  // never trust what is stored: keep only well-formed positions / orders for known symbols
  const okN = (v) => Number.isFinite(+v) && +v > 0;
  CA.pos = Object.fromEntries(Object.entries(CA.pos || {}).filter(([k, p]) => LIST[k] && p && p.sym === k && ["B", "S"].includes(p.side) && okN(p.qty) && okN(p.avg)));
  CA.orders = (Array.isArray(CA.orders) ? CA.orders : []).filter((o) => o && LIST[o.sym] && ["B", "S"].includes(o.side) && ["LMT", "SLM"].includes(o.type) && okN(o.qty) && okN(o.price) && Number.isInteger(o.id));
  CA.seq = Number.isInteger(CA.seq) ? CA.seq : 1;
  const saveCA = () => N.save("cacct", CA);
  const FEE = 0.0005; // 0.05% of the trade value, like a crypto exchange's taker fee
  C.margin = (p) => (p.avg * p.qty * C.mult(p.sym)) / (p.lev || 1);
  C.used = () => Object.values(CA.pos).reduce((m, p) => m + C.margin(p), 0);
  C.unreal = () => Object.values(CA.pos).reduce((m, p) => m + ((C.px[p.sym] || p.avg) - p.avg) * p.qty * (p.side === "B" ? 1 : -1) * C.mult(p.sym), 0);
  C.free = () => Acct.free() - C.used();
  const fee = (sym, px, qty) => px * qty * C.mult(sym) * FEE;
  function fill(sym, side, qty, px, sl, tp, lev, why) {
    let p = CA.pos[sym];
    if (p && p.side !== side) { const c = Math.min(qty, p.qty); close(sym, c, px, why || "Opposite order"); qty -= c; p = CA.pos[sym]; if (qty <= 0) return true; }
    const need = (px * qty * C.mult(sym)) / lev; if (need > C.free()) { N.toast(`Not enough paper money: this needs ${N.rs(need)} of margin, you have ${N.rs(C.free())} free.`, "err"); return false; }
    const f = fee(sym, px, qty); Acct.cash -= f; Acct.charges = (Acct.charges || 0) + f;
    if (p) { p.avg = (p.avg * p.qty + px * qty) / (p.qty + qty); p.qty += qty; if (sl != null) p.sl = sl; if (tp != null) p.tp = tp; p.fees += f; }
    else CA.pos[sym] = { sym, side, qty, avg: px, sl: sl ?? null, tp: tp ?? null, sl0: sl ?? null, lev, t: N.nowIST(), fees: f, mult: C.mult(sym) };
    saveCA(); Acct.changed(); C.emit(); return true;
  }
  function close(sym, qty, px, reason) {
    const p = CA.pos[sym]; if (!p) return; qty = Math.min(qty, p.qty);
    const pnl = (px - p.avg) * qty * (p.side === "B" ? 1 : -1) * C.mult(sym), f = fee(sym, px, qty);
    Acct.cash += pnl - f; Acct.charges = (Acct.charges || 0) + f;
    window.Journal && Journal.add({ src: "Crypto", sym, side: p.side, qty, entry: p.avg, exit: px, pnl, fees: f + (p.fees * qty) / p.qty, sl: p.sl0 ?? p.sl, tp: p.tp, tIn: p.t, tOut: N.nowIST(), reason, hadSL: p.sl0 != null || p.sl != null });
    p.fees -= (p.fees * qty) / p.qty; p.qty -= qty; if (p.qty <= 0) delete CA.pos[sym];
    saveCA(); Acct.changed(); N.toast(`${reason}: ${sym} ${N.srs(pnl)}`, pnl >= 0 ? "ok" : "err"); C.emit();
  }
  // every new price: pending orders, stop loss / target, and liquidation (loss eats 90% of the margin)
  function check(sym, px) {
    for (const o of CA.orders.slice()) { if (o.sym !== sym) continue;
      const hit = o.type === "LMT" ? (o.side === "B" ? px <= o.price : px >= o.price) : (o.side === "B" ? px >= o.price : px <= o.price);
      if (hit) { CA.orders = CA.orders.filter((x) => x !== o); saveCA(); fill(sym, o.side, o.qty, o.type === "LMT" ? o.price : px, o.sl, o.tp, o.lev, null); } }
    const p = CA.pos[sym]; if (!p) return; const L = p.side === "B";
    if (p.sl != null && (L ? px <= p.sl : px >= p.sl)) return close(sym, p.qty, px, "Stop loss");
    if (p.tp != null && (L ? px >= p.tp : px <= p.tp)) return close(sym, p.qty, px, "Target");
    const loss = -(px - p.avg) * p.qty * (L ? 1 : -1) * C.mult(sym); if (p.lev > 1 && loss >= C.margin(p) * 0.9) close(sym, p.qty, px, "Liquidated");
  }
  C.place = ({ sym, side, qty, type, price, sl, tp, lev }) => {
    if (!LIST[sym] || !["B", "S"].includes(side)) return false;
    qty = Math.floor(+qty); lev = [1, 2, 5, 10].includes(+lev) ? +lev : 1; if (!(qty >= 1 && qty <= 100000)) return N.toast("Quantity must be 1 to 1,00,000 contracts", "err"), false;
    const px = C.px[sym]; if (!px) return N.toast("Waiting for the live price…", "err"), false;
    sl = pos(sl); tp = pos(tp);
    if (sl && (side === "B" ? sl >= px : sl <= px)) return N.toast(`Stop loss must be ${side === "B" ? "below" : "above"} the price`, "err"), false;
    if (tp && (side === "B" ? tp <= px : tp >= px)) return N.toast(`Target must be ${side === "B" ? "above" : "below"} the price`, "err"), false;
    if (type === "MKT") return fill(sym, side, qty, px, sl, tp, lev, null);
    price = pos(price); if (!price) return N.toast("Enter a price", "err"), false;
    if (type === "LMT" && (side === "B" ? price >= px : price <= px)) return N.toast(`A ${side === "B" ? "buy" : "sell"} limit must be ${side === "B" ? "below" : "above"} the price`, "err"), false;
    if (type === "SLM" && (side === "B" ? price <= px : price >= px)) return N.toast(`A ${side === "B" ? "buy" : "sell"} stop must be ${side === "B" ? "above" : "below"} the price`, "err"), false;
    CA.orders.push({ id: CA.seq++, sym, side, qty, type, price, sl, tp, lev, at: N.nowIST() }); saveCA(); C.emit(); return true;
  };
  C.exit = (sym, reason) => { const p = CA.pos[sym], px = C.px[sym]; if (p && px) close(sym, p.qty, px, reason || "Manual exit"); };
  C.cancel = (id) => { CA.orders = CA.orders.filter((o) => o.id !== id); saveCA(); C.emit(); };
  C.setLevel = (sym, kind, price) => { const p = CA.pos[sym]; if (!p) return; const e = Bracket.check(p, kind, price, C.px[sym]); if (e) return N.toast(e, "err"); p[kind] = +price; if (kind === "sl" && p.sl0 == null) p.sl0 = +price; saveCA(); C.emit(); };
  C.fmt = (s, v) => (v == null ? "-" : "$" + (+v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  // ---------- screen ----------
  let el, chart, S = { sym: N.load("cSym", "BTCUSD"), tf: N.load("cTf", 5), side: "B", qty: 1, type: "MKT", lev: 1, price: null, plan: { sl: null, tp: null } };
  if (!LIST[S.sym]) S.sym = "BTCUSD";
  App.register("crypto", {
    mount(root) { el = root; C.on(() => { if (App.cur === "crypto") live(); }); },
    // keep the chart and its live stream between visits: coming back is instant, no reload
    show() { C.startPoll(); if (chart && drawn === S.sym + "|" + S.tf) { chart.resize && chart.resize(); chart.setBars(chart.bars, true); live(); ticket(); } else draw(); },
    hide() { },
  });
  const tfs = [[1, "1m"], [5, "5m"], [15, "15m"], [60, "1h"], ["D", "1D"]];
  let drawn = "";
  function draw() {
    if (chart) { chart.destroy(); chart = null; } C.unstream(); drawn = S.sym + "|" + S.tf;
    el.innerHTML = `<div class="st-head"><div><h1>Crypto & Gold</h1><p class="lead">Bitcoin, Ethereum and Gold in US dollars, live 24×7. Paper trades only. Profit and loss is counted in rupees at ₹${FX} per $.</p></div></div>
      <div class="ix-tiles cr-tiles">${SYMS.map((s) => `<button data-s="${s}" class="ix-tile ${s === S.sym ? "on" : ""}" style="--hue:${LIST[s].hue}"><span class="ixn">${LIST[s].name} · ${s}</span><b data-cp="${s}">${C.fmt(s, C.px[s])}</b><small data-cc="${s}"></small></button>`).join("")}
        <a class="ix-tile cr-rep" data-rep="1"><span class="ixn">Practice on past days</span><b>⏪ Replay</b><small>Any day, 1-minute candles</small></a></div>
      <div class="trade cr-grid">
        <div class="center">
          <div class="chead card"><div><div class="cs"><b>${S.sym}</b><span>${LIST[S.sym].name} / US dollar</span></div><div class="cp"><b id="crPx"></b> <span id="crCh"></span></div></div><div class="grow"></div>
            <div class="seg sm" id="crTf">${tfs.map(([v, n]) => `<button data-v="${v}" class="${String(v) === String(S.tf) ? "on" : ""}">${n}</button>`).join("")}</div></div>
          <div class="banner cr-note" id="crNote" hidden></div>
          <div class="chartbox card"><div class="chart" id="crC"></div><div class="chint" id="crHint">Loading live candles…</div></div>
          <div class="dock card"><h3 style="margin:0 0 8px">Crypto positions</h3><div id="crPos"></div><h3 style="margin:14px 0 8px">Pending orders</h3><div id="crOrd"></div></div>
        </div>
        <aside class="ticket card" id="crT"></aside>
      </div>`;
    $$(".cr-tiles [data-s]", el).forEach((b) => (b.onclick = () => { S.sym = b.dataset.s; N.save("cSym", S.sym); S.plan = { sl: null, tp: null }; S.price = null; draw(); }));
    $(".cr-rep", el).onclick = () => App.go("practice", { pick: S.sym });
    $$("#crTf button", el).forEach((b) => (b.onclick = () => { S.tf = b.dataset.v === "D" ? "D" : +b.dataset.v; N.save("cTf", S.tf); draw(); }));
    chart = new NChart($("#crC", el), {
      onBracket: (line, price) => { const p = CA.pos[S.sym]; const g = Bracket.ghost(p, price); if (g) C.setLevel(S.sym, g.kind, +price.toFixed(2)); },
      onLineDrag: (line, price) => { if (line.id === "psl" || line.id === "ptp") { S.plan[line.id.slice(1)] = +price.toFixed(2); ticket(); lines(); return; }
        if (line.id.startsWith("o:")) { const o = CA.orders.find((x) => x.id === +line.id.slice(2)); if (o) { o.price = +price.toFixed(2); saveCA(); } lines(); return; }
        C.setLevel(S.sym, line.id, +price.toFixed(2)); },
      ghostSide: (line, price) => Bracket.ghost(CA.pos[S.sym], price),
      minDate: N.ymd(N.nowIST() - 1826 * DAY),
      // a date older than what's on the chart: load that stretch (live feed, or the saved candles)
      onDate: async (ymd) => { const t0 = N.dayMs(ymd) - IST, span = { 1: 1, 5: 3, 15: 8, 60: 30, D: 400 }[S.tf] || 3, from = t0 - span * DAY, to = t0 + span * DAY;
        const hint = $("#crHint", el); hint.textContent = "Loading " + N.fmtDate(N.dayMs(ymd), true) + "…";
        let bars = []; try { bars = await klines(S.sym, S.tf, from, to, 1000); } catch (e) {}
        if (!bars.length) { try { bars = C.agg(S.tf === 60 || S.tf === "D" ? (await C.savedHourly(S.sym)).filter((b) => b.t >= from && b.t <= to) : await C.saved(S.sym, from, to), S.tf === "D" ? "D" : S.tf); } catch (e) {} }
        if (!bars.length || !chart) { hint.textContent = "No candles for that date."; return false; }
        chart.pastView = true; chart.setBars(bars); hint.textContent = `Showing ${N.fmtDate(N.dayMs(ymd), true)} · tap a timeframe to go back to live`; },
    });
    chart.o.title = `${S.sym} · ${tfs.find((x) => String(x[0]) === String(S.tf))[1]}`; chart.setOverlays({ ema: [20, 50], vwap: false, st: false, rsi: false }); chart.setDrawKey && chart.setDrawKey("c:" + S.sym);
    const sym = S.sym, tf = S.tf;
    const savedChart = async (why) => { if (S.sym !== sym || S.tf !== tf || !chart) return;
      const last = C.savedLast(sym); let bars = [];
      if (tf === 60 || tf === "D") bars = C.agg(await C.savedHourly(sym), tf === "D" ? "D" : 60).slice(-500);
      else if (last) bars = C.agg(await C.saved(sym, last - (tf === 1 ? 1 : tf === 5 ? 3 : 8) * DAY, last), tf).slice(-500);
      if (S.sym !== sym || !chart) return;
      const hint = $("#crHint", el), note = $("#crNote", el);
      if (!bars.length) { hint.textContent = why; return; }
      chart.setBars(bars); C.stale = true;
      const end = N.fmtDate(bars[bars.length - 1].t, true) + " " + N.fmtTime(bars[bars.length - 1].t);
      note.innerHTML = `<b>Live prices can't load ${C.inPreview ? "inside this online preview" : "right now"}.</b> Showing saved candles up to ${N.esc(end)}. ${C.inPreview ? "Open the app from your Desktop folder for live prices and trading." : "Check your internet; it reconnects by itself."}`; note.hidden = false;
      hint.textContent = "Saved candles (not live)"; ticket(); };
    klines(sym, tf, null, null, 500).then((bars) => {
      if (S.sym !== sym || S.tf !== tf || !chart) return; if (!bars.length) return savedChart("No candles came back. Try again in a moment.");
      C.stale = false; const nt = $("#crNote", el); if (nt) nt.hidden = true;
      chart.setBars(bars); setPx(sym, bars[bars.length - 1].c); $("#crHint", el).textContent = "Live from the market · drag the gold entry line for stop loss / target";
      C.stream(sym, tf, (b) => { if (!chart || S.sym !== sym || chart.pastView) return; const B = chart.bars, last = B[B.length - 1]; if (last && last.t === b.t) B[B.length - 1] = b; else if (!last || b.t > last.t) B.push(b); if (App.cur === "crypto") { chart.setBars(B, true); lines(); } });
      live(); ticket();
    }).catch((e) => savedChart(e.message));
    ticket(); live(); C.loadLastSaved().then(live);
  }
  function lines() {
    if (!chart) return; const p = CA.pos[S.sym], L = Bracket.lines(p, C.px[S.sym] || (p && p.avg));
    for (const o of CA.orders.filter((o) => o.sym === S.sym)) L.push({ id: "o:" + o.id, price: o.price, color: "#facc15", draggable: true, dash: true, label: `${o.side === "B" ? "Buy" : "Sell"} ${o.type === "LMT" ? "limit" : "stop"} ${o.qty} · drag to move` });
    if (S.plan.sl != null) L.push({ id: "psl", price: S.plan.sl, color: "#f05252", draggable: true, dash: true, label: "Planned SL" });
    if (S.plan.tp != null) L.push({ id: "ptp", price: S.plan.tp, color: "#22c55e", draggable: true, dash: true, label: "Planned target" });
    chart.setLines(L);
  }
  function live() {
    if (!el || App.cur !== "crypto") return;
    for (const s of SYMS) { const b = $(`[data-cp="${s}"]`, el), c = $(`[data-cc="${s}"]`, el); if (b) b.textContent = C.px[s] ? C.fmt(s, C.px[s]) : C.lastSaved[s] ? C.fmt(s, C.lastSaved[s]) : "-";
      if (c && !C.px[s] && C.lastSaved[s]) { c.textContent = "saved price, not live"; c.className = "am"; } if (c && C.chg[s] != null) { c.textContent = N.pct(C.chg[s]) + " today"; c.className = N.cls(C.chg[s]); } }
    const px = C.px[S.sym], pe = $("#crPx", el); if (pe) { pe.textContent = C.fmt(S.sym, px); const ch = $("#crCh", el); if (C.chg[S.sym] != null) { ch.textContent = N.pct(C.chg[S.sym]); ch.className = N.cls(C.chg[S.sym]); } }
    $$(".crltp", el).forEach((x) => (x.textContent = C.fmt(S.sym, px)));
    const need = $("#crNeed", el); if (need && px) need.textContent = N.rs((px * S.qty * C.mult(S.sym)) / S.lev);
    const fr = $("#crFree", el); if (fr) fr.textContent = N.rs(C.free());
    const box = $("#crPos", el); if (box) { const ps = Object.values(CA.pos);
      box.innerHTML = ps.length ? `<table class="tbl"><tr><th class="l">Contract</th><th>Qty</th><th>Avg</th><th>Price</th><th>SL</th><th>Target</th><th>Lev</th><th>P&L</th><th></th></tr>${ps.map((p) => { const l = C.px[p.sym] || p.avg, v = (l - p.avg) * p.qty * (p.side === "B" ? 1 : -1) * C.mult(p.sym);
        return `<tr><td class="l"><b>${p.sym}</b> <small class="${p.side === "B" ? "pos" : "neg"}">${p.side === "B" ? "LONG" : "SHORT"}</small></td><td>${p.qty} <small>(${+(p.qty * LIST[p.sym].cs).toFixed(4)} ${LIST[p.sym].unit})</small></td><td>${C.fmt(p.sym, p.avg)}</td><td>${C.fmt(p.sym, l)}</td><td>${p.sl != null ? C.fmt(p.sym, p.sl) : '<span class="am">none</span>'}</td><td>${p.tp != null ? C.fmt(p.sym, p.tp) : "-"}</td><td>${p.lev}x</td><td class="${N.cls(v)}"><b>${N.srs(v)}</b></td><td><button class="btn sm danger" data-x="${p.sym}">Exit</button></td></tr>`; }).join("")}</table>`
        : `<div class="empty">No crypto positions. Pick Buy or Sell on the right.</div>`;
      $$("[data-x]", box).forEach((b) => (b.onclick = () => C.exit(b.dataset.x))); }
    const ob = $("#crOrd", el); if (ob) { ob.innerHTML = CA.orders.length ? `<table class="tbl"><tr><th class="l">Contract</th><th class="l">Order</th><th>Qty</th><th>Price</th><th></th></tr>${CA.orders.map((o) => `<tr><td class="l">${o.sym}</td><td class="l ${o.side === "B" ? "pos" : "neg"}">${o.side === "B" ? "Buy" : "Sell"} ${o.type === "LMT" ? "limit" : "stop"}</td><td>${o.qty}</td><td>${C.fmt(o.sym, o.price)}</td><td><button class="btn sm" data-c="${o.id}">Cancel</button></td></tr>`).join("")}</table>` : `<div class="empty">No pending orders.</div>`;
      $$("[data-c]", ob).forEach((b) => (b.onclick = () => C.cancel(+b.dataset.c))); }
    lines();
  }
  function ticket() {
    const t = $("#crT", el); if (!t) return; const m = LIST[S.sym], sd = S.side, px = C.px[S.sym];
    const unit = px ? +(px * 0.003).toFixed(2) : 1;
    t.innerHTML = `<div class="bs ${sd === "B" ? "buy" : "sell"}"><button data-s="B">BUY</button><button data-s="S">SELL</button></div>
      <div class="tk-sym"><b>${S.sym}</b> <span class="crltp mono">${C.fmt(S.sym, px)}</span></div>
      <label>Order type</label><div class="seg sm full" id="crTy">${[["MKT", "Market"], ["LMT", "Limit"], ["SLM", "Stop"]].map(([k, n]) => `<button data-t="${k}" class="${k === S.type ? "on" : ""}">${n}</button>`).join("")}</div>
      ${S.type !== "MKT" ? `<label>${S.type === "LMT" ? "Limit" : "Trigger"} price ($)</label><input id="crP" type="number" step="0.01" value="${S.price ?? (px ? (S.type === "LMT" ? (sd === "B" ? px - unit : px + unit) : sd === "B" ? px + unit : px - unit).toFixed(2) : "")}">` : ""}
      <label>Contracts <small>(1 = ${m.cs} ${m.unit})</small></label><div class="stepper"><button data-q="-">−</button><input id="crQ" type="number" min="1" value="${S.qty}"><button data-q="+">+</button></div>
      <label>Leverage</label><div class="seg sm full" id="crLev">${[1, 2, 5, 10].map((l) => `<button data-l="${l}" class="${l === S.lev ? "on" : ""}">${l}x</button>`).join("")}</div>
      <div class="pl2"><button class="chip ${S.plan.sl != null ? "r" : ""}" id="crSL">${S.plan.sl != null ? "SL " + C.fmt(S.sym, S.plan.sl) + " ✕" : "+ Stop loss"}</button><button class="chip ${S.plan.tp != null ? "g" : ""}" id="crTP">${S.plan.tp != null ? "Target " + C.fmt(S.sym, S.plan.tp) + " ✕" : "+ Target"}</button></div>
      <div class="tk-sum"><div><small>Margin needed</small><b id="crNeed">-</b></div><div><small>Free paper money</small><b id="crFree">-</b></div></div>
      <button class="btn big full ${sd === "B" ? "buy" : "sell"}" id="crGo" ${!px ? "disabled title=\"Needs a live price\"" : ""}>${S.type === "MKT" ? (sd === "B" ? "Buy" : "Sell") + " at market" : "Place " + (sd === "B" ? "buy" : "sell") + (S.type === "LMT" ? " limit" : " stop")}</button>
      <p class="note">Paper trade on the live price. 0.05% fee per trade. ${S.lev > 1 ? `At ${S.lev}x, a ${(90 / S.lev).toFixed(0)}% move against you closes the trade (liquidation).` : "No leverage: you can't be liquidated."}</p>`;
    $$(".bs button", t).forEach((b) => (b.onclick = () => { S.side = b.dataset.s; S.plan = { sl: null, tp: null }; S.price = null; ticket(); lines(); }));
    $$("#crTy button", t).forEach((b) => (b.onclick = () => { S.type = b.dataset.t; S.price = null; ticket(); }));
    $$("#crLev button", t).forEach((b) => (b.onclick = () => { S.lev = +b.dataset.l; ticket(); live(); }));
    const q = $("#crQ", t); q.oninput = () => { S.qty = Math.max(1, Math.floor(+q.value || 1)); live(); };
    $$("[data-q]", t).forEach((b) => (b.onclick = () => { q.value = Math.max(1, (+q.value || 1) + (b.dataset.q === "+" ? 1 : -1)); q.oninput(); }));
    const P = $("#crP", t); P && (P.oninput = () => (S.price = +P.value));
    const ref = () => (S.type === "MKT" ? C.px[S.sym] : +($("#crP", t) || {}).value);
    $("#crSL", t).onclick = () => { const r = ref(); if (!r) return; S.plan.sl = S.plan.sl != null ? null : +(sd === "B" ? r - unit : r + unit).toFixed(2); ticket(); lines(); };
    $("#crTP", t).onclick = () => { const r = ref(); if (!r) return; S.plan.tp = S.plan.tp != null ? null : +(sd === "B" ? r + unit * 2 : r - unit * 2).toFixed(2); ticket(); lines(); };
    $("#crGo", t).onclick = () => Learn.gate(() => { const ok = C.place({ sym: S.sym, side: sd, qty: S.qty, type: S.type, price: P ? +P.value : null, sl: S.plan.sl, tp: S.plan.tp, lev: S.lev });
      if (ok) { N.toast(S.type === "MKT" ? `${sd === "B" ? "Bought" : "Sold"} ${S.qty} ${S.sym}` : "Order placed", "ok"); S.plan = { sl: null, tp: null }; S.price = null; ticket(); live(); } });
    live();
  }
  // keep stop losses / targets working for open crypto positions on any screen
  if (Object.keys(CA.pos).length || CA.orders.length) setTimeout(() => C.startPoll(), 1500);
})();

// Bring-your-own-broker live data, straight from the user's device.
// The key is saved only in this device's storage (never in a file, never on our server).
// How requests travel:
//  - Phone app (Android/iOS): straight from the phone to the broker (native HTTP, no browser limits).
//  - Website: browsers block a page from calling a broker's API directly (CORS). If the website has a relay
//    (NINJA_CONFIG.RELAY), requests pass through it: it forwards each call and keeps nothing.
//  - The app opened as a plain file or in a preview can't reach brokers at all; the Live tab says so.
(function () {
  const KEY = "ninja_broker";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } };
  let C = load(); // { broker, token, appId?, clientId?, savedAt }
  const NAMES = { upstox: "Upstox", fyers: "Fyers", dhan: "Dhan" };
  const native = () => !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  const cfg = window.NINJA_CONFIG || {};

  // ---------------- transport ----------------
  class Blocked extends Error {}
  async function net(url, { method = "GET", headers = {}, body } = {}) {
    const h = { accept: "application/json", ...(body ? { "content-type": "application/json" } : {}), ...headers };
    const b = body ? JSON.stringify(body) : undefined;
    let r;
    if (native() || !cfg.RELAY) {
      try { r = await fetch(url, { method, headers: h, body: b }); }
      catch (e) { throw new Blocked("blocked"); } // network error = browser refused (CORS / preview sandbox) or offline
      return parse(r);
    }
    // website with a relay: try direct once (some brokers allow it), then use the relay for that broker
    if (!net.viaRelay) { try { r = await fetch(url, { method, headers: h, body: b }); return parse(r); } catch (e) { net.viaRelay = true; } }
    const tok = window.Ent && Ent.idToken ? await Ent.idToken() : null;
    try { r = await fetch(cfg.RELAY, { method: "POST", headers: { "content-type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: JSON.stringify({ url, method, headers: h, body: b }) }); }
    catch (e) { throw new Blocked("relay"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "relay " + r.status);
    let data = {}; try { data = JSON.parse(j.body || "{}"); } catch (e) {}
    if (j.status >= 400) throw new Error(`${j.status}: ${short(data)}`);
    return data;
  }
  async function parse(r) { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${r.status}: ${short(j)}`); return j; }
  const short = (j) => { const m = j && (j.message || j.errorMessage || (j.errors && j.errors[0] && j.errors[0].message) || j.s); return String(m || JSON.stringify(j)).slice(0, 160); };

  const d10 = (d) => d.toISOString().slice(0, 10);
  const dayOf = (t) => Math.floor(t / 864e5) * 864e5;
  const istMs = (sec) => (sec + 19800) * 1000;
  const MAP = () => window.BMAP || {};

  // ---------------- Upstox (Analytics token works for 1 year) ----------------
  const UP = "https://api.upstox.com";
  const UP_IDX = { NIFTY: "NSE_INDEX|Nifty 50", BANKNIFTY: "NSE_INDEX|Nifty Bank", FINNIFTY: "NSE_INDEX|Nifty Fin Service", SENSEX: "BSE_INDEX|SENSEX", INDIAVIX: "NSE_INDEX|India VIX",
    MIDCAP100: "NSE_INDEX|NIFTY MIDCAP 100", NIFTYIT: "NSE_INDEX|Nifty IT", NIFTYAUTO: "NSE_INDEX|Nifty Auto", NIFTYPHARMA: "NSE_INDEX|Nifty Pharma", NIFTYFMCG: "NSE_INDEX|Nifty FMCG", NIFTYMETAL: "NSE_INDEX|Nifty Metal", NIFTYENERGY: "NSE_INDEX|Nifty Energy", NIFTYREALTY: "NSE_INDEX|Nifty Realty" };
  const upKey = (s) => UP_IDX[s] || (MAP()[s] && MAP()[s][0] ? "NSE_EQ|" + MAP()[s][0] : null);
  const upH = () => ({ Authorization: "Bearer " + C.token });
  const upstox = {
    async quote(syms) {
      const keys = {}, out = {}; for (const s of syms) { const k = upKey(s); if (k) keys[k] = s; }
      const all = Object.keys(keys);
      for (let i = 0; i < all.length; i += 450) {
        const j = await net(`${UP}/v2/market-quote/quotes?instrument_key=${encodeURIComponent(all.slice(i, i + 450).join(","))}`, { headers: upH() });
        for (const k in j.data || {}) { const q = j.data[k], s = keys[q.instrument_token] || keys[k.replace(":", "|")]; if (!s || !q.last_price) continue;
          out[s] = { ltp: q.last_price, prev: q.net_change != null ? +(q.last_price - q.net_change).toFixed(2) : undefined, o: q.ohlc && q.ohlc.open, h: q.ohlc && q.ohlc.high, l: q.ohlc && q.ohlc.low }; }
      }
      return out;
    },
    async daily(sym, from) {
      const k = upKey(sym); if (!k) return [];
      const j = await net(`${UP}/v2/historical-candle/${encodeURIComponent(k)}/day/${d10(new Date(Date.now() + 864e5))}/${from}`, { headers: upH() });
      return ((j.data && j.data.candles) || []).map((c) => ({ t: dayOf(Date.parse(c[0].slice(0, 10) + "T00:00:00Z")), o: c[1], h: c[2], l: c[3], c: c[4], v: c[5] || 0 })).reverse();
    },
    async candles(sym, mins, days) {
      const k = upKey(sym); if (!k) return [];
      const to = d10(new Date(Date.now() + 864e5)), from = d10(new Date(Date.now() - days * 864e5));
      const j = await net(`${UP}/v3/historical-candle/${encodeURIComponent(k)}/minutes/${mins}/${to}/${from}`, { headers: upH() });
      const live = await net(`${UP}/v3/historical-candle/intraday/${encodeURIComponent(k)}/minutes/${mins}`, { headers: upH() }).catch(() => ({}));
      const rows = [...((j.data && j.data.candles) || []), ...((live.data && live.data.candles) || [])];
      const seen = new Set(); return rows.map((c) => ({ t: Date.parse(c[0].slice(0, 19) + "Z"), o: c[1], h: c[2], l: c[3], c: c[4], v: c[5] || 0 })).filter((b) => !seen.has(b.t) && seen.add(b.t)).sort((a, b) => a.t - b.t);
    },
    async chain(und, want) {
      const k = upKey(und); if (!k) throw new Error("unknown underlying");
      const day = Date.parse(want + "T00:00:00Z");
      for (const off of [0, -1, 1, -2, 2, -3, 3]) {
        const exp = d10(new Date(day + off * 864e5)), j = await net(`${UP}/v2/option/chain?instrument_key=${encodeURIComponent(k)}&expiry_date=${exp}`, { headers: upH() });
        if (!j.data || !j.data.length) continue;
        const rows = {}, pick = (o) => o && o.market_data && { ltp: o.market_data.ltp, oi: o.market_data.oi, bid: o.market_data.bid_price, ask: o.market_data.ask_price, vol: o.market_data.volume, iv: o.option_greeks && o.option_greeks.iv, d: o.option_greeks && o.option_greeks.delta, th: o.option_greeks && o.option_greeks.theta };
        for (const r of j.data) rows[String(+r.strike_price)] = { ce: pick(r.call_options), pe: pick(r.put_options) };
        return { spot: j.data[0].underlying_spot_price, exp, rows };
      }
      return { spot: null, exp: null, rows: {} };
    },
  };

  // ---------------- Fyers ----------------
  const FY = "https://api-t1.fyers.in/data";
  const FY_IDX = { NIFTY: "NSE:NIFTY50-INDEX", BANKNIFTY: "NSE:NIFTYBANK-INDEX", FINNIFTY: "NSE:FINNIFTY-INDEX", SENSEX: "BSE:SENSEX-INDEX", INDIAVIX: "NSE:INDIAVIX-INDEX",
    MIDCAP100: "NSE:NIFTYMIDCAP100-INDEX", NIFTYIT: "NSE:NIFTYIT-INDEX", NIFTYAUTO: "NSE:NIFTYAUTO-INDEX", NIFTYPHARMA: "NSE:NIFTYPHARMA-INDEX", NIFTYFMCG: "NSE:NIFTYFMCG-INDEX", NIFTYMETAL: "NSE:NIFTYMETAL-INDEX", NIFTYENERGY: "NSE:NIFTYENERGY-INDEX", NIFTYREALTY: "NSE:NIFTYREALTY-INDEX" };
  const fyKey = (s) => FY_IDX[s] || `NSE:${s}-EQ`;
  const fyH = () => ({ Authorization: `${C.appId}:${C.token}` });
  const fyers = {
    async quote(syms) {
      const back = {}, out = {}; syms.forEach((s) => (back[fyKey(s)] = s)); const all = Object.keys(back);
      for (let i = 0; i < all.length; i += 50) {
        const j = await net(`${FY}/quotes?symbols=${encodeURIComponent(all.slice(i, i + 50).join(","))}`, { headers: fyH() });
        for (const q of j.d || []) { const s = back[q.n], v = q.v || {}; if (!s || !v.lp) continue; out[s] = { ltp: v.lp, prev: v.prev_close_price, o: v.open_price, h: v.high_price, l: v.low_price }; }
      }
      return out;
    },
    async daily(sym, from) {
      const j = await net(`${FY}/history?symbol=${encodeURIComponent(fyKey(sym))}&resolution=D&date_format=1&range_from=${from}&range_to=${d10(new Date())}&cont_flag=1`, { headers: fyH() });
      return (j.candles || []).map((c) => ({ t: dayOf(istMs(c[0])), o: c[1], h: c[2], l: c[3], c: c[4], v: c[5] || 0 }));
    },
    async candles(sym, mins, days) {
      const j = await net(`${FY}/history?symbol=${encodeURIComponent(fyKey(sym))}&resolution=${mins}&date_format=1&range_from=${d10(new Date(Date.now() - days * 864e5))}&range_to=${d10(new Date())}&cont_flag=1`, { headers: fyH() });
      return (j.candles || []).map((c) => ({ t: istMs(c[0]), o: c[1], h: c[2], l: c[3], c: c[4], v: c[5] || 0 }));
    },
    async chain(und, want) {
      const sym = encodeURIComponent(fyKey(und)), first = await net(`${FY}/options-chain-v3?symbol=${sym}&strikecount=25`, { headers: fyH() });
      const ex = ((first.data && first.data.expiryData) || []).map((e) => ({ d: e.date.split("-").reverse().join("-"), ts: e.expiry }));
      const day = (x) => Date.parse(x + "T00:00:00Z"), m = ex.find((e) => e.d === want) || ex.find((e) => Math.abs(day(e.d) - day(want)) <= 4 * 864e5);
      if (!m) return { spot: null, exp: null, rows: {} };
      const j = await net(`${FY}/options-chain-v3?symbol=${sym}&strikecount=25&timestamp=${m.ts}`, { headers: fyH() }), rows = {}; let spot = null;
      for (const o of (j.data && j.data.optionsChain) || []) { if (!o.option_type) { spot = o.ltp; continue; } const K = String(+o.strike_price), r = (rows[K] = rows[K] || {});
        r[o.option_type === "CE" ? "ce" : "pe"] = { ltp: o.ltp, oi: o.oi, bid: o.bid, ask: o.ask, vol: o.volume }; }
      return { spot, exp: m.d, rows };
    },
  };

  // ---------------- Dhan (Data API is a paid add-on at Dhan) ----------------
  const DH = "https://api.dhan.co/v2";
  const dh = (endpoint, body) => net(DH + endpoint, { method: body ? "POST" : "GET", headers: { "access-token": C.token, "client-id": C.clientId }, body });
  const DH_IDX = { NIFTY: "13", BANKNIFTY: "25", FINNIFTY: "27", SENSEX: "51", INDIAVIX: "21" };
  const dhRes = (s) => DH_IDX[s] ? { seg: "IDX_I", id: DH_IDX[s], inst: "INDEX" } : MAP()[s] && MAP()[s][1] ? { seg: "NSE_EQ", id: String(MAP()[s][1]), inst: "EQUITY" } : null;
  const DEXP = {}; let dLast = 0; const dWait = async () => { const w = dLast + 3100 - Date.now(); if (w > 0) await new Promise((r) => setTimeout(r, w)); dLast = Date.now(); };
  const dhan = {
    async quote(syms) {
      const body = {}, back = {}, out = {}; for (const s of syms) { const r = dhRes(s); if (!r) continue; (body[r.seg] = body[r.seg] || []).push(+r.id); back[r.seg + ":" + r.id] = s; }
      const j = await dh("/marketfeed/ohlc", body);
      for (const seg in j.data || {}) for (const id in j.data[seg]) { const q = j.data[seg][id], s = back[seg + ":" + id]; if (s) out[s] = { ltp: q.last_price, prev: q.ohlc && q.ohlc.close, o: q.ohlc && q.ohlc.open, h: q.ohlc && q.ohlc.high, l: q.ohlc && q.ohlc.low }; }
      return out;
    },
    async daily(sym, from) {
      const r = dhRes(sym); if (!r) return [];
      const j = await dh("/charts/historical", { securityId: r.id, exchangeSegment: r.seg, instrument: r.inst, expiryCode: 0, oi: false, fromDate: from, toDate: d10(new Date(Date.now() + 864e5)) });
      return (j.timestamp || []).map((t, i) => ({ t: dayOf(istMs(t)), o: j.open[i], h: j.high[i], l: j.low[i], c: j.close[i], v: j.volume ? j.volume[i] : 0 }));
    },
    async candles(sym, mins, days) {
      const r = dhRes(sym); if (!r) return [];
      const iv = [1, 5, 15, 25, 60].includes(mins) ? mins : 15;
      const j = await dh("/charts/intraday", { securityId: r.id, exchangeSegment: r.seg, instrument: r.inst, interval: String(iv), oi: false, fromDate: d10(new Date(Date.now() - days * 864e5)) + " 09:15:00", toDate: d10(new Date(Date.now() + 864e5)) + " 15:30:00" });
      return (j.timestamp || []).map((t, i) => ({ t: istMs(t), o: j.open[i], h: j.high[i], l: j.low[i], c: j.close[i], v: j.volume ? j.volume[i] : 0 }));
    },
    async chain(und, want) {
      const r = dhRes(und); if (!r) throw new Error("unknown underlying"); const segs = r.seg === "IDX_I" ? ["IDX_I"] : ["NSE_FNO", "NSE_EQ"];
      let e = DEXP[und];
      if (!e || Date.now() - e.t > 36e5) { for (const sg of segs) { try { await dWait(); const j = await dh("/optionchain/expirylist", { UnderlyingScrip: +r.id, UnderlyingSeg: sg }); if (j.data && j.data.length) { e = DEXP[und] = { t: Date.now(), list: j.data, seg: sg }; break; } } catch (x) { if (sg === segs[segs.length - 1]) throw x; } } }
      if (!e) throw new Error("No expiries from Dhan for " + und);
      const day = (x) => Date.parse(x + "T00:00:00Z"), exp = e.list.find((x) => x === want) || e.list.find((x) => Math.abs(day(x) - day(want)) <= 4 * 864e5);
      if (!exp) return { spot: null, exp: null, rows: {} };
      await dWait(); const j = await dh("/optionchain", { UnderlyingScrip: +r.id, UnderlyingSeg: e.seg, Expiry: exp }), rows = {}, d = j.data || {};
      const pick = (o) => o && { ltp: o.last_price, oi: o.oi, iv: o.implied_volatility, d: o.greeks && o.greeks.delta, th: o.greeks && o.greeks.theta, bid: o.top_bid_price, ask: o.top_ask_price, vol: o.volume };
      for (const k in d.oc || {}) rows[String(+k)] = { ce: pick(d.oc[k].ce), pe: pick(d.oc[k].pe) };
      return { spot: d.last_price, exp, rows };
    },
  };

  const IMPL = { upstox, fyers, dhan };
  const cache = new Map(); const cached = async (key, ms, fn) => { const c = cache.get(key); if (c && Date.now() - c.t < ms) return c.v; const v = await fn(); cache.set(key, { t: Date.now(), v }); return v; };
  const B = () => IMPL[C && C.broker];

  window.Brokers = {
    NAMES, Blocked,
    ready: () => !!(C && B() && C.token && (C.broker !== "dhan" || C.clientId) && (C.broker !== "fyers" || C.appId)),
    name: () => (C ? NAMES[C.broker] : null),
    // where requests can go from here: "native" (phone app), "relay" (website with relay), "direct" (try it), "none" (file/preview)
    route() { if (native()) return "native"; if (cfg.RELAY && /^https:/.test(location.protocol)) return "relay"; if (/^https?:/.test(location.protocol) && !window.NINJA_PREVIEW) return "direct"; return "none"; },
    quote: (syms) => cached("q" + syms.join(","), 1500, () => B().quote(syms)),
    daily: (s, from) => cached("d" + s + from, 6e5, () => B().daily(s, from)),
    candles: (s, mins, days) => cached("c" + s + mins + days, 30e3, () => B().candles(s, mins, days)),
    chain: (und, exp) => cached("o" + und + exp, 3000, () => B().chain(und, exp)),
    // save only if the broker answers with a real Nifty price
    async connect(c) {
      const prev = C; C = { ...c, savedAt: new Date().toISOString() }; cache.clear(); net.viaRelay = false;
      try { const q = await B().quote(["NIFTY"]); if (!q.NIFTY) throw new Error("no price came back");
        localStorage.setItem(KEY, JSON.stringify(C)); return { ok: true, nifty: q.NIFTY.ltp }; }
      catch (e) { C = prev; return { ok: false, blocked: e instanceof Blocked, error: e.message }; }
    },
    forget() { C = null; cache.clear(); try { localStorage.removeItem(KEY); } catch (e) {} },
  };
})();

// Prices (follow NSE hours) + paper account
(function () {
  // ---------------- price feed ----------------
  const F = (window.Feed = { mode: "closed", P: {}, today: {}, subs: new Set(), dhan: false, want: new Set() });
  const ALL = [...Object.keys(N.INDICES), ...N.STOCKS];
  for (const s of ALL) {
    const d = N.daily(s), l = d[d.length - 1], p = d[d.length - 2] || l;
    let sd = 0; const n = Math.min(60, d.length - 1); for (let i = d.length - n; i < d.length; i++) { const r = Math.log(d[i].c / d[i - 1].c); sd += r * r; }
    F.P[s] = { ltp: l.c, prev: p.c, o: l.o, h: l.h, l: l.l, v: l.v, asOf: l.t, vol: Math.sqrt(sd / n) || 0.015 };
  }
  F.chg = (s) => { const p = F.P[s]; return p ? p.ltp - p.prev : 0; };
  F.chgPct = (s) => { const p = F.P[s]; return p && p.prev ? ((p.ltp - p.prev) / p.prev) * 100 : 0; };
  F.ltp = (s) => (F.P[s] ? F.P[s].ltp : 0);
  F.on = (fn) => { F.subs.add(fn); return () => F.subs.delete(fn); };
  const emit = (changed) => F.subs.forEach((fn) => { try { fn(changed); } catch (e) { console.error(e); } });

  let sessionDay = null;
  function startSession() { // a new trading day: yesterday's close becomes prev
    const day = N.ymd(N.nowIST()); if (sessionDay === day) return; sessionDay = day;
    for (const s in F.P) { const p = F.P[s]; if (N.ymd(p.asOf) !== day) { p.prev = p.ltp; p.o = p.h = p.l = p.ltp; p.asOf = N.dayMs(day); } F.today[s] = []; }
  }
  function pushTick(s, price) {
    const p = F.P[s], t = N.nowIST(), m = Math.floor(t / 6e4) * 6e4; p.ltp = price; p.h = Math.max(p.h, price); p.l = Math.min(p.l, price);
    const arr = F.today[s] || (F.today[s] = []), last = arr[arr.length - 1];
    if (!last || last.t !== m) arr.push({ t: m, o: price, h: price, l: price, c: price, v: 0 }); else { last.h = Math.max(last.h, price); last.l = Math.min(last.l, price); last.c = price; }
  }
  async function dhanTick() {
    const syms = [...F.want].slice(0, 900);
    const j = await Brokers.quote(syms), ch = [];
    for (const s in j) { const q = j[s], p = F.P[s]; if (!p || !q || !q.ltp) continue;
      if (q.prev) p.prev = q.prev; if (q.o) p.o = q.o; if (q.h) p.h = q.h; if (q.l) p.l = q.l;
      if (q.ltp !== p.ltp) { if (N.market().open) pushTick(s, q.ltp); else p.ltp = q.ltp; ch.push(s); } }
    return ch;
  }

  F.status = () => { const m = N.market();
    if (F.dhan) return { m, cls: m.open ? "live" : "closed", text: m.open ? `LIVE · your ${F.broker || "broker"}` : `Market closed · ${F.broker || "broker"} last prices`, open: m.open };
    return { m, cls: "closed", text: `Data · ${N.fmtDay(N.dayMs(N.CUTOFF))}`, open: false, edu: true }; };
  // true when the saved prices are older than the last finished NSE session
  F.stale = () => false; // bundled NSE data is meant to lag 30 days (SEBI education rule)
  let busy = false;
  async function loop() {
    const m = N.market();
    if (m.open && F.dhan) startSession();
    let ch = [];
    try { if (F.dhan && !busy) { busy = true; ch = await dhanTick().finally(() => (busy = false)); } } catch (e) { console.warn(e.message); }
    const st = F.status(), key = st.cls + "|" + st.text;
    F.mode = st.cls;
    if (ch.length || key !== F._lastKey) { F._lastKey = key; emit(ch); }
  }
  F.start = async () => {
    // live NSE prices come from the user's own broker key, saved on this device (Live tab)
    F.dhan = Brokers.ready(); F.broker = Brokers.name();
    loop(); setInterval(loop, F.dhan ? 2000 : 1000);
  };
  // with Dhan connected, fetch the daily candles after the saved data (once per symbol)
  const filled = {};
  F.fill = async (s) => {
    if (!F.dhan || filled[s]) return false; filled[s] = 1;
    try { const d = N.daily(s), lastT = d[d.length - 1].t, rows = await Brokers.daily(s, N.ymd(lastT + 864e5));
      const add = rows.filter((b) => b.t > lastT && N.ymd(b.t) !== N.ymd(N.nowIST())); add.forEach((b) => d.push(b)); return add.length > 0; } catch (e) { return false; }
  };
  // bars for the chart: daily history + today's live bar; for Nifty also the saved 1-minute days
  F.bars = (s, tf) => {
    const intr = typeof tf === "number";
    if (intr) { const days = N.intraDays(s), hist = days.length ? N.intra(s, days[Math.max(0, days.length - 10)]) : []; return N.aggregate(hist.concat(F.today[s] || []), tf); }
    let d = N.daily(s).slice(); const t = F.today[s];
    if (t && t.length) { const p = F.P[s], day = N.dayMs(N.ymd(t[0].t)); if (d[d.length - 1].t < day) d.push({ t: day, o: p.o, h: p.h, l: p.l, c: p.ltp, v: 0 }); else d[d.length - 1] = { ...d[d.length - 1], c: p.ltp, h: Math.max(d[d.length - 1].h, p.ltp), l: Math.min(d[d.length - 1].l, p.ltp) }; }
    return tf === "W" ? N.aggregate(d, "W") : d;
  };

  // ---------------- paper account ----------------
  const A = (window.Acct = N.load("acct", null) || { cash: N.CAPITAL, pos: {}, orders: [], trades: [], seq: 1, charges: 0 });
  const persist = () => N.save("acct", A);
  A.reset = () => { Object.assign(A, { cash: N.CAPITAL, pos: {}, orders: [], trades: [], seq: 1, charges: 0 }); persist(); emitA(); };
  const aSubs = new Set(); A.on = (fn) => { aSubs.add(fn); return () => aSubs.delete(fn); };
  const emitA = (ev) => aSubs.forEach((fn) => fn(ev));
  A.changed = () => { persist(); emitA({ type: "cash" }); };
  const charges = (value, s) => window.Opt && Opt.is(s) ? 20 + value * 0.0012 : Math.min(20, value * 0.0003) + value * (s && N.isIndex(s) ? 0.0001 : 0.00035); // options: ₹20 + STT/exchange on premium
  A.marginRate = (s, product) => (N.isIndex(s) ? 0.12 : product === "CNC" ? 1 : 0.2);
  A.used = () => Object.entries(A.pos).reduce((m, [s, p]) => m + p.avg * p.qty * A.marginRate(s, p.product, p.side), 0);
  A.unreal = () => Object.entries(A.pos).reduce((m, [s, p]) => m + (F.ltp(s) - p.avg) * p.qty * (p.side === "B" ? 1 : -1), 0);
  A.realized = () => A.trades.reduce((m, t) => m + t.pnl, 0);
  A.free = () => A.cash - A.used();
  A.value = () => A.cash + A.unreal();

  A.place = (o) => {
    // o: {sym, side, qty, type: MKT|LMT|SLM, price, product, sl, tp}
    const st = F.status(), px = F.ltp(o.sym);
    if (!N.tradable(o.sym)) return N.toast("This index is for watching only. Trade Nifty, Bank Nifty, Fin Nifty or a stock.", "err");
    if (!(o.qty > 0)) return N.toast("Enter a quantity", "err");
    const ref = o.type === "LMT" ? o.price : px, need = ref * o.qty * A.marginRate(o.sym, o.product, o.side);
    const cur = A.pos[o.sym], reducing = cur && cur.side !== o.side;
    if (!reducing && need > A.free()) return N.toast(`Not enough funds: need ${N.rs(need)}, free ${N.rs(A.free())}`, "err");
    const ord = { id: A.seq++, ...o, status: "OPEN", t: N.nowIST() };
    if (!st.open) { ord.status = "AMO"; A.orders.unshift(ord); persist(); emitA({ type: "amo", ord }); N.toast(`Market closed. Order saved as AMO, it fills when NSE opens (${N.fmtNext(st.m.next)}).`); return ord; }
    A.orders.unshift(ord);
    if (o.type === "MKT") fill(ord, px); else { persist(); emitA({ type: "placed", ord }); N.toast(`${o.type === "LMT" ? "Limit" : "Stop"} order placed at ${N.px(o.type === "LMT" ? o.price : o.trigger)}`); }
    return ord;
  };
  function fill(ord, price, reason) {
    ord.status = "DONE"; ord.fill = price; ord.ft = N.nowIST();
    const s = ord.sym, sgn = ord.side === "B" ? 1 : -1, ch = charges(price * ord.qty, s); A.charges += ch; A.cash -= ch;
    let p = A.pos[s], left = ord.qty;
    if (p && p.side !== ord.side) {
      const q = Math.min(p.qty, left), pnl = (price - p.avg) * q * (p.side === "B" ? 1 : -1);
      A.cash += pnl; A.trades.unshift({ sym: s, side: p.side, qty: q, entry: p.avg, exit: price, pnl, tIn: p.t, tOut: N.nowIST(), reason: reason || "Manual", slMoves: p.slMoves || 0, hadSL: p.sl != null || p.hadSL });
      window.Journal && Journal.add({ src: window.Opt && Opt.is(s) ? "Options" : "Live", sym: s, side: p.side, qty: q, entry: p.avg, exit: price, pnl, fees: charges(p.avg * q, s) + charges(price * q, s),
        sl: p.sl0 ?? p.sl, tp: p.tp0 ?? p.tp, tIn: p.t, tOut: N.nowIST(), reason: reason || "Manual", hadSL: p.sl != null || p.hadSL });
      p.qty -= q; left -= q; if (!p.qty) { delete A.pos[s]; p = null; }
      emitA({ type: "closed", sym: s, pnl, reason });
    }
    if (left > 0) {
      if (p) { p.avg = (p.avg * p.qty + price * left) / (p.qty + left); p.qty += left; }
      else A.pos[s] = { side: ord.side, qty: left, avg: price, product: ord.product || "MIS", sl: ord.sl ?? null, tp: ord.tp ?? null, sl0: ord.sl ?? null, tp0: ord.tp ?? null, t: N.nowIST(), slMoves: 0, hadSL: ord.sl != null };
      emitA({ type: "opened", sym: s });
    }
    persist(); emitA({ type: "fill", ord, price, sgn });
  }
  A.exit = (s, reason) => { const p = A.pos[s]; if (!p) return; A.place({ sym: s, side: p.side === "B" ? "S" : "B", qty: p.qty, type: "MKT", product: p.product, _exit: reason }); };
  A.cancel = (id) => { const o = A.orders.find((x) => x.id === id); if (o && (o.status === "OPEN" || o.status === "AMO")) { o.status = "CANCELLED"; persist(); emitA({ type: "cancel" }); } };
  // set SL / target from the chart. Moving a stop further away is counted (a habit lessons talk about)
  A.setLevel = (s, kind, price) => {
    const p = A.pos[s]; if (!p) return;
    const err = window.Bracket.check(p, kind, price, F.ltp(s)); if (err) { N.toast(err, "err"); emitA({ type: "level" }); return false; }
    if (kind === "sl" && p.sl != null) { const wider = p.side === "B" ? price < p.sl : price > p.sl; if (wider) p.slMoves = (p.slMoves || 0) + 1; }
    if (kind === "sl") p.hadSL = true;
    if (p[kind + "0"] == null) p[kind + "0"] = price;
    p[kind] = price; persist(); emitA({ type: "level" }); return true;
  };
  A.clearLevel = (s, kind) => { const p = A.pos[s]; if (p) { p[kind] = null; persist(); emitA({ type: "level" }); } };

  // check pending orders + SL/target on every price update
  F.on(() => {
    const open = N.market().open; if (!open) return;
    for (const o of A.orders) {
      if (o.status !== "OPEN" && o.status !== "AMO") continue; const px = F.ltp(o.sym);
      if (o.status === "AMO") { o.status = "OPEN"; if (o.type === "MKT") { fill(o, px); continue; } }
      if (o.type === "LMT" && (o.side === "B" ? px <= o.price : px >= o.price)) fill(o, o.price);
      else if (o.type === "SLM" && (o.side === "B" ? px >= o.trigger : px <= o.trigger)) fill(o, px);
    }
    for (const s of Object.keys(A.pos)) { const p = A.pos[s], px = F.ltp(s), long = p.side === "B";
      if (p.sl != null && (long ? px <= p.sl : px >= p.sl)) { const o = { id: A.seq++, sym: s, side: long ? "S" : "B", qty: p.qty, type: "MKT", product: p.product, status: "OPEN", t: N.nowIST() }; A.orders.unshift(o); fill(o, px, "Stop loss"); N.toast(`${s}: stop loss hit`, "err"); }
      else if (p.tp != null && (long ? px >= p.tp : px <= p.tp)) { const o = { id: A.seq++, sym: s, side: long ? "S" : "B", qty: p.qty, type: "MKT", product: p.product, status: "OPEN", t: N.nowIST() }; A.orders.unshift(o); fill(o, px, "Target"); N.toast(`${s}: target hit 🎯`, "ok"); } }
  });
  // stats used by History and lessons
  A.stats = (trades = A.trades) => { const n = trades.length, w = trades.filter((t) => t.pnl > 0), l = trades.filter((t) => t.pnl <= 0);
    const gw = w.reduce((m, t) => m + t.pnl, 0), gl = -l.reduce((m, t) => m + t.pnl, 0);
    return { n, wins: w.length, win: n ? (w.length / n) * 100 : 0, net: gw - gl, avgW: w.length ? gw / w.length : 0, avgL: l.length ? gl / l.length : 0, pf: gl ? gw / gl : gw ? Infinity : 0,
      noSL: trades.filter((t) => !t.hadSL).length, slMoves: trades.reduce((m, t) => m + (t.slMoves || 0), 0) }; };
})();

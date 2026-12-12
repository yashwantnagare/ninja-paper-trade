// Basket orders on past days: build a multi-leg option strategy on that morning's chain (straddle, strangle, spreads,
// iron condor or any mix of up to 8 legs), place every leg at once, then replay the real index minute by minute with live
// strategy P&L, combined Greeks and a payoff chart. Option prices are estimated (Black-Scholes) from the real index and
// India VIX, like the rest of Practice. Paper money only.
(function () {
  const { $, $$, h } = N;
  const MAXL = 8, fee = (v) => 20 + v * 0.0012; // same option charges as Practice
  const Bk = (window.Basket = { legs: [], side: "B", key: "" });
  let nid = 1;
  const sg = (l) => (l.side === "B" ? 1 : -1);
  const ivOf = (und, t) => Opt.ivAt(und, t);
  const optPx = (und, l, S, t) => NOpt.tick(NOpt.price(S, l.K, t, l.exp, ivOf(und, t), l.type).p);
  const greeks = (und, l, S, t) => NOpt.price(S, l.K, t, l.exp, ivOf(und, t), l.type);
  const intr = (l, S) => (l.type === "CE" ? Math.max(0, S - l.K) : Math.max(0, l.K - S));
  const pt = (v) => Math.round(v).toLocaleString("en-IN");
  const short = (l) => `${l.K} ${l.type}`;
  const fullName = (und, l) => `${und} ${l.K} ${l.type} ${NOpt.expName(l.exp)}`;
  const ICO = {
    play: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="4.5" width="4.5" height="15" rx="1.2" fill="currentColor"/><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.2" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4.5 5v14l10-7z" fill="currentColor"/><rect x="16" y="5" width="3.5" height="14" rx="1" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="currentColor"/></svg>',
  };

  // ---------------- ready-made strategies ----------------
  // w = strike distance for wings, about 0.8% of the index (Nifty ~200 points, Bank Nifty ~400)
  const TPL = [
    ["lstrad", "Long straddle", "Big move, either way", (w) => [["B", "CE", 0], ["B", "PE", 0]]],
    ["sstrad", "Short straddle", "Market stays still", (w) => [["S", "CE", 0], ["S", "PE", 0]]],
    ["lstrang", "Long strangle", "Very big move", (w) => [["B", "CE", w], ["B", "PE", -w]]],
    ["sstrang", "Short strangle", "Stays in a range", (w) => [["S", "CE", w], ["S", "PE", -w]]],
    ["bcs", "Bull call spread", "Mildly up", (w) => [["B", "CE", 0], ["S", "CE", w]]],
    ["bps", "Bear put spread", "Mildly down", (w) => [["B", "PE", 0], ["S", "PE", -w]]],
    ["ic", "Iron condor", "Range, limited risk", (w) => [["S", "CE", w], ["B", "CE", 2 * w], ["S", "PE", -w], ["B", "PE", -2 * w]]],
    ["ifly", "Iron fly", "Pins near the middle", (w) => [["S", "CE", 0], ["S", "PE", 0], ["B", "CE", w], ["B", "PE", -w]]],
  ];
  const wing = (ctx) => Math.max(1, Math.round((ctx.S * 0.008) / ctx.step));
  // name a basket: a template it matches, else "Custom strategy"
  function nameOf(ctx, legs) {
    if (!legs.length) return "Empty basket";
    const sig = (L) => L.map((l) => `${l.side}${l.type}${l.K}`).sort().join("|");
    const want = sig(legs);
    for (const [, n, , f] of TPL) { if (f(1).length !== legs.length) continue;
      // a template matches if the sides / types line up and the strikes keep the same shape (any centre, any width)
      for (let ww = 1; ww <= 12; ww++) { const T = f(ww), o0 = T[0][2];
        for (const l of legs) { const c = l.K - o0 * ctx.step, L = T.map(([s, ty, o]) => ({ side: s, type: ty, K: c + o * ctx.step })); if (sig(L) === want) return n; } }
    }
    if (legs.length === 1) return `${legs[0].side === "B" ? "Long" : "Short"} ${legs[0].type === "CE" ? "call" : "put"}`;
    return "Custom strategy";
  }

  // ---------------- strategy maths ----------------
  // entry = price paid / received per unit. Payoff at expiry is piecewise linear, so its extremes sit at strikes or the ends.
  function analyse(und, legs, lot, S, t) {
    const L = legs.map((l) => ({ ...l, q: l.lots * lot, e: l.entry != null ? l.entry : optPx(und, l, S, t) }));
    const atExp = (x) => L.reduce((m, l) => m + sg(l) * l.q * (intr(l, x) - l.e), 0);
    const ks = [...new Set(L.map((l) => l.K))].sort((a, b) => a - b), hiK = ks.length ? ks[ks.length - 1] : S;
    const upSlope = L.reduce((m, l) => m + (l.type === "CE" ? sg(l) * l.q : 0), 0);
    const pts = [0, ...ks, Math.max(hiK, S) * 1.5], vals = pts.map(atExp);
    let maxP = Math.max(...vals), maxL = Math.min(...vals);
    const unlP = upSlope > 0, unlL = upSlope < 0;
    const be = []; for (let i = 0; i < pts.length - 1; i++) { const a = vals[i], b = vals[i + 1]; if ((a < 0 && b >= 0) || (a >= 0 && b < 0)) { if (a === b) continue; const x = pts[i] + ((0 - a) / (b - a)) * (pts[i + 1] - pts[i]); if (x > 0) be.push(x); } }
    const net = L.reduce((m, l) => m - sg(l) * l.q * l.e, 0); // + = credit received, - = debit paid
    const G = { d: 0, g: 0, th: 0, vg: 0 }; for (const l of L) { const g = greeks(und, l, S, t); G.d += sg(l) * l.q * g.d; G.g += sg(l) * l.q * g.g; G.th += sg(l) * l.q * g.th; G.vg += sg(l) * l.q * g.vg; }
    const shortQ = L.reduce((m, l) => m + (l.side === "S" ? l.q : 0), 0);
    const funds = net < 0 && !shortQ ? -net : !unlL && isFinite(maxL) ? Math.max(-maxL, 0) + Math.max(0, -net) : Math.max(0, -net) + shortQ * S * 0.07;
    return { L, atExp, maxP, maxL, unlP, unlL, be, net, G, funds };
  }
  // value of the basket right now, for the T+0 line on the payoff chart
  const nowVal = (und, L, x, t) => L.reduce((m, l) => m + sg(l) * l.q * (NOpt.price(x, l.K, t, l.exp, ivOf(und, t), l.type).p - l.e), 0);

  // payoff chart: solid = at expiry (green above zero, red below), dashed = today, line = where the index is now
  function payoffSvg(und, A, S, t, em) {
    if (!A.L.length) return "";
    const W = 340, H = 140, pad = 6, r = Math.min(0.2, Math.max(0.025, (2.6 * em) / S)), x0 = S * (1 - r), x1 = S * (1 + r), n = 120;
    const xs = Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n), ye = xs.map(A.atExp), yn = xs.map((x) => nowVal(und, A.L, x, t));
    let lo = Math.min(0, ...ye, ...yn), hi = Math.max(0, ...ye, ...yn); if (hi - lo < 1) hi = lo + 1; const padY = (hi - lo) * 0.08; lo -= padY; hi += padY;
    const X = (x) => pad + ((x - x0) / (x1 - x0)) * (W - 2 * pad), Y = (y) => pad + ((hi - y) / (hi - lo)) * (H - 2 * pad), z = Y(0);
    const line = (ys) => ys.map((y, i) => `${i ? "L" : "M"}${X(xs[i]).toFixed(1)},${Y(y).toFixed(1)}`).join("");
    const area = `${line(ye)}L${X(x1).toFixed(1)},${z.toFixed(1)}L${X(x0).toFixed(1)},${z.toFixed(1)}Z`, id = "pf" + Math.random().toString(36).slice(2, 7);
    const sx = X(Math.min(x1, Math.max(x0, S)));
    return `<svg class="bk-pay" viewBox="0 0 ${W} ${H + 16}" preserveAspectRatio="none" role="img" aria-label="Payoff chart">
      <defs><clipPath id="${id}u"><rect x="0" y="0" width="${W}" height="${z}"/></clipPath><clipPath id="${id}d"><rect x="0" y="${z}" width="${W}" height="${H}"/></clipPath>
        <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22c55e" stop-opacity=".45"/><stop offset="1" stop-color="#22c55e" stop-opacity=".04"/></linearGradient>
        <linearGradient id="${id}r" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f05252" stop-opacity=".45"/><stop offset="1" stop-color="#f05252" stop-opacity=".04"/></linearGradient></defs>
      <path d="${area}" fill="url(#${id}g)" clip-path="url(#${id}u)"/><path d="${area}" fill="url(#${id}r)" clip-path="url(#${id}d)"/>
      <line x1="0" x2="${W}" y1="${z}" y2="${z}" stroke="rgba(226,232,240,.25)" stroke-width="1"/>
      <path d="${line(yn)}" fill="none" stroke="#7dd3fc" stroke-width="1.4" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>
      <path d="${line(ye)}" fill="none" stroke="#e2e8f0" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
      ${A.be.filter((b) => b > x0 && b < x1).map((b) => `<line x1="${X(b)}" x2="${X(b)}" y1="${z - 5}" y2="${z + 5}" stroke="#c4b5fd" stroke-width="2"/>`).join("")}
      <line x1="${sx}" x2="${sx}" y1="${pad}" y2="${H - pad}" stroke="#facc15" stroke-width="1.2" stroke-dasharray="2 3"/><circle cx="${sx}" cy="${Y(nowVal(und, A.L, S, t))}" r="3.5" fill="#facc15"/>
      <text x="${pad}" y="${H + 12}" class="ax">${pt(x0)}</text><text x="${sx}" y="${H + 12}" class="ax" text-anchor="middle">${pt(S)}</text><text x="${W - pad}" y="${H + 12}" class="ax" text-anchor="end">${pt(x1)}</text></svg>
      <div class="bk-leg-key"><span><i class="e"></i>At expiry</span><span><i class="n"></i>Today</span><span><i class="s"></i>Index now</span>${A.be.length ? `<span><i class="b"></i>Breakeven</span>` : ""}</div>`;
  }
  const money = (v, unl) => (unl ? "Unlimited" : N.srs(v));
  function summary(A) {
    return `<div class="bk-sum">
      <div><small>${A.net >= 0 ? "Net credit" : "Net debit"}</small><b class="${A.net >= 0 ? "pos" : ""}">${N.rs(Math.abs(A.net))}</b></div>
      <div><small>Max profit</small><b class="pos">${money(A.maxP, A.unlP)}</b></div>
      <div><small>Max loss</small><b class="neg">${money(A.maxL, A.unlL)}</b></div>
      <div><small>Breakeven${A.be.length > 1 ? "s" : ""}</small><b>${A.be.length ? A.be.map(pt).join(" · ") : "-"}</b></div>
      <div><small>Delta</small><b>${A.G.d >= 0 ? "+" : ""}${A.G.d.toFixed(1)}</b></div>
      <div><small>Theta / day</small><b class="${N.cls(A.G.th)}">${N.srs(A.G.th)}</b></div>
      <div><small>Vega (1% IV)</small><b class="${N.cls(A.G.vg)}">${N.srs(A.G.vg)}</b></div>
      <div><small>Funds needed ≈</small><b>${N.rs(A.funds)}</b></div></div>`;
  }

  // mark the option chain like a broker's: a leg you buy turns its price green with +lots, a leg you sell turns red with -lots
  function markChain(root, legs, exp) {
    if (!root) return; const net = {};
    for (const l of legs) if (l.exp === exp && (l.open === undefined || l.open)) { const k = l.K + l.type; net[k] = (net[k] || 0) + sg(l) * l.lots; }
    root.querySelectorAll(".px button[data-k][data-t], td.ltp[data-k][data-t]").forEach((b) => {
      const k = b.dataset.k + b.dataset.t, has = Object.prototype.hasOwnProperty.call(net, k), n = has ? net[k] : 0;
      let i = b.querySelector("i.lot"); b.classList.toggle("lb-b", has && n > 0); b.classList.toggle("lb-s", has && n < 0); b.classList.toggle("lb-0", has && n === 0);
      if (!has) { i && i.remove(); b.removeAttribute("aria-description"); return; }
      if (!i) { i = document.createElement("i"); i.className = "lot"; b.appendChild(i); }
      i.textContent = n > 0 ? "+" + n : n < 0 ? "\u2212" + -n : "0"; b.setAttribute("aria-description", n > 0 ? `Bought ${n} lot${n > 1 ? "s" : ""}` : n < 0 ? `Sold ${-n} lot${n < -1 ? "s" : ""}` : "Bought and sold");
    });
  }
  Bk.mark = markChain;
  // ---------------- the basket tray under the option chain ----------------
  Bk.add = (ctx, K, type) => {
    if (Bk.legs.length >= MAXL) return N.toast(`A basket holds up to ${MAXL} legs.`, "err");
    const ex = Bk.legs.find((l) => l.K === K && l.type === type && l.exp === ctx.exp && l.side === Bk.side);
    if (ex) ex.lots++; else Bk.legs.push({ id: nid++, side: Bk.side, type, K, exp: ctx.exp, lots: 1 });
    N.toast(`${Bk.side === "B" ? "Buy" : "Sell"} ${K} ${type} added to the basket`, "ok"); draw();
  };
  let trayEl = null, trayCtx = null;
  Bk.tray = (box, ctx) => {
    const key = ctx.und + "|" + ctx.day; if (Bk.key !== key) { Bk.legs = []; Bk.key = key; }
    trayEl = box; trayCtx = ctx; draw();
  };
  function draw() {
    const box = trayEl, ctx = trayCtx; if (!box || !box.isConnected) return;
    const live = X && !X.over && X.legs.some((l) => l.open);
    const A = analyse(ctx.und, Bk.legs, ctx.lot, ctx.S, ctx.t), em = ctx.S * ctx.iv * Math.sqrt(Math.max((ctx.exp - ctx.t) / 864e5, 0.05) / 365);
    box.innerHTML = `<div class="bk-tray">
      ${live ? `<button class="bk-resume" id="bkRes"><span>🧺 Your ${N.esc(X.name)} is still running</span><b class="${N.cls(mtm())}">${N.srs(mtm())}</b><em>Resume ›</em></button>` : ""}
      <div class="bk-head"><div><div class="k">Basket · ${N.esc(nameOf(ctx, Bk.legs))}</div><div class="note">Pick a ready-made strategy, or tap prices in the chain above to add legs.</div></div>
        <div class="bs mini ${Bk.side === "B" ? "buy" : "sell"}" title="Side for the next leg you tap"><button data-sd="B">BUY</button><button data-sd="S">SELL</button></div></div>
      <div class="bk-tpl">${TPL.map(([id, n, d]) => `<button class="bk-t" data-tp="${id}"><b>${n}</b><small>${d}</small></button>`).join("")}</div>
      ${Bk.legs.length ? `<div class="bk-legs">${Bk.legs.map((l) => `<div class="bk-leg ${l.side === "B" ? "b" : "s"}">
          <button class="bk-sd" data-flip="${l.id}" title="Switch buy / sell">${l.side}</button>
          <div class="bk-nm"><b class="${l.type === "CE" ? "tag-ce" : "tag-pe"}">${short(l)}</b><small>${NOpt.expName(l.exp)} · ${N.px(optPx(ctx.und, l, ctx.S, ctx.t))}</small></div>
          <div class="stepper sm"><button data-lq="${l.id}" data-d="-1" aria-label="One lot less">−</button><span>${l.lots} lot${l.lots > 1 ? "s" : ""}</span><button data-lq="${l.id}" data-d="1" aria-label="One lot more">+</button></div>
          <button class="bk-x" data-rm="${l.id}" aria-label="Remove leg">✕</button></div>`).join("")}</div>
        ${summary(A)}<div class="bk-payw">${payoffSvg(ctx.und, A, ctx.S, ctx.t, em)}</div>
        <div class="bk-go"><button class="btn primary big" id="bkNow">⚡ Place basket at 9:15 open</button><button class="btn" id="bkLater">Start the day, place it later</button><button class="btn sm ghost" id="bkClr">Clear</button></div>
        <p class="note">All legs fill together at the prices shown. Funds needed is a rough guide, not an exchange margin.</p>`
      : `<div class="bk-emptyl">Your basket is empty. Tap a strategy above, or set BUY / SELL and tap any price in the chain.</div>`}
    </div>`;
    const rs = $("#bkRes", box); rs && (rs.onclick = () => App.go("basket"));
    $$("[data-sd]", box).forEach((b) => (b.onclick = () => { Bk.side = b.dataset.sd; draw(); }));
    $$("[data-tp]", box).forEach((b) => (b.onclick = () => { const T = TPL.find((x) => x[0] === b.dataset.tp), w = wing(ctx);
      Bk.legs = T[3](w).map(([side, type, o]) => ({ id: nid++, side, type, K: ctx.atm + o * ctx.step, exp: ctx.exp, lots: 1 })); draw();
      requestAnimationFrame(() => { const s = $(".bk-sum", box); s && s.scrollIntoView({ behavior: "smooth", block: "center" }); }); }));
    $$("[data-flip]", box).forEach((b) => (b.onclick = () => { const l = Bk.legs.find((x) => x.id === +b.dataset.flip); l.side = l.side === "B" ? "S" : "B"; draw(); }));
    $$("[data-lq]", box).forEach((b) => (b.onclick = () => { const l = Bk.legs.find((x) => x.id === +b.dataset.lq); l.lots = Math.max(1, Math.min(50, l.lots + +b.dataset.d)); draw(); }));
    $$("[data-rm]", box).forEach((b) => (b.onclick = () => { Bk.legs = Bk.legs.filter((x) => x.id !== +b.dataset.rm); draw(); }));
    const go = (now) => App.go("basket", { ctx: { ...ctx }, legs: Bk.legs.map((l) => ({ ...l })), now });
    const a = $("#bkNow", box); a && (a.onclick = () => go(true));
    const b2 = $("#bkLater", box); b2 && (b2.onclick = () => go(false));
    const c = $("#bkClr", box); c && (c.onclick = () => { Bk.legs = []; draw(); });
    // a leg outside the strikes on screen: redraw the chain wider so every leg shows (the chain caps at 15 a side)
    const need = Bk.legs.filter((l) => l.exp === ctx.exp).reduce((m, l) => Math.max(m, Math.ceil(Math.abs(l.K - ctx.atm) / ctx.step)), 0);
    if (ctx.redraw && ctx.span != null && need > ctx.span && ctx.span < 15) return ctx.redraw();
    markChain(box.closest(".pl-chain") || box.parentElement, Bk.legs, ctx.exp);
  }

  // ---------------- basket orders in Live ----------------
  // the same basket, on today's live chain: legs go in at today's prices and every leg is placed as a paper order at once.
  // Positions then show in "Your option positions" like any other option trade. ctx = {und, exp, S, t, lot, step, atm, iv, px(K,type), redraw}
  const LV = (Bk.lv = { legs: [], side: "B", key: "" });
  Bk.liveAdd = (ctx, K, type, side) => {
    if (LV.legs.length >= MAXL) return N.toast(`A basket holds up to ${MAXL} legs.`, "err");
    const sd = side || LV.side, ex = LV.legs.find((l) => l.K === K && l.type === type && l.exp === ctx.exp && l.side === sd);
    if (ex) ex.lots++; else LV.legs.push({ id: nid++, side: sd, type, K, exp: ctx.exp, lots: 1 });
    N.toast(`${sd === "B" ? "Buy" : "Sell"} ${K} ${type} added to the basket`, "ok"); liveDraw();
  };
  let lvBox = null, lvCtx = null;
  Bk.liveTray = (box, ctx) => { const key = ctx.und; if (LV.key !== key) { LV.legs = []; LV.key = key; } lvBox = box; lvCtx = ctx; liveDraw(); };
  Bk.liveRefresh = (ctx) => { if (lvCtx && ctx && lvCtx.und === ctx.und && lvCtx.exp === ctx.exp && lvBox && lvBox.isConnected) { lvCtx = ctx; liveDraw(true); } };
  function liveDraw(quiet) {
    const box = lvBox, ctx = lvCtx; if (!box || !box.isConnected) return;
    const legs = LV.legs.map((l) => ({ ...l, entry: ctx.px(l.K, l.type) }));
    const A = analyse(ctx.und, legs, ctx.lot, ctx.S, ctx.t), em = ctx.S * ctx.iv * Math.sqrt(Math.max((ctx.exp - ctx.t) / 864e5, 0.05) / 365);
    if (quiet) { const s = $(".bk-sum", box), p = $(".bk-payw", box); if (s && LV.legs.length) { s.outerHTML = summary(A); p.innerHTML = payoffSvg(ctx.und, A, ctx.S, ctx.t, em); $$("[data-lp]", box).forEach((x) => { const l = LV.legs.find((y) => y.id === +x.dataset.lp); if (l) x.textContent = N.px(ctx.px(l.K, l.type)); }); } return; }
    box.innerHTML = `<div class="bk-tray bk-live">
      <div class="bk-head"><div><div class="k">Basket · ${N.esc(nameOf(ctx, LV.legs))}</div><div class="note">Pick a ready-made strategy, or set BUY / SELL and tap prices in the chain above.</div></div>
        <div class="bs mini ${LV.side === "B" ? "buy" : "sell"}" title="Side for the next leg you tap"><button data-sd="B">BUY</button><button data-sd="S">SELL</button></div></div>
      <div class="bk-tpl">${TPL.map(([id, n, d]) => `<button class="bk-t" data-tp="${id}"><b>${n}</b><small>${d}</small></button>`).join("")}</div>
      ${LV.legs.length ? `<div class="bk-legs">${LV.legs.map((l) => `<div class="bk-leg ${l.side === "B" ? "b" : "s"}">
          <button class="bk-sd" data-flip="${l.id}" title="Switch buy / sell">${l.side}</button>
          <div class="bk-nm"><b class="${l.type === "CE" ? "tag-ce" : "tag-pe"}">${short(l)}</b><small>${NOpt.expName(l.exp)} · <span data-lp="${l.id}">${N.px(ctx.px(l.K, l.type))}</span></small></div>
          <div class="stepper sm"><button data-lq="${l.id}" data-d="-1" aria-label="One lot less">−</button><span>${l.lots} lot${l.lots > 1 ? "s" : ""}</span><button data-lq="${l.id}" data-d="1" aria-label="One lot more">+</button></div>
          <button class="bk-x" data-rm="${l.id}" aria-label="Remove leg">✕</button></div>`).join("")}</div>
        ${summary(A)}<div class="bk-payw">${payoffSvg(ctx.und, A, ctx.S, ctx.t, em)}</div>
        <div class="bk-go"><button class="btn primary big" id="lvGo">⚡ ${Feed.status().open ? "Place all legs now" : "Place all legs (AMO)"}</button><button class="btn sm ghost" id="lvClr">Clear</button></div>
        <p class="note">Every leg is placed at once as a paper market order (intraday). Exit legs one by one under "Your option positions". Funds needed is a rough guide, not an exchange margin.</p>`
      : `<div class="bk-emptyl">Your basket is empty. Tap a strategy above, or set BUY / SELL and tap any price in the chain.</div>`}</div>`;
    $$("[data-sd]", box).forEach((b) => (b.onclick = () => { LV.side = b.dataset.sd; liveDraw(); }));
    $$("[data-tp]", box).forEach((b) => (b.onclick = () => { const T = TPL.find((x) => x[0] === b.dataset.tp), w = wing(ctx);
      LV.legs = T[3](w).map(([side, type, o]) => ({ id: nid++, side, type, K: ctx.atm + o * ctx.step, exp: ctx.exp, lots: 1 })); liveDraw();
      requestAnimationFrame(() => { const s = $(".bk-sum", box); s && s.scrollIntoView({ behavior: "smooth", block: "center" }); }); }));
    $$("[data-flip]", box).forEach((b) => (b.onclick = () => { const l = LV.legs.find((x) => x.id === +b.dataset.flip); l.side = l.side === "B" ? "S" : "B"; liveDraw(); }));
    $$("[data-lq]", box).forEach((b) => (b.onclick = () => { const l = LV.legs.find((x) => x.id === +b.dataset.lq); l.lots = Math.max(1, Math.min(50, l.lots + +b.dataset.d)); liveDraw(); }));
    $$("[data-rm]", box).forEach((b) => (b.onclick = () => { LV.legs = LV.legs.filter((x) => x.id !== +b.dataset.rm); liveDraw(); }));
    const c = $("#lvClr", box); c && (c.onclick = () => { LV.legs = []; liveDraw(); });
    const g = $("#lvGo", box); g && (g.onclick = () => Learn.gate(() => {
      // buys first, then sells, so a hedged strategy never sits as a naked short even for a moment
      const order = LV.legs.slice().sort((a, b) => (a.side === b.side ? 0 : a.side === "B" ? -1 : 1)); let ok = 0;
      for (const l of order) { const sym = Opt.reg(ctx.und, l.K, l.type, l.exp), o = Acct.place({ sym, side: l.side, qty: l.lots * ctx.lot, type: "MKT", product: "MIS" }); if (o) ok++; }
      if (ok === order.length) { N.toast(`${Feed.status().open ? "" : "AMO placed · "}${nameOf(ctx, LV.legs)}: ${ok} leg${ok > 1 ? "s" : ""} placed`, "ok"); LV.legs = []; }
      else N.toast(`${ok} of ${order.length} legs placed. Check funds and your positions.`, "err");
      ctx.redraw && ctx.redraw(); }));
    const need = LV.legs.filter((l) => l.exp === ctx.exp).reduce((m, l) => Math.max(m, Math.ceil(Math.abs(l.K - ctx.atm) / ctx.step)), 0);
    if (ctx.widen && need > ctx.span) return ctx.widen(need);
    markChain(ctx.chain && ctx.chain(), LV.legs, ctx.exp);
  }

  // ---------------- the replay of a basket ----------------
  let X = null, el = null, chart = null, raf = 0, payT = 0;
  const TFS = [[1, "1m"], [3, "3m"], [5, "5m"], [15, "15m"]];
  Bk.live = () => !!(X && !X.over && X.legs.some((l) => l.open));
  App.register("basket", {
    mount(root) { el = root; },
    show(arg) {
      if (arg && arg.ctx) { begin(arg).catch((e) => { N.toast(e.message, "err"); App.go("practice"); }); return; }
      if (!X) { el.innerHTML = `<div class="card bt-empty"><div class="emo-big">🧺</div><h2>No basket running</h2><p class="note">Build one on any past day's option chain in Practice.</p><button class="btn primary" id="bkP">Open Practice</button></div>`; $("#bkP", el).onclick = () => App.go("practice"); return; }
      chart && chart.resize(); render();
    },
    hide() { if (X) { X.playing = false; syncPlay(); } },
  });
  const path4 = (b) => (b.c >= b.o ? [b.o, b.l, b.h, b.c] : [b.o, b.h, b.l, b.c]);
  const bucket = (t, tf) => { const day = Math.floor(t / 864e5) * 864e5, m = (t - day) / 6e4 - 555; return day + (555 + Math.floor(m / tf) * tf) * 6e4; };
  const curS = () => X.px || X.base[Math.min(X.ci, X.to)].o, curT = () => X.t || X.base[Math.min(X.ci, X.to)].t;
  const openLegs = () => X.legs.filter((l) => l.open);
  function mtm() { if (!X) return 0; const S = curS(), t = curT(); let v = X.real - X.fees; for (const l of openLegs()) v += sg(l) * l.q * (optPx(X.und, l, S, t) - l.entry); return v; }

  async function begin(arg) {
    stop(); if (chart) { chart.destroy(); chart = null; }
    const ctx = arg.ctx, und = ctx.und, L = Ent.dayList(und), i = L.indexOf(ctx.day);
    if (i < 0) throw new Error("That day isn't available. Pick another day.");
    const prev = L.slice(Math.max(0, i - 1), i).filter((d) => Ent.dayOpen(und, d)), need = [...prev, ctx.day];
    el.innerHTML = `<div class="empty big"><div class="spin"></div>Loading ${N.fmtDate(N.dayMs(ctx.day), true)}…</div>`;
    if (need.some((d) => !N.intraLoaded(und, d))) await Ent.loadDays(und, need);
    const base = N.intra(und, need[0], ctx.day), from = base.findIndex((b) => N.ymd(b.t) === ctx.day);
    if (from < 0) throw new Error("No minute data for that day.");
    const exp = Math.max(...arg.legs.map((l) => l.exp));
    X = { ctx, und, lot: ctx.lot, base, from, to: base.length - 1, ci: from, k: 0, day: ctx.day, exp, tf: N.load("bktf", 3), speed: N.load("pspeed", 2), playing: false,
      legs: [], ready: arg.legs.map((l) => ({ ...l })), name: nameOf(ctx, arg.legs), real: 0, fees: 0, sl: null, tp: null, best: 0, worst: 0, path: [], bar: null, placedAt: null, over: false, v: 0, disp: [], snap: null, fresh: false };
    X.disp = N.aggregate(base.slice(0, from), X.tf);
    ui();
    if (arg.now) place(X.ready, "Placed at the 9:15 open");
    else coach("The market opens at 9:15. Press PLAY, watch, and tap Place basket when you like the price.");
    X.playing = true; syncPlay(); render(); loop();
  }
  function ui() {
    el.innerHTML = `<div class="p-run bk-run">
      <div class="p-bar card"><button class="btn sm ghost" id="bkBack">← Option chain</button>
        <div class="p-title"><b>${N.esc(X.name)}</b> <span class="tfb" id="bkTf"></span> <span id="bkDate"></span> <span class="clock" id="bkClock"></span></div>
        <div class="seg sm tfseg" id="bkTfs">${TFS.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join("")}</div></div>
      <div class="p-prog"><i id="bkProg"></i></div>
      <div class="p-main"><div class="p-left">
        <div class="bk-play" role="toolbar" aria-label="Replay controls"><div class="ctrl"><button class="btn pbtn play" id="bkPlay"></button><button class="btn pbtn next" id="bkStep">${ICO.next}<span>NEXT</span></button><button class="btn pbtn stopb" id="bkStop">${ICO.stop}<span>STOP</span></button></div>
          <div class="spdw"><span class="spdl">Speed</span><div class="seg sm" id="bkSpd">${[1, 2, 5, 10, 30].map((s) => `<button data-s="${s}">${s}x</button>`).join("")}</div></div></div>
        <div class="chartbox card"><div class="chart" id="bkChart"></div><div class="chint" id="bkHint">${N.esc(X.und)} index, real minute candles. Violet lines are your breakevens at expiry.</div></div>
        <div class="card bk-dock"><div class="bk-dh"><b>Legs</b><span id="bkLegN"></span><div class="grow"></div><button class="btn sm" id="bkAdd">+ Add leg</button><button class="btn sm danger" id="bkExitAll">Exit all</button></div><div id="bkLegs"></div></div>
      </div>
      <aside class="p-side">
        <div class="card bk-pl"><div class="k">Strategy P&L</div><div class="big-v" id="bkMtm">₹0</div><div class="bk-mini"><span>Booked <b id="bkReal">₹0</b></span><span>Charges <b id="bkFee">₹0</b></span><span>Best <b class="pos" id="bkBest">₹0</b></span><span>Worst <b class="neg" id="bkWorst">₹0</b></span></div><div class="eqline" id="bkEq"></div></div>
        <div class="card"><div class="k">Greeks · whole basket</div><div class="gk-grid" id="bkGk"></div></div>
        <div class="card"><div class="k">Payoff</div><div id="bkPay"></div></div>
        <div class="card bk-risk"><div class="k">Basket stop loss and target</div>
          <label>Exit everything if the loss reaches ₹</label><input type="number" min="0" step="500" id="bkSl" placeholder="e.g. 5000">
          <label>Book everything if the profit reaches ₹</label><input type="number" min="0" step="500" id="bkTp" placeholder="e.g. 3000">
          <div class="chips" id="bkQuick"></div></div>
        <div class="card coach" id="bkCoach"><div class="k">🥷 Coach</div><div id="bkCoachMsg"></div></div>
      </aside></div></div>`;
    chart = new NChart($("#bkChart", el), { title: `${X.und} · basket`, bw: 7 });
    chart.setOverlays({ ema: [], vwap: true, st: false, rsi: false }); chart.setDrawKey("bk:" + X.und); chart.setBars(X.disp);
    $("#bkBack", el).onclick = () => history.length > 1 ? history.back() : App.go("practice");
    $("#bkPlay", el).onclick = () => { if (X.over) return; X.playing = !X.playing; syncPlay(); };
    $("#bkStep", el).onclick = () => { X.playing = false; syncPlay(); const ci = X.ci; let g = 0; while (X.ci === ci && g++ < 10) if (!tick()) break; render(); };
    $("#bkStop", el).onclick = () => finish("Stopped", true);
    $$("#bkSpd button", el).forEach((b) => (b.onclick = () => { X.speed = +b.dataset.s; N.save("pspeed", X.speed); syncPlay(); }));
    $$("#bkTfs button", el).forEach((b) => (b.onclick = () => setTf(+b.dataset.v)));
    $("#bkExitAll", el).onclick = () => { if (!openLegs().length) return N.toast("No open legs"); exitAll("Manual exit"); };
    $("#bkAdd", el).onclick = addLegBox;
    const lv = (id, k) => { const i = $(id, el); i.onchange = () => { const v = +i.value; X[k] = v > 0 ? v : null; risk(); coach(X[k] ? `${k === "sl" ? "Stop loss" : "Target"} set for the whole basket at ${N.rs(X[k])}. Planning the exit before it's needed is what pros do.` : `Basket ${k === "sl" ? "stop loss" : "target"} removed.`); }; };
    lv("#bkSl", "sl"); lv("#bkTp", "tp");
    if (!Bk._key) { Bk._key = true; document.addEventListener("keydown", (e) => { if (App.cur !== "basket" || !X || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === "Space") { e.preventDefault(); if (!X.over) { X.playing = !X.playing; syncPlay(); } } if (e.code === "ArrowRight") $("#bkStep", el).click(); }); }
    syncTf(); legsTable(); risk();
  }
  function risk() {
    const q = $("#bkQuick", el); if (!q) return; const A = X.legs.length ? analyse(X.und, openLegs(), X.lot, curS(), curT()) : null;
    const ch = []; if (A && A.net > 0) ch.push(["sl", Math.round(A.net), "SL = 1× credit"], ["tp", Math.round(A.net * 0.5), "Target = 50% of credit"]);
    else if (A && A.net < 0) ch.push(["sl", Math.round(-A.net * 0.5), "SL = half the debit"], ["tp", Math.round(-A.net), "Target = 1× debit"]);
    q.innerHTML = ch.map(([k, v, t]) => `<button class="chip" data-k="${k}" data-v="${v}">${t}</button>`).join("");
    $$("button", q).forEach((b) => (b.onclick = () => { const i = $(b.dataset.k === "sl" ? "#bkSl" : "#bkTp", el); i.value = b.dataset.v; i.onchange(); }));
    $("#bkSl", el).value = X.sl || ""; $("#bkTp", el).value = X.tp || "";
  }
  function syncPlay() { const b = el && $("#bkPlay", el); if (!b || !X) return; b.innerHTML = X.playing ? ICO.pause + "<span>PAUSE</span>" : ICO.play + "<span>PLAY</span>"; b.className = "btn pbtn " + (X.playing ? "pause" : "play"); b.disabled = X.over;
    $$("#bkSpd button", el).forEach((x) => x.classList.toggle("on", +x.dataset.s === X.speed)); }
  function syncTf() { $$("#bkTfs button", el).forEach((b) => b.classList.toggle("on", +b.dataset.v === X.tf)); $("#bkTf", el).textContent = X.tf + "m"; }
  function setTf(tf) { if (tf === X.tf) return; X.tf = tf; N.save("bktf", tf); const k = X.k; X.disp = N.aggregate(X.base.slice(0, X.ci), tf); X.snap = null; X.fresh = false; X.k = 0;
    for (let j = 0; j < k; j++) tick(true); chart.setBars(X.disp); syncTf(); render(); }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  function loop() {
    let last = performance.now(), acc = 0;
    const f = (now) => { raf = requestAnimationFrame(f); const dt = Math.min(0.25, (now - last) / 1000); last = now;
      if (!X || !X.playing || App.cur !== "basket") return;
      acc += dt * X.speed * 4; let n = 0; while (acc >= 1 && n < 400) { acc -= 1; n++; if (!tick()) break; } if (n) render(); };
    raf = requestAnimationFrame(f);
  }
  // one sub-tick (open → low/high → high/low → close of each real minute)
  function tick(quiet) {
    if (X.ci > X.to) { dayEnd(); return false; }
    const b = X.base[X.ci], P = path4(b), px = P[X.k], part = { t: b.t, o: b.o, h: Math.max(b.o, ...P.slice(0, X.k + 1)), l: Math.min(b.o, ...P.slice(0, X.k + 1)), c: px, v: 0 };
    const D = X.disp; if (X.snap) D[D.length - 1] = X.snap; else if (X.fresh) D.pop();
    const key = bucket(b.t, X.tf), lastD = D[D.length - 1];
    if (lastD && lastD.t === key) { X.snap = { ...lastD }; X.fresh = false; D[D.length - 1] = { t: lastD.t, o: lastD.o, h: Math.max(lastD.h, part.h), l: Math.min(lastD.l, part.l), c: px, v: 0 }; }
    else { X.snap = null; X.fresh = true; D.push({ ...part, t: key }); }
    X.px = px; X.t = b.t;
    if (!quiet && openLegs().length) { const v = mtm(); X.best = Math.max(X.best, v); X.worst = Math.min(X.worst, v);
      const B = X.bar || (X.bar = [v, v, v]); B[0] = Math.min(B[0], v); B[1] = Math.max(B[1], v); B[2] = v;
      if (X.sl && v <= -X.sl) exitAll("Basket stop loss"); else if (X.tp && v >= X.tp) exitAll("Basket target"); }
    X.k++; if (X.k > 3) { X.k = 0; X.ci++; X.snap = null; X.fresh = false; if (!quiet && X.bar) { X.path.push(X.bar); X.bar = null; } }
    return true;
  }
  // ---- orders ----
  function place(legs, why) {
    const S = curS(), t = curT(); X.placedAt = X.placedAt == null ? X.ci : X.placedAt;
    for (const l of legs) { const e = optPx(X.und, l, S, t), q = l.lots * X.lot; X.fees += fee(e * q); X.legs.push({ ...l, id: nid++, q, entry: e, open: true, tIn: t, iIn: X.ci }); }
    X.ready = []; X.v++; legsTable(); risk(); lines();
    const A = analyse(X.und, openLegs(), X.lot, S, t);
    coach(`${why}. ${A.net >= 0 ? `You collected ${N.rs(A.net)} of premium: time decay (theta ${N.srs(A.G.th)} a day) works for you, a big move works against you.` : `You paid ${N.rs(-A.net)}: you need the index to move${A.unlP ? "" : " (or volatility to rise)"} before time decay eats it (theta ${N.srs(A.G.th)} a day).`}${X.sl ? "" : " Tip: set a basket stop loss on the right."}`, "ok");
    N.floatNum($("#bkMtm", el), "🧺 " + legs.length + " legs", "pos");
  }
  function exitLeg(l, why, price) {
    const S = curS(), t = curT(), p = price != null ? price : optPx(X.und, l, S, t);
    X.real += sg(l) * l.q * (p - l.entry); X.fees += fee(p * l.q); Object.assign(l, { open: false, exit: p, tOut: t, why });
    const pnl = sg(l) * l.q * (p - l.entry);
    window.Journal && Journal.add({ src: "Basket", sym: fullName(X.und, l), side: l.side, qty: l.q, entry: l.entry, exit: p, pnl, fees: fee(l.entry * l.q) + fee(p * l.q), sl: null, tp: null, tIn: l.tIn, tOut: t, reason: why, hadSL: !!X.sl });
    X.v++;
    if (!openLegs().length && X.legs.length) finish(why, false); else { legsTable(); lines(); }
  }
  function exitAll(why) { for (const l of openLegs()) exitLeg(l, why); }
  function dayEnd() {
    if (X.over || X.ending) return; X.playing = false; syncPlay();
    const today = N.ymd(X.base[X.to].t), S = X.base[X.to].c;
    // legs that expire today settle at their value at 3:30 (what's left above / below the strike)
    for (const l of openLegs()) if (N.ymd(l.exp) <= today) exitLeg(l, "Expiry", intr(l, S));
    if (X.over) return;
    if (!openLegs().length) { if (X.ready.length || !X.legs.length) return finish("Day over", true); return; }
    const L = Ent.dayList(X.und), nx = L.find((d) => d > today && d <= N.ymd(X.exp));
    X.ending = true; const m = N.modal(`<h2>🔔 3:30 PM · market closed</h2><p class="note">Your ${N.esc(X.name)} is still open at ${N.srs(mtm())}. ${nx ? `Expiry is ${N.fmtDate(X.exp, true)}. Hold overnight and the next day (${N.fmtDate(N.dayMs(nx), true)}) opens wherever the market gaps to, good or bad.` : "There is no later day to replay before expiry, so the basket will be squared off."}</p>
      <div class="two">${nx ? `<button class="btn primary" id="bkHold">Hold to ${N.fmtDay(N.dayMs(nx))}</button>` : ""}<button class="btn" id="bkSq">Square off all</button></div>`, { cls: "narrow", onClose: () => { if (X.ending) { X.ending = false; if (!X.over && X.ci > X.to) exitAll("Squared off at close"); } } });
    const sq = () => { X.ending = false; m.close(); exitAll("Squared off at close"); };
    $("#bkSq", m.el).onclick = sq;
    const hb = $("#bkHold", m.el); hb && (hb.onclick = async () => { X.ending = false; m.close(); try { if (!N.intraLoaded(X.und, nx)) await Ent.loadDays(X.und, [nx]); const add = N.intra(X.und, nx, nx); if (!add.length) throw new Error("No data for the next day");
      X.base = X.base.concat(add); X.to = X.base.length - 1; X.day = nx; coach("New day. Look at the gap at 9:15: that's the overnight risk sellers carry."); X.playing = true; syncPlay(); render(); } catch (e) { N.toast(e.message, "err"); exitAll("Squared off at close"); } });
  }
  function finish(why, squareOff) {
    if (X.over) return; if (squareOff) for (const l of openLegs()) exitLeg(l, why);
    if (X.over) return; X.over = true; X.playing = false; syncPlay(); if (X.bar) { X.path.push(X.bar); X.bar = null; }
    legsTable(); lines(); render();
    const net = X.real - X.fees, gross = X.real;
    if (!X.legs.length) { coach("You didn't place the basket. That's allowed: not trading is also a decision."); return; }
    const credit = X.legs.reduce((m, l) => m - sg(l) * l.q * l.entry, 0);
    window.Coach && Coach.add({ src: "Basket", sym: `${X.name} · ${X.und}`, side: credit >= 0 ? "S" : "B", qty: X.legs.length, entry: Math.abs(credit), exit: 0, pnl: gross, fees: X.fees, reason: why, hadSL: !!X.sl, sl0: X.sl, widened: 0, revenge: false,
      bars: X.path.length, tIn: X.legs[0].tIn, tOut: curT(), path: X.path.slice(), basket: { name: X.name, credit, legs: X.legs.length, best: X.best, worst: X.worst }, intr: true }, { pause: () => {} });
    const m = N.modal(`<div class="report bk-rep"><div class="k">Basket result · ${N.esc(X.name)} · ${N.esc(X.und)} · ${N.fmtDate(N.dayMs(X.ctx.day), true)}</div>
      <div class="rep-top"><div><div class="k">Net after charges</div><div class="big-v ${N.cls(net)}">${N.srs(net)}</div><div class="note">Best moment ${N.srs(X.best)} · worst ${N.srs(X.worst)} · charges ${N.rs(X.fees)} · closed by: ${N.esc(why)}</div></div></div>
      ${X.path.length > 2 ? `<div class="eqbig">${N.spark(X.path.map((p) => p[2]), 520, 90)}</div>` : ""}
      <table class="tbl"><tr><th class="l">Leg</th><th>Qty</th><th>Entry</th><th>Exit</th><th class="l">Closed by</th><th>P&L</th></tr>${X.legs.map((l) => `<tr><td class="l"><b class="${l.side === "B" ? "pos" : "neg"}">${l.side === "B" ? "BUY" : "SELL"}</b> ${fullName(X.und, l)}</td><td>${l.q}</td><td>${N.px(l.entry)}</td><td>${N.px(l.exit)}</td><td class="l">${N.esc(l.why)}</td><td class="${N.cls(sg(l) * l.q * (l.exit - l.entry))}">${N.srs(sg(l) * l.q * (l.exit - l.entry))}</td></tr>`).join("")}</table>
      <div class="two"><button class="btn primary" id="bkAgain">↻ Same basket, same day</button><button class="btn" id="bkNew">Build another basket</button><button class="btn ghost" id="bkKeep">Look at the chart</button></div></div>`, { cls: "wide" });
    const arg = { ctx: X.ctx, legs: X.legs.filter((l) => l.iIn === X.placedAt).map(({ id, side, type, K, exp, lots }) => ({ id, side, type, K, exp, lots })), now: X.placedAt === X.from };
    $("#bkAgain", m.el).onclick = () => { m.close(); begin(arg).catch((e) => N.toast(e.message, "err")); };
    $("#bkNew", m.el).onclick = () => { m.close(); App.go("practice"); };
    $("#bkKeep", m.el).onclick = () => m.close();
  }
  // add a leg in the middle of the day (adjustments, hedges): a small chain at the current minute
  function addLegBox() {
    if (X.over) return N.toast("This basket is closed. Build a new one from the chain.");
    const S = curS(), t = curT(), atm = NOpt.atmStrike(S, X.ctx.step), exps = Opt.exps(X.und, t, 2); let side = "B", ei = 0, lots = 1;
    const m = N.modal(`<h2>Add a leg · ${N.fmtTime(t)}</h2><div class="note">${N.esc(X.und)} ${N.px(S)}. The leg fills now at the price shown.</div><div id="bkAL"></div>`, { cls: "narrow" });
    const draw2 = () => { const exp = exps[ei], box = $("#bkAL", m.el), ks = []; for (let k = -6; k <= 6; k++) ks.push(atm + k * X.ctx.step);
      box.innerHTML = `<div class="bk-al-top"><div class="bs mini ${side === "B" ? "buy" : "sell"}"><button data-sd="B">BUY</button><button data-sd="S">SELL</button></div>
        <div class="seg sm">${exps.map((e, i) => `<button data-e="${i}" class="${i === ei ? "on" : ""}">${NOpt.expName(e)}</button>`).join("")}</div>
        <div class="stepper sm"><button data-l="-1">−</button><span>${lots} lot${lots > 1 ? "s" : ""}</span><button data-l="1">+</button></div></div>
        <div class="oc-tbl pl-oc oc-compact"><table><tr class="hd"><th class="ce">CALL</th><th>Strike</th><th class="pe">PUT</th></tr>${ks.map((K) => { const l = { K, exp }; return `<tr class="${K === atm ? "atm" : ""}"><td class="px ${K < S ? "itm" : ""}"><button data-k="${K}" data-t="CE">${N.px(optPx(X.und, { ...l, type: "CE" }, S, t))}</button></td><td class="k">${K}</td><td class="px ${K > S ? "itm" : ""}"><button data-k="${K}" data-t="PE">${N.px(optPx(X.und, { ...l, type: "PE" }, S, t))}</button></td></tr>`; }).join("")}</table></div>`;
      markChain(box, X.legs.concat(X.ready), exp);
      $$("[data-sd]", box).forEach((b) => (b.onclick = () => { side = b.dataset.sd; draw2(); }));
      $$("[data-e]", box).forEach((b) => (b.onclick = () => { ei = +b.dataset.e; draw2(); }));
      $$("[data-l]", box).forEach((b) => (b.onclick = () => { lots = Math.max(1, Math.min(50, lots + +b.dataset.l)); draw2(); }));
      $$(".px button", box).forEach((b) => (b.onclick = () => { if (openLegs().length + X.ready.length >= MAXL) return N.toast(`Up to ${MAXL} legs.`, "err");
        m.close(); place([{ side, type: b.dataset.t, K: +b.dataset.k, exp, lots }], `${side === "B" ? "Bought" : "Sold"} ${b.dataset.k} ${b.dataset.t}`); render(); })); };
    draw2();
  }
  // ---- drawing ----
  function legsTable() {
    const box = $("#bkLegs", el); if (!box) return; const S = curS(), t = curT();
    $("#bkLegN", el).textContent = X.legs.length ? `${openLegs().length} open of ${X.legs.length}` : "";
    if (!X.legs.length) { box.innerHTML = X.ready.length ? `<div class="bk-ready"><div class="note">Ready to place: ${X.ready.map((l) => `<b class="${l.side === "B" ? "pos" : "neg"}">${l.side === "B" ? "Buy" : "Sell"}</b> ${short(l)}${l.lots > 1 ? " ×" + l.lots : ""}`).join(", ")}</div><button class="btn primary big full" id="bkPlace">⚡ Place basket now</button></div>` : `<div class="empty">No legs yet. Tap + Add leg.</div>`;
      const pb = $("#bkPlace", box); pb && (pb.onclick = () => { if (X.over) return; place(X.ready, `Basket placed at ${N.fmtTime(curT())}`); render(); }); return; }
    box.innerHTML = `<div class="stbl"><table class="tbl bk-tbl"><tr><th class="l">Leg</th><th>Qty</th><th>Entry</th><th>LTP</th><th>Δ</th><th>θ/day</th><th>P&L</th><th></th></tr>
      ${X.legs.map((l) => `<tr class="${l.open ? "" : "closed"}" data-id="${l.id}"><td class="l"><b class="${l.side === "B" ? "pos" : "neg"}">${l.side}</b> <span class="${l.type === "CE" ? "tag-ce" : "tag-pe"}">${short(l)}</span><small> ${NOpt.expName(l.exp)}</small></td><td>${l.q}</td><td>${N.px(l.entry)}</td>
        <td data-f="ltp"></td><td data-f="d"></td><td data-f="th"></td><td data-f="pl"></td><td>${l.open ? `<button class="btn sm" data-x="${l.id}">Exit</button>` : `<small>${N.esc(l.why || "")}</small>`}</td></tr>`).join("")}</table></div>`;
    $$("[data-x]", box).forEach((b) => (b.onclick = () => { const l = X.legs.find((x) => x.id === +b.dataset.x); if (l && l.open) { exitLeg(l, "Manual exit"); render(); } }));
    vals(S, t);
  }
  function vals(S, t) {
    const box = $("#bkLegs", el); if (!box) return;
    for (const l of X.legs) { const r = box.querySelector(`tr[data-id="${l.id}"]`); if (!r) continue;
      const p = l.open ? optPx(X.und, l, S, t) : l.exit, g = l.open ? greeks(X.und, l, S, t) : null, pl = sg(l) * l.q * (p - l.entry);
      const set = (f, v, c) => { const c2 = r.querySelector(`[data-f="${f}"]`); if (c2.textContent !== v) c2.textContent = v; if (c != null) c2.className = c; };
      set("ltp", N.px(p)); set("d", g ? (sg(l) * l.q * g.d).toFixed(1) : "-"); set("th", g ? N.srs(sg(l) * l.q * g.th) : "-", g ? N.cls(sg(l) * g.th) : ""); set("pl", N.srs(pl), N.cls(pl)); }
  }
  function lines() {
    if (!chart || !X) return; const L = [], O = openLegs();
    if (O.length) { const A = analyse(X.und, O, X.lot, curS(), curT()); for (const b of A.be) L.push({ id: "be" + b, price: Math.round(b * 20) / 20, color: "#a78bfa", dash: true, label: `Breakeven ${pt(b)}` });
      for (const K of [...new Set(O.filter((l) => l.side === "S").map((l) => l.K))]) L.push({ id: "k" + K, price: K, color: "#64748b", dash: true, label: `Sold ${K}` }); }
    chart.setLines(L);
  }
  function render() {
    if (!X || !chart || !el.isConnected) return; const S = curS(), t = curT();
    chart.setBars(X.disp, true);
    $("#bkDate", el).textContent = "· " + N.fmtDate(t, true); $("#bkClock", el).textContent = N.fmtTime(t);
    const span = X.to - X.from + 1, dayStart = X.base.findIndex((b) => N.ymd(b.t) === N.ymd(X.base[Math.min(X.ci, X.to)].t)); $("#bkProg", el).style.width = Math.min(100, ((X.ci - Math.max(X.from, dayStart)) / Math.max(1, X.to - Math.max(X.from, dayStart) + 1)) * 100) + "%";
    const v = X.legs.length ? mtm() : 0, me = $("#bkMtm", el); me.textContent = N.srs(v); me.className = "big-v " + N.cls(v);
    $("#bkReal", el).textContent = N.srs(X.real); $("#bkFee", el).textContent = N.rs(X.fees); $("#bkBest", el).textContent = N.srs(X.best); $("#bkWorst", el).textContent = N.srs(X.worst);
    $("#bkEq", el).innerHTML = X.path.length > 2 ? N.spark(X.path.filter((_, i) => i % Math.ceil(X.path.length / 200) === 0).map((p) => p[2]).concat(v), 260, 40) : "";
    const O = openLegs(), G = { d: 0, g: 0, th: 0, vg: 0 }; for (const l of O) { const g = greeks(X.und, l, S, t); G.d += sg(l) * l.q * g.d; G.g += sg(l) * l.q * g.g; G.th += sg(l) * l.q * g.th; G.vg += sg(l) * l.q * g.vg; }
    const gh = `<div><small>Delta</small><b>${G.d >= 0 ? "+" : ""}${G.d.toFixed(1)}</b></div><div><small>Gamma</small><b>${G.g.toFixed(3)}</b></div><div><small>Theta /day</small><b class="${N.cls(G.th)}">${N.srs(G.th)}</b></div><div><small>Vega /1%</small><b class="${N.cls(G.vg)}">${N.srs(G.vg)}</b></div><div><small>IV</small><b>${(ivOf(X.und, t) * 100).toFixed(1)}%</b></div><div><small>Index</small><b>${N.px(S)}</b></div>`;
    const gk = $("#bkGk", el); if (gk._h !== gh) { gk._h = gh; gk.innerHTML = gh; }
    vals(S, t);
    const now = performance.now(); if (now - payT > 700) { payT = now; const pl = O.length ? O : X.ready.map((l) => ({ ...l })); const A = analyse(X.und, pl, X.lot, S, t), em = S * ivOf(X.und, t) * Math.sqrt(Math.max((X.exp - t) / 864e5, 0.05) / 365);
      $("#bkPay", el).innerHTML = pl.length ? payoffSvg(X.und, A, S, t, em) + summary(A) : `<div class="note">Place the basket to see its payoff.</div>`; lines(); }
  }
  function coach(msg, cls = "") { const c = el && $("#bkCoachMsg", el); if (!c) return; c.textContent = msg; const b = $("#bkCoach", el); b.className = "card coach " + cls; b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
  Bk._analyse = analyse; Bk._nameOf = nameOf; Bk._tpl = TPL;
})();

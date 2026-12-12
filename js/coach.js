// AI trade review: after every 3 practice trades, a short review of what went right, what went wrong, and how much more
// the same 3 trades would have made with a few simple rules (cut the loss early, lock in profit, skip revenge trades).
// It is rule-based and runs on the device: no data leaves the phone. Hindsight on prices already seen, education only.
(function () {
  const { $, $$ } = N;
  const EVERY = 3, KEEP = 60;
  const C = (window.Coach = {});
  const log = () => N.load("coachLog", []), reps = () => N.load("coachReports", []);
  const cnt = () => N.load("coachN", 0);
  C.left = () => EVERY - (cnt() % EVERY);

  C.add = (rec, opts = {}) => {
    const r = { ...rec, path: (rec.path || []).map((p) => p.map((v) => Math.round(v))), ts: Date.now() };
    const L = log(); L.push(r); N.save("coachLog", L.slice(-KEEP));
    const n = cnt() + 1; N.save("coachN", n);
    const cb = document.getElementById("plCoach"); cb && C.card(cb);
    if (n % EVERY) { const lft = EVERY - (n % EVERY); N.toast(`🤖 AI review in ${lft} more trade${lft > 1 ? "s" : ""}`); return; }
    const rep = analyse(L.slice(-EVERY), L);
    const R = reps(); R.push(rep); N.save("coachReports", R.slice(-20));
    opts.pause && opts.pause();
    setTimeout(() => show(rep, true), 450); // let the exit toast land first
  };

  // ------------ the rules ------------
  const net = (t) => t.pnl - (t.fees || 0);
  function unitOf(all) {
    const cap = N.CAPITAL || 1e6, wins = all.filter((t) => t.pnl > 0).map((t) => t.pnl);
    const avgW = wins.length ? wins.reduce((a, b) => a + b, 0) / wins.length : 0.004 * cap;
    return Math.round(Math.min(0.01 * cap, Math.max(0.0025 * cap, avgW)) / 50) * 50;
  }
  // replay the trade's own minute-by-minute P&L path with a rule; returns the P&L the rule would have produced
  function cutLoss(t, L) { if (t.pnl >= -L) return null; for (const [lo] of t.path) if (lo <= -L) return -L; return null; }
  function lockProfit(t, L) {
    // inside a minute we don't know if the low came before the high, so check the low against the best so far, then the close
    let best = 0; const hit = () => { const v = 0.5 * best; return v > t.pnl + 1 ? v : null; };
    for (const [lo, hi, c] of t.path) { if (best >= 0.5 * L && lo <= 0.5 * best) return hit(); best = Math.max(best, hi); if (best >= 0.5 * L && c <= 0.5 * best) return hit(); }
    return null;
  }
  function whatIf(t, L) {
    const opts = [];
    const c = cutLoss(t, L); if (c != null) opts.push({ k: "cut", gain: c - t.pnl, txt: `Exit at a fixed loss of ${N.rs(L)}` });
    const p = lockProfit(t, L); if (p != null) opts.push({ k: "lock", gain: p - t.pnl, txt: `Trail the stop to keep half of the best profit (${N.rs(p)})` });
    if (t.revenge && net(t) < 0) opts.push({ k: "skip", gain: -net(t), txt: "Skip this trade: it was taken right after a loss" });
    opts.sort((a, b) => b.gain - a.gain); return opts[0] && opts[0].gain >= 1 ? opts[0] : null;
  }
  function analyse(T, all) {
    const L = unitOf(all), nets = T.map(net), total = nets.reduce((a, b) => a + b, 0), fees = T.reduce((a, t) => a + (t.fees || 0), 0);
    const W = T.filter((t) => net(t) > 0), Ls = T.filter((t) => net(t) <= 0);
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const avgW = avg(W.map(net)), avgL = Math.abs(avg(Ls.map(net))), barsW = avg(W.map((t) => t.bars || 0)), barsL = avg(Ls.map((t) => t.bars || 0));
    const rows = T.map((t) => ({ sym: t.sym, src: t.src, side: t.side, net: Math.round(net(t)), best: Math.round(Math.max(0, ...t.path.map((p) => p[1]))), worst: Math.round(Math.min(0, ...t.path.map((p) => p[0]))), w: whatIf(t, L) }));
    const extra = Math.round(rows.reduce((a, r) => a + (r.w ? r.w.gain : 0), 0));
    const good = [], bad = [], tips = [];
    const noSL = T.filter((t) => !t.hadSL), wid = T.filter((t) => t.widened > 0), rev = T.filter((t) => t.revenge && net(t) < 0);
    const gaveBack = rows.filter((r) => r.best >= 0.5 * L && r.net < r.best * 0.3);
    if (noSL.length) { bad.push(`${noSL.length} of ${T.length} trades had no stop loss.`); tips.push(["Set the stop loss before you enter", `Decide where you're wrong first. With a ${N.rs(L)} stop, the worst trade here would have been capped.`]); }
    else good.push("Every trade had a stop loss. That alone keeps most accounts alive.");
    if (wid.length) { bad.push("You moved a stop loss further away during a trade."); tips.push(["Never widen a stop", "Move it only toward profit. Widening turns a small planned loss into a big one."]); }
    if (rev.length) { bad.push(`${rev.length === 1 ? "One trade was" : rev.length + " trades were"} taken right after a loss, and lost too.`); tips.push(["Pause after a loss", "Wait at least 3 candles before the next entry. Revenge trades are the most expensive ones."]); }
    if (gaveBack.length) { bad.push(`You were up ${N.rs(gaveBack[0].best)} in a trade and let most of it go.`); tips.push(["Lock in profit", `Once a trade is up ${N.rs(Math.round(L / 2))}, trail the stop to keep at least half of the best profit.`]); }
    else if (W.length && rows.some((r) => r.net > 0 && r.net >= r.best * 0.6)) good.push("You kept most of your profit when trades worked.");
    if (W.length && Ls.length && avgL > avgW * 1.2) { bad.push(`Your average loss (${N.rs(avgL)}) is bigger than your average win (${N.rs(avgW)}).`); tips.push(["Aim for wins bigger than losses", "Set targets at least 1.5 times your stop distance, so you can be wrong half the time and still make money."]); }
    else if (W.length && Ls.length && avgW >= avgL * 1.5) good.push("Your winners are bigger than your losers. That's the real edge.");
    if (W.length && Ls.length && barsL > barsW * 1.5 && barsL >= 5) { bad.push("You held losing trades longer than winning ones."); tips.push(["Cut losers fast, let winners run", "If a trade isn't working within your planned time, exit and look again."]); }
    if (fees > 0 && fees > Math.abs(T.reduce((a, t) => a + t.pnl, 0)) * 0.35 && fees > 200) { bad.push(`Charges took ${N.rs(fees)} of these 3 trades.`); tips.push(["Trade less, but better", "Every round trip costs brokerage and taxes. Wait for setups you'd really back."]); }
    if (W.length === T.length) good.push("3 out of 3 winners. Check it was the plan working, not luck.");
    else if (W.length >= 2) good.push(`${W.length} of ${T.length} trades were winners.`);
    if (!rev.length && T.length) good.push("No revenge trades: you stayed calm after losses.");
    if (Ls.length && Math.max(...Ls.map((t) => -net(t))) <= L * 1.05) good.push(`Losses stayed small (under ${N.rs(L)} each).`);
    if (!tips.length) tips.push(["Keep the same process", "Repeat what worked here over many more practice days before trusting it."]);
    let score = 70 + good.length * 8 - bad.length * 12 + (total > 0 ? 6 : -4); score = Math.max(5, Math.min(99, score));
    const grade = score >= 82 ? "A" : score >= 66 ? "B" : score >= 50 ? "C" : "D";
    return { ts: Date.now(), n: cnt(), L, total: Math.round(total), fees: Math.round(fees), extra, rows, good: good.slice(0, 4), bad: bad.slice(0, 4), tips: tips.slice(0, 3), score, grade };
  }

  // ------------ the review ------------
  function show(rep, fresh) {
    const after = rep.total + rep.extra, pct = rep.total ? (rep.extra / Math.abs(rep.total)) * 100 : 0;
    const ring = `<svg viewBox="0 0 80 80" class="cr-ring" aria-hidden="true"><circle cx="40" cy="40" r="34" class="bg"/><circle cx="40" cy="40" r="34" class="fg g${rep.grade}" stroke-dasharray="${(rep.score / 100) * 213.6} 213.6" transform="rotate(-90 40 40)"/></svg>`;
    const m = N.modal(`<div class="cr">
      <div class="cr-top"><div class="cr-grade">${ring}<b class="g${rep.grade}">${rep.grade}</b><small>${rep.score}/100</small></div>
        <div><div class="cr-kick">🤖 AI trade review · last ${rep.rows.length} trades</div>
          <div class="cr-hero">${rep.extra > 0 ? `With a few simple rules you'd have made <b class="pos">+${N.rs(rep.extra)}</b> more` : "Nothing to fix in hindsight on these trades"}</div>
          <div class="note">You made <b class="${N.cls(rep.total)}">${N.srs(rep.total)}</b> after charges.${rep.extra > 0 ? ` The same trades with these rules: <b class="${N.cls(after)}">${N.srs(after)}</b>${rep.total && rep.total > 0 ? ` (${Math.round(pct)}% more)` : ""}.` : ""}</div></div></div>
      <div class="cr-trades">${rep.rows.map((r, i) => `<div class="cr-t"><div class="cr-tn"><span class="n">${i + 1}</span><div><b>${N.esc(r.sym || "")}</b><small>${N.esc(r.src || "")} · best ${N.srs(r.best)} · worst ${N.srs(r.worst)}</small></div><b class="${N.cls(r.net)}">${N.srs(r.net)}</b></div>
        ${r.w ? `<div class="cr-w">💡 ${N.esc(r.w.txt)} <b class="pos">+${N.rs(r.w.gain)}</b></div>` : `<div class="cr-w ok">✓ Handled well</div>`}</div>`).join("")}</div>
      <div class="cr-cols">${rep.good.length ? `<div class="cr-box good"><div class="k">What you did well</div>${rep.good.map((x) => `<p>✅ ${N.esc(x)}</p>`).join("")}</div>` : ""}
        ${rep.bad.length ? `<div class="cr-box bad"><div class="k">What cost you</div>${rep.bad.map((x) => `<p>⚠️ ${N.esc(x)}</p>`).join("")}</div>` : ""}</div>
      <div class="cr-box tips"><div class="k">Try this next</div>${rep.tips.map(([h, p], i) => `<div class="cr-tip"><span>${i + 1}</span><div><b>${N.esc(h)}</b><p>${N.esc(p)}</p></div></div>`).join("")}</div>
      <div class="cr-disc"><b>Please read:</b> this review is automated and rule-based, and it runs on your device. The "would have made" numbers use hindsight on prices you already saw, so real results would differ. It is for learning only and is not investment advice. Test any change over many practice sessions before you use it with real money. Trading options carries a high risk of loss.</div>
      <div class="two"><button class="btn primary" id="crGo">${fresh ? "Got it, keep practising" : "Close"}</button>${reps().length > 1 ? `<button class="btn ghost" id="crPast">Past reviews</button>` : ""}</div></div>`, { cls: "wide cr-modal" });
    $("#crGo", m.el).onclick = () => m.close();
    const pb = $("#crPast", m.el); pb && (pb.onclick = () => { m.close(); past(); });
  }
  function past() {
    const R = reps().slice().reverse();
    const m = N.modal(`<h2>🤖 Past AI reviews</h2><div class="cr-past">${R.map((r, i) => `<button class="cr-p" data-i="${i}"><b class="g${r.grade}">${r.grade}</b><div><span>${N.fmtDate(r.ts, true)}</span><small>${N.srs(r.total)} after charges${r.extra > 0 ? ` · +${N.rs(r.extra)} possible` : ""}</small></div><em>›</em></button>`).join("") || `<div class="empty">No reviews yet.</div>`}</div>`, { cls: "narrow" });
    $$("[data-i]", m.el).forEach((b) => (b.onclick = () => { m.close(); show(R[+b.dataset.i], false); }));
  }
  C.past = past;
  // the small card on the Practice page
  C.card = (box) => {
    if (!box) return; const lft = C.left(), n = reps().length, done = EVERY - lft;
    box.innerHTML = `<div class="card cr-card"><div class="cr-cic">🤖</div><div class="grow"><b>AI trade review</b><small>${n ? `Next review in ${lft} trade${lft > 1 ? "s" : ""}.` : `After every ${EVERY} trades you get a review with what to improve.`}</small>
      <div class="cr-dots">${Array.from({ length: EVERY }, (_, i) => `<i class="${i < done ? "on" : ""}"></i>`).join("")}</div></div>${n ? `<button class="btn sm" id="crOpen">Last review</button>` : ""}</div>`;
    const b = $("#crOpen", box); b && (b.onclick = () => { const R = reps(); show(R[R.length - 1], false); });
  };
  C._analyse = analyse;
})();

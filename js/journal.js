// Trade journal + P&L analytics. Every closed trade (live paper trades, options, replays) lands here.
(function () {
  const { $, $$ } = N;
  const J = (window.Journal = { list: N.load("journal", []) });
  const save = () => N.save("journal", J.list.slice(0, 5000));
  // t: {src, sym, side, qty, entry, exit, pnl, fees, sl, tp, tIn, tOut, reason, hadSL}
  J.add = (t) => {
    if (!Number.isFinite(t.pnl)) t.pnl = (t.exit - t.entry) * t.qty * (t.side === "S" ? -1 : 1);
    if (t.hadSL == null) t.hadSL = t.sl0 != null || t.sl != null;
    const risk = t.sl != null ? Math.abs(t.entry - t.sl) * t.qty : null, plan = t.sl != null && t.tp != null ? Math.abs(t.tp - t.entry) / Math.max(1e-9, Math.abs(t.entry - t.sl)) : null;
    J.list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...t, net: t.pnl - (t.fees || 0), R: risk ? t.pnl / risk : null, plannedRR: plan, note: "" });
    save(); if (App.cur === "journal" && J.redraw) J.redraw();
  };

  function stats(L) {
    const n = L.length, w = L.filter((t) => t.net > 0), l = L.filter((t) => t.net <= 0);
    const gw = w.reduce((m, t) => m + t.net, 0), gl = -l.reduce((m, t) => m + t.net, 0), net = gw - gl;
    let eq = 0, peak = 0, dd = 0, cw = 0, cl = 0, mw = 0, ml = 0; const curve = [0];
    for (const t of L.slice().reverse()) { eq += t.net; curve.push(eq); peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq);
      if (t.net > 0) { cw++; cl = 0; } else { cl++; cw = 0; } mw = Math.max(mw, cw); ml = Math.max(ml, cl); }
    const avgW = w.length ? gw / w.length : 0, avgL = l.length ? gl / l.length : 0, Rs = L.filter((t) => t.R != null), pl = L.filter((t) => t.plannedRR != null);
    const hold = L.filter((t) => t.tIn && t.tOut).map((t) => t.tOut - t.tIn);
    return { n, wins: w.length, losses: l.length, win: n ? (w.length / n) * 100 : 0, net, gw, gl, avgW, avgL, rr: avgL ? avgW / avgL : 0, exp: n ? net / n : 0,
      pf: gl ? gw / gl : gw ? Infinity : 0, dd, mw, ml, curve, best: L.reduce((m, t) => Math.max(m, t.net), 0), worst: L.reduce((m, t) => Math.min(m, t.net), 0),
      avgR: Rs.length ? Rs.reduce((m, t) => m + t.R, 0) / Rs.length : null, planRR: pl.length ? pl.reduce((m, t) => m + t.plannedRR, 0) / pl.length : null,
      slPct: n ? (L.filter((t) => t.hadSL).length / n) * 100 : 0, fees: L.reduce((m, t) => m + (t.fees || 0), 0), hold: hold.length ? hold.reduce((a, b) => a + b, 0) / hold.length : 0 };
  }
  const by = (L, key) => { const g = {}; for (const t of L) { const k = key(t); if (k == null) continue; (g[k] = g[k] || { n: 0, net: 0, w: 0 }); g[k].n++; g[k].net += t.net; if (t.net > 0) g[k].w++; } return g; };
  const dur = (ms) => ms < 36e5 ? Math.round(ms / 6e4) + " min" : ms < 864e5 ? (ms / 36e5).toFixed(1) + " h" : (ms / 864e5).toFixed(1) + " days";
  const pct = (v) => v.toFixed(0) + "%", x2 = (v) => (v === Infinity ? "∞" : v.toFixed(2));

  let el, F = { src: "all", q: "" };
  App.register("journal", {
    mount(root) { el = root; J.redraw = draw; draw(); },
    show() { J.list = N.load("journal", []); draw(); },
  });
  function draw() {
    const all = J.list, srcs = ["all", ...new Set(all.map((t) => t.src))];
    let L = all.filter((t) => (F.src === "all" || t.src === F.src) && (!F.q || t.sym.toUpperCase().includes(F.q)));
    const full = Ent.can("analytics"), cap = Ent.p.journalMax; const hidden = Math.max(0, L.length - cap); L = L.slice(0, cap);
    const s = stats(L);
    el.innerHTML = `
      <div class="j-head"><div><h1>P&L analytics</h1><p class="lead">Every closed paper trade, from live trading, options and replays. Numbers include charges.</p></div>
        <div class="j-f"><div class="seg sm" id="jSrc">${srcs.map((k) => `<button data-s="${k}" class="${k === F.src ? "on" : ""}">${k === "all" ? "All" : N.esc(k)}</button>`).join("")}</div>
        <input id="jQ" placeholder="Filter symbol" value="${N.esc(F.q)}">${Ent.can("export") ? `<button class="btn sm" id="jCsv">⬇ CSV</button>` : ""}</div></div>
      ${!all.length ? `<div class="card empty big">No closed trades yet. Trade in Trade, Options or Practice and every closed trade shows up here with its numbers.</div>` : `
      <div class="kpis jk">
        ${k("Net P&L", N.srs(s.net), N.cls(s.net), `${s.n} trades · charges ${N.rs(s.fees)}`)}
        ${k("Win rate", pct(s.win), s.win >= 50 ? "pos" : "", `${s.wins} won · ${s.losses} lost`)}
        ${k("Avg risk : reward", s.rr ? "1 : " + x2(s.rr) : "-", s.rr >= 1 ? "pos" : "neg", "avg win ÷ avg loss", !full)}
        ${k("Expectancy", N.srs(s.exp), N.cls(s.exp), "average result per trade", !full)}
        ${k("Profit factor", x2(s.pf), s.pf >= 1 ? "pos" : "neg", "gross profit ÷ gross loss", !full)}
        ${k("Max drawdown", N.rs(s.dd), "neg", "worst fall from a peak", !full)}
      </div>
      <div class="jgrid ${full ? "" : "locked"}">
        <div class="card"><div class="k">Equity curve</div>${curve(s.curve)}</div>
        <div class="card jl"><div class="k">The details</div>
          ${row("Average win", N.rs(s.avgW), "pos")}${row("Average loss", N.rs(s.avgL), "neg")}${row("Planned risk : reward (SL and target set)", s.planRR != null ? "1 : " + x2(s.planRR) : "-")}
          ${row("Average R per trade (result ÷ risk at SL)", s.avgR != null ? x2(s.avgR) + " R" : "-", s.avgR > 0 ? "pos" : "neg")}${row("Best trade", N.srs(s.best), "pos")}${row("Worst trade", N.srs(s.worst), "neg")}
          ${row("Longest winning streak", s.mw)}${row("Longest losing streak", s.ml)}${row("Trades with a stop loss", pct(s.slPct), s.slPct >= 80 ? "pos" : "neg")}${row("Average holding time", s.hold ? dur(s.hold) : "-")}</div>
        <div class="card"><div class="k">By day of the week</div>${bars(by(L, (t) => t.tOut ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(t.tOut).getUTCDay()] : null), ["Mon", "Tue", "Wed", "Thu", "Fri"])}</div>
        <div class="card"><div class="k">By hour you entered</div>${bars(by(L, (t) => t.tIn && t.src !== "Replay D" ? String(new Date(t.tIn).getUTCHours()).padStart(2, "0") + ":00" : null))}</div>
        <div class="card"><div class="k">By instrument</div>${bars(by(L, (t) => t.sym.split(" ")[0] + (/ (CE|PE) /.test(t.sym) ? " " + t.sym.match(/ (CE|PE) /)[1] : "")))}</div>
        <div class="card"><div class="k">Coach says</div><p class="note">${coach(s)}</p></div>
        ${full ? "" : `<div class="jlock"><b>🔒 Full P&L analytics are in Plus and Pro</b><p>Risk-reward, expectancy, drawdown, streaks and breakdowns by day, hour and instrument.</p><button class="btn primary" id="jUp">See plans</button></div>`}
      </div>
      <h2 class="sec">Trade journal ${hidden ? `<small class="note">· showing your last ${cap} of ${cap + hidden}. Every trade is saved, so upgrading shows all of them with full analytics. <a href="#" id="jMore">See plans</a></small>` : ""}</h2>
      <div class="card"><div class="jt"><table class="tbl"><tr><th class="l">Closed</th><th class="l">Source</th><th class="l">Instrument</th><th>Side</th><th>Qty</th><th>Entry</th><th>Exit</th><th>SL</th><th>Target</th><th>R</th><th>Net P&L</th><th class="l">Why closed</th><th class="l">Note</th></tr>
        ${L.slice(0, 300).map((t) => `<tr><td class="l">${t.tOut ? N.fmtDay(t.tOut) + " " + N.fmtTime(t.tOut) : ""}</td><td class="l">${N.esc(t.src)}</td><td class="l"><b>${N.esc(t.sym)}</b></td><td class="${t.side === "B" ? "pos" : "neg"}">${t.side === "B" ? "BUY" : "SELL"}</td><td>${t.qty}</td>
          <td>${N.px(t.entry)}</td><td>${N.px(t.exit)}</td><td>${t.sl != null ? N.px(t.sl) : "<span class='neg'>none</span>"}</td><td>${t.tp != null ? N.px(t.tp) : "-"}</td><td>${t.R != null ? x2(t.R) : "-"}</td>
          <td class="${N.cls(t.net)}"><b>${N.srs(t.net)}</b></td><td class="l">${N.esc(t.reason || "")}</td><td class="l"><input class="jn" data-id="${t.id}" value="${N.esc(t.note || "")}" placeholder="What did you learn?"></td></tr>`).join("")}</table></div></div>
      <p class="note"><button class="btn sm ghost" id="jClr">Clear journal</button></p>`}`;
    $$("#jSrc button", el).forEach((b) => (b.onclick = () => { F.src = b.dataset.s; draw(); }));
    const q = $("#jQ", el); q && (q.onchange = () => { F.q = q.value.trim().toUpperCase(); draw(); });
    $$(".jn", el).forEach((i) => (i.onchange = () => { const t = J.list.find((x) => x.id === i.dataset.id); if (t) { t.note = i.value.slice(0, 200); save(); } }));
    const up = $("#jUp", el); up && (up.onclick = () => App.premium("Full P&L analytics are part of Plus and Pro."));
    const mo = $("#jMore", el); mo && (mo.onclick = (e) => { e.preventDefault(); App.premium("Free keeps your last 20 trades. Plus and Pro keep them all."); });
    const cl = $("#jClr", el); cl && (cl.onclick = () => { const m = N.modal(`<h2>Clear the journal?</h2><p class="note">This deletes all ${J.list.length} saved trades on this device.</p><button class="btn danger" id="y">Delete all</button>`, { cls: "narrow" }); $("#y", m.el).onclick = () => { J.list = []; save(); m.close(); draw(); }; });
    const cv = $("#jCsv", el); cv && (cv.onclick = () => { const h = ["closed", "source", "instrument", "side", "qty", "entry", "exit", "sl", "target", "R", "net", "fees", "reason", "note"];
      const rows = L.map((t) => [t.tOut ? new Date(t.tOut).toISOString().slice(0, 16).replace("T", " ") : "", t.src, t.sym, t.side, t.qty, t.entry, t.exit, t.sl ?? "", t.tp ?? "", t.R != null ? t.R.toFixed(2) : "", t.net.toFixed(2), (t.fees || 0).toFixed(2), t.reason || "", (t.note || "").replace(/"/g, "'")]);
      // a cell starting with = + - @ would run as a formula in Excel: prefix it with ' (CSV injection guard)
      const cell = (v) => { v = String(v ?? "").replace(/"/g, "'"); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d/.test(v)) v = "'" + v; return `"${v}"`; };
      const csv = [h, ...rows].map((r) => r.map(cell).join(",")).join("\n"), a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "ninja-trade-journal.csv"; a.click(); });
  }
  const k = (t, v, c, sub, lock) => `<div class="kpi ${lock ? "lk" : ""}"><small>${t}</small><b class="${lock ? "" : c}">${lock ? "🔒" : v}</b><span>${sub}</span></div>`;
  const row = (t, v, c = "") => `<div class="jr"><span>${t}</span><b class="${c}">${v}</b></div>`;
  function curve(c) {
    if (c.length < 2) return `<div class="empty">Close a few trades to see your curve.</div>`;
    const W = 600, H = 170, lo = Math.min(0, ...c), hi = Math.max(0, ...c), y = (v) => H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 16), x = (i) => (i / (c.length - 1)) * W;
    const d = c.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(""), up = c[c.length - 1] >= 0;
    return `<svg viewBox="0 0 ${W} ${H}" class="jcurve" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(148,163,184,.35)" stroke-dasharray="4 4"/>
      <path d="${d}L${W},${y(0)}L0,${y(0)}Z" fill="${up ? "rgba(34,197,94,.12)" : "rgba(240,82,82,.12)"}"/><path d="${d}" fill="none" stroke="${up ? "#22c55e" : "#f05252"}" stroke-width="2"/></svg>`;
  }
  function bars(g, order) {
    const keys = order ? order.filter((k) => g[k]) : Object.keys(g).sort((a, b) => g[b].n - g[a].n).slice(0, 8); if (!keys.length) return `<div class="empty">Not enough trades yet.</div>`;
    const mx = Math.max(...keys.map((k) => Math.abs(g[k].net))) || 1;
    return `<div class="jbars">${keys.map((k) => { const v = g[k]; return `<div class="jb"><span>${N.esc(k)}</span><div class="bar"><i class="${v.net >= 0 ? "p" : "n"}" style="width:${(Math.abs(v.net) / mx) * 100}%"></i></div><b class="${N.cls(v.net)}">${N.srs(v.net)}</b><small>${v.n} · ${Math.round((v.w / v.n) * 100)}% won</small></div>`; }).join("")}</div>`;
  }
  function coach(s) {
    if (s.n < 5) return "Close at least 5 trades and the coach will spot your patterns.";
    const tips = [];
    if (s.slPct < 70) tips.push(`Only ${pct(s.slPct)} of your trades had a stop loss. Put one on every trade before you enter.`);
    if (s.rr && s.rr < 1 && s.win < 60) tips.push(`Your average loss (${N.rs(s.avgL)}) is bigger than your average win (${N.rs(s.avgW)}). Let winners run to your target, cut losers at the stop.`);
    if (s.ml >= 4) tips.push(`You had ${s.ml} losses in a row. After 3 losses, stop for the day.`);
    if (s.exp > 0) tips.push(`Positive expectancy: on average each trade made ${N.rs(s.exp)}. Keep the same rules.`);
    if (s.fees > Math.abs(s.net) * 0.5 && s.fees > 500) tips.push(`Charges (${N.rs(s.fees)}) ate a big part of your result. Fewer, better trades.`);
    return tips.length ? tips.join(" ") : "Steady. Keep journaling: write one line on each trade about why you took it.";
  }
})();

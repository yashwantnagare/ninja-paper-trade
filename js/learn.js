// Lessons: short interactive cards + quiz. The first lesson is required before the first trade.
(function () {
  const { $, $$, h } = N;
  const P = N.load("learn", { done: {}, xp: 0, trades: 0 });
  const save = () => N.save("learn", P);

  // widgets -----------------------------------------------------------
  const W = {
    coin(box) {
      box.innerHTML = `<div class="wdg"><p><b>The coin-flip game.</b> Each trade has a 50% chance to win ₹1,000 and 50% to lose ₹1,000. Fair, right? But every trade also costs about ₹60 in brokerage and taxes.</p>
        <canvas class="wcv" width="560" height="170"></canvas><div class="wrow"><button class="btn primary" id="cg">Play 100 trades</button><span id="cgr" class="note"></span></div></div>`;
      const cv = $(".wcv", box), g = cv.getContext("2d"); let runs = [];
      const drawAll = () => { g.clearRect(0, 0, 560, 170); g.strokeStyle = "rgba(139,149,167,.35)"; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, 85); g.lineTo(560, 85); g.stroke(); g.setLineDash([]);
        runs.forEach((r, k) => { g.strokeStyle = k === runs.length - 1 ? (r[r.length - 1] >= 0 ? "#22c55e" : "#f05252") : "rgba(139,149,167,.35)"; g.lineWidth = k === runs.length - 1 ? 2 : 1; g.beginPath();
          r.forEach((v, i) => { const x = (i / 100) * 560, y = 85 - v / 300; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }); };
      $("#cg", box).onclick = () => { const r = [0]; let i = 0; runs.push(r); if (runs.length > 8) runs.shift();
        const step = () => { for (let k = 0; k < 4 && i < 100; k++, i++) r.push(r[r.length - 1] + (Math.random() < 0.5 ? 1000 : -1000) - 60); drawAll(); if (i < 100) requestAnimationFrame(step);
          else { const avg = runs.reduce((m, x) => m + x[x.length - 1], 0) / runs.length; $("#cgr", box).innerHTML = `This run: <b class="${N.cls(r[100])}">${N.srs(r[100])}</b>. Average of your runs: <b class="${N.cls(avg)}">${N.srs(avg)}</b>. Costs alone take ₹6,000 per 100 trades.`; } };
        step(); };
      drawAll();
    },
    stat(box) {
      box.innerHTML = `<div class="wdg statw"><div class="bigstat"><b data-to="91">0</b><span>%</span></div><p>of individual F&O traders <b>lost money</b> in FY25, says SEBI's study. Their combined net loss was about <b>₹1.05 lakh crore</b>.</p>
        <div class="people">${Array.from({ length: 100 }, (_, i) => `<i class="${i < 91 ? "l" : "w"}" style="animation-delay:${i * 12}ms"></i>`).join("")}</div><p class="note">In FY26 it was 87.7%. Better, but still almost 9 out of 10.</p></div>`;
      N.countTo($(".bigstat b", box), 91, (x) => Math.round(x), 1300);
    },
    candle(box) {
      box.innerHTML = `<div class="wdg cw"><svg viewBox="0 0 160 220" class="csvg"><line id="wk" x1="80" x2="80" stroke-width="3"/><rect id="bd" x="50" width="60" rx="3"/><text id="tO" x="118" font-size="11"></text><text id="tC" x="118" font-size="11"></text><text id="tH" x="88" font-size="11"></text><text id="tL" x="88" font-size="11"></text></svg>
        <div class="sliders">${["Open", "High", "Low", "Close"].map((k, i) => `<label>${k} <input type="range" min="80" max="120" value="${[95, 112, 88, 106][i]}" data-k="${k[0]}"></label>`).join("")}<p class="note" id="cx"></p></div></div>`;
      const upd = () => { let v = {}; $$("input", box).forEach((s) => (v[s.dataset.k] = +s.value)); v.H = Math.max(v.H, v.O, v.C); v.L = Math.min(v.L, v.O, v.C);
        const y = (p) => 200 - (p - 78) * 4.5, up = v.C >= v.O, col = up ? "#22c55e" : "#f05252";
        const wk = $("#wk", box); wk.setAttribute("y1", y(v.H)); wk.setAttribute("y2", y(v.L)); wk.setAttribute("stroke", col);
        const bd = $("#bd", box); bd.setAttribute("y", y(Math.max(v.O, v.C))); bd.setAttribute("height", Math.max(2, Math.abs(y(v.O) - y(v.C)))); bd.setAttribute("fill", col);
        [["tO", "O", v.O], ["tC", "C", v.C], ["tH", "H", v.H], ["tL", "L", v.L]].forEach(([id, k, p]) => { const t = $("#" + id, box); t.setAttribute("y", y(p) + 4); t.textContent = k + " " + p; t.setAttribute("fill", "#8b95a7"); });
        const body = Math.abs(v.C - v.O), lw = Math.min(v.O, v.C) - v.L, uw = v.H - Math.max(v.O, v.C);
        $("#cx", box).textContent = up ? `Green candle: it closed ${body} points above where it opened. Buyers won this candle.` : `Red candle: it closed ${body} points below its open. Sellers won this candle.`;
        if (lw > body * 1.5) $("#cx", box).textContent += " Long lower wick: sellers pushed price down but buyers pushed it back up.";
        else if (uw > body * 1.5) $("#cx", box).textContent += " Long upper wick: buyers tried higher but got pushed back down."; };
      $$("input", box).forEach((s) => (s.oninput = upd)); upd();
    },
    size(box) {
      box.innerHTML = `<div class="wdg"><div class="calc"><label>Account <input type="number" id="ac" value="1000000"></label><label>Risk per trade % <input type="number" id="rp" value="1" step="0.25"></label>
        <label>Entry price <input type="number" id="en" value="1200"></label><label>Stop loss price <input type="number" id="sl" value="1180"></label></div><div class="calcout" id="co"></div></div>`;
      const upd = () => { const a = +$("#ac", box).value, r = +$("#rp", box).value, e = +$("#en", box).value, s = +$("#sl", box).value, risk = (a * r) / 100, per = Math.abs(e - s), q = per ? Math.floor(risk / per) : 0;
        $("#co", box).innerHTML = per ? `You can buy <b>${q} shares</b> (worth ${N.rs(q * e)}). If the stop loss hits you lose about <b class="neg">${N.rs(q * per)}</b>, only ${r}% of your account. You could be wrong ${Math.floor(100 / r)} times in a row and still be in the game.` : "Set a stop loss different from the entry."; };
      $$("input", box).forEach((i) => (i.oninput = upd)); upd();
    },
    rr(box) {
      box.innerHTML = `<div class="wdg"><div class="sliders two"><label>Win rate <b id="wv"></b><input type="range" id="wr" min="20" max="80" value="40"></label><label>Reward : Risk <b id="rv"></b><input type="range" id="rr" min="5" max="40" value="20"></label></div>
        <canvas class="wcv" width="560" height="150"></canvas><p id="ro"></p></div>`;
      const cv = $(".wcv", box), g = cv.getContext("2d");
      const upd = () => { const w = +$("#wr", box).value / 100, R = +$("#rr", box).value / 10; $("#wv", box).textContent = Math.round(w * 100) + "%"; $("#rv", box).textContent = R.toFixed(1) + " : 1";
        const ex = w * R - (1 - w); g.clearRect(0, 0, 560, 150); g.strokeStyle = "rgba(139,149,167,.35)"; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, 75); g.lineTo(560, 75); g.stroke(); g.setLineDash([]);
        for (let k = 0; k < 6; k++) { let v = 0; g.strokeStyle = k ? "rgba(139,149,167,.3)" : ex >= 0 ? "#22c55e" : "#f05252"; g.lineWidth = k ? 1 : 2; g.beginPath(); g.moveTo(0, 75);
          for (let i = 1; i <= 100; i++) { v += Math.random() < w ? R : -1; g.lineTo(i * 5.6, 75 - v * 1.2); } g.stroke(); }
        $("#ro", box).innerHTML = `Each trade risks 1 unit (₹10,000 if you risk 1%). On average you make <b class="${N.cls(ex)}">${ex >= 0 ? "+" : ""}${ex.toFixed(2)} units per trade</b>. ${ex > 0 ? "Profitable even though you lose " + Math.round((1 - w) * 100) + "% of trades!" : "Losing over time. Raise the reward or the win rate."}`; };
      $$("input", box).forEach((i) => (i.oninput = upd)); upd();
    },
    chart(box, opt) {
      box.innerHTML = `<div class="wdg"><div class="lchart"></div><p class="note">${opt.note || "Scroll to zoom, drag to move."}</p></div>`;
      const ch = new NChart($(".lchart", box), { title: opt.title }); const bars = opt.bars(); ch.setOverlays(opt.ov); ch.setBars(bars); if (opt.bw) { ch.bw = opt.bw; ch.reset(); }
      box._destroy = () => ch.destroy();
    },
    costs(box) {
      box.innerHTML = `<div class="wdg"><div class="sliders two"><label>Trades per day <b id="tv"></b><input type="range" id="td" min="1" max="40" value="10"></label><label>Cost per trade (in + out) <b id="cv"></b><input type="range" id="cp" min="20" max="200" value="60" step="10"></label></div><div class="calcout" id="co"></div></div>`;
      const upd = () => { const t = +$("#td", box).value, c = +$("#cp", box).value; $("#tv", box).textContent = t; $("#cv", box).textContent = "₹" + c; const m = t * c * 21;
        $("#co", box).innerHTML = `That's <b class="neg">${N.rs(m)}</b> a month and <b class="neg">${N.rs(m * 12)}</b> a year in costs, before you make a single rupee. On a ₹10 lakh account you need a ${((m * 12) / 1e4).toFixed(1)}% return just to break even.`; };
      $$("input", box).forEach((i) => (i.oninput = upd)); upd();
    },
    theta(box) {
      box.innerHTML = `<div class="wdg"><canvas class="wcv" width="560" height="170"></canvas><label class="sl1">Days to expiry <b id="dv"></b><input type="range" id="dd" min="0" max="30" value="30"></label><p id="to"></p></div>`;
      const cv = $(".wcv", box), g = cv.getContext("2d"), prem = (d) => 120 * Math.sqrt(d / 30);
      const upd = () => { const d = +$("#dd", box).value; $("#dv", box).textContent = d; g.clearRect(0, 0, 560, 170);
        g.strokeStyle = "#a78bfa"; g.lineWidth = 2; g.beginPath(); for (let k = 30; k >= 0; k -= 0.25) { const x = ((30 - k) / 30) * 540 + 10, y = 160 - prem(k); k === 30 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
        const x = ((30 - d) / 30) * 540 + 10, y = 160 - prem(d); g.fillStyle = "#f5a524"; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
        $("#to", box).innerHTML = `If Nifty doesn't move, this ₹120 at-the-money option is worth about <b>${N.rs(prem(d))}</b> with ${d} days left. ${d < 8 ? "<b class='neg'>Look how fast it melts in the last week.</b>" : "Time eats it every day, a little faster each day."}`; };
      $("#dd", box).oninput = upd; upd();
    },
  };
  const niftyDaily = () => N.daily("NIFTY");
  const niftyDay = () => N.aggregate(N.nifty1m(N.niftyDays[N.niftyDays.length - 3], N.niftyDays[N.niftyDays.length - 2]), 3);

  // lessons -----------------------------------------------------------
  const L = [
    { id: "truth", e: "⚠️", t: "Why 9 in 10 traders lose", m: 2, slides: [
      { h: "Let's start with the truth", w: "stat" },
      { h: "Costs turn a fair game into a losing one", w: "coin" },
      { h: "What the winners do differently", p: `<ul class="big-list"><li>🛑 <b>They decide the stop loss before they enter.</b> Every single trade.</li><li>📏 <b>They risk small</b>, about 1% of the account per trade, so a losing streak can't knock them out.</li><li>🐢 <b>They trade less.</b> Fewer, better trades, lower costs.</li><li>🔁 <b>They practise.</b> That's what this app is for.</li></ul>` },
      { quiz: { q: "A strategy wins 50% of the time, and wins as much as it loses. After costs, over many trades you will…", o: ["Break even", "Slowly lose money", "Make money"], a: 1, why: "Costs are paid on every trade, so a 50/50 game becomes a slow loss." } } ] },
    { id: "candle", e: "🕯️", t: "Reading a candle", m: 2, slides: [
      { h: "One candle = one fight between buyers and sellers", p: "Every candle has four prices: where it <b>opened</b>, the <b>highest</b> and <b>lowest</b> it went, and where it <b>closed</b>. Move the sliders and watch the candle change.", w: "candle" },
      { quiz: { q: "A candle opens at 100, drops to 90, and closes at 101. What does the long lower wick tell you?", o: ["Sellers are in full control", "Sellers pushed it down, but buyers pushed it back up", "Nothing at all"], a: 1, why: "The wick shows where price went but couldn't stay. Buyers rejected the lower prices." } } ] },
    { id: "stop", e: "🛑", t: "Stop loss and position size", m: 3, slides: [
      { h: "Decide where you're wrong first", p: "A stop loss is the price where your idea is clearly wrong. You set it <b>before</b> you enter, then size the trade so that hitting it costs only a small part of your account." },
      { h: "Position size calculator", w: "size" },
      { h: "Never move it further away", p: "When price gets close to your stop, it feels smart to 'give it room'. That is how a ₹10,000 loss becomes ₹50,000. In this app, the coach counts every time you widen a stop." },
      { quiz: { q: "Account ₹10,00,000, you risk 1%. Entry ₹500, stop ₹490. How many shares?", o: ["100", "1,000", "2,000"], a: 1, why: "1% = ₹10,000. Each share can lose ₹10. ₹10,000 ÷ ₹10 = 1,000 shares." } } ] },
    { id: "rr", e: "⚖️", t: "Win rate vs reward : risk", m: 2, slides: [
      { h: "You don't need to win most trades", p: "If your winners are bigger than your losers, you can lose more often than you win and still make money. Play with the sliders.", w: "rr" },
      { quiz: { q: "You win only 40% of trades, but each win is 2× the size of each loss. Over time you…", o: ["Lose money", "Make money", "Break even"], a: 1, why: "0.4 × 2 − 0.6 × 1 = +0.2 units per trade. Positive." } } ] },
    { id: "ema", e: "〰️", t: "Trend with moving averages (EMA)", m: 2, slides: [
      { h: "An EMA smooths price so you can see the trend", p: "EMA 20 follows price closely, EMA 50 is slower, EMA 200 shows the long-term trend. Price above a rising EMA = uptrend. Here's the real Nifty daily chart.", w: "chart", opt: { title: "NIFTY · 1D", bars: niftyDaily, ov: { ema: [20, 50, 200] }, note: "Blue = EMA 20, orange = EMA 50, purple = EMA 200." } },
      { quiz: { q: "Price is below a falling EMA 200. Which is safer for a beginner?", o: ["Look for long trades", "Avoid long trades or wait", "Buy more as it falls"], a: 1, why: "Trading against the long-term trend is harder. Beginners should trade with the trend." } } ] },
    { id: "vwap", e: "🧲", t: "VWAP: the day's fair price", m: 2, slides: [
      { h: "VWAP is the average price everyone paid today", p: "Big institutions use VWAP as a benchmark. Price above VWAP means buyers are in control for the day, below means sellers. It resets every morning.", w: "chart", opt: { title: "NIFTY · 3m", bars: niftyDay, ov: { ema: [], vwap: true }, bw: 4, note: "Pink line = VWAP. Note how it resets each day. (The index has no volume, so its VWAP weights every candle equally.)" } },
      { quiz: { q: "Price has stayed above VWAP all morning. This suggests…", o: ["Buyers are in control today", "A crash is coming", "VWAP is broken"], a: 0, why: "Above VWAP = the average buyer today is in profit, so buyers have the upper hand." } } ] },
    { id: "rsi", e: "💜", t: "RSI: momentum, not a buy button", m: 2, slides: [
      { h: "RSI measures how fast price moved", p: "RSI goes from 0 to 100. Above 70 = strong recent buying ('overbought'). Below 30 = strong recent selling ('oversold'). But strong trends can stay overbought or oversold for a long time.", w: "chart", opt: { title: "NIFTY · 1D", bars: niftyDaily, ov: { ema: [], rsi: true } } },
      { quiz: { q: "RSI just dropped to 25. Should you buy right away?", o: ["Yes, it's oversold", "Not by itself: oversold can get more oversold", "Yes, RSI is always right"], a: 1, why: "RSI tells you momentum. Wait for price to confirm, and always have a stop." } } ] },
    { id: "st", e: "🟢", t: "Supertrend", m: 2, slides: [
      { h: "A trailing stop that changes colour", p: "Supertrend (10, 3) sits a few ATRs away from price. Green under price = uptrend, red above price = downtrend. Many traders use it as a trailing stop loss.", w: "chart", opt: { title: "NIFTY · 1D", bars: niftyDaily, ov: { ema: [], st: true } } },
      { quiz: { q: "When does Supertrend usually lose money?", o: ["In strong trends", "In choppy, sideways markets", "Never"], a: 1, why: "In a range it flips back and forth and every flip is a small loss." } } ] },
    { id: "costs", e: "💸", t: "Overtrading and charges", m: 2, slides: [
      { h: "Costs are a silent loss", p: "Every trade pays brokerage, STT, exchange fees, GST and stamp duty. A few hundred rupees feels like nothing, until you multiply.", w: "costs" },
      { quiz: { q: "What usually happens to profits when a beginner doubles the number of trades?", o: ["Profits double", "Costs double, profits rarely do", "Nothing changes"], a: 1, why: "More trades means more costs and usually lower-quality trades." } } ] },
    { id: "theta", e: "⏳", t: "Why most option buyers lose", m: 2, slides: [
      { h: "Time eats option premium every day", p: "An option's price includes time value. If the market doesn't move enough, fast enough, that value melts to zero by expiry. SEBI found most F&O losses come from options.", w: "theta" },
      { quiz: { q: "You bought a weekly option and Nifty didn't move for 3 days. Your option is probably…", o: ["Worth more", "Worth less", "Worth the same"], a: 1, why: "Theta decay: with no move, time value drops every day." } } ] },
    { id: "mind", e: "🧠", t: "Your mind is the real opponent", m: 2, slides: [
      { h: "Three habits that blow up accounts", p: `<ul class="big-list"><li>😤 <b>Revenge trading:</b> jumping back in right after a loss to 'win it back'.</li><li>🫣 <b>Moving the stop loss</b> further away because 'it will come back'.</li><li>🚀 <b>FOMO:</b> chasing a candle that already ran because you're scared to miss out.</li></ul><p class="note">The practice coach watches for all three and tells you when it sees them.</p>` },
      { quiz: { q: "You just took a ₹15,000 loss. What's the best next step?", o: ["Double the size on the next trade to win it back", "Take a break, review the trade, then continue with normal size", "Remove stop losses so it can't happen again"], a: 1, why: "After a loss your judgement is worst. Step back, then continue with your normal plan." } } ] },
  ];

  const Learn = (window.Learn = {
    total: () => L.length, doneCount: () => L.filter((l) => P.done[l.id]).length, isDone: (id) => !!P.done[id],
    gate(cb) {
      if (P.done.truth) return cb();
      const m = N.modal(`<div class="gate"><div class="emo">🥷</div><h2>Before you move on, let's learn something.</h2><p>Every trader using Ninja does this 2-minute lesson once. It shows why most traders lose money and what the few winners do differently.</p>
        <button class="btn primary big" id="gl">Start the 2-minute lesson</button></div>`, { cls: "narrow" });
      $("#gl", m.el).onclick = () => { m.close(); play("truth", cb); };
    },
    welcome() {
      N.save("welcomed", 1);
      const m = N.modal(`<div class="gate"><div class="emo">👋</div><h2>Welcome to NINJA PAPER TRADE${N.load("name") ? ", " + N.esc(N.load("name")) : ""}</h2>
        <div class="steps3"><div><b>1</b><span>Learn</span><small>2-minute basics</small></div><div><b>2</b><span>Practise</span><small>replay real past days</small></div><div><b>3</b><span>Trade</span><small>paper money, live hours</small></div></div>
        <p>You have <b>₹10,00,000</b> of paper money. Nothing here is real money.</p><div class="two"><button class="btn primary big" id="w1">Start with the lesson</button><button class="btn" id="w2">Look around first</button></div></div>`, { cls: "narrow" });
      $("#w1", m.el).onclick = () => { m.close(); play("truth"); }; $("#w2", m.el).onclick = m.close;
    },
    // a short check-in after every 5 closed trades
    afterTrade() {
      P.trades = (P.trades || 0) + 1; save(); if (P.trades % 5) return;
      const s = Acct.stats(Acct.trades.slice(0, 5)), tip = s.noSL ? `${s.noSL} of your last 5 trades had no stop loss.` : s.avgL > s.avgW ? `Your average loss is bigger than your average win.` : `Your last 5 trades all had a plan. Nice.`;
      const next = L.find((l) => !P.done[l.id]);
      N.toast(`🥷 Ninja check: ${tip}${next ? ` Next lesson: ${next.t}` : ""}`, s.noSL ? "err" : "ok");
    },
  });

  App.register("learn", { mount(el) { this.el = el; this.draw(); }, show() { this.draw(); },
    draw() {
      const done = Learn.doneCount(), next = L.find((l) => !P.done[l.id]);
      this.el.innerHTML = `<div class="learn"><div class="l-head"><div><h1>Learn</h1><p class="lead">Short, hands-on lessons. Each takes about 2 minutes and ends with a quick question.</p></div>
        <div class="xp card"><div class="xpn">${P.xp}</div><small>XP</small><div class="bar"><i style="width:${(done / L.length) * 100}%"></i></div><small>${done} of ${L.length} lessons</small></div></div>
        ${next ? `<div class="card nextl" data-l="${next.id}"><div class="emo">${next.e}</div><div><div class="k">${done ? "Up next" : "Start here"}</div><h3>${next.t}</h3></div><div class="grow"></div><button class="btn primary">Start</button></div>` : `<div class="card nextl"><div class="emo">🏆</div><div><h3>All lessons done. You're ready to practise seriously.</h3></div></div>`}
        <div class="lgrid">${L.map((l, i) => `<div class="lcard tilt ${P.done[l.id] ? "done" : ""}" data-l="${l.id}"><div class="ln">${i + 1}</div><div class="emo">${l.e}</div><h3>${l.t}</h3><small>${l.m} min</small>${P.done[l.id] ? '<div class="ok">✓ Done</div>' : ""}</div>`).join("")}</div></div>`;
      $$("[data-l]", this.el).forEach((c) => (c.onclick = () => play(c.dataset.l, () => this.draw())));
      App.tilt(this.el);
    } });

  function play(id, cb) {
    const les = L.find((l) => l.id === id); let k = 0, answered = false;
    const m = N.modal(`<div class="lesson"><div class="lh"><span class="emo">${les.e}</span><b>${les.t}</b><div class="dots">${les.slides.map(() => "<i></i>").join("")}</div></div><div class="lbody"></div><div class="lnav"><button class="btn ghost" id="lp">Back</button><div class="grow"></div><button class="btn primary" id="ln">Next</button></div></div>`, { cls: "wide" });
    const body = $(".lbody", m.el);
    const show = () => {
      if (body._w && body._w._destroy) body._w._destroy();
      const s = les.slides[k]; answered = false;
      $$(".dots i", m.el).forEach((d, i) => d.classList.toggle("on", i <= k));
      $("#lp", m.el).style.visibility = k ? "visible" : "hidden";
      const last = k === les.slides.length - 1; $("#ln", m.el).textContent = last ? "Finish" : "Next"; $("#ln", m.el).disabled = !!s.quiz;
      if (s.quiz) { const q = s.quiz;
        body.innerHTML = `<div class="slide in"><div class="k">Quick check</div><h2>${q.q}</h2><div class="qopts">${q.o.map((o, i) => `<button class="qo" data-i="${i}">${o}</button>`).join("")}</div><div class="why"></div></div>`;
        $$(".qo", body).forEach((b) => (b.onclick = () => { if (answered) return; answered = true; const ok = +b.dataset.i === q.a; b.classList.add(ok ? "right" : "wrong"); $$(".qo", body)[q.a].classList.add("right");
          $(".why", body).innerHTML = `${ok ? "✅ Correct! +5 XP. " : "Not quite. "}${q.why}`; if (ok) { P.xp += 5; save(); } $("#ln", m.el).disabled = false; }));
      } else {
        body.innerHTML = `<div class="slide in"><h2>${s.h}</h2>${s.p ? `<div class="sp">${s.p}</div>` : ""}<div class="swg"></div></div>`;
        if (s.w) { const w = $(".swg", body); W[s.w](w, s.opt || {}); body._w = w; }
      }
    };
    $("#ln", m.el).onclick = () => { if (k < les.slides.length - 1) { k++; show(); return; }
      if (!P.done[id]) { P.done[id] = 1; P.xp += 10; save(); } if (body._w && body._w._destroy) body._w._destroy(); m.close(); N.toast(`Lesson done! +10 XP 🎉`, "ok"); App.screens.home.el && App.screens.home.stats(); cb && cb(); };
    $("#lp", m.el).onclick = () => { if (k) { k--; show(); } };
    show();
  }
  Learn.play = play;
})();

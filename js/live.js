// Live tab: bring your own broker key. Live NSE/BSE prices come only from the user's own broker account,
// straight to their device. The key is saved only on this device (js/brokers.js); no files, no helper.
(function () {
  const { $, $$ } = N;
  const BROKERS = {
    upstox: { name: "Upstox", cost: "Free · key lasts 1 year", ok: true, fields: [["token", "Analytics token"]], link: "https://account.upstox.com/developer/apps",
      steps: ["Log in on the page that opens (Upstox Developer Apps).", "Go to the <b>Analytics</b> tab and tap <b>Generate token</b>. It's read-only and works for a whole year.", "Copy the token and paste it here."] },
    fyers: { name: "Fyers", cost: "Free · key lasts 1 day", ok: true, fields: [["appId", "App ID (like XB12345-100)"], ["token", "Access token"]], link: "https://myapi.fyers.in/dashboard",
      steps: ["Log in on the page that opens and create an app once.", "Generate today's access token for it (Fyers tokens last one day).", "Paste the App ID and the token here."] },
    dhan: { name: "Dhan", cost: "Data API is paid at Dhan", ok: true, fields: [["clientId", "Client ID"], ["token", "Access token"]], link: "https://web.dhan.co",
      steps: ["In web.dhan.co open My Profile → Access DhanHQ APIs and generate an access token.", "Live prices need Dhan's Data API plan (Dhan charges for it, not us).", "Paste your Client ID and the token here."] },
    angel: { name: "Angel One", cost: "Free SmartAPI", ok: false, steps: ["Coming soon."] },
    zerodha: { name: "Zerodha Kite", cost: "Paid at Zerodha", ok: false, steps: ["Coming soon."] },
  };
  let el, pick = N.load("brokerPick", "upstox");
  const where = () => (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? "phone" : "device");

  App.register("live", {
    mount(root) { el = root; draw(); },
    show() { draw(); },
  });
  function draw() {
    const on = Feed.dhan, b = BROKERS[pick], route = Brokers.route();
    el.innerHTML = `<div class="live">
      <div class="st-head"><div><div class="k">Live NSE · your own broker</div><h1>${on ? `🟢 Live through your ${N.esc(Feed.broker || "broker")}` : "Connect your broker for live prices"}</h1>
        <p class="lead">${on ? `Live prices come from your own broker account straight to this ${where()}. Trade them with paper money.` : `We can't send live NSE prices ourselves: SEBI keeps education apps on data at least ${N.LAG_DAYS} days old. Your <b>own</b> broker account can, for free. Paste your key once and prices flow straight to this ${where()}.`} <a data-why="live">Why?</a></p></div></div>
      ${on ? `<div class="feat">
          <div class="fcard tilt" data-go="options"><div class="emo">📈</div><h3>Index option chains</h3><p>Nifty, Bank Nifty, Sensex and Fin Nifty. Live chain from your broker; tap a price to paper-trade it.</p><div class="ftag">Live</div><div class="shine"></div></div>
          <div class="fcard tilt" data-go="stocks"><div class="emo">🏦</div><h3>Stocks & stock options</h3><p>Every F&O stock with its chain, and all stocks to buy and sell with paper money.</p><div class="ftag">Live</div><div class="shine"></div></div>
          <div class="fcard tilt" data-go="scan"><div class="emo">🔍</div><h3>Live screener</h3><p>Scan 285 stocks on today's prices with EMA, VWAP, Supertrend, RSI and volume rules. Results come as a list.</p><div class="ftag">Live</div><div class="shine"></div></div>
          <div class="fcard tilt" data-go="crypto"><div class="emo">₿</div><h3>Crypto, gold & forex</h3><p>Bitcoin, Ethereum and Gold live 24×7, plus the major currency pairs. No broker needed.</p><div class="ftag">Always live</div><div class="shine"></div></div></div>
        <div class="card"><b>Connected:</b> ${N.esc(Feed.broker || "")} · <button class="btn sm ghost danger" id="forget">Disconnect and delete my key</button></div>` : `
        ${route === "none" ? `<div class="card warnbox"><b>This preview can't reach brokers.</b> It runs in a locked-down window that blocks every outside connection. In the NINJA app on your phone, the same steps connect in a few seconds.</div>` : ""}
        <div class="card lstep"><span class="lnum">1</span><h3>Pick your broker</h3><div class="blist">${Object.entries(BROKERS).map(([k, x]) => `<button class="bk ${k === pick ? "on" : ""}" data-b="${k}"><b>${x.name}</b><small>${x.cost}</small>${x.ok ? "" : "<em>soon</em>"}</button>`).join("")}</div></div>
        ${b.ok ? `<div class="card lstep"><span class="lnum">2</span><h3>Open ${b.name} and get your key</h3>
          <a class="btn primary full" href="${b.link}" target="_blank" rel="noopener">Open ${b.name} API page ↗</a>
          <ol class="note">${b.steps.map((s) => `<li>${s}</li>`).join("")}</ol></div>
        <div class="card lstep"><span class="lnum">3</span><h3>Paste it here and connect</h3>
            ${b.fields.map(([k, l]) => `<label>${l}</label><input data-f="${k}" type="${k === "token" ? "password" : "text"}" autocomplete="off" spellcheck="false" autocapitalize="off">`).join("")}
            <button class="btn primary full" id="conn">🔌 Connect ${b.name}</button><p class="note" id="cmsg"></p></div>` : `<div class="card lstep"><span class="lnum">2</span><h3>${b.name} is coming soon</h3><p class="note">Pick Upstox for now: it's free and its key lasts a year.</p></div>`}
        <div class="card safe"><b>🔒 Your key stays on this ${where()}.</b> It's saved only in this app's storage here, used only to <i>read</i> prices, and deleted when you tap Disconnect. We never store it. The app can't place real orders: every trade here is paper money.</div>
        <div class="card note"><b>Not affiliated with any broker.</b> NINJA Paper Trade is not linked to, endorsed by or partnered with Upstox, Fyers, Dhan or any other broker. Your key is used only to read market data for your own practice. We never place, change or cancel orders in your broker account.</div>
        <div class="card note">🔍 <b>Live screener</b> and live option chains open here as soon as your broker is connected.</div>
        <h2 class="sec">Meanwhile, everything else works now</h2>
        <div class="feat">
          <div class="fcard tilt" data-go="backtest"><div class="emo">🧪</div><h3>Backtest Lab</h3><p>Test any rule on years of real data in seconds.</p><div class="ftag">Free</div><div class="shine"></div></div>
          <div class="fcard tilt" data-go="practice"><div class="emo">⏪</div><h3>Practice like it's live</h3><p>Pick Nifty, Bank Nifty or Sensex and any day in the last 5 years, then trade its options minute by minute.</p><div class="ftag">Free</div><div class="shine"></div></div>
          <div class="fcard tilt" data-go="crypto"><div class="emo">₿</div><h3>Live crypto, gold & forex</h3><p>Live, no broker needed.</p><div class="ftag">Live</div><div class="shine"></div></div></div>`}
    </div>`;
    $$("[data-go]", el).forEach((c) => (c.onclick = () => App.go(c.dataset.go)));
    $$("[data-b]", el).forEach((x) => (x.onclick = () => { pick = x.dataset.b; N.save("brokerPick", pick); draw(); }));
    App.tilt(el);
    const c = $("#conn", el); c && (c.onclick = connect);
    const f = $("#forget", el); f && (f.onclick = () => { Brokers.forget(); N.toast("Disconnected. Your key was deleted from this " + where() + ".", "ok"); setTimeout(() => location.reload(), 600); });
  }
  async function connect() {
    const body = { broker: pick }; $$("[data-f]", el).forEach((i) => (body[i.dataset.f] = i.value.trim()));
    const msg = $("#cmsg", el), b = BROKERS[pick];
    for (const [k, l] of b.fields) if (!body[k]) { msg.innerHTML = `<b class="neg">Paste your ${N.esc(l.replace(/ \(.*/, ""))} first.</b>`; return; }
    msg.textContent = "Connecting and checking with a Nifty price…";
    const j = await Brokers.connect(body);
    if (j.ok) { msg.innerHTML = `<b class="pos">✓ Connected. Nifty ${N.px(j.nifty)} from ${b.name}.</b>`; setTimeout(() => location.reload(), 800); return; }
    msg.innerHTML = j.blocked
      ? `<b class="neg">This ${Brokers.route() === "none" ? "preview" : "browser"} blocked the connection to ${b.name}.</b> Browsers don't let web pages talk to broker APIs. Open the NINJA app on your phone and connect there. Nothing was saved.`
      : `<b class="neg">${b.name} didn't accept the key (${N.esc(j.error)}).</b> Check it and try again. Nothing was saved.`;
  }
  // the live chain/stock screens only make sense with a broker; without one they explain and point here
  App.needLive = (root) => {
    if (Feed.dhan) return false;
    root.innerHTML = `<div class="card bt-empty"><div class="emo-big">🔌</div><h2>Live NSE needs your own broker</h2><p class="note">Bundled NSE prices are at least ${N.LAG_DAYS} days old (SEBI rule for education), so live paper trading on NSE runs through your own broker account.</p>
      <div class="hero-cta" style="justify-content:center"><button class="btn primary" data-g="live">Connect my broker</button><button class="btn" data-g="practice">Practice a past day instead</button><button class="btn ghost" data-why="live">Why?</button></div></div>`;
    $$("[data-g]", root).forEach((b) => (b.onclick = () => App.go(b.dataset.g)));
    return true;
  };
})();

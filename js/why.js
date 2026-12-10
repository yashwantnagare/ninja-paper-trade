// "Why can't you show me this?" Plain answers about market data rules, shown wherever a user may wonder.
(function () {
  const T = {
    lag: ["⏳", "Why is the market data 30 days old?",
      `<p>This is an <b>education app</b>. India's market regulator SEBI says that market price data used for education must be <b>at least ${N.LAG_DAYS} days old</b> (circular of 8 May 2026, in force from 1 July 2026). Exchanges and brokers may only share data for education on that condition.</p>
       <p>So every Nifty, Bank Nifty, Sensex and stock price that comes <i>with</i> this app stops at <b>${N.fmtDate(N.dayMs(N.CUTOFF))}</b>. Each day, one more day opens up.</p>
       <p>It also keeps everyone safe: with old data nobody can use this app to push "tips" on stocks that are moving today.</p>
       <p><b>Want today's prices?</b> Connect your own broker account in the <b>Live</b> tab. Then live prices flow from your broker straight to your own device, under your own account.</p>`],
    live: ["🔌", "Why do live NSE prices need my own broker?",
      `<p>Live NSE and BSE prices are owned by the exchanges. Showing them to the public needs a paid exchange licence (lakhs of rupees a year per segment), and SEBI does not allow live prices in education or "virtual trading" apps.</p>
       <p>But <b>you</b> are allowed to see live prices for your own use through your own broker account. Many brokers give this free with their API (Upstox, Fyers and Angel One; Dhan and Zerodha charge for it).</p>
       <p>When you connect, your key is saved <b>only on your own phone or computer</b>, inside the app. Prices go from your broker straight to your device. We never see your key or your data, and we never place real orders: everything you trade here is still paper money.</p>`],
    optdata: ["🧮", "Why are past option prices 'estimated'?",
      `<p>There is no free, licence-free archive of minute-by-minute option prices for every NSE contract. The exchange sells that data.</p>
       <p>So for past days we work out each option's price from things we <i>do</i> have for real: the actual index or share price at that minute, the real India VIX (or the stock's own recent volatility), the strike, and the exact time left to expiry. This is the standard Black-Scholes method that traders and exchanges use.</p>
       <p>The result is close to the real market but not exact: there is no bid/ask spread, no open interest, and no sudden demand spikes. Good enough to learn how options behave (time decay, delta, IV), never good enough to prove a strategy. Connect your broker in the <b>Live</b> tab to see real live option chains.</p>`],
    expiry: ["📅", "Why don't stocks have weekly expiries?",
      `<p>Since November 2024 the exchanges allow <b>only one weekly expiry each</b>: NSE keeps Nifty 50 (Tuesday) and BSE keeps Sensex (Thursday). Bank Nifty, Fin Nifty and every stock option expire <b>monthly</b>, on the last Tuesday of the month (it was Thursday before September 2025).</p>
       <p>So in the past-day option chain you'll see "this week / next week" for Nifty and Sensex, and "this month / next month" for everything else, exactly as the real market had it on that day.</p>`],
    free: ["🎁", "Why is it free? What's the catch?",
      `<p>No catch. We want people to <b>learn before they risk real money</b>: SEBI's own study found about 9 out of 10 F&O traders lost money.</p>
       <p>Everything is free today: backtesting, practice, option chains on past days, live crypto, and live NSE through your own broker. We may show ads one day and may add an optional Pro mode later, but what's free stays free.</p>
       <p>This app is <b>not</b> SEBI-registered, gives no tips, and never handles real money or real orders.</p>`],
  };
  function open(id) {
    const list = id === "all" || !T[id] ? Object.keys(T) : [id, ...Object.keys(T).filter((k) => k !== id)];
    const m = N.modal(`<div class="whybox">${list.map((k, i) => `<details ${i === 0 ? "open" : ""}><summary><span>${T[k][0]}</span>${T[k][1]}</summary><div class="wb">${T[k][2]}</div></details>`).join("")}
      <p class="note">Education only. Not investment advice. NINJA PAPER TRADE is not registered with SEBI as an adviser or analyst.</p></div>`, { cls: "narrow" });
    return m;
  }
  window.Why = { open, T };
  // any element with data-why="topic" anywhere in the app opens the matching answer
  document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("[data-why]"); if (a && !a.onclick) { e.preventDefault(); open(a.dataset.why); } });
})();

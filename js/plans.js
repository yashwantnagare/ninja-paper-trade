// Plans and what each one unlocks. Shared by the app (to show prices and locks) and the server
// (which is the ONLY place that decides what a user really gets). Change prices here, then redeploy.
// Prices are before GST; 18% GST is added at checkout. Yearly is a one-time payment for 12 months (about 55% less than paying monthly).
(function (root) {
  const GST = 0.18;
  const TIERS = {
    // optReplayDay = option (CE/PE) replays you can start per day (0 = unlimited). scrLocked = screener rule groups not in the plan.
    // NINJA PAPER TRADE FINAL: everything is free for everyone. (A Pro tier may come later; nothing is sold today.)
    free: { tier: "free", rank: 0, name: "Free", replaySessions: 5000, optIdx: ["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY"], optStocks: true, optExpiries: 6, optReplay: true, optReplayDay: 0, optHist: true,
      screener: true, scrLocked: [], strategy: true, analytics: true, journalMax: 100000, export: true, multiDay: true, ads: false, welcomeBonus: 0, weeklyBonus: 0 },
    plus: { tier: "plus", rank: 1, name: "Plus", replaySessions: 15, optIdx: ["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY"], optStocks: true, optExpiries: 4, optReplay: true, optReplayDay: 5, optHist: false,
      screener: true, scrLocked: ["trend", "st"], strategy: false, analytics: true, journalMax: 100000, export: false, multiDay: false, ads: false, welcomeBonus: 500000, weeklyBonus: 50000 },
    pro: { tier: "pro", rank: 2, name: "Pro", replaySessions: 260, optIdx: ["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY"], optStocks: true, optExpiries: 6, optReplay: true, optReplayDay: 0, optHist: true,
      screener: true, scrLocked: [], strategy: true, analytics: true, journalMax: 100000, export: true, multiDay: true, ads: false, welcomeBonus: 1000000, weeklyBonus: 100000 },
  };
  const mk = (id, tier, period, price, validDays, extra) => ({ ...TIERS[tier], id, period, price, validDays, ...extra });
  const PLANS = {
    free: mk("free", "free", null, 0, null),
    plus_m: mk("plus_m", "plus", "month", 149, 31),
    plus_y: mk("plus_y", "plus", "year", 799, 366, { monthly: 149 }),
    pro_m: mk("pro_m", "pro", "month", 249, 31),
    pro_y: mk("pro_y", "pro", "year", 1299, 366, { monthly: 249 }),
  };
  // what each tier gets, for the plan cards (in order)
  const FEATURES = [
    ["Live paper trading: indices, 285 stocks, options", "free", "plus", "pro"],
    ["Option chain", "Nifty, nearest expiry", "All indices + 209 F&O stocks, 4 expiries", "All indices + stocks, every expiry"],
    ["Replay real 1-minute market days", "Last 2 days", "Last 15 days", "Full year (250+ days)"],
    ["Replay options (CE / PE) on past days", "1 a day", "5 a day", "Unlimited"],
    ["Screeners", "Volume + breakout only", "RSI, VWAP, volume, breakout", "Everything, incl. EMA + Supertrend"],
    ["Trade journal", "Last 5 trades", "Unlimited", "Unlimited + CSV export"],
    ["P&L analytics: win rate, risk-reward, drawdown", "", "plus", "pro"],
    ["Option chain on any past day", "", "", "pro"],
    ["Strategy backtester (futures and options)", "", "", "pro"],
    ["Multi-day and blind replays (hidden date)", "", "", "pro"],
    ["Bonus paper money in your wallet", "", "₹5 lakh once + ₹50,000 every week", "₹10 lakh once + ₹1 lakh every week"],
    ["No ads", "", "plus", "pro"],
    ["Chart drawing tools, full screen, lessons", "free", "plus", "pro"],
  ];
  // extra paper money (one-time). Price includes GST.
  const TOPUPS = { topup_1: { id: "topup_1", lakh: 1, price: 100 }, topup_5: { id: "topup_5", lakh: 5, price: 500 }, topup_10: { id: "topup_10", lakh: 10, price: 1000 } };
  // Screener rule groups that need a paid plan (free users keep Volume and Breakout rules)
  const PREMIUM_RULE_GROUPS = ["trend", "st", "rsi", "vwap", "custom"];
  const withGst = (p) => Math.round(p * (1 + GST));
  const api = { PLANS, TIERS, FEATURES, TOPUPS, PREMIUM_RULE_GROUPS, GST, withGst, order: ["free", "plus_m", "plus_y", "pro_m", "pro_y"] };
  if (typeof module === "object" && module.exports) module.exports = api; else root.NPlans = api;
})(typeof self !== "undefined" ? self : this);

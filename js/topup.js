// Paper money: balance, wallet bonuses (Plus / Pro: one-time + weekly), buy more (₹100 = ₹1 lakh), or start over.
// Website build: paid through Razorpay, the server records it, and the app adds it here once.
// Offline build (this folder): there is no payment, so "Add" works instantly for testing.
(function () {
  const { $, $$ } = N, T = NPlans.TOPUPS;
  // credits the server has recorded but this browser has not added yet
  function applyCredits() {
    const total = Ent.paperAdded || 0, done = N.load("paperApplied", 0);
    if (total > done) { Acct.cash += total - done; N.save("paperApplied", total); N.save("paperIn", N.load("paperIn", 0) + total - done); Acct.changed(); N.toast(`Added ${N.rs(total - done)} of paper money`, "ok"); }
  }
  document.addEventListener("ent", applyCredits);
  const add = (amt, why) => { Acct.cash += amt; N.save("paperIn", N.load("paperIn", 0) + amt); Acct.changed(); N.toast(`${N.rs(amt)} added to your paper money${why ? " (" + why + ")" : ""}`, "ok"); };
  // ---- wallet: plan bonuses land here; the user moves them into the trading balance when they want ----
  const weekKey = () => { const d = Math.floor(N.nowIST() / 864e5), mon = d - ((new Date(d * 864e5).getUTCDay() + 6) % 7); return N.ymd(mon * 864e5); }; // Monday of this week (IST)
  const wallet = () => N.load("wallet", 0), setWallet = (v) => { N.save("wallet", Math.max(0, Math.round(v))); paintBadge(); };
  function grant() {
    const p = Ent.p; if (!p || !p.welcomeBonus) return paintBadge(); const got = [];
    if (!N.load("bonus_" + p.tier)) { N.save("bonus_" + p.tier, 1); setWallet(wallet() + p.welcomeBonus); got.push(`${N.rs(p.welcomeBonus)} ${p.name} welcome bonus`); }
    const wk = weekKey(); if (N.load("wkBonus", "") !== wk) { N.save("wkBonus", wk); if (got.length || N.load("wkSeen", 0)) { setWallet(wallet() + p.weeklyBonus); got.push(`${N.rs(p.weeklyBonus)} weekly bonus`); } N.save("wkSeen", 1); }
    if (got.length) N.toast(`🎁 ${got.join(" + ")} added to your wallet. Tap your paper money to use it.`, "ok");
    paintBadge();
  }
  function paintBadge() { const f = document.getElementById("funds"); if (f) f.classList.toggle("has-wallet", wallet() > 0); }
  document.addEventListener("ent", grant); setTimeout(grant, 1500);

  function open() {
    const v = Acct.value(), pl = v - N.CAPITAL - N.load("paperIn", 0), w = wallet(), p = Ent.p;
    const m = N.modal(`<h2>Paper money</h2>
      <div class="tp-bal"><div><small>Account value</small><b>${N.rs(v)}</b></div><div><small>Free cash</small><b>${N.rs(Acct.free())}</b></div><div><small>Overall P&L</small><b class="${N.cls(pl)}">${N.srs(pl)}</b></div></div>
      <p class="note">Lost some of your ₹10 lakh? Add more practice money for free and keep learning. It is not real money and cannot be withdrawn.</p>
      <div class="tp-grid">${Object.values(T).map((t) => `<button class="tp-card" data-t="${t.id}"><b>+ ${N.rs(t.lakh * 1e5)}</b><span>Free</span><small>practice money, not real</small></button>`).join("")}</div>
      ${w > 0 ? `<div class="tp-wallet"><div><small>🎁 Wallet</small><b>${N.rs(w)}</b></div><button class="btn primary" id="tpMove">Add to trading balance</button></div>` : ""}
      <div class="tp-foot"><button class="btn sm ghost danger" id="tpReset">Start over with ₹10 lakh</button><button class="btn sm ghost" id="tpFunds">Open funds and history</button></div>`, { cls: "narrow" });
    $$(".tp-card", m.el).forEach((b) => (b.onclick = () => buy(T[b.dataset.t], m)));
    const mv = $("#tpMove", m.el); mv && (mv.onclick = () => { const amt = wallet(); if (!amt) return; setWallet(0); add(amt, "from your wallet"); m.close(); });
    const pls = $("#tpPlans", m.el); pls && (pls.onclick = () => { m.close(); Ent.showPlans(); });
    $("#tpReset", m.el).onclick = () => { if (!confirmReset()) return; Acct.reset(); N.save("paperIn", 0); m.close(); N.toast("Fresh start: ₹10,00,000 paper money", "ok"); };
    $("#tpFunds", m.el).onclick = () => { m.close(); App.go("trade", { tab: "funds" }); };
  }
  // a two-tap confirm, without browser pop-ups
  let armed = 0; function confirmReset() { if (Date.now() - armed < 4000) return true; armed = Date.now(); N.toast("Tap again to erase all positions, orders and history and start with ₹10 lakh", "err"); return false; }

  async function buy(t, m) {
    // everything is free: extra practice money is added at once, no payment
    { add(t.lakh * 1e5, "free"); m.close(); return; }
    try {
      const o = await Ent.api("/checkout", { topup: t.id });
      await Ent.loadScript("https://checkout.razorpay.com/v1/checkout.js");
      const u = Ent.user || {};
      const rz = new window.Razorpay({ key: o.keyId, order_id: o.orderId, amount: o.amount, currency: "INR", name: "NINJA PAPER TRADE", description: `Paper money +${t.lakh} lakh`,
        prefill: { name: u.name || "", email: u.email || "", contact: u.phone || "" }, theme: { color: "#38bdf8" },
        handler: async (r) => { try { await Ent.api("/verify", r); m.close(); await Ent.refresh(); } catch (e) { N.toast("Payment received. If the money doesn't show in a minute, refresh: " + e.message, "err"); } } });
      rz.on("payment.failed", (r) => N.toast("Payment failed: " + ((r.error && r.error.description) || "try again"), "err"));
      rz.open();
    } catch (e) { if (!e.locked) N.toast(e.message, "err"); }
  }
  window.Topup = { open, applyCredits, grant, wallet };
})();

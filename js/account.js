// Account, plans, login and the data/backtest provider.
// LOCAL mode: no login, data from the data folder, plan from config.js (for testing on your PC).
// CLOUD mode: Firebase login (Google or phone OTP), every paid thing is decided by the server.
// The browser only SHOWS locks; the server is what actually refuses data a user hasn't paid for.
(function () {
  const { $, $$ } = N;
  const CFG = window.NINJA_CONFIG || {}, CLOUD = CFG.MODE === "cloud", PL = window.NPlans, PLANS = PL.PLANS;
  const E = (window.Ent = {
    cloud: CLOUD, user: null, plan: CLOUD ? "free" : PLANS[CFG.LOCAL_PLAN] ? CFG.LOCAL_PLAN : "pro_y", until: null, lists: {}, ready: false,
    active() { return this.plan !== "free" && (!this.until || this.until > Date.now()); },
    get p() { return PLANS[this.active() ? this.plan : "free"]; },
    can(f) { return !!this.p[f]; },
    // ---- data the Practice screen needs ----
    dayList(inst) { return this.lists[inst] ? this.lists[inst].days : N.intraDays(inst); },
    dayOpen(inst, d) { const L = this.dayList(inst), n = this.p.replaySessions; return L.indexOf(d) >= L.length - n; },
    async loadDays(inst, days) { if (!CLOUD) { if (days.length) await N.loadIntra(inst, days[0], days[days.length - 1]); return; } const NI = window.NI[inst] || (window.NI[inst] = { days: [] }), have = new Set(NI.days.map((x) => x[0]));
      for (const d of days) if (!have.has(d)) { const r = await api(`/day?inst=${inst}&d=${d}`); NI.days.push(r.day); }
      NI.days.sort((a, b) => (a[0] < b[0] ? -1 : 1)); },
    async backtest(params) {
      const p = NStrat.clean(params);
      if (CLOUD) return api("/backtest", p);
      const L = this.dayList(p.inst), days = L.slice(-Math.min(p.sessions, this.p.replaySessions));
      await N.loadIntra(p.inst, days[0], days[days.length - 1]);
      return NStrat.run(N.intra(p.inst, days[0], days[days.length - 1]), p, window.Opt ? (t) => Opt.ivAt(p.inst, t) : null);
    },
    idToken: () => token(), // used by the broker relay on the website
  });

  // ---------- server calls (cloud) ----------
  let fb = null;
  async function token() { const u = fb && fb.auth().currentUser; return u ? u.getIdToken() : null; }
  async function api(path, body) {
    const t = await token(), h = { "Content-Type": "application/json" }; if (t) h.Authorization = "Bearer " + t;
    if (fb && fb.appCheck && CFG.APP_CHECK_KEY) { try { const ac = await fb.appCheck().getToken(); h["X-Firebase-AppCheck"] = ac.token; } catch (e) {} }
    const r = await fetch(CFG.API + path, { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 402) { E.showPlans(j.error || "This needs a paid plan."); throw Object.assign(new Error(j.error || "locked"), { locked: true }); }
    if (!r.ok) throw new Error(j.error || `Server error ${r.status}`);
    return j;
  }
  E.api = api; E.refresh = () => refresh(); E.loadScript = (src) => loadScript(src);
  async function refresh() {
    const me = await api("/me"); E.plan = me.plan; E.until = me.until; E.paperAdded = me.paperAdded || 0; E.user = E.user || {}; if (me.user && me.user.name) E.user.name = me.user.name;
    for (const inst of ["NIFTY", "BANKNIFTY"]) E.lists[inst] = await api(`/days?inst=${inst}`);
    chip(); document.dispatchEvent(new Event("ent"));
  }

  // ---------- login (cloud) ----------
  E.start = (boot) => {
    if (!CLOUD) { E.ready = true; boot(); chip(); return; }
    fb = window.firebase; fb.initializeApp(CFG.FIREBASE);
    if (CFG.APP_CHECK_KEY && fb.appCheck) fb.appCheck().activate(new fb.appCheck.ReCaptchaEnterpriseProvider(CFG.APP_CHECK_KEY), true);
    let booted = false;
    fb.auth().onAuthStateChanged(async (u) => {
      if (!u) { E.user = null; loginScreen(); return; }
      E.user = { uid: u.uid, name: u.displayName || u.phoneNumber || "Trader", email: u.email, phone: u.phoneNumber, photo: u.photoURL };
      const ls = $(".login"); ls && ls.remove();
      try { await refresh(); } catch (e) { N.toast("Could not reach the server: " + e.message, "err"); }
      E.ready = true; if (!booted) { booted = true; boot(); } chip();
    });
  };
  function loginScreen() {
    if ($(".login")) return;
    const el = N.h(`<div class="login"><div class="lg-card">
      <div class="lg-logo">NINJA</div><div class="lg-sub">PAPER TRADING</div>
      <p class="lg-lead">Sign in to save your progress and unlock real market replays.</p>
      <button class="btn big full g-btn" id="gIn"><svg viewBox="0 0 48 48" width="20" height="20"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> Continue with Google</button>
      <div class="lg-or"><span>or use your phone</span></div>
      <div id="ph1"><div class="lg-phone"><span>+91</span><input id="phn" type="tel" inputmode="numeric" maxlength="10" placeholder="10-digit mobile number"></div><button class="btn big full primary" id="sendOtp">Send OTP</button></div>
      <div id="ph2" class="hide"><input id="otp" type="text" inputmode="numeric" maxlength="6" placeholder="6-digit OTP" autocomplete="one-time-code"><button class="btn big full primary" id="verOtp">Verify & sign in</button><button class="lnk" id="chg">Change number</button></div>
      <div id="recap"></div><p class="lg-fine">Paper trading only. No real money is traded. By continuing you agree to the <a href="terms.html" target="_blank">Terms</a> and <a href="privacy.html" target="_blank">Privacy Policy</a>.</p></div></div>`);
    document.body.appendChild(el);
    const A = fb.auth(); let conf = null, verifier = null;
    // inside the Android/iOS app Google blocks web pop-ups, so the native plugin signs in and hands us the credential
    const NAT = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins.FirebaseAuthentication;
    $("#gIn", el).onclick = async () => { try {
      if (NAT) { const r = await NAT.signInWithGoogle(); await A.signInWithCredential(fb.auth.GoogleAuthProvider.credential(r.credential.idToken)); return; }
      await A.signInWithPopup(new fb.auth.GoogleAuthProvider()); } catch (e) { if (e.code === "auth/popup-blocked") A.signInWithRedirect(new fb.auth.GoogleAuthProvider()); else N.toast(msg(e), "err"); } };
    const natPhone = (num) => new Promise(async (ok, no) => { const h = await NAT.addListener("phoneCodeSent", (ev) => { h.remove(); ok({ confirm: (code) => A.signInWithCredential(fb.auth.PhoneAuthProvider.credential(ev.verificationId, code)) }); });
      NAT.addListener("phoneVerificationFailed", (ev) => no(new Error(ev.message || "Could not send OTP"))); NAT.signInWithPhoneNumber({ phoneNumber: num }).catch(no); });
    $("#sendOtp", el).onclick = async () => {
      const n = $("#phn", el).value.replace(/\D/g, ""); if (!/^[6-9]\d{9}$/.test(n)) return N.toast("Enter a valid 10-digit Indian mobile number", "err");
      const b = $("#sendOtp", el); b.disabled = true; b.textContent = "Sending…";
      try { if (NAT) conf = await natPhone("+91" + n); else { verifier = verifier || new fb.auth.RecaptchaVerifier("recap", { size: "invisible" }); conf = await A.signInWithPhoneNumber("+91" + n, verifier); }
        $("#ph1", el).classList.add("hide"); $("#ph2", el).classList.remove("hide"); $("#otp", el).focus(); N.toast("OTP sent to +91 " + n); }
      catch (e) { N.toast(msg(e), "err"); } finally { b.disabled = false; b.textContent = "Send OTP"; }
    };
    $("#verOtp", el).onclick = async () => { const c = $("#otp", el).value.trim(); if (!/^\d{6}$/.test(c)) return N.toast("Enter the 6-digit OTP", "err");
      try { await conf.confirm(c); } catch (e) { N.toast(msg(e), "err"); } };
    $("#chg", el).onclick = () => { $("#ph2", el).classList.add("hide"); $("#ph1", el).classList.remove("hide"); };
  }
  const msg = (e) => ({ "auth/invalid-verification-code": "Wrong OTP. Check the SMS and try again.", "auth/too-many-requests": "Too many tries. Wait a few minutes.", "auth/code-expired": "That OTP expired. Send a new one.", "auth/popup-closed-by-user": "Sign-in window closed." }[e.code] || e.message);

  // ---------- account chip in the header ----------
  document.addEventListener("name", () => chip());
  function chip() {
    const top = $(".top"); if (!top) return; let c = $("#acct");
    if (!c) { c = N.h(`<button class="acct" id="acct"></button>`); top.appendChild(c); c.onclick = account; }
    const p = E.p, nm = N.load("name", "") || (E.user && E.user.name) || "You";
    c.innerHTML = `<span class="av">${E.user && E.user.photo ? `<img src="${N.esc(E.user.photo)}" alt="">` : N.esc(nm[0] || "N").toUpperCase()}</span><span class="pl free">FREE</span>`;
  }
  function account() {
    const p = E.p, until = E.until ? N.fmtDate(E.until, true) : null;
    const m = N.modal(`<div class="acc"><div class="k">Your account</div><h2>${N.esc(N.load("name", "") || (E.user && E.user.name) || "Trader")} <button class="btn sm ghost" id="rename">Change name</button></h2>
      <p class="note">${E.user ? N.esc(E.user.email || E.user.phone || "") : "Running from your PC. Login and payments are switched on in the website build."}</p>
      <div class="acc-plan pl-free"><div><small>Plan</small><b>Free · everything included</b><small>Education only. No ads, no payments.</small></div></div>
      ${CLOUD ? `<button class="btn danger" id="out">Sign out</button>` : ""}</div>`, { cls: "narrow" });
    $("#rename", m.el).onclick = () => { m.close(); App.askName(true); };
    const o = $("#out", m.el); o && (o.onclick = async () => { await fb.auth().signOut(); location.reload(); });
  }

  // ---------- plans + checkout ----------
  // pricing page: monthly / yearly switch, Free / Plus / Pro cards, feature list
  // Everything in NINJA PAPER TRADE is free. There is nothing to buy. Old "locked" paths land here and just explain that.
  E.showPlans = (reason) => {
    N.modal(`<div class="freebox"><div class="emo-big">🎁</div><h2>Everything here is free</h2>
      <p class="lead">Backtesting, past-day practice, option chains on any past date, live crypto and live NSE through your own broker: all free, no ads, no payment.</p>
      ${reason ? `<p class="note">${N.esc(reason)}</p>` : ""}
      <p class="note">This is an education app. We may add an optional Pro mode later; anything free today stays free.</p>
      <button class="btn primary full" id="fbOk">Got it</button></div>`, { cls: "narrow" }).el.querySelector("#fbOk").onclick = (e) => e.target.closest(".modal-wrap").querySelector(".x").click();
  };
  async function buy(plan, coupon, m) {
    if (!CLOUD) return N.toast("Payments are switched on in the website build (cloud mode).", "err");
    try {
      const o = await api("/checkout", { plan, coupon });
      if (o.granted) { m.close(); await refresh(); return celebrate(); } // 100% coupon: no payment needed
      await loadScript("https://checkout.razorpay.com/v1/checkout.js");
      const rz = new window.Razorpay({ key: o.keyId, order_id: o.orderId, amount: o.amount, currency: "INR", name: "NINJA PAPER TRADE", description: `${PLANS[plan].name} (${PLANS[plan].period === "year" ? "1 year" : "1 month"})`,
        prefill: { name: E.user.name, email: E.user.email || "", contact: E.user.phone || "" }, theme: { color: "#38bdf8" },
        handler: async (r) => { try { await api("/verify", r); m.close(); await refresh(); celebrate(); } catch (e) { N.toast("Payment received. If your plan doesn't show in a minute, refresh: " + e.message, "err"); } } });
      rz.on("payment.failed", (r) => N.toast("Payment failed: " + ((r.error && r.error.description) || "try again"), "err"));
      rz.open();
    } catch (e) { if (!e.locked) N.toast(e.message, "err"); }
  }
  function celebrate() { N.toast(`🎉 ${E.p.name} unlocked`, "ok"); if (window.App && App.cur) App.go(App.cur); }
  const loadScript = (src) => new Promise((ok, no) => { if ([...document.scripts].some((s) => s.src === src)) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("Could not load the payment window")); document.head.appendChild(s); });
})();

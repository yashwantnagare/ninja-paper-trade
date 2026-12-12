// Legal: Terms of Use, Risk Disclosure, Privacy Policy, Refund Policy and FAQ.
// One source for the app (screen "legal" + the must-accept screen) and the website pages.
// Fill in CO below before going live. Bump TOS_V whenever the Terms change: everyone is asked to accept again.
(function () {
  const CO = {
    name: "[YOUR NAME / BUSINESS NAME]", addr: "[REGISTERED ADDRESS], India", email: "[SUPPORT EMAIL]",
    gro: "[GRIEVANCE OFFICER NAME]", groMail: "[GRIEVANCE EMAIL]", city: "[CITY]", updated: "11 December 2026",
  };
  const TOS_V = "2026.12.11";
  const app = "NINJA PAPER TRADE";

  const TERMS = `
<p class="note">Version ${TOS_V} · last updated ${CO.updated}. Please read these Terms fully. By ticking "I agree", creating an account, or using ${app} in any way, you accept them. If you do not agree, do not use ${app}.</p>

<h2>1. Who we are and what these Terms cover</h2>
<p>1.1 ${app} (the "Platform", "we", "us", "our") is an educational paper-trading simulator operated by ${CO.name}, ${CO.addr}. These Terms of Use ("Terms") are a binding agreement between you ("you", "user") and us, and cover the website, the mobile apps, the application programming interfaces and every feature, plan, top-up, content and communication offered under the ${app} name.</p>
<p>1.2 These Terms include, by reference, the Risk Disclosure, the Privacy Policy, the Refund and Cancellation Policy and the FAQ shown in the Platform (together, the "Policies"). If a Policy and these Terms differ, these Terms prevail unless the Policy says otherwise.</p>
<p>1.3 This document is an electronic record under the Information Technology Act, 2000 and the rules made under it. It does not need a physical or digital signature. Ticking the box, tapping "I agree" or continuing to use the Platform is your acceptance.</p>

<h2>2. Educational simulator only. No real trading, no advice</h2>
<p>2.1 The Platform is for learning and practice only. All trades are simulated with virtual ("paper") money. No order you place on the Platform is sent to any stock exchange, broker or clearing house, and no security, derivative, commodity or currency is bought, sold or held for you.</p>
<p>2.2 <b>We are not registered with the Securities and Exchange Board of India (SEBI)</b> as a stock broker, sub-broker, authorised person, investment adviser, research analyst, portfolio manager or in any other capacity, and we do not hold ourselves out as such. We are not a member of any stock exchange.</p>
<p>2.3 Nothing on the Platform is investment advice, research, a recommendation, a tip, a call, a signal, a solicitation or an offer to buy or sell any security or derivative. This includes, without limitation, screener results, indicators (EMA, VWAP, Supertrend, RSI and others), strategy backtests, replays, coach grades, lessons, examples, notifications, "top movers" lists and any text, chart or number shown anywhere on the Platform. Screeners and indicators are mechanical calculations shown to help you learn how they work, not suggestions to act.</p>
<p>2.4 We do not provide tips, calls, portfolio management, guaranteed returns, assured profits or any paid advisory service, and we will never ask you to transfer money to trade on your behalf. Any person claiming to offer such services in our name is not authorised by us. Report them to ${CO.email}.</p>
<p>2.5 You alone decide whether, when and how to trade with real money, through a SEBI-registered intermediary of your choice. Before trading real money, consider consulting a SEBI-registered investment adviser.</p>

<h2>3. Eligibility</h2>
<p>3.1 You must be at least 18 years old and competent to contract under the Indian Contract Act, 1872. By accepting these Terms you confirm this. If you are under 18, do not use the Platform.</p>
<p>3.2 You must not use the Platform if you are barred from doing so under any law that applies to you, or if we have previously suspended or terminated your account.</p>

<h2>4. Prices, market data and their limits</h2>
<p>4.1 <b>All prices on the Platform may differ from actual exchange prices.</b> Prices, charts, option premiums, option Greeks, implied volatility, lot sizes, expiry dates, holiday calendars, margins, charges and every other number on the Platform are provided for learning only. They may be delayed, approximated, modelled, rounded, incomplete, stale, out of order or simply wrong.</p>
<p>4.2 Option premiums for past days and for times when a live feed is not available are estimated by a pricing model from the price of the underlying index or stock, its volatility and the time left to expiry. They are not exchange-traded prices and can differ materially from what was actually traded. Open interest, volume, bid-ask spreads, liquidity, slippage, circuit limits, freezes and auctions are not, or not fully, simulated.</p>
<p>4.2A Many real-world events are left out or simplified, including margin calls and peak-margin rules, physical settlement of stock derivatives, early exercise and assignment, settlement cycles, dividends, splits, bonuses and other corporate actions, exchange holidays announced at short notice, taxes (such as STT, GST and income tax) and the exact charges of any particular broker. Charges shown are approximations.</p>
<p>4.3 Fills in the simulator follow simplified rules. A simulated order may fill at a price, time or quantity that would not have been possible in the real market, and simulated profits and losses will differ from real results. Past results in replays, backtests or the journal do not indicate or guarantee future results. A backtest applies a fixed rule to past data that is already known, so it can look better than the same rule would do in real time.</p>
<p>4.4 Where the Platform shows current-day data, it may come from a connection that you set up with your own broker account and keys, for your personal use, and is subject to that broker's terms. We may switch any data source off, delay it, or replace it with end-of-day data at any time, including to comply with the directions of SEBI, a stock exchange or a data vendor.</p>
<p>4.4A Live prices you see through your own broker connection are for your own personal viewing only. You must not share, rebroadcast, record for others, screen-share, stream or publish them, or use them to give anyone tips, calls or recommendations.</p>
<p>4.5 Historical market data is sourced from third parties and public sources and is the property of its respective owners. You may view it within the Platform only. You must not copy, download in bulk, scrape, store, resell, redistribute, publish or create a competing product from it.</p>
<p>4.6 We make no warranty that any data is accurate, complete, timely or fit for any purpose. Do not rely on any number on the Platform for a real trading, tax, accounting or legal decision.</p>

<h2>5. Your account</h2>
<p>5.1 You may sign in with Google or with your mobile number and a one-time password. You must give true information and keep it current.</p>
<p>5.2 Your account is personal. Do not share it, sell it or let anyone else use it. You are responsible for everything done through your account and for keeping your device and login secure. Tell us at once at ${CO.email} if you suspect misuse.</p>
<p>5.2A Your paper trades, journal, watchlist, drawings and settings are kept in the storage of your own browser or app. Clearing that storage, using private browsing, changing device or uninstalling the app can erase them, and we cannot recover them for you. Back up anything you want to keep using the export option where it is offered.</p>
<p>5.3 We may refuse, suspend or close an account, with or without notice, if we reasonably believe it breaches these Terms, the law, or harms other users, us or the Platform.</p>

<h2>6. Paper money, wallet and bonuses</h2>
<p>6.1 "Paper money", "virtual funds", "wallet", "trading balance", "bonus" and every amount shown in the Platform are virtual units for simulation only. <b>They have no monetary value, are not a deposit, stored value, e-money, wallet balance or prepaid payment instrument, cannot be withdrawn, redeemed, exchanged, transferred, gifted, sold or converted into cash, goods, services or any real asset, and earn no interest.</b> The ₹ sign is used only to make the simulation feel realistic.</p>
<p>6.2 Extra paper money is free and is added at your request. It is not a deposit of money with us and is never sold.</p>
<p>6.3 Any bonus of virtual units is promotional and discretionary and may be changed, paused or withdrawn at any time.</p>
<p>6.4 Simulated profits do not entitle you to any reward, payment or prize. The Platform runs no contest, game of chance, betting, wagering or prize scheme of any kind.</p>
<p>6.5 We may correct, reverse or reset any balance, position, order or trade that results from an error, a bug, a data problem or misuse.</p>

<h2>7. Free service, market data and your broker</h2>
<p>7.1 The Platform is an education service and is currently free. We charge nothing and sell nothing today. If we ever offer an optional paid plan, its features and price will be shown before purchase and you will be asked to accept its terms separately; features that are free when you use them will not be taken away from you retrospectively. Paid plans, if offered, will have their own price, renewal, cancellation and refund terms, shown to you before you pay.</p>
<p>7.2 <b>Market data.</b> Indian exchange price data that comes with the Platform (for replays, backtests, option chains on past days, screeners and charts) is at least 30 days old, in line with SEBI's revised norms for sharing and using market price data for educational purposes (announced in May 2026 and in force from 1 July 2026), which require a lag of at least 30 days. The app does not show any bundled exchange price newer than that. It is shown to teach, never to suggest what any security will do next.</p>
<p>7.3 <b>Estimated option prices.</b> Option prices for past days are estimated from the real price of the underlying, its volatility (India VIX for indices) and the time left to expiry. They are not exchange quotes and can differ from what actually traded.</p>
<p>7.4 <b>Your own broker (optional).</b> You may connect your own broker account's market-data API to see live prices. The key is stored only in the app on your own device, is used only to read prices for your personal use, and is never stored by us. In the mobile app your device talks to your broker directly. On the website, because browsers block web pages from calling broker APIs, each request passes through our relay, which forwards it to your broker and keeps no copy of your key or of the prices. No real order is ever placed through the Platform. Your use of your broker's API is governed by your broker's terms and charges, and you are responsible for complying with them.</p>
<p>7.5 Crypto and gold prices come from a public market data feed (currently Binance's public market-data service, which your device contacts directly) and are for practice only. Crypto and gold are not offered for real trading on the Platform, and nothing here is an offer of any virtual digital asset.</p>
<h2>8. Acceptable use</h2>
<p>You agree not to: (a) use the Platform for any unlawful purpose; (b) present simulated results as real trading results, or use screenshots of the Platform to promote any paid tip, advisory, signal or "guaranteed return" service; (c) offer tips, calls or advice to others using the Platform or our name; (d) scrape, crawl, mirror, frame or bulk-download any part of the Platform or its data; (e) reverse engineer, decompile, tamper with, bypass the locks of, or attack the Platform, its servers or its security; (f) create multiple accounts to get more free usage or bonuses; (g) resell, sub-license or share paid access; (h) upload malware or harmful content; (i) impersonate anyone; or (j) do anything that disrupts the Platform or other users.</p>

<h2>9. Intellectual property</h2>
<p>9.1 The Platform, its software, design, logo, the name ${app}, lessons, text, graphics and the arrangement of data are owned by us or our licensors and are protected by law. We give you a limited, personal, non-exclusive, non-transferable, revocable licence to use the Platform for your own learning, in line with these Terms.</p>
<p>9.2 Third-party names, indices and marks (for example NIFTY, SENSEX, NSE, BSE and company names) belong to their owners. Their use is descriptive only and does not imply any endorsement, sponsorship or affiliation.</p>
<p>9.3 Some parts of the Platform, such as fonts and software libraries, are third-party open-source components. Each stays under its own licence, and nothing in these Terms limits the rights that licence gives you.</p>
<p>9.4 If you send us ideas, suggestions or feedback, we may use them freely without paying you or owing you anything.</p>

<h2>10. Third-party services</h2>
<p>The Platform relies on third parties (for example Google sign-in, Firebase hosting, Razorpay, app stores, and any broker you connect). We are not responsible for their services, availability, data or terms, and your use of them is at your own risk and under their terms.</p>
<p>If you download the mobile app from an app store (for example Google Play or the Apple App Store), that store's own terms also apply to the download. The store is not a party to these Terms and is not responsible for the Platform, its content, support or any claim about it; we are.</p>

<h2>11. Availability and changes</h2>
<p>We provide the Platform on an "as is" and "as available" basis. We may change, add, limit or remove any feature, data set, plan or content, or suspend the Platform for maintenance, at any time. We do not guarantee that the Platform will be uninterrupted, error-free, secure, or that data or progress will never be lost. We are not liable for delay or failure caused by events beyond our reasonable control, such as outages of internet, cloud, data or payment providers, natural events or orders of authorities.</p>
<p>If you find a security problem in the Platform, please tell us privately at ${CO.email} and give us reasonable time to fix it before disclosing it. Do not access, change or delete data that is not yours while testing.</p>

<h2>12. Disclaimer of warranties</h2>
<p>To the fullest extent permitted by law, we disclaim all warranties, express or implied, including warranties of accuracy, completeness, merchantability, fitness for a particular purpose, non-infringement, and any warranty arising from course of dealing or usage of trade.</p>

<h2>13. Limitation of liability</h2>
<p>13.1 To the fullest extent permitted by law, we, our owners, employees and partners are not liable for any loss of profit, trading or investment loss, loss of opportunity, loss of data, or any indirect, incidental, special, consequential or punitive damages, arising from or related to the Platform, its data, or any decision you make, including any real-money trade you place after using the Platform, even if we were told such loss was possible.</p>
<p>13.2 Our total liability for all claims relating to the Platform is limited to the amount you actually paid us in the 12 months before the event giving rise to the claim.</p>
<p>13.3 Nothing in these Terms limits any liability that cannot be limited under applicable law, including your rights under the Consumer Protection Act, 2019.</p>

<h2>14. Indemnity</h2>
<p>You agree to indemnify and hold us harmless from any claim, loss, penalty or expense (including reasonable legal fees) arising from your breach of these Terms or the law, your misuse of the Platform, or your presenting the Platform's content as advice, tips or real results.</p>

<h2>15. Privacy</h2>
<p>We handle your personal data as set out in the Privacy Policy, in line with the Digital Personal Data Protection Act, 2023 and the rules made under it.</p>

<h2>16. Suspension and termination</h2>
<p>You may stop using the Platform and ask us to delete your account at any time. We may suspend or terminate your access under clause 5.3 or clause 8. On termination, your licence ends, and virtual balances, history and unused bonuses may be deleted. If your account is inactive for a long time, we may delete it after giving you notice by email or in the app, as the Privacy Policy explains. Paid periods are refundable only as the Refund and Cancellation Policy allows. Clauses that by their nature should survive (including 2, 4, 6, 9, 12, 13, 14, 18 and 19) survive termination.</p>

<h2>17. Changes to these Terms</h2>
<p>We may update these Terms. We will show the new version in the Platform and ask you to accept it again before you continue. If you do not accept, stop using the Platform. The version you accepted, and when, is recorded. We may send notices about these Terms, your account or security to the email or mobile number on your account, or show them in the Platform.</p>

<h2>18. Governing law and disputes</h2>
<p>These Terms are governed by the laws of India. Please contact the Grievance Officer first; most issues are resolved there. Subject to that, and to any consumer forum that has jurisdiction under the Consumer Protection Act, 2019, the courts at ${CO.city} have exclusive jurisdiction.</p>

<h2>19. Grievance Officer and contact</h2>
<p>Under the Information Technology Act, 2000 and the rules made under it, our Grievance Officer is ${CO.gro}, ${CO.groMail}, ${CO.addr}. We acknowledge a complaint within 24 hours and aim to resolve it within 15 days. General support: ${CO.email}.</p>

<h2>20. General</h2>
<p>If any part of these Terms is held invalid, the rest remains in force. Our failure to enforce a right is not a waiver. You may not transfer your rights under these Terms; we may transfer ours to a successor business. These Terms, with the Policies, are the entire agreement between you and us about the Platform. Headings are for convenience only.</p>`;

  const RISK = `
<p class="note">Please read this before you use ${app}. It is part of the Terms of Use.</p>
<ul>
<li><b>This is a simulator.</b> No real money is invested and no real order is placed. Paper profits are not real profits.</li>
<li><b>We are not SEBI-registered</b> and give no investment advice, tips, calls or recommendations. Nothing here tells you what to buy or sell.</li>
<li><b>Data is for education.</b> NSE/BSE prices that come with the app are at least 30 days old (SEBI's rule for education). Live NSE prices appear only if you connect your own broker. Option prices for past days are estimated, not exchange prices. Fills, slippage, liquidity and charges are simplified.</li>
<li><b>Real trading is risky.</b> In SEBI's own studies, about 9 out of 10 individual traders in equity futures and options lost money; their average loss was large and loss-makers also paid significant transaction costs. Options can lose 100% of the premium quickly, and option sellers can lose more than the money they put in.</li>
<li><b>Simulation is not reality.</b> Trading with paper money feels different from trading your own money. Fear, greed, liquidity and real costs change results. Doing well here does not mean you will do well with real money.</li>
<li><b>Past results do not predict future results.</b> This applies to replays, backtests, screeners and the journal. Backtests know the past in hindsight and can look better than real trading would.</li>
<li><b>Beware of fake "advisers".</b> We never offer tips, calls, paid groups or managed accounts, and never ask you to send money to trade for you. Anyone who does so in our name is not us.</li>
<li>If you choose to trade real money, use only a SEBI-registered broker, trade only money you can afford to lose, and consider advice from a SEBI-registered investment adviser.</li>
</ul>`;

  const PRIVACY = `
<p class="note">Last updated ${CO.updated}. This explains what personal data ${app} collects and why, under the Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025. ${CO.name} is the data fiduciary.</p>
<h2>What we collect</h2><ul>
<li><b>Account:</b> your name, and your email (Google sign-in) or mobile number (OTP sign-in).</li>
<li><b>Purchases (only if you ever buy a paid plan):</b> plan, amount, date and the payment reference from Razorpay. We never receive your full card, UPI or bank details.</li>
<li><b>Usage:</b> plan limits used per day (for example replays and backtests), consent records (Terms version, time, browser), basic security logs.</li>
<li><b>On your device only:</b> your paper trades, journal, watchlist, drawings and settings are stored in your browser or app storage. They are not sent to us unless a feature says so.</li>
<li><b>Broker keys:</b> if you connect your own broker, its key is stored only on your device. On the website, price requests pass through our relay, which forwards them and keeps no copy of your key or of the prices.</li>
<li><b>What we do not collect:</b> we do not use advertising or tracking cookies, third-party analytics, your contacts, your precise location or your real brokerage holdings.</li></ul>
<h2>Services your device contacts directly</h2><p>Some features make your device talk to a third party directly, which means that party sees your IP address and basic device information under its own privacy policy: Binance's public market-data service (crypto prices), your broker (if you connect one in the mobile app), Google (sign-in and, where enabled, app-integrity checks) and Razorpay (only at checkout).</p>
<h2>Why we use it</h2><p>To sign you in, give you the plan you paid for, prevent misuse, meet tax and legal duties, and answer your support requests. We do not sell your data and we do not use it for third-party advertising.</p>
<h2>Who we share it with</h2><p>Only processors that run the service for us: Google Firebase (sign-in, database, hosting), Razorpay (payments), and authorities where the law requires it.</p>
<h2>How long we keep it</h2><p>While your account is active. If you stop using your account for a long period, we may delete it after notifying you first. Payment and tax records are kept for the period the law requires (usually 8 years). Other data is deleted within 90 days of account deletion.</p>
<h2>Your rights</h2><p>You can ask to access a summary of your personal data, correct, complete, update or erase it, withdraw consent (as easily as you gave it), and nominate someone to act for you if you die or become unable to, by writing to ${CO.groMail}. Withdrawing consent does not affect processing done before it. We respond within the time the law sets. If you are not satisfied, you may complain to the Data Protection Board of India.</p>
<h2>Children</h2><p>${app} is only for people aged 18 or older. We do not knowingly collect personal data of anyone under 18. If you believe a child has given us data, write to ${CO.groMail} and we will delete it.</p>
<h2>Security</h2><p>Data is encrypted in transit, access is limited, and paid data is checked on the server. No system is perfectly secure; tell us at once if you notice anything unusual. If a personal data breach affects you, we will tell you and the Data Protection Board of India as the law requires, including what happened, what it may mean for you and what we are doing about it.</p>
<h2>Where data is processed</h2><p>Our service providers may store or process data on servers outside India, where the law allows it.</p>
<h2>Changes</h2><p>If we change this policy in a way that matters, we will show the new version in the app and, where the law requires, ask for your consent again.</p>
<h2>Contact</h2><p>Grievance Officer: ${CO.gro}, ${CO.groMail}, ${CO.addr}.</p>`;

  const REFUND = `
<p class="note">Last updated ${CO.updated}.</p>
<ul>
<li>Everything in ${app} is free today. Nothing is sold, so there is nothing to refund or cancel.</li>
<li>If you were ever charged by anyone claiming to sell ${app}, it was not us. Write to ${CO.email}.</li>
<li>If we introduce a paid plan later, its refund and cancellation terms will be published here and shown to you before you pay.</li>
</ul>`;

  const FAQ = [
    ["Is this real trading?", "No. Everything is paper trading with virtual money. No order reaches any exchange or broker, and no real money is made or lost on trades."],
    ["Can I withdraw my paper money or profits?", "No. Paper money, wallet balances and bonuses are virtual, have no cash value and can never be withdrawn or converted."],
    ["Are you SEBI-registered? Do you give tips?", "We are not SEBI-registered and we never give tips, calls or advice. NINJA PAPER TRADE is a learning tool. Screeners and indicators only show how those tools work."],
    ["Are the prices the same as the market?", "Not always. Live prices can be delayed or missing. Option prices for past days are modelled from the real index or stock price, its volatility and time to expiry, so they can differ from what actually traded. Use them to learn, not to make real decisions."],
    ["Why does the market say closed?", "NSE trades 9:15 AM to 3:30 PM IST on working days. Outside those hours prices freeze at the last close and orders wait as AMO (after-market orders). Use Practice to trade a past day at any time."],
    ["What is a replay?", "Pick a real past session. It plays candle by candle like a live market, and you trade it with practice money. You can pause, speed up and replay."],
    ["What does the Backtest Lab do?", "You pick a market and a rule (or build your own) and the app runs it over years of real past data: every trade, charges, the equity curve against buy & hold, a luck test and a robustness check. Past results don't predict the future."],
    ["Is it really free?", "Yes. Everything is free: backtesting, practice, past-day option chains, live crypto and live NSE through your own broker. No ads today."],
    ["Why is the NSE data 30 days old?", "SEBI requires market price data used for education to be at least 30 days old. For live prices, connect your own broker in the Live tab."],
    ["Which brokers can I connect?", "Upstox and Fyers (their data APIs are free) and Dhan (its Data API is a paid add-on at Dhan). Angel One and Zerodha are coming. Your key stays on your own device: paste it once in the Live tab."],
    ["Are past option prices real?", "The underlying price and India VIX are real. The option premiums are estimated from them with the Black-Scholes method, because exchange option archives are not free to share. Good for learning, not exact."],
    ["Where are my trades stored?", "On your device (browser or app storage). Clearing your browser data or reinstalling can erase them. Nothing about your trades is sent to us."],
    ["How do I delete my account or data?", `Write to ${CO.groMail} from your registered email or number. We delete your account data within 90 days, except records the law requires us to keep.`],
    ["Who do I contact for a problem?", `Support: ${CO.email}. Grievance Officer: ${CO.gro}, ${CO.groMail}. We acknowledge within 24 hours and aim to resolve within 15 days.`],
  ];
  const faqHtml = () => `<div class="faq">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div>`;

  const PAGES = { terms: ["Terms of Use", TERMS], risk: ["Risk disclosure", RISK], privacy: ["Privacy Policy", PRIVACY], refund: ["Refunds", REFUND], faq: ["FAQ", null] };
  const Legal = (window.Legal = { V: TOS_V, CO, PAGES, html: (k) => (k === "faq" ? faqHtml() : PAGES[k][1]) });

  // screen: opened from the footer links (no tab)
  if (window.App) App.register("legal", {
    mount(root) { this.el = root; },
    show(arg) { const k = (arg && arg.page) || this.k || "terms"; this.k = k; const root = this.el;
      root.innerHTML = `<div class="legal"><h1>${PAGES[k][0]}</h1><div class="seg" id="lgT">${Object.entries(PAGES).map(([id, [t]]) => `<button data-p="${id}" class="${id === k ? "on" : ""}">${t}</button>`).join("")}</div><div class="card" style="margin-top:14px">${Legal.html(k)}</div></div>`;
      root.querySelectorAll("#lgT button").forEach((b) => (b.onclick = () => this.show({ page: b.dataset.p }))); },
  });
  Legal.open = (page) => App.go("legal", { page });

  // must-accept screen: shown once per Terms version, before anything else can be used
  Legal.gate = (next) => {
    if (N.load("tosV", "") === TOS_V) return next && next();
    const m = N.modal(`<h2>Before you start</h2>
      <p class="note">${app} is a free education app with virtual money. We are not SEBI-registered and give no tips or advice. NSE data here is at least 30 days old; live prices only come from your own broker.</p>
      <div class="tg-box">${RISK}<h3>Terms of Use</h3>${TERMS}<h3>Privacy Policy</h3>${PRIVACY}<h3>Refunds</h3>${REFUND}</div>
      <label class="tg-check"><input type="checkbox" id="tg1"> <span>I am 18 or older, and I have read and agree to the Terms of Use, Risk Disclosure, Privacy Policy and Refund Policy.</span></label>
      <label class="tg-check"><input type="checkbox" id="tg2"> <span>I understand this is paper trading with virtual money, prices may differ from the market, and nothing here is investment advice.</span></label>
      <button class="btn primary full" id="tgGo" disabled style="width:100%">I agree, continue</button>`, { noClose: true });
    const a = m.el.querySelector("#tg1"), b = m.el.querySelector("#tg2"), go = m.el.querySelector("#tgGo");
    a.onchange = b.onchange = () => (go.disabled = !(a.checked && b.checked));
    go.onclick = () => { N.save("tosV", TOS_V); N.save("tosAt", Date.now()); m.close();
      if (window.Ent && Ent.user && Ent.api) Ent.api("/accept", { v: TOS_V, age18: true, ua: navigator.userAgent }).then(() => N.save("tosSent", TOS_V)).catch(() => {});
      next && next(); };
  };
})();

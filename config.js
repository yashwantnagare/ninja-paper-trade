// Ninja Paper Trade settings. Nothing in this file is secret: the browser can always read it.
// Secrets (Razorpay key secret, webhook secret, Firebase admin key) live ONLY on the server.
window.NINJA_CONFIG = {
  // "local" = runs from this folder with no login (for you to test). All data is in the data folder.
  // "cloud" = the website / app build: login, payments, and the 1-year data come from your server.
  MODE: "local",

  // Local mode only: which plan to pretend you have. "y1" = everything open, "free" = see what free users see.
  LOCAL_PLAN: "free",

  // Cloud mode: your backend. Firebase Hosting sends /api/* to the Cloud Function (see cloud/firebase.json).
  API: "/api",
  // Cloud mode: Firebase web config (Firebase console > Project settings > Your apps > Web app). Public by design.
  FIREBASE: { apiKey: "", authDomain: "", projectId: "", appId: "" },
  // Cloud mode: optional App Check site key (reCAPTCHA Enterprise). Blocks scripts that call your API without the real app.
  APP_CHECK_KEY: "",
  // Website only: live broker prices pass through this relay, because browsers block web pages from calling
  // broker APIs directly. Cloud mode: "/api/relay". The phone app doesn't need it. Empty = no relay.
  RELAY: "",
  // Support contact shown on the plans screen and the refund note.
  SUPPORT_EMAIL: "support@example.com",
};

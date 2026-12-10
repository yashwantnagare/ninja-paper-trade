// Website/app build only: load Firebase login before the app (local mode skips this)
if (window.NINJA_CONFIG && NINJA_CONFIG.MODE === "cloud")
  document.write('<script src="vendor/firebase-app-compat.js"><\/script><script src="vendor/firebase-auth-compat.js"><\/script>' + (NINJA_CONFIG.APP_CHECK_KEY ? '<script src="vendor/firebase-app-check-compat.js"><\/script>' : ""));

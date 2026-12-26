# Bugfix Log

---

## [2026-12-26] White screen when returning to the app from ChatGPT (iOS PWA)

**File(s) affected:** `js/ui.js`, `js/init.js`
**Description:** On iPhone, tapping ✨ Ask AI opens ChatGPT in the PWA's in-app browser. While it is open, iOS can suspend the app's webview (ChatGPT is memory-heavy). On return, the page and JavaScript are still alive but the compositor is stuck, so the app shows a solid white screen. The session-resume feature (v1.7.0) could not help because no reload occurs in this scenario — and no boot path renders a blank page, confirming the cause is at the webview level, not in app code.
**Fix:** Added `watchForWhiteScreen()` (`js/ui.js`), called once from `js/init.js`. It listens to `visibilitychange` and `pageshow` and, when the page becomes visible, forces a reflow by toggling `body.style.display` — the standard workaround that unsticks the iOS compositor. No-ops on platforms without the bug.

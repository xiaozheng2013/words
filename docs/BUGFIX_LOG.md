# Bugfix Log

---

## [2026-12-26] Cap box showed the previous user's value after switching users

**File(s) affected:** `index.html`, `js/stats.js`, `js/settings.js`, `js/ui.js`, `tests/test_cap.html`
**Description:** With the cards-per-session cap living on the Settings page, the input was only refreshed when the Settings view was opened. Switching to another user did not re-render it, so the box could display the previous user's cap — and saving would write that number to the wrong user. It looked as though one user's cap "impacted" another's, even though the stored values (`wm_cap_<username>`) were always isolated.
**Fix:** Moved the cap control off Settings and onto each user's own Stats page, which re-renders on every user switch (`selectUser()` → `renderStats()` → `renderCapControl()`). The box now re-reads `wm_cap_<currentUser>` and re-labels its `👤 <name>` badge every time Stats renders, so it can never show a stale value. Settings now holds only the shared Merriam-Webster key. Added a regression test asserting the box and badge refresh when switching users while already on the Stats page.

---

## [2026-12-26] White screen when returning to the app from ChatGPT (iOS PWA)

**File(s) affected:** `js/ui.js`, `js/init.js`
**Description:** On iPhone, tapping ✨ Ask AI opens ChatGPT in the PWA's in-app browser. While it is open, iOS can suspend the app's webview (ChatGPT is memory-heavy). On return, the page and JavaScript are still alive but the compositor is stuck, so the app shows a solid white screen. The session-resume feature (v1.7.0) could not help because no reload occurs in this scenario — and no boot path renders a blank page, confirming the cause is at the webview level, not in app code.
**Fix:** Added `watchForWhiteScreen()` (`js/ui.js`), called once from `js/init.js`. It listens to `visibilitychange` and `pageshow` and, when the page becomes visible, forces a reflow by toggling `body.style.display` — the standard workaround that unsticks the iOS compositor. No-ops on platforms without the bug.

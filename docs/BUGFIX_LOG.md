# Bugfix Log

---

## [2026-12-28] Cap worked for one profile but other users still saw huge sessions

**File(s) affected:** `js/review.js`, `js/user.js`, `tests/test_cap.html`, `tests/pbt/cap.test.mjs`
**Description:** After the sticky learning-set fix, the first profile correctly showed `1 / 10`, but other profiles with long histories still opened sessions like `1 / 89`. Two causes: (1) mature due cards were mixed into the learning session uncapped, so experienced users dwarfed the cap; (2) same-day `wm_session_<user>` snapshots from before the fix could restore the fat pool on resume, and switching users left the previous in-memory session around until Review rebuilt.
**Fix:** Due Review serves only the sticky learning set; mature due cards are deferred to capped Restart batches after the learning set is caught up. `restoreSessionSnapshot` always rebuilds through `buildSessionPool`. `selectUser` clears in-memory session state. Added a multi-user regression covering Bob with many mature cards plus a stale fat snapshot.

## [2026-12-28] Cap of 10 still opened sessions like 1/89 when many words were in progress

**File(s) affected:** `js/review.js`, `js/storage.js`, `js/sm2.js`, `js/stats.js`, `js/user.js`, `tests/test_cap.html`, `tests/pbt/cap.test.mjs`
**Description:** After the learning-set reinterpretation, in-progress words (`0 < interval < 21`) all stayed in the active set even when that exceeded the cap. A user with dozens of already-started words and a cap of 10 still saw `1 / 89 · 46 waiting` — the cap only blocked brand-new admissions, so the session was not actually size-capped.
**Fix:** Persist a sticky active roster under `wm_learning_<username>`. The set is hard-capped at N: saved immature names are kept (trimmed if the cap was lowered), free slots fill from other in-progress then brand-new due (most-overdue first), and excess in-progress words stay parked/waiting until a slot frees on mastery. Reset/delete-all/delete-user clear the roster.

## [2026-12-27] Cap rotated new words every session instead of holding a learning set

**File(s) affected:** `js/review.js`, `js/sm2.js`, `js/stats.js`, `js/settings.js`, `index.html`, `tests/test_cap.html`, `tests/pbt/cap.test.mjs`
**Description:** The per-user cap was implemented as a cards-per-session batch size (most-overdue slice, then next batch on Restart). That meant a cap of 10 pulled a different set of due words across sessions instead of letting the learner keep the same 10 until one was mastered.
**Fix:** Reinterpreted the cap as a learning-set size: in-progress immature words keep their slots; brand-new due words fill remaining slots and stay until a word reaches mature (`interval >= 21`), which frees a slot. Mature reviews remain uncapped. Progress/completion copy and mastery projection now describe waiting slots and parallel learning instead of session batches.

## [2026-12-26] Stale cached JS mixed with new HTML — cap appeared to leak across profiles

**File(s) affected:** `index.html`, `run_tests.mjs`, `tests/pbt/smoke.test.mjs`
**Description:** After the per-profile cap fix (see below) shipped, the bug still "existed" for the user: one profile's cap value appeared on another profile. Root cause was not app logic but browser caching. The app ships as unversioned static files, which browsers cache heuristically (longer for files not modified recently). A client could therefore load the new `index.html` (cap control on the Stats page) together with a pre-fix cached `js/settings.js` (no `getSessionCap`) — or keep running the entire pre-fix build (cap on the Settings page, which showed the previous user's value). Verified live: in an affected browser tab the Save click did nothing (`saveSessionCap` undefined) and the script resource loaded with `transferSize: 0` (from cache), while a cache-bypassing fetch of the same URL returned the new file.
**Fix:** Version-stamped every local asset reference in `index.html` (`js/*.js?v=1.8.1`, `css/styles.css?v=1.8.1`), so a fresh `index.html` atomically forces fresh code — mixed builds become impossible. The version must match the newest `docs/RELEASE.md` heading; the smoke suite now asserts uniformity of the `?v=` across all assets and equality with the latest release version. `run_tests.mjs` now strips query strings when resolving files. Clients stuck on a mixed build need one hard reload (Ctrl/Cmd+Shift+R) to pick up the versioned `index.html`.

---

## [2026-12-26] Flaky cap property test generated word lists the app can never have

**File(s) affected:** `tests/pbt/cap.test.mjs`
**Description:** "Property 6: session batch never duplicates a word" failed intermittently (about 1 in 3 full-suite runs) with counterexamples like two identical `"Z?"` records. The generator built arbitrary word arrays, which can contain duplicate `word` strings — an input the app can never produce, because word uniqueness (case-insensitive) is enforced at every add/import/restore path. The duplicates came from the generated input, not from `buildSessionPool`.
**Fix:** Constrained that property's generator to `fc.uniqueArray(..., { selector: (w) => w.word.toLowerCase() })` so generated lists respect the app's uniqueness invariant. The assertion itself is unchanged. Verified with 5 consecutive full PBT runs, all green.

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

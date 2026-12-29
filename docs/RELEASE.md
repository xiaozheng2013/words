# Release Notes

---

## v1.9.2 — Cap Holds for Every Profile

### Summary
Fixes the case where the learning-set cap worked for one profile but other profiles still opened huge sessions like `1 / 89`. Mature due cards no longer pile into the learning session, and a stale saved session cannot reopen past the cap after switching users or reloading.

### New Features
- **Learning sessions stay at N** — Review shows the sticky learning set only. Mature reviews wait until that set is caught up for the day, then arrive in capped Restart batches.
- **Safe resume after user switch** — restoring a same-day session always re-applies the current user's learning-set rules, so an old oversized snapshot cannot come back.

---

## v1.9.1 — Sticky Cap Really Caps at N

### Summary
Fixes a case where a learning cap of 10 could still open a session like `1 / 89` if many words were already in progress. The active set is now sticky and hard-capped: you see at most those N words (plus any mature reviews that are due), and extras stay parked until a slot frees.

### New Features
- **Sticky learning roster** — the app remembers which words occupy your cap slots (`wm_learning_<user>`), so reviewing today's batch does not rotate in the next 79 in-progress words.
- **Hard cap for in-progress words** — excess in-progress words are parked and counted as waiting, same as brand-new words behind a full set.

---

## v1.9.0 — Learning-Set Cap

### Summary
The per-user cap now means how many unmastered words you learn at once — not how many cards one session shows. With a cap of 10 you focus on those 10 until one is mastered; only then does a new word take its place.

### New Features
- **Learning words at a time** — the Stats control (renamed from "Cards per session") limits your active learning set. In-progress words stay put; brand-new words fill free slots most-overdue first and do not rotate day to day.
- **Unlock on mastery** — a brand-new word enters only after one of the current learning words reaches mature (`interval ≥ 21`). Waiting words are shown in the progress line (`3 / 10 · 40 waiting`) and on session end (`🔒 N words waiting — master one to unlock a new one`).
- **Mature reviews stay uncapped** — words you have already mastered still appear when due, alongside the learning set.
- **Projection matches the new pace** — Mastery Projection simulates parallel learning slots and reads `learning N at a time`.

---

## v1.8.1 — Updates Reliably Reach Your Device

### Summary
Fixes a case where the app on your device could keep running old code after an update — or worse, mix old and new files — making features behave erratically (for example, the cards-per-session setting appearing to leak between profiles). The app's files are now version-stamped, so every update arrives complete and intact.

### New Features
- **Versioned app files** — every script and stylesheet the app loads now carries the release version in its URL. When your device picks up a new version of the app, all of its code is guaranteed to come from that same release — no more stale-file mix-ups after an update.

---

## v1.8.0 — Session Cap & Mastery Projection

### Summary
Makes a large word list manageable. You can now set how many cards one review session shows, and the Stats screen tells you when you can realistically expect to finish — so a big list stops feeling endless. Sessions always start with the most overdue cards, so nothing gets starved while you work through the backlog.

### New Features
- **Cards per session cap** — set it in the **Cards per session** box on your own **Stats** page (1–1000, default 50). It sits there rather than in Settings because it's yours alone: the box carries a `👤 <name>` badge, and Settings now holds only what's shared by everyone (the Merriam-Webster key). A session shows at most that many cards; due cards beyond the cap wait for the next session instead of piling into one.
- **Most-overdue-first batching** — the cap is filled from the most overdue cards before the batch is shuffled. Previously a random sample could re-drill a few words for weeks while others never came up; now every word gets its turn.
- **Backlog in the progress line** — during a session the counter reads `3 / 20 · 480 more due`, so the cap's effect is visible as you work.
- **Honest session end** — when a capped session finishes but due cards remain, the app says `🕒 N more due — tap 🔄 Restart for the next batch` instead of "All caught up!".
- **Mastery Projection** — a new Stats box estimates the finish date for your whole list at your current pace, showing words remaining, reviews left, and how many sessions that takes (e.g. `15 sessions of 20`). It accounts for how long each word still needs to mature, so the date is never optimistic. It sits directly above the cap control, so you can change the number and see the date move.
- **Review All respects the cap** — the Review All button no longer dumps the entire list into one session.

---

## v1.7.1 — Fix White Screen When Returning to the App (iPhone)

### Summary
Fixes the solid white screen that could appear on iPhone when returning to the app after reading a ChatGPT answer. iOS suspends the app's webview while ChatGPT is open, and on return the screen sometimes stays white even though the app is alive underneath. The app now nudges the screen to repaint whenever it becomes visible again.

### New Features
- **Automatic repaint on return** — when the app becomes visible after being in the background, it forces a screen refresh, clearing the iOS white-screen state. No action needed from you; combined with v1.7.0's session resume, coming back from ChatGPT should now always show your card.

---

## v1.7.0 — Session Resume After Leaving the App

### Summary
Fixes the "I checked the definition in ChatGPT and came back to an empty app" problem. Phones can reclaim the app while you're away; on return it used to reload back to the user selection screen with the card you were researching lost. The app now remembers who you are and exactly where you were.

### New Features
- **Auto sign-in on relaunch** — the last selected user is remembered, so returning to the app skips the user selection screen. Switch User still returns to the user screen and clears the memory.
- **Review session resume** — the in-progress session (shuffled card order, position, Flashcard/Writing mode, and which side of the card was showing) is saved on every card transition. If the OS reloads the app while you're reading a ChatGPT answer, you land back on the exact same card.
- **Editor open and ready for the paste** — tapping ✨ Ask AI marks the session, so when you return to a reloaded app the definition editor is already open: just tap 📋 Paste, then Save. No need to tap ✏️ Edit definition first.
- **Midnight expiry** — saved sessions are discarded on the next calendar day, since the set of due cards changes at midnight; the app then starts fresh on Stats as before.

---

## v1.6.0 — Ask AI & Clipboard Paste in Review

### Summary
Streamlines the "look up a word in ChatGPT, then bring the explanation back" workflow during review sessions: one tap builds and copies the prompt, and one tap pastes the answer into the definition editor.

### New Features
- **✨ Ask AI button** — shown on the flashcard definition side and the writing-mode reveal. Copies a pre-built vocabulary prompt for the current word (concise definition, example sentences, collocations, synonyms) to the clipboard and opens ChatGPT in a new tab with the prompt pre-filled. The clipboard copy makes the prompt available to any other AI app as well.
- **📋 Paste button** — both review definition editors can pull text straight from the clipboard, appending it below the existing definition so dictionary text is preserved. Falls back to a manual-paste hint when the Clipboard API is unavailable (e.g. plain-HTTP serving).

---

## v1.5.1 — Mobile Definition Editor Improvements

### Summary
Makes definition editing usable on phones: the editor now expands automatically, since touch devices offer no manual resize handle.

### New Features
- **Auto-expanding editor** — all three definition editors (word list, flashcard review, writing-mode reveal) open already sized to fit the existing text and keep growing as you type, capped at ~50% of the screen height before scrolling internally.
- **No more iOS focus zoom** — editor font size raised to 1rem (16px), so iOS no longer zooms the page when the field is tapped.

---

## v1.5.0 — Mobile Navigation Redesign

### Summary
Redesigns the app shell for mobile: a slim header and a fixed bottom tab bar replace the six-button top navigation row, and the "Due Today" stat becomes a one-tap shortcut into a review session.

### New Features
- **Bottom tab bar** — Stats, Review, My Words, and Add Word are now fixed tabs at the bottom of the screen (thumb-friendly on phones), each with an emoji icon and label; the active tab is highlighted in blue. The bar respects the iPhone safe area.
- **Slim header** — compact title bar with the current user shown as a tappable 👤 chip (switch user) and a ⚙️ icon that opens Settings, reclaiming vertical space on every screen.
- **Tap "Due Today" to review** — tapping the Due Today box on the Stats screen jumps straight into a review session of due cards.

---

## v1.4.1 — Definition Editor Fix

### Summary
Fixes a bug where the inline definition editor on the flashcard closed itself, making definitions with spaces effectively impossible to edit.

### New Features
- **Editor stays open** — resizing the definition textarea or typing spaces/arrow keys no longer flips the card back. Normal flip behavior returns after Save or Cancel.

---

## v1.4.0 — Review Enhancements

### Summary
Improves the flashcard review experience with inline definition editing, card flip toggling, and always-visible rating controls.

### New Features
- **Edit definition in Review** — while reviewing in either Flashcard or Writing mode, tap "✏️ Edit definition" to modify a word's definition inline. Changes save immediately.
- **Card flip toggle** — clicking/tapping a flashcard now toggles between the word side and the definition side (previously it could only flip once).
- **Know/Don't Know always visible** — the rating buttons and keyboard shortcuts now work on both the word side and the definition side, so you can rate without flipping first.

---

## v1.3.0 — Merriam-Webster API Integration

### Summary
Adds a Settings screen where users can save their own Merriam-Webster API key. When a key is present, Bulk Add uses the MW Collegiate Dictionary API for richer definitions; otherwise it falls back to the Free Dictionary API.

### New Features
- **Settings screen** — new nav tab (⚙️ Settings) with an input to save/update the MW API key, stored in `localStorage` under `mw_api_key`
- **MW API support in Bulk Add** — when `mw_api_key` is set, definitions are fetched from the Merriam-Webster Collegiate Dictionary API (`shortdef[0]`)
- **Automatic fallback** — if no MW key is configured, Bulk Add continues to use the Free Dictionary API as before

---

## v1.2.0 — Pronunciation, iPhone Guide & Data Portability

### Summary
Adds word pronunciation playback, an iPhone installation guide, and the ability to export/import user data for backup and device transfer.

### New Features
- **Pronunciation support** — play audio pronunciation for words during flashcard review using the Free Dictionary API audio data
- **Export / Import data** — download all user word data as a JSON file and re-import it on any device, enabling backups and cross-device transfers
- **iPhone install guide** — added `IPHONE_INSTALL.md` with step-by-step instructions for installing the app as a PWA on iOS via Safari

---

## v1.1.0 — Auto Word Meaning Retrieval

### Summary
Adds bulk word entry with automatic definition fetching via the Free Dictionary API, allowing users to add multiple words at once without manually typing definitions.

### New Features
- **Bulk Add with Auto-Fill** — enter multiple words in a textarea (separated by spaces, commas, or newlines) and the app fetches the first definition and example sentence for each word from the [Free Dictionary API](https://api.dictionaryapi.dev)
- **Comma-separated input** — bulk add textarea now accepts commas as a delimiter in addition to spaces and newlines
- **Live progress indicator** — shows `Fetching N / Total: <word>…` during the fetch loop
- **Not-found word handling** — words not found in the dictionary are listed in a warning block with options to add manually or ignore each entry
- **Add Manually shortcut** — pre-fills the single-word form with a not-found word for manual definition entry

### Test Infrastructure
- Added `test_bulk_add.html` — integration tests covering whitespace/comma parsing, definition formatting, duplicate skipping, not-found block, ignore, and add-manually flows

---

## v1.0.0 — Initial Release

### Summary
First stable release of Word Memorizer, a self-contained, offline flashcard app for vocabulary learning using the SM-2 spaced repetition algorithm.

### Features
- SM-2 spaced repetition algorithm for smart review scheduling
- Multi-user support with isolated word lists and progress per user
- Flashcard review sessions (due-only or review-all mode)
- Manual word entry and bulk import from pipe-separated text files
- Stats screen: total words, due today, mature count, mastery %, next review date
- Word list with status badges (Mature / Due / Upcoming) and per-word delete
- Reset all progress or delete all words per user
- Keyboard shortcuts on the Review screen (Space/↑/↓ to flip, →/← to rate)
- Fun rain animation every 10 correct answers
- Legacy single-user data auto-migrated to a user named `default`

### Bug Fixes
- Fixed: switching users did not reset the active tab back to Stats (see BUGFIX_LOG.md)

### Test Infrastructure
- Added `test_switch_user.html` — browser-based integration test for user-switch tab reset
- Added `run_tests.mjs` — headless Puppeteer runner for automated testing (`node run_tests.mjs`)

### Notes
- No backend or external dependencies; all data stored in `localStorage`
- `node_modules/` and `package-lock.json` excluded via `.gitignore`

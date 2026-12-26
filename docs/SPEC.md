# Word Memorizer — Specification

## Overview

A flashcard application for memorizing vocabulary using the **SM-2 spaced repetition algorithm**. All data is persisted locally on the client with no backend required. The app is self-contained with no external dependencies. Multiple users are supported, each with their own isolated word list and progress.

---

## Multi-User Support

The app supports multiple independent users on the same device.

- On load, the app automatically re-selects the last active user (see **Session Resume** below); the **User Selection screen** is shown only when there is no resumable user (first launch, or after Switch User).
- Users can be created (unique name required) or deleted (with confirmation; deletes all their data, including any saved review session).
- Selecting a user loads their personal word list, enters the main app, and always lands on the **Stats** view regardless of which view was previously active.
- A **Switch User** control (the 👤 user chip in the app header) returns to the User Selection screen and clears the remembered last user.
- Each user's data is stored under a separate `localStorage` key: `wm_words_<username>`.
- The user list is stored under `wm_users` in `localStorage`.
- The last selected username is stored under `wm_last_user`; an in-progress review session snapshot is stored per user under `wm_session_<username>`.
- **Legacy migration**: if a `wm_words` key exists from a single-user version, it is automatically migrated to a user named `default` on first load.

---

## Data Model

The application maintains a collection of word entries. Each entry has the following fields:

| Field        | Type    | Description                                                        |
|--------------|---------|--------------------------------------------------------------------|
| `word`       | string  | The vocabulary word. Must be unique (case-insensitive).            |
| `def`        | string  | Definition or notes. Optional, may be empty.                       |
| `known`      | boolean | Derived flag: `true` when `interval >= 21` (considered mature).    |
| `interval`   | integer | Current SM-2 review interval in days. Starts at `0`.              |
| `easeFactor` | float   | SM-2 ease factor. Starts at `2.5`, never drops below `1.3`.       |
| `nextReview` | date    | The next date this card is due for review. Midnight-normalized.    |

### Default values for a new word
```
interval   = 0
easeFactor = 2.5
nextReview = today (midnight)
known      = false
```

### Migration
On load, any existing entry missing SM-2 fields (`easeFactor`, `interval`, `nextReview`) must be patched with the above defaults.

---

## SM-2 Spaced Repetition Algorithm

Applied when the user rates a card after reviewing it.

### On "Know" (correct response):
```
if interval < 1:   interval = 1
elif interval < 2: interval = 2
else:              interval = round(interval × easeFactor)

easeFactor = max(1.3, easeFactor + 0.1)
```

### On "Don't Know" (incorrect response):
```
interval   = 1
easeFactor = max(1.3, easeFactor - 0.2)
```

### After either response:
```
nextReview = today + interval days   (midnight-normalized)
known      = (interval >= 21)
```

---

## Views / Screens

The app has five screens. Only one is visible at a time. The default screen after selecting a user is **Stats**; on boot, a resumed review session lands on **Review** instead (see *Session resume*). Stats, Review, My Words, and Add Word are primary tabs in the bottom tab bar; Settings is opened from the ⚙️ icon in the header.

| Screen    | Description                                      | Side effect on open              |
|-----------|--------------------------------------------------|----------------------------------|
| Stats     | Displays learning progress metrics               | Refresh stats                    |
| Review    | Flashcard review session                         | Start a new session              |
| My Words  | Browsable list of all words                      | Refresh list                     |
| Add Word  | Form to add words manually or via file import    | None                             |
| Settings  | Manage Merriam-Webster API key                   | Pre-fill key input if key exists |

---

## Features

### 1. Add Word (Manual)
- Requires a non-empty word; definition is optional.
- Reject duplicates with a warning (case-insensitive match).
- On success: save the new entry with default SM-2 values, clear the form, show a brief confirmation message.

### 2. Bulk Add with Auto-Fill
- A textarea accepts words separated by any whitespace (spaces, newlines, commas, or a mix).
- Duplicate words (case-insensitive, already in the user's list) are skipped silently.
- For each unique word, the app fetches a definition using the following priority:
  - **If a Merriam-Webster API key is saved** (`mw_api_key` in `localStorage`): calls `https://www.dictionaryapi.com/api/v3/references/collegiate/json/<word>?key=<key>` and uses `shortdef[0]` from the first result entry.
  - **Otherwise (fallback)**: calls the [Free Dictionary API](https://api.dictionaryapi.dev/api/v2/entries/en/<word>) and uses the first definition and example sentence. The `def` field is stored as `<definition> | Example: <example>` (example omitted if absent).
- A live progress indicator shows `Fetching N / Total: <word>…` during the fetch loop.
- After completion, a summary is shown: words added, duplicates skipped, and not-found count.
- Words not found in the dictionary are collected and displayed in a **warning block**:
  - Each not-found word has two actions:
    - **Add Manually** — pre-fills the single-word form with that word and dismisses it from the list.
    - **Ignore** — dismisses the entry from the list.
  - The warning block disappears automatically when all not-found entries are resolved.

### 3. Import from Text File
- File format: one entry per line — `word|definition` (pipe-separated). Definition is optional.
- Strip trailing numeric suffixes from the word part (e.g. `"apple 3"` → `"apple"`).
- Skip duplicates silently (case-insensitive).
- After import: display a summary of how many words were added and how many were skipped. Reset the file input.

### 3. Review (Flashcard / Writing Session)

#### Starting a session
- Default mode: only include cards where `nextReview <= today` (due cards).
- "Review All" mode: include all cards regardless of due date.
- Shuffle the pool randomly at the start of each session.
- A **mode toggle** (Flashcard / Writing) is shown on the Review screen. The selected mode applies to the current session.

#### Session resume
- The session state — shuffled pool (as word strings), position, mode, flashcard side, and whether the definition editor was open — is persisted to `localStorage` (`wm_session_<username>`) on every card transition, and the selected user is persisted as `wm_last_user`.
- If the page is reloaded for any reason — e.g. the mobile OS reclaims the app while the user is away in ChatGPT after **Ask AI** — the app auto-selects the last user and restores the exact card (and card side) they left on, instead of returning to the User Selection screen.
- Tapping **✨ Ask AI** additionally marks the snapshot, so a reload afterwards reopens the definition editor automatically — the copied AI answer can be pasted (📋 Paste) without first tapping ✏️ Edit definition. The same applies if the editor was already open when the reload happened.
- Snapshots are stamped with the local calendar day. A snapshot from a previous day is discarded on load, because the due set changes at midnight.
- If none of the snapshotted words still exist (e.g. they were deleted), the resume is skipped and the app lands on Stats.
- **iOS white-screen workaround**: an iOS home-screen PWA can resume from the background (typically after the in-app browser opened by Ask AI) with the page alive but the compositor stuck, showing a solid white screen. On every `visibilitychange` / `pageshow` where the page is visible, the app forces a reflow by toggling `body.style.display`, which unsticks the compositor. This is a no-op on platforms without the bug.

#### Flashcard mode
- Display the word and a "tap to reveal" prompt.
- Show a 🔊 button next to the word that speaks the word aloud using the browser's Web Speech API (`speechSynthesis`, language `en-US`).
- Show a progress counter: current position out of total cards in session.
- If the word collection is empty: show an empty-state message.
- If the session is complete: show a completion message and the next upcoming review date.
- Flipping: triggered by tapping/clicking the card, or via keyboard shortcut. Reveals the definition. Clicking/tapping again flips back to the word side (toggle behavior).
- Rating: two options "Know" or "Don't Know", visible on both the word side and the definition side. Applies full SM-2 algorithm. Persists and advances to next card.
- **Edit definition**: when the card is on the definition side, an "✏️ Edit definition" button is shown. Tapping it opens an inline textarea to modify the definition. The editor opens expanded to fit the existing text and keeps growing as you type, capped at ~50% of the viewport height (manual resize handles are unavailable on touch devices). Changes are saved immediately.
  - While the editor is open, the card does not flip: taps on the card (including the mouse-up that ends a textarea resize drag) are ignored, and `flipCard()` is a no-op.
  - Keyboard shortcuts are suppressed when focus is inside a `textarea`, `input`, or contenteditable element, so typing spaces or arrow keys edits text instead of flipping or rating the card.
  - Saving or cancelling closes the editor and restores normal flip behavior.
- **Ask AI**: when the card is on the definition side, an "✨ Ask AI" button is shown next to "✏️ Edit definition". Tapping it copies a pre-built vocabulary prompt for the current word (concise definition, example sentences, collocations, synonyms) to the clipboard and opens ChatGPT (`https://chatgpt.com/?q=<prompt>`) in a new tab with the prompt pre-filled. The clipboard copy makes the same prompt available to any other AI app. The button briefly confirms the copy ("✓ Prompt copied") or warns if copying failed.
- **Paste from clipboard**: the definition editor has a "📋 Paste" button that appends the clipboard's text (e.g. an AI-generated explanation) below the existing definition on a new line, then auto-resizes the editor. Appending preserves the existing dictionary text. The Clipboard API requires a secure context (HTTPS or localhost) and a user gesture; when it is unavailable or blocked, the button focuses the editor and asks the user to paste manually instead.

#### Writing mode
- The word is hidden. Only a 🔊 button and a text input are shown.
- The word is automatically spoken when the card is first displayed.
- The user types their answer and submits (button or Enter key).
- Up to **3 attempts** are allowed per card. Remaining attempts are shown as filled/empty dots (e.g. `● ● ○`).
- **Hints**: after the 1st wrong attempt, reveal the first letter (e.g. `a _ _ _ _`). After the 2nd wrong attempt, reveal one additional letter.
- Answer matching is case-insensitive and trims whitespace.
- **On correct answer**: reveal the word (green) and definition, auto-apply SM-2 rating, show "Next →".
  - Correct on attempt 1: full "Know" — apply interval increase and `easeFactor += 0.1`.
  - Correct on attempt 2 or 3: partial "Know" — apply interval increase only, no `easeFactor` change.
- **On 3rd wrong answer**: reveal the word (red) and definition, auto-apply "Don't Know" SM-2 rating, show "Next →".
- **Edit definition**: on the reveal screen (after correct or incorrect answer), an "✏️ Edit definition" button allows inline editing of the definition with the same auto-expanding editor as flashcard mode. Changes are saved immediately. The reveal screen also shows the "✨ Ask AI" button (same behavior as flashcard mode), and the editor has the same "📋 Paste" button.
- Every 10 correct answers (any attempt) within a session triggers the rain animation.
- Keyboard shortcuts do not apply in writing mode (input field captures keystrokes).
- If the word collection is empty or session is complete: same messages as flashcard mode.

### 4. Word List
- Sorted by `nextReview` ascending (most overdue first).
- Each entry shows: word, definition preview (truncated at 60 characters), a status badge, an edit button, and a delete button.
- The ✏️ edit button opens an inline editor for the definition; like the review editors, it opens expanded to fit the text and grows while typing (capped at ~50% of the viewport height).
- Status badges:
  - Mature — `interval >= 21`
  - Due — `nextReview <= today`
  - Upcoming — display the future review date
- Deleting a word requires a confirmation prompt.

### 5. Stats Screen
| Metric          | Calculation                                              |
|-----------------|----------------------------------------------------------|
| Total Words     | Total number of entries                                  |
| Due Today       | Count of entries where `nextReview <= today`             |
| Mature          | Count of entries where `interval >= 21`                  |
| Mastery %       | `mature / total × 100`, displayed as percentage + progress bar |
| Next Review     | Earliest `nextReview` date that is in the future         |

- The **Due Today** box is tappable: tapping it switches to the Review view and starts a new session (due cards only), as a one-tap shortcut into the core loop.

### 8. Settings — Merriam-Webster API Key
- A text input accepts the user's Merriam-Webster Collegiate Dictionary API key.
- Saving writes the key to `localStorage` under `mw_api_key` (global, not per-user).
- Opening the Settings view pre-fills the input with the currently saved key, if any. The input is masked (type `password`) so the key is never displayed in plain text.
- A link to [dictionaryapi.com/register/index](https://dictionaryapi.com/register/index) is shown so users can obtain a free key.
- The key is never sent anywhere other than the Merriam-Webster API endpoint.

### 6. Reset / Delete
- "Reset All Progress": after confirmation, reset all entries to default SM-2 values while keeping the words themselves.
- "Delete All Words": after confirmation, remove all entries entirely.

### 7. Export / Import (Cross-Environment Sync)
- "Download Words": exports the current user's word list as a JSON file named `wordmem_<username>_<YYYY-MM-DD>.json`.
- "Restore Words": imports a previously downloaded JSON file. For each entry, if the word already exists it is overwritten (updated); otherwise it is added. A summary of added/updated counts is shown.
- These two features allow moving a user's word list between different hosting environments (e.g. local dev and GitHub Pages).

---

## UI Layout

- Single-column centered layout with a maximum content width of ~520px.
- A slim header at the top shows the app title on the left and, on the right, the current user as a tappable 👤 chip (switch user) plus a ⚙️ icon that opens Settings.
- A fixed bottom tab bar (within the same ~520px column) holds one tab per primary screen — Stats, Review, My Words, Add Word — each with an emoji icon and label; the active screen's tab is highlighted in the primary blue. The tab bar pads for the iPhone safe area, and the page body reserves bottom space so content is never hidden behind it.
- Color conventions:
  - Primary action: blue
  - Destructive / error: red
  - Warning / due: amber/orange
  - Success / mature: green
- Cards are white rounded containers with a subtle drop shadow.
- The flashcard has a minimum height and centers its content vertically.
- The mastery progress bar animates its width on update.
- "Know" button uses a green tint; "Don't Know" button uses a red tint.

---

## Keyboard Shortcuts (Review screen — Flashcard mode only)

| Key(s)                        | Action              |
|-------------------------------|---------------------|
| Space, Arrow Up, Arrow Down   | Flip card (toggle)  |
| Arrow Right                   | Mark as "Know" (works on both sides) |
| Arrow Left                    | Mark as "Don't Know" (works on both sides) |

In Writing mode, the text input captures keystrokes. Enter submits the answer or advances to the next card after reveal.

---

## Progressive Web App (PWA)

The app ships as a PWA to support installation on mobile devices (including iPhone).

- `manifest.json` is served alongside `index.html` and declares the app name (`Word Memorizer`), short name (`WordMem`), display mode (`standalone`), theme color (`#3b82f6`), and background color (`#f0f4f8`).
- The following Apple-specific meta tags are present in `<head>`:
  - `apple-mobile-web-app-capable` — enables standalone mode when launched from the iOS home screen.
  - `apple-mobile-web-app-status-bar-style` — sets the status bar appearance.
  - `apple-mobile-web-app-title` — sets the home screen label to `WordMem`.
  - `theme-color` — tints the browser UI on supported platforms.
- The app must be served over HTTPS for PWA installation to work on iOS.
- All functionality works offline except **Bulk Add with Auto-Fill** (dictionary APIs) and **Ask AI** (opens ChatGPT in a new tab), which require internet access.
- See `IPHONE_INSTALL.md` for step-by-step installation instructions.

---

## Edge Cases

- Submitting an empty word field shows an error; definition is always optional.
- Importing a file where all entries are duplicates shows a "0 added" warning.
- Opening the Review screen with no words shows an empty-state message instead of a card.
- `easeFactor` must never fall below `1.3`.
- All due dates are normalized to midnight of the local calendar day to avoid time-of-day drift.

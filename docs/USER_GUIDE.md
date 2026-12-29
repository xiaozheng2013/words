# Word Memorizer — User Guide

## Getting Started

1. When you open the app, pick your name or create a new user.
2. Each user has their own separate word list and progress.
3. Use **Switch User** in the nav bar to change users.

## Adding Words

- Go to **Add Word** and type a word (definition is optional).
- To bulk-add, import a text file with one `word|definition` per line.

## Reviewing

- Go to **Review** to study cards that are due today.
- Tap a card to reveal the definition, then rate yourself:
  - **Know** → longer interval before next review
  - **Don't Know** → card comes back sooner
- You can mark **Know** or **Don't Know** on either side of the card — no need to flip first.
- Tap the card again to flip back to the word side.
- Use **Review All** to practice everything, not just due cards.

### Setting How Many Words to Learn at a Time

- On your **Stats** page, find the **Learning words at a time** box and set a number — for example `10`. It's on Stats because it's yours alone: the box shows a `👤 your-name` badge and the note tells you what your cap is and that other users keep their own.
- That number is how many unmastered words you focus on. The app remembers that set, so you keep the same words until one is mastered (interval ≥ 21 days); only then does another word take its place. Extra words you already started stay parked. The counter reads `3 / 10 · 40 waiting` when more words are queued behind a full set.
- When your learning set is caught up for today but new words are still waiting, the card says `🔒 N words waiting — master one to unlock a new one`.
- Already-mastered words are reviewed after today's learning set is caught up — tap **🔄 Restart** to get the next capped batch of mature cards. **Review All** practices your current learning set only (it will not pull in waiting or mature backlog words).
- The **Mastery Projection** box just above it shows your estimated finish date at that pace, plus how many words and reviews are left — so you can see the effect of the number as you change it.

### Editing Definitions During Review

- After flipping to the definition side, tap **✏️ Edit definition** to update the definition inline.
- In Writing mode, the edit button appears on the reveal screen after answering.
- Changes are saved immediately to your word list.

### Keyboard Shortcuts (Review screen)

| Key | Action |
|-----|--------|
| Space / ↑ / ↓ | Flip card (toggles between word and definition) |
| → | Know (works on both sides) |
| ← | Don't Know (works on both sides) |

## Tracking Progress

- **Stats** shows your total words, due today count, and mastery %.
- **My Words** lists all words sorted by review date, with status badges: *Mature*, *Due*, or *Upcoming*.

## Housekeeping

- Delete individual words from **My Words**.
- **Reset All Progress** keeps your words but restarts all review schedules.
- **Delete All Words** wipes everything for the current user.
- **Settings** (⚙️ in the header) holds only settings shared by everyone on the device — currently the Merriam-Webster API key. Anything personal to you (like your learning-words cap) lives on your own page instead.

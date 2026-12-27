# AGENTS.md — Word Memorizer

Project context for AI coding agents. Detailed rules live in `.cursor/rules/`; this file is the
short orientation.

## What this is

A static, no-build flashcard PWA for vocabulary learning, using the **SM-2 spaced repetition
algorithm**. All state is in `localStorage`. No backend, no server code, no framework, no bundler.

## Layout

```
index.html        markup only + <link>/<script> refs
manifest.json     PWA manifest
css/styles.css    all styles
js/               12 plain-script modules attached to window
docs/             SPEC.md, BUGFIX_LOG.md, RELEASE.md, USER_GUIDE.md,
                  MODULARIZATION_STATUS.md, IPHONE_INSTALL.md, TEST_GUIDE.md
tests/*.html      Puppeteer browser suites
tests/pbt/*.mjs   Node property-based + smoke suites
run_tests.mjs     browser suite runner (serves repo root)
```

Module load order in `index.html` is the dependency graph and must not change:

```
storage → sm2 → speech → celebration → user → words
→ review → stats → settings → export → ui → init
```

## Commands

```bash
node tests/pbt/run_all.mjs      # property-based + smoke (npm test)
node run_tests.mjs              # browser integration (npm run test:integration)
python3 -m http.server 8000     # manual check, http://localhost:8000
make archive                    # wordMem.tar.gz
```

Both suites must pass before a change is considered done.

## Non-negotiable invariants

1. **No build step.** No bundler, transpiler, TypeScript, or `.env` loading.
2. **No ES modules.** Plain `<script>` tags; every public function is `window.fn = function () {}`
   so inline `onclick` handlers resolve.
3. **`index.html` is markup-only.** No inline `<style>` / `<script>` blocks. Preserve element IDs,
   class names, and inline `style` attributes.
4. **Shared mutable state lives only in `js/storage.js`.** Never declare a cross-module global
   elsewhere.
5. **`nextReview` is a midnight-normalized ms timestamp.** Use `today()` / `daysFromNow(d)`; never
   store a `Date`, ISO string, or time-of-day value.
6. **`known` is derived** (`interval >= 21`), never set independently.
7. **`easeFactor` floors at 1.3**, and SM-2 progressions must match the table in
   `.cursor/rules/30-data-model-and-sm2.mdc`.
8. **Word uniqueness is case-insensitive** in every add / import / restore path.
9. **PWA meta tags and `manifest.json` must stay intact** — the smoke suite asserts them.
10. **Preserve `localStorage` schema** (`wm_users`, `wm_words_<user>`, `mw_api_key`) and the legacy
    `wm_words` migration.

## Definition of done for every change

1. Update `docs/SPEC.md` for a feature/behavior change, or append to `docs/BUGFIX_LOG.md` for a bug
 fix (exact format in `.cursor/rules/10-post-change-checklist.mdc`). User-visible changes also get
 a `docs/RELEASE.md` entry.
2. For every release, bump the `?v=` cache-busting version on all `js/` and `css/` references in
 `index.html` to match the new `docs/RELEASE.md` version (the smoke suite enforces both).
3. Add a test covering the new or fixed behavior.
4. Run both suites until green.
5. Report changed files, doc updates, and test results.

## Rules index

| File | Covers |
|---|---|
| `.cursor/rules/00-project-context.mdc` | Stack constraints, layout, commands, authoritative docs |
| `.cursor/rules/10-post-change-checklist.mdc` | Mandatory SPEC/BUGFIX_LOG updates + test-then-run loop |
| `.cursor/rules/20-architecture.mdc` | Module contracts, dependency direction, global-script pattern, `event` pitfall |
| `.cursor/rules/30-data-model-and-sm2.mdc` | Word schema, storage keys, migration, SM-2, stats, correctness properties |
| `.cursor/rules/40-code-conventions.mdc` | JS/CSS style, HTML-string escaping, palette, PWA constraints |
| `.cursor/rules/50-testing.mdc` | Suites, how to add a test, invariants each enforces |

## Historical configs

`.amazonq/rules/post_change_rules.md` and `.kiro/specs/modular-codebase/` are prior AI-assistant
configs, already absorbed into `.cursor/rules/`. The `.kiro` spec's tasks are all complete — do not
re-execute them. Where they disagree with `.cursor/rules/`, the latter wins.

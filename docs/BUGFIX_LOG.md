## [2026-03-28] Switch user does not reset active tab to Stats

**File(s) affected:** memorize_words/index.html
**Description:** When a user navigated to the "My Words" tab and then switched to a different user, the app retained the previously active tab ("My Words") instead of resetting to the Stats view.
**Fix:** In `selectUser()`, added explicit reset of all `.view` and `nav button` active classes before activating `view-stats` and its corresponding nav button, ensuring Stats is always the landing view when any user is selected.

## [2026-11-24] Definition line breaks lost and text centered during review

**File(s) affected:** css/styles.css, js/review.js, tests/pbt/smoke.test.mjs
**Description:** Definitions containing line breaks (e.g. pasted multi-line text) rendered as one collapsed, centered paragraph on the flashcard back and in the writing-mode reveal, because the `.card` container is `text-align: center` and normal HTML whitespace rules collapse newlines. Definition text was also interpolated into `innerHTML` without escaping in both review paths.
**Fix:** Added `text-align: left; white-space: pre-wrap;` to `.card .definition`, and the same styles inline on `#writing-def-display`. Both review render paths now HTML-escape `w.def` before interpolation. Smoke tests assert the CSS rule, the writing-mode inline style, and that `review.js` no longer interpolates raw `w.def`.

## [2026-11-24] Browser integration iframes pointed at wrong path

**File(s) affected:** tests/test_switch_user.html, tests/test_bulk_add.html, tests/test_export_import.html, tests/test_mw_api_key.html
**Description:** Each test page embedded the app with `<iframe src="index.html">`. Pages are served from `/tests/`, so the iframe resolved to `/tests/index.html` (404), and four of five browser suites were reported as SKIPPED without running.
**Fix:** Changed the iframe `src` to `../index.html` in all four pages. No assertions or `count` values were changed; all five browser suites now run and pass.

## [2026-11-24] `make archive` failed and could return a stale package

**File(s) affected:** Makefile, tests/pbt/smoke.test.mjs, .cursor/rules/60-archive-package.mdc
**Description:** The `archive` target had the archive file as its target with no prerequisites, so `make` reported "Nothing to be done" and kept an old `wordMem.tar.gz`. When forced to rebuild, tar wrote the archive inside the directory it was packing and failed with "file changed as we read it".
**Fix:** `archive` is now a phony target that builds into a temp dir under `/tmp` and then `mv`s the tarball into the project root, so it always rebuilds. A smoke test asserts this structure. The build process is documented in `.cursor/rules/60-archive-package.mdc`.

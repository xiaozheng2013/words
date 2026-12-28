// Smoke and integration tests for modularized file structure
// Feature: modular-codebase, Task 10
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`  ✗ ${name}`);
    console.error(`    ${e.message}`);
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg);
}

console.log('\n── Smoke Tests: File Structure ──\n');

// Task 10.1: Verify file structure and script loading

const expectedJsFiles = [
  'storage.js', 'sm2.js', 'speech.js', 'celebration.js',
  'user.js', 'words.js', 'review.js', 'stats.js',
  'settings.js', 'export.js', 'ui.js', 'init.js'
];

test('All expected JS files exist in js/', () => {
  for (const file of expectedJsFiles) {
    const path = join(DIR, 'js', file);
    assert(existsSync(path), `Missing: js/${file}`);
  }
});

test('css/styles.css exists', () => {
  assert(existsSync(join(DIR, 'css', 'styles.css')), 'Missing: css/styles.css');
});

test('css/styles.css contains key selectors', () => {
  const css = readFileSync(join(DIR, 'css', 'styles.css'), 'utf8');
  assert(css.includes('body'), 'Missing body selector');
  assert(css.includes('.card'), 'Missing .card selector');
  assert(css.includes('nav'), 'Missing nav selector');
  assert(css.includes('rain-word'), 'Missing rain-word animation');
});

test('.card .definition preserves line breaks and is left-aligned', () => {
  const css = readFileSync(join(DIR, 'css', 'styles.css'), 'utf8');
  const rule = css.match(/\.card \.definition\s*\{([^}]*)\}/);
  assert(rule, 'Missing .card .definition rule');
  assert(/white-space:\s*pre-wrap/.test(rule[1]), '.card .definition missing white-space: pre-wrap');
  assert(/text-align:\s*left/.test(rule[1]), '.card .definition missing text-align: left');
});

test('Writing-mode definition reveal preserves line breaks and is left-aligned', () => {
  const reviewJs = readFileSync(join(DIR, 'js', 'review.js'), 'utf8');
  const line = reviewJs.split('\n').find(l => l.includes('writing-def-display') && l.includes('style='));
  assert(line, 'Missing writing-def-display element');
  assert(line.includes('white-space:pre-wrap'), 'writing-def-display missing white-space:pre-wrap');
  assert(line.includes('text-align:left'), 'writing-def-display missing text-align:left');
});

test('Makefile archive target builds outside the project dir and always rebuilds', () => {
  const mk = readFileSync(join(DIR, 'Makefile'), 'utf8');
  const archiveBlock = mk.split(/\n(?=[a-z]+:)/).find(b => b.startsWith('archive:'));
  assert(archiveBlock, 'Missing archive target');
  assert(archiveBlock.includes('mktemp'), 'archive must build into a temp dir');
  assert(archiveBlock.includes('/tmp/'), 'archive temp dir must be under /tmp');
  assert(archiveBlock.includes('mv '), 'archive must move the finished tarball into place');
  assert(!/^\$\(ARCHIVE\):/m.test(mk), 'archive must not be a file target (causes stale no-op builds)');
});

test('flipCard and keydown handler ignore input fields and the open editor', () => {
  const reviewJs = readFileSync(join(DIR, 'js', 'review.js'), 'utf8');
  assert(/window\.isDefEditOpen\s*=/.test(reviewJs), 'Missing window.isDefEditOpen');
  const flip = reviewJs.split('window.flipCard = function')[1] || '';
  assert(flip.includes('isDefEditOpen()'), 'flipCard must bail out while the editor is open');
  assert(/t\.tagName === 'TEXTAREA'/.test(reviewJs), 'keydown handler must ignore TEXTAREA targets');
  assert(/t\.tagName === 'INPUT'/.test(reviewJs), 'keydown handler must ignore INPUT targets');
});

test('Definition text is HTML-escaped in review rendering', () => {
  const reviewJs = readFileSync(join(DIR, 'js', 'review.js'), 'utf8');
  assert(!/\+ \(w\.def \|\| ''\) \+/.test(reviewJs), 'review.js interpolates raw w.def into HTML');
});

const html = readFileSync(join(DIR, 'index.html'), 'utf8');

test('index.html has no inline <style> blocks', () => {
  assert(!html.includes('<style>'), 'Found inline <style> block');
  assert(!html.includes('<style '), 'Found inline <style> block with attributes');
});

test('index.html has no inline <script> blocks (only src references)', () => {
  // Match <script> without src attribute (inline script blocks)
  const inlineScripts = html.match(/<script(?![^>]*\bsrc\b)[^>]*>/g);
  assert(!inlineScripts, `Found inline <script> block(s): ${inlineScripts}`);
});

test('index.html references css/styles.css', () => {
  assert(/href="css\/styles\.css\?v=[^"]+"/.test(html), 'Missing versioned stylesheet link (css/styles.css?v=...)');
});

test('index.html nav is a bottom tab bar with exactly 4 view tabs', () => {
  const navBlock = html.match(/<nav>[\s\S]*?<\/nav>/);
  assert(navBlock, 'Missing <nav> block');
  const tabs = [...navBlock[0].matchAll(/showView\('(\w+)'\)/g)].map(m => m[1]);
  assert(tabs.join(',') === 'stats,review,list,add',
    `Expected tabs stats,review,list,add — found: ${tabs.join(',') || 'none'}`);
});

test('index.html header exposes user chip and settings icon', () => {
  assert(html.includes('id="app-header"'), 'Missing #app-header');
  assert(html.includes('id="current-user-label"'), 'Missing #current-user-label');
  assert(/onclick="switchUser\(\)"/.test(html), 'Missing switchUser() control in header');
  assert(/onclick="showView\('settings'\)"/.test(html), 'Missing settings control in header');
});

test('iOS white-screen workaround is wired up', () => {
  const uiJs = readFileSync(join(DIR, 'js', 'ui.js'), 'utf8');
  const initJs = readFileSync(join(DIR, 'js', 'init.js'), 'utf8');
  assert(/window\.watchForWhiteScreen\s*=/.test(uiJs), 'Missing window.watchForWhiteScreen in ui.js');
  assert(uiJs.includes("addEventListener('visibilitychange'"), 'watchForWhiteScreen must listen to visibilitychange');
  assert(uiJs.includes("addEventListener('pageshow'"), 'watchForWhiteScreen must listen to pageshow');
  assert(/^\s*watchForWhiteScreen\(\);/m.test(initJs), 'init.js must call watchForWhiteScreen()');
});

test('Due Today stat box is wired to startReviewFromStats()', () => {
  assert(/stat-box due-box" onclick="startReviewFromStats\(\)"/.test(html),
    'Due Today box missing due-box class + onclick');
  const uiJs = readFileSync(join(DIR, 'js', 'ui.js'), 'utf8');
  assert(/window\.startReviewFromStats\s*=/.test(uiJs), 'Missing window.startReviewFromStats in ui.js');
  assert(uiJs.includes("getElementById('view-review')"), 'startReviewFromStats must activate #view-review');
});

test('Definition editors auto-expand and use 1rem font (mobile editing)', () => {
  const uiJs = readFileSync(join(DIR, 'js', 'ui.js'), 'utf8');
  const wordsJs = readFileSync(join(DIR, 'js', 'words.js'), 'utf8');
  const reviewJs = readFileSync(join(DIR, 'js', 'review.js'), 'utf8');
  const hook = 'oninput="this.style.height=';
  assert(uiJs.includes(hook), 'word-list def textarea missing autogrow oninput');
  assert(reviewJs.split(hook).length - 1 === 2,
    'review.js must have 2 autogrow def textareas (flashcard + writing)');
  const growOnOpen = 'style.height = Math.min(ta.scrollHeight';
  assert(wordsJs.includes(growOnOpen), 'editDefinition must size the editor on open');
  assert(reviewJs.split(growOnOpen).length - 1 === 2,
    'review.js openers must size the editor on open (flashcard + writing)');
  assert(!/font-size:0\.(85|9)rem;resize/.test(uiJs + reviewJs),
    'def textareas must use font-size:1rem to avoid iOS focus zoom');
});

test('Script tags appear in correct dependency order', () => {
  const scriptMatches = [...html.matchAll(/src="js\/([^"?]+)(?:\?[^"]*)?"/g)].map(m => m[1]);
  assert(scriptMatches.length === expectedJsFiles.length,
    `Expected ${expectedJsFiles.length} script tags, found ${scriptMatches.length}`);

  for (let i = 0; i < expectedJsFiles.length; i++) {
    assert(scriptMatches[i] === expectedJsFiles[i],
      `Script at position ${i}: expected "${expectedJsFiles[i]}", got "${scriptMatches[i]}"`);
  }
});

// Cache-busting: every local asset must carry the same ?v= version, and it must match
// the newest release in docs/RELEASE.md. Without this, browsers can mix a new
// index.html with stale cached JS (heuristic caching) and run a broken Frankenstein
// build — the root cause of the 2026-12-26 "cap leaks across profiles" report.
test('All local assets carry the same cache-busting ?v= version', () => {
  const refs = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)(?:\?v=([^"]*))?"/g)];
  assert(refs.length >= expectedJsFiles.length + 1,
    `Expected at least ${expectedJsFiles.length + 1} js/css refs, found ${refs.length}`);
  const unversioned = refs.filter(m => !m[2]).map(m => m[1]);
  assert(unversioned.length === 0, `Local assets missing ?v= : ${unversioned.join(', ')}`);
  const versions = [...new Set(refs.map(m => m[2]))];
  assert(versions.length === 1, `Mixed asset versions: ${versions.join(', ')}`);
});

test('Asset version matches the newest docs/RELEASE.md version', () => {
  const release = readFileSync(join(DIR, 'docs', 'RELEASE.md'), 'utf8');
  const latest = release.match(/^## v(\d+\.\d+\.\d+)/m);
  assert(latest, 'No version heading found in docs/RELEASE.md');
  const m = html.match(/src="js\/[^"?]+\?v=([^"]+)"/);
  assert(m, 'No versioned script tag found');
  assert(m[1] === latest[1],
    `index.html assets use ?v=${m[1]} but latest release is v${latest[1]} — bump the ?v= in index.html`);
});

console.log('\n── Smoke Tests: PWA Meta Tags ──\n');

test('Has manifest.json link', () => {
  assert(html.includes('href="manifest.json"'), 'Missing manifest.json link');
});

test('Has apple-mobile-web-app-capable meta', () => {
  assert(html.includes('apple-mobile-web-app-capable'), 'Missing apple-mobile-web-app-capable');
});

test('Has apple-mobile-web-app-status-bar-style meta', () => {
  assert(html.includes('apple-mobile-web-app-status-bar-style'), 'Missing status-bar-style');
});

test('Has apple-mobile-web-app-title meta', () => {
  assert(html.includes('apple-mobile-web-app-title'), 'Missing app title');
});

test('Has theme-color meta', () => {
  assert(html.includes('theme-color'), 'Missing theme-color');
});

console.log('\n── Integration Tests: Global Function Availability ──\n');

// Task 10.2: Verify onclick-referenced functions
// Extract all onclick handlers from index.html
const onclickMatches = [...html.matchAll(/onclick="([^"(]+)\(/g)].map(m => m[1]);
const onchangeMatches = [...html.matchAll(/onchange="([^"(]+)\(/g)].map(m => m[1]);
const allHandlers = [...new Set([...onclickMatches, ...onchangeMatches])];

test('All onclick/onchange handlers are defined in JS source files', () => {
  // Read all JS source to find window.X = function assignments
  let allJs = '';
  for (const file of expectedJsFiles) {
    allJs += readFileSync(join(DIR, 'js', file), 'utf8') + '\n';
  }

  const missingFns = [];
  for (const fn of allHandlers) {
    // Check for window.fnName = pattern
    const pattern = new RegExp(`window\\.${fn}\\s*=`);
    if (!pattern.test(allJs)) {
      missingFns.push(fn);
    }
  }

  assert(missingFns.length === 0,
    `Missing global functions for handlers: ${missingFns.join(', ')}`);
});

test('All JS modules expose functions via window object', () => {
  let allJs = '';
  for (const file of expectedJsFiles) {
    allJs += readFileSync(join(DIR, 'js', file), 'utf8') + '\n';
  }

  // Key functions that must be globally available
  const requiredGlobals = [
    'today', 'daysFromNow', 'storageKey', 'getUsers', 'saveUsers', 'save', 'migrateLegacy',
    'getLastUser', 'saveLastUser', 'saveSessionSnapshot', 'loadSessionSnapshot', 'clearSessionSnapshot',
    'computeSM2', 'applyFlashcardSM2', 'applyWritingSM2',
    'speakWord', 'speakBtn',
    'showGoodJob',
    'renderUserList', 'createUser', 'deleteUser', 'selectUser', 'switchUser',
    'addWord', 'bulkAdd', 'fetchDefinition', 'importFile', 'deleteWord',
    'setReviewMode', 'startSession', 'showCard', 'flipCard', 'markCard',
    'askAI', 'pasteDefFromClipboard', 'restoreSessionSnapshot',
    'renderStats', 'resetProgress', 'deleteAllWords',
    'getMWKey', 'saveMWKey',
    'getSessionCap', 'saveSessionCap', 'loadLearningNames', 'saveLearningNames',
    'clearLearningSet', 'resolveLearningSet', 'buildLearningSet', 'waitingNewCount',
    'buildSessionPool', 'remainingDueCount',
    'reviewsToMature', 'daysToMature', 'estimateMastery', 'renderProjection',
    'renderCapControl',
    'downloadWords', 'restoreWords',
    'showView', 'renderList', 'startReviewFromStats', 'resumeApp'
  ];

  const missing = requiredGlobals.filter(fn => {
    const pattern = new RegExp(`window\\.${fn}\\s*=`);
    return !pattern.test(allJs);
  });

  assert(missing.length === 0,
    `Missing window assignments for: ${missing.join(', ')}`);
});

// --- Summary ---
console.log(`\n${'='.repeat(40)}`);
console.log(`Smoke/Integration Tests: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

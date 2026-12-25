// Property-based tests for User storage round-trip
// Feature: modular-codebase, Property 5: User storage round-trip
import fc from 'fast-check';

// Mock localStorage for Node.js
const store = {};
const localStorage = {
  getItem(key) { return store[key] || null; },
  setItem(key, value) { store[key] = String(value); },
  removeItem(key) { delete store[key]; },
  clear() { for (const k in store) delete store[k]; }
};

// Inline the storage helpers
const usersKey = 'wm_users';
const getUsers = () => JSON.parse(localStorage.getItem(usersKey) || '[]');
const saveUsers = (u) => localStorage.setItem(usersKey, JSON.stringify(u));

// Inline the session-resume helpers (mirror of js/storage.js)
const lastUserKey = 'wm_last_user';
let currentUser = null;
const sessionKey = () => 'wm_session_' + currentUser;
const getLastUser = () => localStorage.getItem(lastUserKey);
const saveLastUser = (name) => {
  if (name == null) localStorage.removeItem(lastUserKey);
  else localStorage.setItem(lastUserKey, name);
};
const saveSessionSnapshot = (snap) => localStorage.setItem(sessionKey(), JSON.stringify(snap));
const loadSessionSnapshot = () => JSON.parse(localStorage.getItem(sessionKey()) || 'null');
const clearSessionSnapshot = () => localStorage.removeItem(sessionKey());

let passed = 0;
let failed = 0;

function runProperty(name, fn) {
  console.log(`\nProperty: ${name}`);
  try {
    fn();
    passed++;
    console.log(`  ✓ PASS`);
  } catch (e) {
    failed++;
    console.error(`  FAIL: ${e.message}`);
    if (e.counterexample) console.error(`  Counterexample: ${JSON.stringify(e.counterexample)}`);
  }
}

// Arbitrary: unique non-empty usernames (lowercase alpha + digits, no special chars that could break JSON)
const usernameArb = fc.string({ minLength: 1, maxLength: 20, unit: fc.constantFrom(
  ...'abcdefghijklmnopqrstuvwxyz0123456789_'.split('')
) });

const uniqueUsernamesArb = fc.uniqueArray(usernameArb, { minLength: 0, maxLength: 20 });

// --- Property 5: User storage round-trip ---
runProperty('Property 5: saveUsers/getUsers round-trip', () => {
  fc.assert(
    fc.property(uniqueUsernamesArb, (usernames) => {
      localStorage.clear();
      saveUsers(usernames);
      const loaded = getUsers();

      if (loaded.length !== usernames.length) {
        throw new Error(`Length mismatch: saved ${usernames.length}, loaded ${loaded.length}`);
      }

      for (let i = 0; i < usernames.length; i++) {
        if (loaded[i] !== usernames[i]) {
          throw new Error(`Mismatch at index ${i}: "${loaded[i]}" !== "${usernames[i]}"`);
        }
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 5: Empty user list round-trip', () => {
  fc.assert(
    fc.property(fc.constant([]), (users) => {
      localStorage.clear();
      saveUsers(users);
      const loaded = getUsers();
      if (loaded.length !== 0) {
        throw new Error(`Expected empty array, got ${JSON.stringify(loaded)}`);
      }
    }),
    { numRuns: 10 }
  );
});

runProperty('Property 5: getUsers returns empty array when no data exists', () => {
  localStorage.clear();
  const loaded = getUsers();
  if (!Array.isArray(loaded) || loaded.length !== 0) {
    throw new Error(`Expected empty array, got ${JSON.stringify(loaded)}`);
  }
});

// --- Property 6: Session resume round-trips ---
// Feature: session-resume, Property 6: Last-user and review-session snapshot round-trip

const snapshotArb = fc.record({
  day: fc.integer({ min: 0, max: 2000000000000 }),
  mode: fc.constantFrom('flashcard', 'writing'),
  idx: fc.integer({ min: 0, max: 500 }),
  flipped: fc.boolean(),
  editing: fc.boolean(),
  words: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { maxLength: 50 })
});

runProperty('Property 6: saveSessionSnapshot/loadSessionSnapshot round-trip', () => {
  fc.assert(
    fc.property(usernameArb, snapshotArb, (user, snap) => {
      localStorage.clear();
      currentUser = user;
      saveSessionSnapshot(snap);
      const loaded = loadSessionSnapshot();
      if (JSON.stringify(loaded) !== JSON.stringify(snap)) {
        throw new Error(`Snapshot mismatch: saved ${JSON.stringify(snap)}, loaded ${JSON.stringify(loaded)}`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: snapshots are isolated per user', () => {
  fc.assert(
    fc.property(usernameArb, usernameArb, snapshotArb, (userA, userB, snap) => {
      fc.pre(userA !== userB);
      localStorage.clear();
      currentUser = userA;
      saveSessionSnapshot(snap);
      currentUser = userB;
      if (loadSessionSnapshot() !== null) {
        throw new Error(`User B must not see user A's snapshot`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: clearSessionSnapshot removes the snapshot', () => {
  fc.assert(
    fc.property(usernameArb, snapshotArb, (user, snap) => {
      localStorage.clear();
      currentUser = user;
      saveSessionSnapshot(snap);
      clearSessionSnapshot();
      if (loadSessionSnapshot() !== null) {
        throw new Error('Snapshot still present after clearSessionSnapshot()');
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: saveLastUser/getLastUser round-trip, null removes', () => {
  fc.assert(
    fc.property(usernameArb, (name) => {
      localStorage.clear();
      saveLastUser(name);
      if (getLastUser() !== name) {
        throw new Error(`Expected "${name}", got ${JSON.stringify(getLastUser())}`);
      }
      saveLastUser(null);
      if (getLastUser() !== null) {
        throw new Error('saveLastUser(null) must remove the stored user');
      }
    }),
    { numRuns: 200 }
  );
});

// --- Summary ---
console.log(`\n${'='.repeat(40)}`);
console.log(`Storage Round-Trip Property Tests: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

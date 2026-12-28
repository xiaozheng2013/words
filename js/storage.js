// Storage_Manager — foundation module
// Shared mutable state, utility functions, localStorage helpers, legacy migration

// --- Shared mutable state ---
window.currentUser = null;
window.words = [];
window.session = [];
window.sessionIdx = 0;
window.flipped = false;
window.correctAnswersInSession = 0;
window.reviewMode = 'flashcard';
window.writingAttempts = 0;
window.writingRevealed = false;

// --- Constants ---
window.usersKey = 'wm_users';

// --- Utility functions ---
window.today = () => new Date().setHours(0, 0, 0, 0);
window.daysFromNow = (d) => today() + d * 86400000;
window.storageKey = () => 'wm_words_' + currentUser;

// --- localStorage helpers ---
window.getUsers = () => JSON.parse(localStorage.getItem(usersKey) || '[]');
window.saveUsers = (u) => localStorage.setItem(usersKey, JSON.stringify(u));
window.save = () => localStorage.setItem(storageKey(), JSON.stringify(words));

// --- Session resume (survives OS-initiated reloads, e.g. returning from Ask AI) ---
window.lastUserKey = 'wm_last_user';
window.sessionKey = () => 'wm_session_' + currentUser;
window.getLastUser = () => localStorage.getItem(lastUserKey);
window.saveLastUser = (name) => {
  if (name == null) localStorage.removeItem(lastUserKey);
  else localStorage.setItem(lastUserKey, name);
};
window.saveSessionSnapshot = (snap) => localStorage.setItem(sessionKey(), JSON.stringify(snap));
window.loadSessionSnapshot = () => JSON.parse(localStorage.getItem(sessionKey()) || 'null');
window.clearSessionSnapshot = () => localStorage.removeItem(sessionKey());

// --- Per-user learning-set cap key (value read/written by settings.js) ---
// Limits how many immature words may be actively learned at once.
window.capKey = () => 'wm_cap_' + currentUser;
window.defaultSessionCap = 50;

// --- Sticky active learning set (word names currently occupying cap slots) ---
// Persisted so a cap of 10 stays 10 even when many other words are already in progress.
window.learningKey = () => 'wm_learning_' + currentUser;
window.loadLearningNames = function () {
  if (!currentUser) return [];
  try {
    var raw = JSON.parse(localStorage.getItem(learningKey()) || '[]');
    return Array.isArray(raw) ? raw.filter(function (x) { return typeof x === 'string'; }) : [];
  } catch (e) {
    return [];
  }
};
window.saveLearningNames = function (names) {
  if (!currentUser) return;
  localStorage.setItem(learningKey(), JSON.stringify(names || []));
};
window.clearLearningSet = function () {
  if (!currentUser) return;
  localStorage.removeItem(learningKey());
};

// --- Legacy migration ---
window.migrateLegacy = function () {
  const legacy = localStorage.getItem('wm_words');
  if (!legacy) return;
  const users = getUsers();
  if (!users.includes('default')) {
    users.push('default');
    saveUsers(users);
    localStorage.setItem('wm_words_default', legacy);
    localStorage.removeItem('wm_words');
  }
};

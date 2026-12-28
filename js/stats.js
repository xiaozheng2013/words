// Stats_Renderer — computes and renders statistics, reset/delete actions,
// and the per-user learning-set cap control (this is each user's own page)
// Depends on: storage.js (words, today, daysFromNow, save, currentUser, defaultSessionCap,
//             clearLearningSet)
//             sm2.js (estimateMastery)
//             settings.js (getSessionCap)

window.renderStats = function () {
  const total = words.length;
  const due = words.filter(w => w.nextReview <= today()).length;
  const mature = words.filter(w => w.interval >= 21).length;
  const pct = total ? Math.round(mature / total * 100) : 0;
  const next = words.filter(w => w.nextReview > today()).sort((a, b) => a.nextReview - b.nextReview);
  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-known').textContent = due;
  document.getElementById('stat-learning').textContent = mature;
  document.getElementById('stat-pct').textContent = pct + '%';
  document.getElementById('stat-bar').style.width = pct + '%';
  document.getElementById('stat-next').textContent = next.length ? new Date(next[0].nextReview).toLocaleDateString() : '—';
  renderCapControl();
  renderProjection();
};

// The cap lives here, on the user's own Stats page, because it is per user: the
// badge and the note name whose cap it is, and the value is re-read from that user's
// storage key every time Stats renders, so switching users never shows a stale cap.
window.renderCapControl = function () {
  const input = document.getElementById('cap-input');
  const badge = document.getElementById('cap-user-label');
  const note = document.getElementById('cap-scope-note');
  if (!input || !badge || !note) return;
  const cap = getSessionCap();
  const name = currentUser || '';
  input.value = cap;
  badge.textContent = '👤 ' + name;
  note.textContent = cap > 0
    ? 'Your cap alone — ' + name + ' learns at most ' + cap + ' words at a time. ' +
      'That set is sticky: the same words stay until one is mastered (interval ≥ 21); ' +
      'only then does another word take its place. Extra in-progress words stay parked. ' +
      'Other users keep their own (default ' + defaultSessionCap + ').'
    : 'Your cap alone — set to 0, so every new word can enter at once. ' +
      'Enter a number to focus on a smaller set; other users keep their own (default ' +
      defaultSessionCap + ').';
};

// Estimated finish line for the whole list at the current learning-set cap.
// Simulates parallel slots: at most `cap` immature words advance at once; a brand-new
// word starts only when a slot frees after mastery.
window.renderProjection = function () {
  const el = document.getElementById('stat-eta');
  if (!el) return;
  if (!words.length) { el.textContent = ''; return; }
  const cap = getSessionCap();
  const est = estimateMastery(words, cap);
  if (!est.pending) {
    el.innerHTML = '<strong style="color:#16a34a">🎉 Every word is mature.</strong>';
    return;
  }
  const date = new Date(est.finishDate).toLocaleDateString();
  const pace = cap > 0
    ? 'learning ' + cap + ' at a time'
    : 'no cap set';
  el.innerHTML =
    'Est. finish <strong>' + date + '</strong>' +
    '<br><small style="color:#64748b">' + est.pending + ' words to master · ' +
    est.totalReviews + ' reviews left · ' + pace + '</small>';
};

window.deleteAllWords = function () {
  if (!confirm('Delete all words? This cannot be undone.')) return;
  words = [];
  clearLearningSet();
  save();
  renderStats();
};

window.resetProgress = function () {
  if (!confirm('Reset all progress? Words will be kept but SM-2 data will be cleared.')) return;
  words.forEach(w => { w.known = false; w.interval = 0; w.easeFactor = 2.5; w.nextReview = daysFromNow(0); });
  clearLearningSet();
  save();
  renderStats();
};

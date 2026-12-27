// Stats_Renderer — computes and renders statistics, reset/delete actions,
// and the per-user session-cap control (this is each user's own page)
// Depends on: storage.js (words, today, daysFromNow, save, currentUser, defaultSessionCap)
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
    ? 'Your cap alone — ' + name + "'s sessions show at most " + cap + ' cards, always starting ' +
      'with the most overdue. Other users keep their own (default ' + defaultSessionCap + '). ' +
      'Cards beyond the cap stay due for the next session (tap 🔄 Restart).'
    : 'Your cap alone — set to 0, so every due card goes into one session. ' +
      'Enter a number to cap it; other users keep their own (default ' + defaultSessionCap + ').';
};

// Estimated finish line for the whole list at the current per-session cap.
// Gated by the slower of two bounds: total remaining reviews / cap, and the
// longest single card's schedule (22 days minimum for a brand-new word).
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
    ? est.sessions + ' session' + (est.sessions === 1 ? '' : 's') + ' of ' + cap
    : 'no cap set';
  el.innerHTML =
    'Est. finish <strong>' + date + '</strong>' +
    '<br><small style="color:#64748b">' + est.pending + ' words to master · ' +
    est.totalReviews + ' reviews left · ' + pace + '</small>';
};

window.deleteAllWords = function () {
  if (!confirm('Delete all words? This cannot be undone.')) return;
  words = [];
  save();
  renderStats();
};

window.resetProgress = function () {
  if (!confirm('Reset all progress? Words will be kept but SM-2 data will be cleared.')) return;
  words.forEach(w => { w.known = false; w.interval = 0; w.easeFactor = 2.5; w.nextReview = daysFromNow(0); });
  save();
  renderStats();
};

// UI_Controller — view switching and word list rendering
// Depends on: storage.js (words, today, getUsers, getLastUser, loadSessionSnapshot,
//             clearSessionSnapshot), user.js (selectUser),
//             review.js (startSession, restoreSessionSnapshot), stats.js (renderStats),
//             settings.js (getMWKey), words.js (deleteWord)

window.showView = function (name) {
  document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
  document.querySelectorAll('nav button').forEach(function (b) { b.classList.remove('active'); });
  document.getElementById('view-' + name).classList.add('active');
  event.target.classList.add('active');
  if (name === 'review') startSession();
  if (name === 'list') renderList();
  if (name === 'stats') renderStats();
  if (name === 'settings') {
    var key = getMWKey();
    if (key) document.getElementById('mw-key-input').value = key;
  }
};

// Programmatic switch to the Review view (used by the tappable "Due Today" stat box).
// Follows the selectUser() precedent: resets active classes directly instead of calling
// showView(), which relies on the implicit `event` global from inline handlers.
window.startReviewFromStats = function () {
  document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
  document.querySelectorAll('nav button').forEach(function (b) { b.classList.remove('active'); });
  document.getElementById('view-review').classList.add('active');
  document.querySelector('nav button[onclick="showView(\'review\')"]').classList.add('active');
  startSession();
};

// Boot-time resume, called once from init.js. Mobile operating systems can reclaim the
// app while the user is away (e.g. reading a ChatGPT answer after Ask AI); the reload
// would otherwise drop them back on the user screen with the in-progress card lost.
// Re-selects the last user and, when a same-day review session snapshot exists,
// restores the exact card (and card side) they left on. Stale snapshots from previous
// days are discarded because the due set changes at midnight.
window.resumeApp = function () {
  var lastUser = getLastUser();
  if (!lastUser || getUsers().indexOf(lastUser) === -1) return;
  selectUser(lastUser);
  var snap = loadSessionSnapshot();
  if (!snap || snap.day !== today()) {
    if (snap) clearSessionSnapshot();
    return;
  }
  if (!restoreSessionSnapshot(snap)) { clearSessionSnapshot(); return; }
  document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
  document.querySelectorAll('nav button').forEach(function (b) { b.classList.remove('active'); });
  document.getElementById('view-review').classList.add('active');
  document.querySelector('nav button[onclick="showView(\'review\')"]').classList.add('active');
};

// iOS home-screen PWAs can resume from the background (e.g. after the in-app browser
// that Ask AI opens) with the page and JS still alive but a stuck compositor — the
// screen stays solid white. Whenever the page becomes visible again, force a reflow
// so the compositor repaints. Harmless on platforms without the bug.
window.watchForWhiteScreen = function () {
  function nudgeRepaint() {
    if (document.hidden) return;
    var prev = document.body.style.display;
    document.body.style.display = 'none';
    void document.body.offsetHeight; // force reflow
    document.body.style.display = prev;
  }
  document.addEventListener('visibilitychange', nudgeRepaint);
  window.addEventListener('pageshow', nudgeRepaint);
};

window.renderList = function () {
  var el = document.getElementById('word-list');
  if (!words.length) { el.innerHTML = '<p style="color:#64748b;text-align:center">No words yet.</p>'; return; }
  var sorted = [].concat(words).map(function (w, i) { return Object.assign({}, w, { origIdx: i }); }).sort(function (a, b) { return a.nextReview - b.nextReview; });
  el.innerHTML = sorted.map(function (w) {
    var escapedDef = (w.def || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    var displayDef = (w.def || '').length > 60 ? (w.def || '').slice(0, 60) + '\u2026' : (w.def || '');
    return '<div class="word-item">' +
      '<div style="flex:1;min-width:0">' +
        '<span>' + w.word + '</span>' +
        '<small id="def-display-' + w.origIdx + '" style="display:block">' + displayDef + '</small>' +
        '<div id="def-edit-' + w.origIdx + '" style="display:none;margin-top:0.3rem">' +
          '<textarea id="def-input-' + w.origIdx + '" style="width:100%;min-height:50px;padding:0.4rem;border:1px solid #cbd5e1;border-radius:4px;font-size:1rem;resize:vertical" oninput="this.style.height=\'auto\';this.style.height=Math.min(this.scrollHeight,window.innerHeight*0.5)+\'px\'">' + escapedDef + '</textarea>' +
          '<div style="display:flex;gap:0.3rem;margin-top:0.3rem">' +
            '<button onclick="saveDefinition(' + w.origIdx + ')" style="padding:0.2rem 0.6rem;background:#22c55e;color:white;border:none;border-radius:4px;font-size:0.8rem;cursor:pointer">Save</button>' +
            '<button onclick="cancelEditDefinition(' + w.origIdx + ')" style="padding:0.2rem 0.6rem;background:#e2e8f0;color:#475569;border:none;border-radius:4px;font-size:0.8rem;cursor:pointer">Cancel</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:0.5rem">' +
        '<small style="color:#64748b">' + (w.interval >= 21 ? '\uD83D\uDFE2 mature' : w.nextReview <= today() ? '\uD83D\uDD34 due' : '\uD83D\uDFE1 ' + new Date(w.nextReview).toLocaleDateString()) + '</small>' +
        '<button onclick="editDefinition(' + w.origIdx + ')" title="Edit">✏️</button>' +
        '<button onclick="deleteWord(' + w.origIdx + ')" title="Delete">\uD83D\uDDD1</button>' +
      '</div>' +
    '</div>';
  }).join('');
};

// Review_Controller — flashcard and writing review session management
// Depends on: storage.js (words, session, sessionIdx, flipped, correctAnswersInSession,
//             reviewMode, writingAttempts, writingRevealed, today, daysFromNow, save,
//             saveSessionSnapshot, getSessionCap)
//             sm2.js (applyFlashcardSM2, applyWritingSM2)
//             speech.js (speakWord, speakBtn)
//             celebration.js (showGoodJob)
//             settings.js (getSessionCap — called at session start, after all scripts load)

function updateModeToggle() {
  document.getElementById('mode-flashcard').style.background = reviewMode === 'flashcard' ? '#3b82f6' : 'white';
  document.getElementById('mode-flashcard').style.color = reviewMode === 'flashcard' ? 'white' : '#333';
  document.getElementById('mode-writing').style.background = reviewMode === 'writing' ? '#3b82f6' : 'white';
  document.getElementById('mode-writing').style.color = reviewMode === 'writing' ? 'white' : '#333';
}

window.setReviewMode = function (mode) {
  reviewMode = mode;
  updateModeToggle();
  startSession();
};

// --- Session snapshot ---
// Persisted on every card transition so an OS-initiated reload (e.g. the mobile OS
// reclaiming the app while the user is in ChatGPT via Ask AI) can resume the exact
// card afterwards. Restored by restoreSessionSnapshot(), driven by resumeApp() at boot.

function persistSessionSnapshot(openEditor) {
  if (!currentUser) return;
  saveSessionSnapshot({
    day: today(),
    mode: reviewMode,
    idx: sessionIdx,
    flipped: flipped,
    // editing = the flashcard definition editor is open, or the caller asks for it to
    // open on resume (Ask AI passes true so the paste target is ready on return)
    editing: !!openEditor || isDefEditOpen(),
    words: session.map(function (w) { return w.word; })
  });
}

// Rebuilds the in-memory session from a snapshot.
// Keeps the snapshotted order/position when possible, but drops any cards that are
// no longer eligible under the current learning-set rules — so a stale fat snapshot
// cannot reopen as 1/89 after a cap fix or user switch.
window.restoreSessionSnapshot = function (snap) {
  reviewMode = snap.mode === 'writing' ? 'writing' : 'flashcard';
  updateModeToggle();

  var cap = getSessionCap();
  var learning = buildLearningSet(words, cap);
  var learningByName = {};
  learning.forEach(function (w) { learningByName[w.word] = w; });
  var learningDueExists = learning.some(function (w) { return w.nextReview <= today(); });
  var reviewAll = (snap.words || []).some(function (ws) {
    var lw = learningByName[ws];
    return !!(lw && lw.nextReview > today());
  });

  var byName = {};
  words.forEach(function (w) { byName[w.word] = w; });
  var pool = [];
  var seen = {};
  (snap.words || []).forEach(function (ws) {
    if (seen[ws]) return;
    var w = byName[ws];
    if (!w) return;
    if (reviewAll) {
      if (!learningByName[ws]) return;
    } else if (learningDueExists) {
      if (!learningByName[ws] || w.nextReview > today()) return;
    } else {
      if ((w.interval || 0) < 21 || w.nextReview > today()) return;
    }
    pool.push(w);
    seen[ws] = true;
  });

  if (!reviewAll && !learningDueExists && cap > 0 && pool.length > cap) {
    pool = pool.slice(0, cap);
  }
  if (!pool.length) {
    pool = buildSessionPool(reviewAll);
    if (!pool.length) return false;
  }

  session = pool;
  sessionIdx = Math.min(snap.idx || 0, pool.length);
  var target = (snap.words || [])[snap.idx || 0];
  if (target) {
    for (var j = 0; j < pool.length; j++) {
      if (pool[j].word === target) { sessionIdx = j; break; }
    }
  }
  showCard();
  if (reviewMode === 'flashcard' && snap.flipped && sessionIdx < session.length) {
    flipCard();
    if (snap.editing) startReviewDefEdit();
  }
  return true;
};

// Pure learning-set resolution. `savedNames` is the sticky roster from a previous
// session (may be empty). Returns { active, names }. Does not touch localStorage.
// - Keep saved immature words in their saved order (trim if over cap).
// - Fill free slots from other in-progress, then brand-new due — most-overdue first.
// - A word leaves only when it matures (or is deleted); excess in-progress stay parked.
window.resolveLearningSet = function (wordList, cap, savedNames) {
  var list = wordList || [];
  var byName = {};
  list.forEach(function (w) { byName[w.word] = w; });

  function sortOverdue(arr) {
    return arr.slice().sort(function (a, b) {
      if (a.nextReview !== b.nextReview) return a.nextReview - b.nextReview;
      return String(a.word || '').localeCompare(String(b.word || ''));
    });
  }

  function isImmature(w) {
    return !!(w && (w.interval || 0) < 21);
  }

  if (!(cap > 0)) {
    var all = list.filter(function (w) {
      var iv = w.interval || 0;
      if (iv >= 21) return false;
      if (iv === 0) return w.nextReview <= today();
      return true;
    });
    return { active: all, names: all.map(function (w) { return w.word; }) };
  }

  var active = [];
  var seen = {};
  (savedNames || []).forEach(function (name) {
    var w = byName[name];
    if (isImmature(w) && !seen[name]) {
      active.push(w);
      seen[name] = true;
    }
  });
  if (active.length > cap) active = active.slice(0, cap);

  var slots = cap - active.length;
  if (slots > 0) {
    var otherInProgress = sortOverdue(list.filter(function (w) {
      var iv = w.interval || 0;
      return iv > 0 && iv < 21 && !seen[w.word];
    }));
    var brandNewDue = sortOverdue(list.filter(function (w) {
      return (w.interval || 0) === 0 && w.nextReview <= today() && !seen[w.word];
    }));
    otherInProgress.concat(brandNewDue).slice(0, slots).forEach(function (w) {
      active.push(w);
      seen[w.word] = true;
    });
  }

  return { active: active, names: active.map(function (w) { return w.word; }) };
};

// Active learning set under the per-user cap. Persists the sticky roster when
// resolving the live `words` array so the same N words stay until one matures.
window.buildLearningSet = function (wordList, cap) {
  var list = wordList == null ? words : wordList;
  var persist = (list === words && !!currentUser);
  var saved = persist ? loadLearningNames() : [];
  var resolved = resolveLearningSet(list, cap, saved);
  if (persist) saveLearningNames(resolved.names);
  return resolved.active;
};

// Immature words not in the active learning set (paused in-progress + due brand-new).
window.waitingNewCount = function () {
  var cap = getSessionCap();
  if (!(cap > 0)) return 0;
  var active = buildLearningSet(words, cap);
  var activeNames = {};
  active.forEach(function (w) { activeNames[w.word] = true; });
  return words.filter(function (w) {
    if ((w.interval || 0) >= 21) return false;
    if (activeNames[w.word]) return false;
    if ((w.interval || 0) === 0) return w.nextReview <= today();
    return true;
  }).length;
};

// Builds one session pool.
// - Due mode prefers the sticky learning set (so a cap of 10 really shows 1/10).
//   Mature due cards are NOT mixed in alongside — that is what made long-time users
//   still see 1/89 after the learning-set fix. When the learning set is caught up
//   for today, Restart serves mature due cards in batches of `cap`.
// - Review All practices the sticky learning set only (not every mature word).
function shufflePool(pool) {
  pool.sort(function (a, b) { return a.nextReview - b.nextReview; });
  return pool.sort(function () { return Math.random() - 0.5; });
}

window.buildSessionPool = function (all) {
  var cap = getSessionCap();
  var learning = buildLearningSet(words, cap);
  if (all) return shufflePool([].concat(learning));

  var learningDue = learning.filter(function (w) { return w.nextReview <= today(); });
  if (learningDue.length) return shufflePool(learningDue);

  var matureDue = words.filter(function (w) {
    return (w.interval || 0) >= 21 && w.nextReview <= today();
  });
  matureDue.sort(function (a, b) { return a.nextReview - b.nextReview; });
  if (cap > 0) matureDue = matureDue.slice(0, cap);
  return shufflePool(matureDue);
};

// Actionable due cards not yet rated in this session.
// While the learning set still has due cards, only those count. Otherwise the
// mature-due backlog counts (served in capped batches). Parked immature words
// are reported separately via waitingNewCount.
window.remainingDueCount = function () {
  var cap = getSessionCap();
  var learning = buildLearningSet(words, cap);
  var learningDue = learning.filter(function (w) { return w.nextReview <= today(); }).length;
  var pendingInBatch = Math.max(0, session.length - sessionIdx);
  if (learningDue > 0) return learningDue - pendingInBatch;
  var matureDue = words.filter(function (w) {
    return (w.interval || 0) >= 21 && w.nextReview <= today();
  }).length;
  return matureDue - pendingInBatch;
};

window.startSession = function (all) {
  if (all === undefined) all = false;
  session = buildSessionPool(all);
  sessionIdx = 0;
  correctAnswersInSession = 0;
  document.getElementById('no-cards-msg').style.display = 'none';
  showCard();
};

window.buildHint = function (word, lettersRevealed) {
  return word.split('').map(function (ch, i) {
    return i < lettersRevealed ? ch : '_';
  }).join(' ');
};

window.showCard = function () {
  var card = document.getElementById('flashcard');
  var content = document.getElementById('card-content');
  var actions = document.getElementById('card-actions');
  var progress = document.getElementById('progress-text');

  if (!words.length) {
    document.getElementById('no-cards-msg').style.display = 'block';
    content.innerHTML = '';
    progress.textContent = '';
    actions.style.display = 'none';
    persistSessionSnapshot();
    return;
  }

  if (!session.length || sessionIdx >= session.length) {
    var next = words.filter(function (w) { return w.nextReview > today(); }).sort(function (a, b) { return a.nextReview - b.nextReview; });
    var nextDate = next.length ? new Date(next[0].nextReview).toLocaleDateString() : '';
    // Prefer actionable backlog; otherwise explain that new words are gated by the
    // learning-set cap until one of the current words reaches mature.
    var left = sessionIdx > 0 ? remainingDueCount() : 0;
    var waiting = waitingNewCount();
    var subtitle = left > 0
      ? '🕒 ' + left + ' more due — tap 🔄 Restart to continue'
      : (waiting > 0
        ? '🔒 ' + waiting + ' word' + (waiting === 1 ? '' : 's') + ' waiting — master one to unlock a new one'
        : (nextDate ? 'Next review: ' + nextDate : ''));
    content.innerHTML = '<div class="word" style="font-size:1.2rem">' + (sessionIdx > 0 ? '✅ Session done!' : '🎉 All caught up!') + '<br><small style="font-weight:400;color:#64748b">' + subtitle + '</small></div>';
    progress.textContent = '';
    actions.style.display = 'none';
    card.onclick = null;
    persistSessionSnapshot();
    return;
  }

  var w = session[sessionIdx];
  // Show waiting new words beside the session position so the learning-set cap is visible.
  var waiting = waitingNewCount();
  progress.textContent = (sessionIdx + 1) + ' / ' + session.length +
    (waiting > 0 ? ' · ' + waiting + ' waiting' : '');

  if (reviewMode === 'writing') {
    writingAttempts = 0;
    writingRevealed = false;
    actions.style.display = 'none';
    card.onclick = null;
    renderWritingCard(w, '', null);
    speakWord(w.word);
  } else {
    flipped = false;
    actions.style.display = 'flex';
    actions.style.visibility = 'visible';
    card.onclick = flipCard;
    content.innerHTML = '<div><div class="word">' + w.word + '</div>' + speakBtn(w.word) + '<div class="hint">tap to reveal</div></div>';
  }
  persistSessionSnapshot();
};

window.renderWritingCard = function (w, feedback, feedbackColor) {
  var maxAttempts = 3;
  var remaining = maxAttempts - writingAttempts;
  var dots = '●'.repeat(remaining) + '○'.repeat(maxAttempts - remaining);
  var hintText = writingAttempts >= 1 ? buildHint(w.word, writingAttempts) : '';
  document.getElementById('card-content').innerHTML =
    '<div style="width:100%">' +
      '<div style="margin-bottom:0.6rem">' + speakBtn(w.word) + '</div>' +
      (feedback ? '<div style="color:' + feedbackColor + ';font-weight:600;margin-bottom:0.4rem">' + feedback + '</div>' : '') +
      (hintText ? '<div style="font-family:monospace;font-size:1rem;letter-spacing:0.15em;color:#64748b;margin-bottom:0.6rem">' + hintText + '</div>' : '') +
      '<input id="writing-input" type="text" placeholder="Type the word…"' +
        ' style="width:100%;padding:0.6rem 0.8rem;border:1px solid #cbd5e1;border-radius:6px;font-size:1rem;margin-bottom:0.5rem"' +
        ' onkeydown="if(event.key===\'Enter\'){event.preventDefault();submitWriting()}" />' +
      '<div style="display:flex;justify-content:space-between;align-items:center">' +
        '<button onclick="submitWriting()" style="padding:0.5rem 1.2rem;background:#3b82f6;color:white;border:none;border-radius:6px;font-size:1rem;cursor:pointer">Submit</button>' +
        '<span style="font-size:1.2rem;letter-spacing:0.1em;color:#64748b">' + dots + '</span>' +
      '</div>' +
    '</div>';
  document.getElementById('writing-input').focus();
};

window.renderWritingReveal = function (w, correct) {
  var color = correct ? '#16a34a' : '#ef4444';
  var icon = correct ? '✅' : '❌';
  var escapedDef = (w.def || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  document.getElementById('card-content').innerHTML =
    '<div style="width:100%">' +
      '<div style="font-size:1.6rem;font-weight:700;color:' + color + ';margin-bottom:0.3rem">' + icon + ' ' + w.word + '</div>' +
      speakBtn(w.word) +
      '<div id="writing-def-display" style="color:#475569;margin-top:0.5rem;font-size:1rem;text-align:left;white-space:pre-wrap">' + escapedDef + '</div>' +
      '<button id="writing-edit-def-btn" onclick="startWritingDefEdit()" style="margin-top:0.4rem;padding:0.25rem 0.6rem;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;border-radius:5px;font-size:0.8rem;cursor:pointer">✏️ Edit definition</button>' +
      '<button id="writing-ask-ai-btn" onclick="askAI(this)" style="margin-top:0.4rem;margin-left:0.4rem;padding:0.25rem 0.6rem;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;border-radius:5px;font-size:0.8rem;cursor:pointer">✨ Ask AI</button>' +
      '<div id="writing-def-edit" style="display:none;margin-top:0.5rem;width:100%">' +
        '<textarea id="writing-def-input" style="width:100%;min-height:60px;padding:0.5rem;border:1px solid #cbd5e1;border-radius:6px;font-size:1rem;resize:vertical" oninput="this.style.height=\'auto\';this.style.height=Math.min(this.scrollHeight,window.innerHeight*0.5)+\'px\'">' + escapedDef + '</textarea>' +
        '<div style="display:flex;gap:0.4rem;margin-top:0.4rem">' +
          '<button onclick="saveWritingDef()" style="padding:0.3rem 0.8rem;background:#22c55e;color:white;border:none;border-radius:5px;font-size:0.85rem;cursor:pointer">Save</button>' +
          '<button onclick="cancelWritingDefEdit()" style="padding:0.3rem 0.8rem;background:#e2e8f0;color:#475569;border:none;border-radius:5px;font-size:0.85rem;cursor:pointer">Cancel</button>' +
          '<button onclick="pasteDefFromClipboard(\'writing-def-input\', this)" style="padding:0.3rem 0.8rem;background:#e0f2fe;color:#0369a1;border:none;border-radius:5px;font-size:0.85rem;cursor:pointer">📋 Paste</button>' +
        '</div>' +
      '</div>' +
      '<button onclick="advanceWriting()" style="margin-top:1rem;padding:0.5rem 1.2rem;background:#3b82f6;color:white;border:none;border-radius:6px;font-size:1rem;cursor:pointer">Next →</button>' +
    '</div>';
};

window.startWritingDefEdit = function () {
  document.getElementById('writing-def-display').style.display = 'none';
  document.getElementById('writing-edit-def-btn').style.display = 'none';
  document.getElementById('writing-def-edit').style.display = 'block';
  var ta = document.getElementById('writing-def-input');
  ta.style.height = Math.min(ta.scrollHeight, window.innerHeight * 0.5) + 'px';
  ta.focus();
};

window.cancelWritingDefEdit = function () {
  document.getElementById('writing-def-display').style.display = '';
  document.getElementById('writing-edit-def-btn').style.display = '';
  document.getElementById('writing-def-edit').style.display = 'none';
};

window.saveWritingDef = function () {
  var w = session[sessionIdx];
  var newDef = document.getElementById('writing-def-input').value.trim();
  w.def = newDef;
  save();
  document.getElementById('writing-def-display').textContent = newDef;
  cancelWritingDefEdit();
};

window.submitWriting = function () {
  if (writingRevealed) { advanceWriting(); return; }
  var w = session[sessionIdx];
  var input = document.getElementById('writing-input');
  if (!input) return;
  var answer = input.value.trim();
  var correct = answer.toLowerCase() === w.word.toLowerCase();
  writingAttempts++;

  if (correct) {
    writingRevealed = true;
    applyWritingSM2(w.word, true, writingAttempts === 1);
    renderWritingReveal(w, true);
  } else if (writingAttempts >= 3) {
    writingRevealed = true;
    applyWritingSM2(w.word, false, false);
    renderWritingReveal(w, false);
  } else {
    renderWritingCard(w, '❌ Wrong, try again!', '#ef4444');
  }
};

window.advanceWriting = function () {
  sessionIdx++;
  showCard();
};

window.isDefEditOpen = function () {
  var panel = document.getElementById('review-def-edit');
  return !!panel && panel.style.display !== 'none';
};

window.flipCard = function () {
  if (reviewMode === 'writing') return;
  if (isDefEditOpen()) return;
  if (sessionIdx >= session.length || !session.length) return;
  var w = session[sessionIdx];

  if (!flipped) {
    // Flip to definition side
    flipped = true;
    var escapedDef = (w.def || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    document.getElementById('card-content').innerHTML =
      '<div><div class="word">' + w.word + '</div>' + speakBtn(w.word) +
      '<div class="definition" id="review-def-display">' + escapedDef + '</div>' +
      '<button id="review-edit-def-btn" onclick="event.stopPropagation();startReviewDefEdit()" style="margin-top:0.5rem;padding:0.25rem 0.6rem;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;border-radius:5px;font-size:0.8rem;cursor:pointer">✏️ Edit definition</button>' +
      '<button id="review-ask-ai-btn" onclick="event.stopPropagation();askAI(this)" style="margin-top:0.5rem;margin-left:0.4rem;padding:0.25rem 0.6rem;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;border-radius:5px;font-size:0.8rem;cursor:pointer">✨ Ask AI</button>' +
      '<div id="review-def-edit" style="display:none;margin-top:0.5rem;width:100%">' +
        '<textarea id="review-def-input" style="width:100%;min-height:60px;padding:0.5rem;border:1px solid #cbd5e1;border-radius:6px;font-size:1rem;resize:vertical" onclick="event.stopPropagation()" oninput="this.style.height=\'auto\';this.style.height=Math.min(this.scrollHeight,window.innerHeight*0.5)+\'px\'">' + escapedDef + '</textarea>' +
        '<div style="display:flex;gap:0.4rem;margin-top:0.4rem">' +
          '<button onclick="event.stopPropagation();saveReviewDef()" style="padding:0.3rem 0.8rem;background:#22c55e;color:white;border:none;border-radius:5px;font-size:0.85rem;cursor:pointer">Save</button>' +
          '<button onclick="event.stopPropagation();cancelReviewDefEdit()" style="padding:0.3rem 0.8rem;background:#e2e8f0;color:#475569;border:none;border-radius:5px;font-size:0.85rem;cursor:pointer">Cancel</button>' +
          '<button onclick="event.stopPropagation();pasteDefFromClipboard(\'review-def-input\', this)" style="padding:0.3rem 0.8rem;background:#e0f2fe;color:#0369a1;border:none;border-radius:5px;font-size:0.85rem;cursor:pointer">📋 Paste</button>' +
        '</div>' +
      '</div>' +
      '</div>';
    document.getElementById('card-actions').style.visibility = 'visible';
  } else {
    // Flip back to word side
    flipped = false;
    document.getElementById('card-content').innerHTML =
      '<div><div class="word">' + w.word + '</div>' + speakBtn(w.word) + '<div class="hint">tap to reveal</div></div>';
  }
  persistSessionSnapshot();
};

window.startReviewDefEdit = function () {
  document.getElementById('review-def-display').style.display = 'none';
  document.getElementById('review-edit-def-btn').style.display = 'none';
  document.getElementById('review-def-edit').style.display = 'block';
  var ta = document.getElementById('review-def-input');
  ta.style.height = Math.min(ta.scrollHeight, window.innerHeight * 0.5) + 'px';
  ta.focus();
  persistSessionSnapshot();
};

window.cancelReviewDefEdit = function () {
  document.getElementById('review-def-display').style.display = '';
  document.getElementById('review-edit-def-btn').style.display = '';
  document.getElementById('review-def-edit').style.display = 'none';
  persistSessionSnapshot();
};

window.saveReviewDef = function () {
  var w = session[sessionIdx];
  var newDef = document.getElementById('review-def-input').value.trim();
  w.def = newDef;
  save();
  document.getElementById('review-def-display').textContent = newDef;
  cancelReviewDefEdit();
};

// --- Ask AI + clipboard paste (review-time definition research) ---

function buildAIPrompt(word) {
  return 'Explain the English word "' + word + '" for a vocabulary learner. ' +
    'Give: 1) a concise definition, 2) two example sentences, ' +
    '3) common collocations, 4) synonyms. Keep it compact.';
}

function legacyCopy(text) {
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  var ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  document.body.removeChild(ta);
  return ok;
}

function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(
      function () { return true; },
      function () { return legacyCopy(text); }
    );
  }
  return Promise.resolve(legacyCopy(text));
}

function flashBtn(btn, text) {
  if (!btn) return;
  var orig = btn.dataset.origLabel || btn.textContent;
  btn.dataset.origLabel = orig;
  btn.textContent = text;
  setTimeout(function () { if (btn.isConnected) btn.textContent = orig; }, 2000);
}

window.askAI = function (btn) {
  var w = session[sessionIdx];
  if (!w) return;
  var prompt = buildAIPrompt(w.word);
  // window.open must stay synchronous with the click to survive popup blockers
  window.open('https://chatgpt.com/?q=' + encodeURIComponent(prompt), '_blank');
  copyTextToClipboard(prompt).then(function (ok) {
    flashBtn(btn, ok ? '✓ Prompt copied' : '⚠ Copy failed');
  });
  // If the OS reloads the app while the user is away in ChatGPT, resume with the
  // definition editor already open so the copied answer can be pasted straight in
  persistSessionSnapshot(true);
};

window.pasteDefFromClipboard = function (targetId, btn) {
  var ta = document.getElementById(targetId);
  if (!ta) return;
  if (!(navigator.clipboard && navigator.clipboard.readText)) {
    ta.focus();
    flashBtn(btn, '⚠ Paste manually');
    return;
  }
  navigator.clipboard.readText().then(function (text) {
    text = (text || '').trim();
    if (!text) { flashBtn(btn, '⚠ Clipboard empty'); return; }
    // Append below the existing definition so dictionary text is preserved
    ta.value = ta.value.trim() ? ta.value.replace(/\s+$/, '') + '\n' + text : text;
    // Reuse the textarea's own autogrow oninput handler to resize
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus();
    flashBtn(btn, '✓ Pasted');
  }, function () {
    ta.focus();
    flashBtn(btn, '⚠ Clipboard blocked');
  });
};

window.markCard = function (known) {
  if (reviewMode === 'writing') return;
  var w = session[sessionIdx];
  applyFlashcardSM2(w.word, known);
  sessionIdx++;
  showCard();
};

// Keyboard event listener — active only in flashcard review mode
document.addEventListener('keydown', function (e) {
  if (!document.getElementById('view-review').classList.contains('active')) return;
  if (reviewMode === 'writing') return;
  var t = e.target;
  if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return;
  if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); flipCard(); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); markCard(false); }
  if (e.key === 'ArrowRight') { e.preventDefault(); markCard(true); }
});

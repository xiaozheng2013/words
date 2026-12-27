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

// Rebuilds the in-memory session from a snapshot. Returns false when none of the
// snapshotted words exist anymore (e.g. they were deleted) — caller falls back to Stats.
window.restoreSessionSnapshot = function (snap) {
  var pool = [];
  (snap.words || []).forEach(function (ws) {
    for (var i = 0; i < words.length; i++) {
      if (words[i].word === ws) { pool.push(words[i]); break; }
    }
  });
  if (!pool.length) return false;
  session = pool;
  sessionIdx = Math.min(snap.idx || 0, pool.length);
  reviewMode = snap.mode === 'writing' ? 'writing' : 'flashcard';
  updateModeToggle();
  showCard();
  if (reviewMode === 'flashcard' && snap.flipped && sessionIdx < session.length) {
    flipCard();
    if (snap.editing) startReviewDefEdit();
  }
  return true;
};

// Picks the cards for one session: most-overdue first (FIFO, so every word gets fair
// coverage), then limited to the per-user cap, then shuffled so the batch order varies.
// Sorting *before* slicing matters: slicing a random sample from a pool that refills
// daily would re-drill a few cards and starve the rest.
window.buildSessionPool = function (all) {
  var due = words.filter(function (w) { return w.nextReview <= today(); });
  var pool = all ? [].concat(words) : due;
  pool.sort(function (a, b) { return a.nextReview - b.nextReview; });
  var cap = getSessionCap();
  var batch = cap > 0 ? pool.slice(0, cap) : pool;
  return batch.sort(function () { return Math.random() - 0.5; });
};

// Due cards not yet rated in this session. `sessionIdx` is the count of cards already
// rated (markCard/advanceWriting increment it), so subtracting it from the batch size
// gives how many of the batch are still pending; the rest of the due pool is backlog.
window.remainingDueCount = function () {
  var due = words.filter(function (w) { return w.nextReview <= today(); }).length;
  var pendingInBatch = Math.max(0, session.length - sessionIdx);
  return due - pendingInBatch;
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
    // With a cap in place, a finished batch may still leave due cards waiting — say so,
    // otherwise "Session done!" reads as "nothing left to study".
    var left = sessionIdx > 0 ? remainingDueCount() : 0;
    var subtitle = left > 0
      ? '🕒 ' + left + ' more due — tap 🔄 Restart for the next batch'
      : (nextDate ? 'Next review: ' + nextDate : '');
    content.innerHTML = '<div class="word" style="font-size:1.2rem">' + (sessionIdx > 0 ? '✅ Session done!' : '🎉 All caught up!') + '<br><small style="font-weight:400;color:#64748b">' + subtitle + '</small></div>';
    progress.textContent = '';
    actions.style.display = 'none';
    card.onclick = null;
    persistSessionSnapshot();
    return;
  }

  var w = session[sessionIdx];
  // Show the backlog alongside the batch position so the cap's effect is visible.
  // remainingDueCount() already excludes the current (unrated) card, so "3 / 20 · 480
  // more due" reads as "3rd of this batch, 480 still waiting after this one".
  var dueLeft = remainingDueCount();
  progress.textContent = (sessionIdx + 1) + ' / ' + session.length +
    (dueLeft > 0 ? ' · ' + dueLeft + ' more due' : '');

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

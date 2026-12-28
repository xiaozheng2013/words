// SM2_Engine — SM-2 spaced repetition algorithm
// Depends on: storage.js (words, correctAnswersInSession, daysFromNow, save)

// Pure SM-2 computation — no side effects
window.computeSM2 = function (interval, easeFactor, known, fullCredit) {
  if (known) {
    interval = interval < 1 ? 1 : interval < 2 ? 2 : Math.round(interval * easeFactor);
    if (fullCredit) easeFactor = Math.max(1.3, easeFactor + 0.1);
  } else {
    interval = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  }
  return {
    interval: interval,
    easeFactor: easeFactor,
    nextReview: daysFromNow(interval),
    known: interval >= 21
  };
};

// Flashcard review — mutates word in words[], handles counter + celebration + save
window.applyFlashcardSM2 = function (wordStr, known) {
  var orig = words.find(function (x) { return x.word === wordStr; });
  if (!orig) return;
  if (known) {
    correctAnswersInSession++;
    if (correctAnswersInSession > 0 && correctAnswersInSession % 10 === 0) showGoodJob();
  }
  var result = computeSM2(orig.interval, orig.easeFactor, known, true);
  orig.interval = result.interval;
  orig.easeFactor = result.easeFactor;
  orig.nextReview = result.nextReview;
  orig.known = result.known;
  save();
};

// Writing review — mutates word in words[], handles counter + celebration + save
window.applyWritingSM2 = function (wordStr, known, fullCredit) {
  var orig = words.find(function (x) { return x.word === wordStr; });
  if (!orig) return;
  if (known) {
    correctAnswersInSession++;
    if (correctAnswersInSession > 0 && correctAnswersInSession % 10 === 0) showGoodJob();
  }
  var result = computeSM2(orig.interval, orig.easeFactor, known, fullCredit);
  orig.interval = result.interval;
  orig.easeFactor = result.easeFactor;
  orig.nextReview = result.nextReview;
  orig.known = result.known;
  save();
};

// --- Mastery projection (drives the Stats ETA line) ---

// How many more "Know" ratings at full credit until interval reaches the maturity
// threshold (21 days). Always terminates: interval grows monotonically from 2 onward.
window.reviewsToMature = function (interval, easeFactor) {
  var iv = interval || 0;
  var ef = easeFactor || 2.5;
  if (iv >= 21) return 0;
  var passes = 0;
  while (iv < 21 && passes < 100) {
    var next = computeSM2(iv, ef, true, true);
    iv = next.interval;
    ef = next.easeFactor;
    passes++;
  }
  return passes;
};

// Elapsed days a single card needs to reach maturity if reviewed exactly on schedule.
// Each pass is preceded by a wait equal to the card's *current* interval, so that is
// what accumulates. A fresh card (interval 0) can be reviewed immediately, giving
// 0 + 1 + 2 + 5 + 14 = 22 days — not 63, which is when its 41-day follow-up falls due.
window.daysToMature = function (interval, easeFactor) {
  var iv = interval || 0;
  var ef = easeFactor || 2.5;
  if (iv >= 21) return 0;
  var days = 0;
  var passes = 0;
  while (iv < 21 && passes < 100) {
    days += iv;
    var next = computeSM2(iv, ef, true, true);
    iv = next.interval;
    ef = next.easeFactor;
    passes++;
  }
  return days;
};

// Estimates when every word can be mature under the learning-set cap.
// At most `cap` immature words advance at once. Words already in progress keep
// their slots even if the cap was lowered; brand-new words enter only when a
// slot frees (after a word reaches mature). cap <= 0 means no limit — every
// immature word starts immediately and the ETA is the critical path.
window.estimateMastery = function (wordList, cap) {
  var list = wordList || [];
  var pending = list.filter(function (w) { return (w.interval || 0) < 21; });
  var totalReviews = 0;
  var criticalPath = 0;
  var inProgress = [];
  var brandNew = [];
  pending.forEach(function (w) {
    totalReviews += reviewsToMature(w.interval, w.easeFactor);
    var d = daysToMature(w.interval, w.easeFactor);
    if (d > criticalPath) criticalPath = d;
    if ((w.interval || 0) > 0) inProgress.push(w);
    else brandNew.push(w);
  });
  function sortOverdue(arr) {
    return arr.slice().sort(function (a, b) {
      if (a.nextReview !== b.nextReview) return a.nextReview - b.nextReview;
      return String(a.word || '').localeCompare(String(b.word || ''));
    });
  }
  inProgress = sortOverdue(inProgress);
  brandNew = sortOverdue(brandNew);

  // Parallel slot simulation matching the sticky learning set: at most `cap`
  // immature words start at once (most-overdue in-progress first); the rest wait.
  var starters = cap > 0 ? inProgress.slice(0, cap) : inProgress.slice();
  var paused = cap > 0 ? inProgress.slice(cap) : [];
  var active = starters.map(function (w) {
    return { doneAt: daysToMature(w.interval, w.easeFactor) };
  });
  var queue = paused.concat(brandNew).map(function (w) {
    return daysToMature(w.interval, w.easeFactor);
  });
  var time = 0;
  if (!(cap > 0)) {
    queue.forEach(function (d) { active.push({ doneAt: d }); });
    queue = [];
  }
  while (active.length || queue.length) {
    while (queue.length && (cap <= 0 || active.length < cap)) {
      active.push({ doneAt: time + queue.shift() });
    }
    if (!active.length) break;
    active.sort(function (a, b) { return a.doneAt - b.doneAt; });
    time = active.shift().doneAt;
  }

  var waves = cap > 0 ? Math.ceil(pending.length / cap) : 0;
  return {
    pending: pending.length,
    totalReviews: totalReviews,
    sessions: waves,
    criticalPathDays: criticalPath,
    etaDays: time,
    finishDate: pending.length ? daysFromNow(time) : null
  };
};

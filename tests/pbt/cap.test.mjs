// Property-based tests for learning-set cap and mastery projection
// Feature: learning-set-cap, Property 6: learning-set selection, Property 7: mastery projection
import fc from 'fast-check';

const today = () => new Date().setHours(0, 0, 0, 0);
const daysFromNow = (d) => today() + d * 86400000;

// Mirror of js/sm2.js computeSM2 (see tests/pbt/sm2.test.mjs for the canonical copy)
function computeSM2(interval, easeFactor, known, fullCredit) {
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
}

// --- Mirrors of js/sm2.js projection helpers ---

function reviewsToMature(interval, easeFactor) {
  let iv = interval || 0;
  let ef = easeFactor || 2.5;
  if (iv >= 21) return 0;
  let passes = 0;
  while (iv < 21 && passes < 100) {
    const next = computeSM2(iv, ef, true, true);
    iv = next.interval;
    ef = next.easeFactor;
    passes++;
  }
  return passes;
}

function daysToMature(interval, easeFactor) {
  let iv = interval || 0;
  let ef = easeFactor || 2.5;
  if (iv >= 21) return 0;
  let days = 0;
  let passes = 0;
  while (iv < 21 && passes < 100) {
    days += iv;
    const next = computeSM2(iv, ef, true, true);
    iv = next.interval;
    ef = next.easeFactor;
    passes++;
  }
  return days;
}

function sortOverdue(arr) {
  return arr.slice().sort((a, b) => {
    if (a.nextReview !== b.nextReview) return a.nextReview - b.nextReview;
    return String(a.word || '').localeCompare(String(b.word || ''));
  });
}

function estimateMastery(wordList, cap) {
  const list = wordList || [];
  const pending = list.filter((w) => (w.interval || 0) < 21);
  let totalReviews = 0;
  let criticalPath = 0;
  let inProgress = [];
  let brandNew = [];
  pending.forEach((w) => {
    totalReviews += reviewsToMature(w.interval, w.easeFactor);
    const d = daysToMature(w.interval, w.easeFactor);
    if (d > criticalPath) criticalPath = d;
    if ((w.interval || 0) > 0) inProgress.push(w);
    else brandNew.push(w);
  });
  inProgress = sortOverdue(inProgress);
  brandNew = sortOverdue(brandNew);

  const starters = cap > 0 ? inProgress.slice(0, cap) : inProgress.slice();
  const paused = cap > 0 ? inProgress.slice(cap) : [];
  const active = starters.map((w) => ({ doneAt: daysToMature(w.interval, w.easeFactor) }));
  const queue = paused.concat(brandNew).map((w) => daysToMature(w.interval, w.easeFactor));
  let time = 0;
  if (!(cap > 0)) {
    queue.forEach((d) => active.push({ doneAt: d }));
    queue.length = 0;
  }
  while (active.length || queue.length) {
    while (queue.length && (cap <= 0 || active.length < cap)) {
      active.push({ doneAt: time + queue.shift() });
    }
    if (!active.length) break;
    active.sort((a, b) => a.doneAt - b.doneAt);
    time = active.shift().doneAt;
  }

  const waves = cap > 0 ? Math.ceil(pending.length / cap) : 0;
  return {
    pending: pending.length,
    totalReviews,
    sessions: waves,
    criticalPathDays: criticalPath,
    etaDays: time
  };
}

// --- Mirrors of js/review.js learning-set helpers ---

function resolveLearningSet(words, cap, savedNames) {
  const byName = {};
  words.forEach((w) => {
    byName[w.word] = w;
  });
  if (!(cap > 0)) {
    const all = words.filter((w) => {
      const iv = w.interval || 0;
      if (iv >= 21) return false;
      if (iv === 0) return w.nextReview <= today();
      return true;
    });
    return { active: all, names: all.map((w) => w.word) };
  }
  const active = [];
  const seen = {};
  (savedNames || []).forEach((name) => {
    const w = byName[name];
    if (w && (w.interval || 0) < 21 && !seen[name]) {
      active.push(w);
      seen[name] = true;
    }
  });
  const trimmed = active.length > cap ? active.slice(0, cap) : active;
  const slots = cap - trimmed.length;
  if (slots > 0) {
    const otherInProgress = sortOverdue(
      words.filter((w) => {
        const iv = w.interval || 0;
        return iv > 0 && iv < 21 && !seen[w.word];
      })
    );
    const brandNewDue = sortOverdue(
      words.filter(
        (w) => (w.interval || 0) === 0 && w.nextReview <= today() && !seen[w.word]
      )
    );
    otherInProgress.concat(brandNewDue).slice(0, slots).forEach((w) => {
      trimmed.push(w);
      seen[w.word] = true;
    });
  }
  return { active: trimmed, names: trimmed.map((w) => w.word) };
}

function buildLearningSet(words, cap, savedNames) {
  return resolveLearningSet(words, cap, savedNames || []).active;
}

function buildSessionPool(words, all, cap, savedNames) {
  const learning = buildLearningSet(words, cap, savedNames);
  if (all) return learning.slice().sort((a, b) => a.nextReview - b.nextReview);
  const learningDue = learning.filter((w) => w.nextReview <= today());
  if (learningDue.length) {
    return learningDue.slice().sort((a, b) => a.nextReview - b.nextReview);
  }
  let matureDue = words.filter(
    (w) => (w.interval || 0) >= 21 && w.nextReview <= today()
  );
  matureDue.sort((a, b) => a.nextReview - b.nextReview);
  if (cap > 0) matureDue = matureDue.slice(0, cap);
  return matureDue;
}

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

const wordArb = fc.record({
  word: fc.string({ minLength: 1, maxLength: 12 }),
  def: fc.string({ minLength: 0, maxLength: 20 }),
  interval: fc.integer({ min: 0, max: 120 }),
  easeFactor: fc.double({ min: 1.3, max: 3.0, noNaN: true }),
  nextReview: fc.integer({ min: today() - 90 * 86400000, max: today() + 90 * 86400000 })
});

const uniqueWordsArb = fc.uniqueArray(wordArb, {
  minLength: 0,
  maxLength: 60,
  selector: (w) => w.word.toLowerCase()
});

// --- Property 6: learning-set selection ---

runProperty('Property 6: active learning set never exceeds the cap', () => {
  fc.assert(
    fc.property(uniqueWordsArb, fc.integer({ min: 1, max: 60 }), (words, cap) => {
      const learning = buildLearningSet(words, cap, []);
      if (learning.length > cap) {
        throw new Error(`learning set ${learning.length} exceeded cap=${cap}`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: excess in-progress words are parked, not all admitted', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 10 }), fc.integer({ min: 1, max: 40 }), (cap, extra) => {
      const words = [];
      for (let i = 0; i < cap + extra; i++) {
        words.push({
          word: 'ip' + i,
          def: '',
          interval: 3,
          easeFactor: 2.5,
          nextReview: today() - i * 86400000
        });
      }
      const learning = buildLearningSet(words, cap, []);
      if (learning.length !== cap) {
        throw new Error(`expected ${cap} active words among ${cap + extra} in-progress, got ${learning.length}`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: sticky roster does not rotate when active words are reviewed', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 8 }), fc.integer({ min: 1, max: 20 }), (cap, extra) => {
      const words = [];
      for (let i = 0; i < cap + extra; i++) {
        words.push({
          word: 'ip' + i,
          def: '',
          interval: 2,
          easeFactor: 2.5,
          nextReview: today() - (cap + extra - i) * 86400000
        });
      }
      const first = resolveLearningSet(words, cap, []);
      // Simulate reviewing the active set: push their nextReview into the future.
      first.active.forEach((w) => {
        w.nextReview = today() + 86400000;
      });
      const second = resolveLearningSet(words, cap, first.names);
      const a = first.names.slice().sort();
      const b = second.names.slice().sort();
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        throw new Error(`roster rotated after review: ${a} vs ${b}`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: mastering a word frees a slot for the next parked/brand-new word', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 8 }),
      fc.integer({ min: 1, max: 20 }),
      (cap, extra) => {
        const words = [];
        for (let i = 0; i < cap; i++) {
          words.push({
            word: 'learn' + i,
            def: '',
            interval: 1,
            easeFactor: 2.5,
            nextReview: today() - i * 86400000
          });
        }
        for (let i = 0; i < extra; i++) {
          words.push({
            word: 'new' + i,
            def: '',
            interval: 0,
            easeFactor: 2.5,
            nextReview: today() - (extra - i) * 86400000
          });
        }
        const before = resolveLearningSet(words, cap, []);
        if (before.names.includes('new0')) {
          throw new Error('brand-new word admitted while learning set was already full');
        }
        words[0].interval = 21;
        words[0].known = true;
        const after = resolveLearningSet(words, cap, before.names);
        if (after.names.includes('learn0')) {
          throw new Error('mature word stayed in the learning set');
        }
        if (!after.names.includes('new0')) {
          throw new Error('most-overdue brand-new word was not admitted after mastery');
        }
        if (after.names.length !== cap) {
          throw new Error(`expected learning set size ${cap} after refill, got ${after.names.length}`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 6: due mode only selects cards with nextReview <= today', () => {
  fc.assert(
    fc.property(uniqueWordsArb, fc.integer({ min: 1, max: 1000 }), (words, cap) => {
      const batch = buildSessionPool(words, false, cap);
      const bad = batch.filter((w) => w.nextReview > today());
      if (bad.length) {
        throw new Error(`${bad.length} future card(s) selected in due mode`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: session never duplicates a word', () => {
  fc.assert(
    fc.property(uniqueWordsArb, fc.integer({ min: 1, max: 60 }), (words, cap) => {
      const batch = buildSessionPool(words, false, cap);
      const names = batch.map((w) => w.word);
      if (new Set(names).size !== names.length) {
        throw new Error(`duplicate word in batch: ${names.join(',')}`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: cap 0 (no cap) admits every due immature word', () => {
  fc.assert(
    fc.property(uniqueWordsArb, (words) => {
      const learning = buildLearningSet(words, 0);
      const expected = words.filter((w) => {
        const iv = w.interval || 0;
        if (iv >= 21) return false;
        if (iv === 0) return w.nextReview <= today();
        return true;
      }).length;
      if (learning.length !== expected) {
        throw new Error(`expected ${expected} admitted immature words, got ${learning.length}`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 6: mature due words wait while the learning set still has due cards', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 10 }), (cap) => {
      const words = [];
      for (let i = 0; i < cap; i++) {
        words.push({
          word: 'ip' + i,
          def: '',
          interval: 5,
          easeFactor: 2.5,
          nextReview: today()
        });
      }
      words.push({
        word: 'mature1',
        def: '',
        interval: 30,
        easeFactor: 2.5,
        nextReview: today(),
        known: true
      });
      words.push({
        word: 'blocked',
        def: '',
        interval: 0,
        easeFactor: 2.5,
        nextReview: today()
      });
      const batch = buildSessionPool(words, false, cap);
      const names = batch.map((w) => w.word);
      if (names.includes('mature1')) {
        throw new Error('mature due word mixed into an active learning session');
      }
      if (names.includes('blocked')) {
        throw new Error('waiting brand-new word leaked into the session');
      }
      if (batch.length !== cap) {
        throw new Error(`expected learning session of ${cap}, got ${batch.length}`);
      }
    }),
    { numRuns: 50 }
  );
});

runProperty('Property 6: mature due cards are served in capped batches after learning is caught up', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 10 }), fc.integer({ min: 1, max: 40 }), (cap, extra) => {
      const words = [];
      for (let i = 0; i < cap; i++) {
        words.push({
          word: 'ip' + i,
          def: '',
          interval: 5,
          easeFactor: 2.5,
          nextReview: today() + 86400000
        });
      }
      for (let i = 0; i < cap + extra; i++) {
        words.push({
          word: 'mat' + i,
          def: '',
          interval: 30,
          easeFactor: 2.5,
          nextReview: today() - i * 86400000,
          known: true
        });
      }
      const batch = buildSessionPool(words, false, cap);
      if (batch.length !== cap) {
        throw new Error(`expected mature batch of ${cap}, got ${batch.length}`);
      }
      if (batch.some((w) => (w.interval || 0) < 21)) {
        throw new Error('learning-set card leaked into a mature-only batch');
      }
    }),
    { numRuns: 50 }
  );
});

runProperty('Property 6: each user roster resolves independently under the same cap', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 8 }), (cap) => {
      const makeUserWords = (prefix, n) => {
        const list = [];
        for (let i = 0; i < n; i++) {
          list.push({
            word: prefix + i,
            def: '',
            interval: 4,
            easeFactor: 2.5,
            nextReview: today() - i * 86400000
          });
        }
        for (let i = 0; i < 20; i++) {
          list.push({
            word: prefix + 'm' + i,
            def: '',
            interval: 30,
            easeFactor: 2.5,
            nextReview: today(),
            known: true
          });
        }
        return list;
      };
      const alice = makeUserWords('a', 40);
      const bob = makeUserWords('b', 55);
      const aliceBatch = buildSessionPool(alice, false, cap);
      const bobBatch = buildSessionPool(bob, false, cap);
      if (aliceBatch.length !== cap || bobBatch.length !== cap) {
        throw new Error(`expected both users capped at ${cap}, got ${aliceBatch.length}/${bobBatch.length}`);
      }
      if (aliceBatch.some((w) => w.word[0] === 'b') || bobBatch.some((w) => w.word[0] === 'a')) {
        throw new Error('user word lists leaked across roster resolution');
      }
    }),
    { numRuns: 50 }
  );
});

// --- Property 7: mastery projection ---

runProperty('Property 7: reviewsToMature returns 0 for mature cards', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 21, max: 1000 }),
      fc.double({ min: 1.3, max: 3.0, noNaN: true }),
      (interval, easeFactor) => {
        if (reviewsToMature(interval, easeFactor) !== 0) {
          throw new Error(`mature card (interval=${interval}) should need 0 reviews`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 7: reviewsToMature always terminates and reaches maturity', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 20 }),
      fc.double({ min: 1.3, max: 3.0, noNaN: true }),
      (interval, easeFactor) => {
        const passes = reviewsToMature(interval, easeFactor);
        if (!(passes >= 1 && passes < 100)) {
          throw new Error(`unbounded/invalid pass count ${passes} for interval=${interval}`);
        }
        let iv = interval;
        let ef = easeFactor;
        for (let i = 0; i < passes; i++) {
          const next = computeSM2(iv, ef, true, true);
          iv = next.interval;
          ef = next.easeFactor;
        }
        if (iv < 21) throw new Error(`interval=${iv} still immature after ${passes} passes`);
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 7: a fresh card at the default ease matures on day 22', () => {
  // 1 + 2 + 5 + 14 — the 14-day pass pushes the interval to 41 (mature).
  // This is the documented figure for a new word (easeFactor 2.5). It is not a
  // universal floor: a lower ease grows slower per step but crosses 21 sooner
  // (ease 1.88 -> 1,2,4,9,21 -> 16 days).
  const days = daysToMature(0, 2.5);
  if (days !== 22) {
    throw new Error(`fresh card at ease 2.5 should mature on day 22, got ${days}`);
  }
});

runProperty('Property 7: daysToMature equals the sum of pre-pass intervals', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 500 }),
      fc.double({ min: 1.3, max: 3.0, noNaN: true }),
      (interval, easeFactor) => {
        let iv = interval;
        let ef = easeFactor;
        let expected = 0;
        let guard = 0;
        while (iv < 21 && guard < 100) {
          expected += iv;
          const next = computeSM2(iv, ef, true, true);
          iv = next.interval;
          ef = next.easeFactor;
          guard++;
        }
        const actual = daysToMature(interval, easeFactor);
        if (actual !== expected) {
          throw new Error(
            `interval=${interval} ease=${easeFactor}: daysToMature=${actual} !== expected=${expected}`
          );
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 7: projection day counts are finite and non-negative', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 500 }),
      fc.double({ min: 1.3, max: 3.0, noNaN: true }),
      (interval, easeFactor) => {
        const days = daysToMature(interval, easeFactor);
        if (!isFinite(days) || days < 0) {
          throw new Error(`interval=${interval} ease=${easeFactor} gave days=${days}`);
        }
        if (interval >= 21 && days !== 0) {
          throw new Error(`mature card should need 0 days, got ${days}`);
        }
        if (interval < 21 && days < 1) {
          throw new Error(`immature card should need at least 1 day, got ${days}`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 7: daysToMature never exceeds the maturity pass count times its interval', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 20 }),
      fc.double({ min: 1.3, max: 3.0, noNaN: true }),
      (interval, easeFactor) => {
        const days = daysToMature(interval, easeFactor);
        const passes = reviewsToMature(interval, easeFactor);
        if (days >= passes * 21) {
          throw new Error(`days=${days} is not below ${passes} passes × 21 days`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 7: with no cap, ETA equals the critical path', () => {
  fc.assert(
    fc.property(uniqueWordsArb, (words) => {
      const est = estimateMastery(words, 0);
      if (est.etaDays !== est.criticalPathDays) {
        throw new Error(`no-cap eta=${est.etaDays} !== criticalPath=${est.criticalPathDays}`);
      }
    }),
    { numRuns: 200 }
  );
});

runProperty('Property 7: no pending words means no finish work', () => {
  fc.assert(
    fc.property(fc.constant([]), (words) => {
      const est = estimateMastery(words, 50);
      if (est.pending !== 0 || est.totalReviews !== 0 || est.etaDays !== 0) {
        throw new Error(`empty list should project nothing, got ${JSON.stringify(est)}`);
      }
    }),
    { numRuns: 10 }
  );
});

runProperty('Property 7: a bigger cap never pushes the ETA later', () => {
  fc.assert(
    fc.property(
      uniqueWordsArb,
      fc.integer({ min: 1, max: 100 }),
      fc.integer({ min: 1, max: 100 }),
      (words, capA, capB) => {
        const small = Math.min(capA, capB);
        const large = Math.max(capA, capB);
        const a = estimateMastery(words, small);
        const b = estimateMastery(words, large);
        if (b.etaDays > a.etaDays) {
          throw new Error(`cap ${large} gave a later ETA (${b.etaDays}) than cap ${small} (${a.etaDays})`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 7: N brand-new words at cap C finish in ceil(N/C) waves of 22 days', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 10 }), (n, cap) => {
      const words = [];
      for (let i = 0; i < n; i++) {
        words.push({
          word: 'w' + i,
          def: '',
          interval: 0,
          easeFactor: 2.5,
          nextReview: today()
        });
      }
      const est = estimateMastery(words, cap);
      const waves = Math.ceil(n / cap);
      const expected = waves * 22;
      if (est.etaDays !== expected) {
        throw new Error(`n=${n} cap=${cap}: eta=${est.etaDays} !== ${expected}`);
      }
    }),
    { numRuns: 200 }
  );
});

// --- Summary ---
console.log(`\n${'='.repeat(40)}`);
console.log(`Learning-Set Cap Property Tests: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

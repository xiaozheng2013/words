// Property-based tests for session-cap batching and mastery projection
// Feature: session-cap, Property 6: batch selection, Property 7: mastery projection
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

function estimateMastery(wordList, cap) {
  const list = wordList || [];
  const pending = list.filter((w) => (w.interval || 0) < 21);
  let totalReviews = 0;
  let criticalPath = 0;
  pending.forEach((w) => {
    totalReviews += reviewsToMature(w.interval, w.easeFactor);
    const d = daysToMature(w.interval, w.easeFactor);
    if (d > criticalPath) criticalPath = d;
  });
  const sessions = cap > 0 ? Math.ceil(totalReviews / cap) : 0;
  const etaDays = cap > 0 ? Math.max(sessions, criticalPath) : criticalPath;
  return { pending: pending.length, totalReviews, sessions, criticalPathDays: criticalPath, etaDays };
}

// --- Mirror of js/review.js buildSessionPool ---

function buildSessionPool(words, all, cap, rng) {
  const due = words.filter((w) => w.nextReview <= today());
  const pool = all ? [...words] : due;
  pool.sort((a, b) => a.nextReview - b.nextReview);
  const batch = cap > 0 ? pool.slice(0, cap) : pool;
  // Deterministic stand-in for the shuffle: reversal is order-changing but stable
  return rng ? batch.sort(() => rng() - 0.5) : batch;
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

// --- Property 6: batch selection ---

runProperty('Property 6: session batch never exceeds the cap', () => {
  fc.assert(
    fc.property(
      fc.array(wordArb, { minLength: 0, maxLength: 60 }),
      fc.integer({ min: 1, max: 60 }),
      fc.boolean(),
      (words, cap, all) => {
        const batch = buildSessionPool(words, all, cap);
        if (batch.length > cap) {
          throw new Error(`batch=${batch.length} exceeded cap=${cap}`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 6: session batch never duplicates a word', () => {
  fc.assert(
    fc.property(
      // Word lists are unique case-insensitively by invariant (enforced at every
      // add/import/restore path), so the generator must respect that — a random
      // array with duplicate word strings is an input the app can never produce.
      fc.uniqueArray(wordArb, { minLength: 0, maxLength: 60, selector: (w) => w.word.toLowerCase() }),
      fc.integer({ min: 1, max: 60 }),
      (words, cap) => {
        const batch = buildSessionPool(words, false, cap);
        const names = batch.map((w) => w.word);
        if (new Set(names).size !== names.length) {
          throw new Error(`duplicate word in batch: ${names.join(',')}`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 6: due mode only selects cards with nextReview <= today', () => {
  fc.assert(
    fc.property(
      fc.array(wordArb, { minLength: 0, maxLength: 60 }),
      fc.integer({ min: 1, max: 1000 }),
      (words, cap) => {
        const batch = buildSessionPool(words, false, cap);
        const bad = batch.filter((w) => w.nextReview > today());
        if (bad.length) {
          throw new Error(`${bad.length} future card(s) selected in due mode`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 6: batch takes the most overdue cards, not a random sample', () => {
  fc.assert(
    fc.property(
      fc.array(wordArb, { minLength: 1, maxLength: 60 }),
      fc.integer({ min: 1, max: 60 }),
      (words, cap) => {
        const due = words.filter((w) => w.nextReview <= today());
        const batch = buildSessionPool(words, false, cap);
        if (batch.length === due.length || batch.length === 0) return; // nothing was cut
        const expected = [...due].sort((a, b) => a.nextReview - b.nextReview).slice(0, cap);
        const latestInBatch = Math.max(...batch.map((w) => w.nextReview));
        const latestExpected = Math.max(...expected.map((w) => w.nextReview));
        if (latestInBatch !== latestExpected) {
          throw new Error(
            `batch cutoff ${latestInBatch} !== most-overdue cutoff ${latestExpected}`
          );
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 6: cap 0 (no cap) selects the whole pool', () => {
  fc.assert(
    fc.property(fc.array(wordArb, { minLength: 0, maxLength: 40 }), (words) => {
      const batch = buildSessionPool(words, true, 0);
      if (batch.length !== words.length) {
        throw new Error(`expected all ${words.length} cards, got ${batch.length}`);
      }
    }),
    { numRuns: 200 }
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
        // Replaying the passes must actually reach the threshold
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

runProperty('Property 7: a fresh card at default ease matures on day 22', () => {
  // 1 + 2 + 5 + 14 — the 14-day pass pushes the interval to 41 (mature).
  const days = daysToMature(0, 2.5);
  if (days !== 22) {
    throw new Error(`fresh card at ease 2.5 should mature on day 22, got ${days}`);
  }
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
        // Independent reference walk: sum the interval that elapses before each pass.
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
        // Each counted day-span is an interval below the threshold, so the total is
        // strictly less than passes * 21 — a loose but meaningful upper bound that
        // would have caught the original bug (63 days for a fresh card).
        if (days >= passes * 21) {
          throw new Error(`days=${days} is not below ${passes} passes × 21 days`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 7: ETA is the max of throughput and critical path', () => {
  fc.assert(
    fc.property(
      fc.array(wordArb, { minLength: 0, maxLength: 40 }),
      fc.integer({ min: 1, max: 200 }),
      (words, cap) => {
        const est = estimateMastery(words, cap);
        const expected = Math.max(Math.ceil(est.totalReviews / cap), est.criticalPathDays);
        if (est.etaDays !== expected) {
          throw new Error(`eta=${est.etaDays} !== max(work,path)=${expected}`);
        }
      }
    ),
    { numRuns: 200 }
  );
});

runProperty('Property 7: no pending words means no finish date', () => {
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
      fc.array(wordArb, { minLength: 1, maxLength: 40 }),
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

// --- Summary ---
console.log(`\n${'='.repeat(40)}`);
console.log(`Session Cap Property Tests: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

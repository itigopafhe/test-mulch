const test = require('node:test');
const assert = require('node:assert/strict');
const stats = require('../study-stats-core.js');

const DAY = 86400000;
const now = new Date(2026, 11, 24, 1, 30).getTime();
const at = days => new Date(2026, 11, 24 + days, 0, 0).getTime();

test('computeCardStats classifies states and buckets forecast/backlog', () => {
  const cards = [
    { state: 0, scheduledDays: 0, nextReviewAt: null }, // fresh
    { state: 1, scheduledDays: 0, nextReviewAt: now + 600000, retrievability: 0.9 }, // learning, due today
    { state: 3, scheduledDays: 0, nextReviewAt: at(0), retrievability: 0.8 }, // relearning, due today
    { state: 2, scheduledDays: 5, nextReviewAt: at(1), retrievability: 0.95 }, // review, tomorrow
    { state: 2, scheduledDays: 30, nextReviewAt: at(10), retrievability: 0.92 }, // mature, week2
    { state: 2, scheduledDays: 3, nextReviewAt: at(-5), retrievability: 0.4 }, // review, 5d late
    { state: 2, scheduledDays: 60, nextReviewAt: at(-45), retrievability: 0.2 }, // mature, 45d late
    { state: 2, scheduledDays: 3, nextReviewAt: at(-1), suspended: true }, // suspended
    { state: 2, scheduledDays: 3, nextReviewAt: at(-2), manualMastered: true, retrievability: 1 } // manual -> mature
  ];
  const result = stats.computeCardStats(cards, now);
  assert.equal(result.total, 9);
  assert.deepEqual(result.states, { fresh: 1, learning: 2, review: 2, mature: 3, suspended: 1 });
  assert.equal(result.forecast7[0], 4); // 2 learning + 2 overdue (suspended/manual excluded)
  assert.equal(result.forecast7[1], 1);
  assert.equal(result.forecast30[0], 4);
  assert.equal(result.forecast30[1], 1); // tomorrow
  assert.equal(result.forecast30[2], 1); // day 10
  assert.deepEqual(result.backlog, { today: 2, week: 1, month: 0, older: 1 });
  assert.equal(result.backlogTotal, 4);
  assert.equal(result.estimatedKnown, Math.round(0.9 + 0.8 + 0.95 + 0.92 + 0.4 + 0.2 + 1));
});

test('computeRetention uses first answer per card per day, review cards only', () => {
  const events = [
    { timestamp: now - DAY, wordKey: 'a', direction: 'term', rating: 1, preState: { state: 2 } },
    { timestamp: now - DAY + 600000, wordKey: 'a', direction: 'term', rating: 3, preState: { state: 3 } }, // same day retry, ignored
    { timestamp: now - DAY, wordKey: 'b', direction: 'term', rating: 2, preState: { state: 2 } }, // Hard = retained
    { timestamp: now - DAY, wordKey: 'c', direction: 'term', rating: 3, preState: { state: 0 } }, // new card, ignored
    { timestamp: now - DAY, wordKey: 'd', direction: 'term', rating: 3, preState: { state: 2 }, undone: true }, // undone, ignored
    { timestamp: now - DAY - 600000, wordKey: 'f', direction: 'term', rating: 3, phase: 'practice', isCanonical: false, preState: { state: 2 } }, // practice, ignored
    { timestamp: now - DAY, wordKey: 'f', direction: 'term', rating: 1, phase: 'initial', isCanonical: true, preState: { state: 2 } },
    { timestamp: now - 20 * DAY, wordKey: 'e', direction: 'term', rating: 3, preState: { state: 2 } }
  ];
  const result = stats.computeRetention(events, now);
  assert.deepEqual(result.last7, { rate: 33, count: 3 });
  assert.deepEqual(result.last30, { rate: 50, count: 4 });
});

test('computeRetention returns null rate with no data', () => {
  assert.deepEqual(stats.computeRetention([], now), {
    last7: { rate: null, count: 0 },
    last30: { rate: null, count: 0 }
  });
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const FSRS = require(path.join(root, 'vendor/ts-fsrs-5.4.2.umd.js'));
const bridge = require(path.join(root, 'fsrs-bridge.js'));
const reviewEvents = require(path.join(root, 'review-events.js'));

function makeMemoryStore() {
    const map = new Map();
    return {
        async getItem(k) { return map.has(k) ? JSON.parse(JSON.stringify(map.get(k))) : null; },
        async setItem(k, v) { map.set(k, JSON.parse(JSON.stringify(v))); return v; },
        async removeItem(k) { map.delete(k); },
        async keys() { return Array.from(map.keys()); },
        _raw: map
    };
}

test('vendored ts-fsrs@5.4.2 UMD and MIT license exist and explicitly run FSRS-6.0', () => {
    const license = fs.readFileSync(path.join(root, 'vendor/ts-fsrs-5.4.2.LICENSE'), 'utf8');
    assert.match(license, /MIT License/);
    assert.equal(FSRS.FSRSVersion, 'v5.4.2 using FSRS-6.0');
    assert.equal(FSRS.generatorParameters().w.length, 21);
    assert.equal(bridge.TS_FSRS_VERSION, '5.4.2');
    assert.equal(bridge.FSRS_VERSION, 'FSRS-6.0');
    assert.equal(bridge.isAvailable(), true);
});

test('legacy migration preserves nextReviewAt and today due count 100% identically before answering', () => {
    const DAY = 86400000;
    const now = new Date('2026-12-23T09:00:00+09:00').getTime();
    const todayStart = new Date('2026-12-23T00:00:00+09:00').getTime();
    const tomorrowStart = todayStart + DAY;

    const legacyWords = [
        { word: 'due-overdue', memorized: false, study: { seenCount: 4, knownCount: 2, level: 2, intervalDays: 3, difficultyScore: 55, nextReviewAt: todayStart - 2 * DAY, lastReviewAt: todayStart - 5 * DAY } },
        { word: 'due-today', memorized: false, study: { seenCount: 3, knownCount: 3, level: 3, intervalDays: 7, difficultyScore: 40, nextReviewAt: todayStart, lastReviewAt: todayStart - 7 * DAY } },
        { word: 'future-word', memorized: true, study: { seenCount: 6, knownCount: 6, level: 5, intervalDays: 30, difficultyScore: 25, nextReviewAt: todayStart + 12 * DAY, lastReviewAt: todayStart - 18 * DAY } },
        { word: 'brand-new', memorized: false, study: { seenCount: 0, knownCount: 0, level: 0, intervalDays: 0, difficultyScore: 45, nextReviewAt: null, lastReviewAt: null } }
    ];

    const beforeNextDates = legacyWords.map(w => w.study.nextReviewAt);
    const beforeDueCount = legacyWords.filter(w => w.study.nextReviewAt !== null && w.study.nextReviewAt < tomorrowStart).length;

    const migrated = legacyWords.map(w => bridge.migrateLegacyStudyToFsrs(w, w.study, 'term', now));
    const afterNextDates = legacyWords.map(w => w.study.nextReviewAt);
    const afterDueCount = legacyWords.filter(w => w.study.nextReviewAt !== null && w.study.nextReviewAt < tomorrowStart).length;

    assert.deepEqual(afterNextDates, beforeNextDates);
    assert.equal(afterDueCount, beforeDueCount);
    assert.equal(afterDueCount, 2);
    assert.equal(migrated[0].dueAt, todayStart - 2 * DAY);
    assert.equal(migrated[1].stability, 7);
    assert.equal(migrated[2].stability, 30);
    assert.equal(migrated[3].state, 0);
});

test('FSRS-6 scheduling uses Learning Steps on Again and non-1-day Hard interval on Review cards', () => {
    const DAY = 86400000;
    const now = new Date('2026-12-23T09:00:00Z').getTime();

    // 1. Review card with 7-day stability reviewed 7 days later
    const reviewWord = {
        word: 'ubiquitous',
        memorized: false,
        study: {
            seenCount: 3, knownCount: 3, sessionCount: 3, level: 3,
            intervalDays: 7, difficultyScore: 45, lapseCount: 0,
            lastReviewAt: now - 7 * DAY, nextReviewAt: now
        }
    };
    const hardRes = bridge.scheduleAnswer(reviewWord, reviewWord.study, 'unsure', now, 'term');
    assert.equal(hardRes.rating, FSRS.Rating.Hard);
    assert.ok(hardRes.intervalDays > 1, `Expected Hard interval > 1 day on Review card, got ${hardRes.intervalDays}`);
    const goodRes = bridge.scheduleAnswer(reviewWord, reviewWord.study, 'known', now, 'term');
    assert.ok(goodRes.intervalDays > hardRes.intervalDays, 'Good interval should exceed Hard interval');

    // 2. Again on Review card triggers 10m Relearning step (not 1 day)
    const againRes = bridge.scheduleAnswer(reviewWord, reviewWord.study, 'wrong', now, 'term');
    assert.equal(againRes.rating, FSRS.Rating.Again);
    assert.equal(againRes.isIntraDayStep, true);
    assert.equal(Math.round((againRes.nextReviewAt - now) / 60000), 10);

    // 3. Preview labels reflect FSRS-6 intervals
    const preview = bridge.previewIntervals(reviewWord, reviewWord.study, now, 'term');
    assert.equal(preview.wrong, '10分後');
    assert.notEqual(preview.unsure, '1日後');
    assert.match(preview.known, /\d+日後/);
});

test('minimal review_events_v1 records monthly buckets, workspace isolation, undo, 60s cap, toggle, export, and clear', async () => {
    const store = makeMemoryStore();
    reviewEvents.configureForTest({ store, workspaceId: 'ws-a' });

    const tsDec = new Date('2026-12-20T10:00:00+09:00').getTime();
    const tsJan = new Date('2027-01-05T10:00:00+09:00').getTime();
    const DAY = 86400000;

    // Recording disabled produces null
    const skipped = await reviewEvents.recordEvent({ wordKey: 'w0', timestamp: tsDec, result: 'known' }, false);
    assert.equal(skipped, null);

    // Record across 2 months
    const ev1 = await reviewEvents.recordEvent({
        eventId: 'ev-1',
        timestamp: tsDec,
        wordKey: 'a1::id::1',
        direction: 'term',
        rating: 2,
        result: 'unsure',
        selectionReason: 'due',
        fsrsVersion: 'FSRS-6.0',
        fsrsParamsId: 'fsrs-6-default-r90',
        preState: { state: 2, stability: 7, difficulty: 5.05, reps: 3, lapses: 0, lastReviewAt: tsDec - 7 * DAY, nextReviewAt: tsDec + 2 * DAY },
        scheduledDays: 7,
        answerTimeMs: 120000
    }, true);
    assert.equal(ev1.answerTimeMs, 60000);
    assert.equal(ev1.isEarlyReview, true);
    assert.equal(ev1.elapsedCalendarDays, 7);
    assert.equal(ev1.fsrsVersion, 'FSRS-6.0');
    assert.equal(ev1.fsrsParamsId, 'fsrs-6-default-r90');

    await reviewEvents.recordEvent({
        eventId: 'ev-2',
        timestamp: tsJan,
        wordKey: 'a1::id::2',
        direction: 'meaning',
        rating: 3,
        result: 'known',
        selectionReason: 'new',
        preState: { state: 0, stability: 0, difficulty: 5.05, reps: 0, lapses: 0, lastReviewAt: null, nextReviewAt: null },
        scheduledDays: null,
        answerTimeMs: 2400
    }, true);

    await reviewEvents.markUndone('ev-1', tsDec);
    await reviewEvents.flush();

    // Verify monthly split keys exist
    const keys = await store.keys();
    assert.ok(keys.includes('review_events_v1:ws-a:2026-12'));
    assert.ok(keys.includes('review_events_v1:ws-a:2027-01'));

    const exported = await reviewEvents.buildJsonExport();
    assert.equal(exported.totalEvents, 2);
    assert.equal(exported.validEvents, 1);
    assert.equal(exported.events[0].undone, true);
    assert.equal(exported.events[1].undone, false);
    assert.equal(exported.events[1].preState.lastReviewAt, null);
    assert.equal(exported.events[1].preState.nextReviewAt, null);
    assert.equal(exported.events[1].isEarlyReview, false);
    assert.equal(exported.events[1].actualElapsedDays, null);
    assert.equal(exported.events[1].elapsedCalendarDays, null);
    assert.equal(exported.events[1].scheduledDays, null);

    // Workspace isolation: switch to ws-b
    reviewEvents.configureForTest({ store, workspaceId: 'ws-b' });
    const wsBEvents = await reviewEvents.getAllEvents();
    assert.equal(wsBEvents.length, 0);

    // Clear ws-a and verify empty
    reviewEvents.configureForTest({ store, workspaceId: 'ws-a' });
    await reviewEvents.clearAllEvents();
    const afterClear = await reviewEvents.getAllEvents();
    assert.equal(afterClear.length, 0);
});

test('brand-new card schedules into Learning (not Review) and null legacy timestamps never coerce to epoch 0', () => {
    const DAY = 86400000;
    const now = new Date('2026-12-23T09:00:00Z').getTime();

    const newWord = {
        word: 'ephemeral',
        memorized: false,
        study: {
            seenCount: 0, knownCount: 0, unsureCount: 0, wrongCount: 0,
            level: 0, intervalDays: 0, difficultyScore: 45,
            lastReviewAt: null, lastStudiedAt: null, nextReviewAt: null
        }
    };
    const preview = bridge.previewIntervals(newWord, newWord.study, now, 'term');
    assert.equal(preview.known, '10分後');

    const res = bridge.scheduleAnswer(newWord, newWord.study, 'known', now, 'term');
    assert.equal(res.preFsrs.state, 0);
    assert.equal(res.preFsrs.lastReviewAt, null);
    assert.equal(res.preFsrs.dueAt, null);
    assert.equal(res.nextFsrs.state, FSRS.State.Learning);
    assert.equal(res.nextFsrs.reps, 1);
    assert.equal(res.nextFsrs.elapsedDays, 0);
    assert.equal(res.nextFsrs.scheduledDays, 0);
    assert.equal(res.isIntraDayStep, true);
    assert.equal(Math.round((res.nextReviewAt - now) / 60000), 10);

    const legacyNullTs = {
        word: 'legacy-null',
        memorized: false,
        study: {
            seenCount: 3, knownCount: 2, level: 2, intervalDays: 5, difficultyScore: 45,
            lastReviewAt: null, lastStudiedAt: null, nextReviewAt: null
        }
    };
    const migrated = bridge.migrateLegacyStudyToFsrs(legacyNullTs, legacyNullTs.study, 'term', now);
    assert.equal(migrated.lastReviewAt, now - 5 * DAY);
    assert.equal(migrated.dueAt, null);
    assert.ok(migrated.elapsedDays < 30, `Expected reasonable elapsedDays, got ${migrated.elapsedDays}`);
});

test('flashcard-study.js snapshots preAnswerStudy before mutating study counters', () => {
    const src = fs.readFileSync(path.join(root, 'flashcard-study.js'), 'utf8');
    const fnStart = src.indexOf('function applyStudyResult(entry, result)');
    const fnEnd = src.indexOf('function sessionSnapshot(entry)');
    assert.ok(fnStart !== -1 && fnEnd > fnStart);
    const body = src.slice(fnStart, fnEnd);
    const snapshotPos = body.indexOf('const preAnswerStudy =');
    const mutatePos = body.indexOf('study.seenCount += 1;');
    const schedulePos = body.indexOf('fsrsBridge.scheduleAnswer(word, preAnswerStudy,');
    assert.ok(snapshotPos !== -1, 'Expected preAnswerStudy snapshot');
    assert.ok(mutatePos > snapshotPos, 'Expected preAnswerStudy snapshot before mutating study.seenCount');
    assert.ok(schedulePos > mutatePos, 'Expected scheduleAnswer to receive preAnswerStudy');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vm = require('node:vm');
const root = path.join(__dirname, '..');
const FSRS = require(path.join(root, 'vendor/ts-fsrs-5.4.2.umd.js'));
const bridge = require(path.join(root, 'fsrs-bridge.js'));
const reviewEvents = require(path.join(root, 'review-events.js'));
const workspaceCore = require(path.join(root, 'workspace-core.js'));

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
        sessionId: 'session-1',
        attemptIndex: 1,
        phase: 'initial',
        isCanonical: true,
        experiment: { id: 'adaptive-practice-v1', arm: 'adaptive', eligible: true, weaknessScore: 91, overdueDays: 30, wrongCount: 4, sessionInitialCount: 20, responseIndex: 1, plannedGapCards: 1 },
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
    assert.equal(ev1.schemaVersion, 3);
    assert.equal(ev1.sessionId, 'session-1');
    assert.equal(ev1.attemptIndex, 1);
    assert.equal(ev1.phase, 'initial');
    assert.equal(ev1.isCanonical, true);
    assert.equal(ev1.experiment.arm, 'adaptive');
    assert.equal(ev1.experiment.plannedGapCards, 1);

    await reviewEvents.recordEvent({
        eventId: 'ev-2',
        timestamp: tsJan,
        wordKey: 'a1::id::2',
        direction: 'meaning',
        rating: 3,
        result: 'known',
        selectionReason: 'retry',
        sessionId: 'session-1',
        attemptIndex: 2,
        phase: 'practice',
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
    assert.equal(exported.events[1].selectionReason, 'retry');
    assert.equal(exported.events[1].sessionId, 'session-1');
    assert.equal(exported.events[1].attemptIndex, 2);
    assert.equal(exported.events[1].phase, 'practice');
    assert.equal(exported.events[1].isCanonical, false);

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

test('flashcard-study.js logs retry, session, attempt, phase, and canonical context', () => {
    const src = fs.readFileSync(path.join(root, 'flashcard-study.js'), 'utf8');
    assert.match(src, /const selectionReason = entry\._requeued\s*\?\s*'retry'/);
    assert.match(src, /sessionId: session\.id \|\| null/);
    assert.match(src, /attemptIndex,/);
    assert.match(src, /preStateValue === 1 \|\| preStateValue === 3/);
    assert.match(src, /'confirmation'/);
    assert.match(src, /'practice' : 'initial'/);
    assert.match(src, /isCanonical: phase !== 'practice'/);
    assert.match(src, /id: `\$\{Date\.now\(\)\}-\$\{Math\.random\(\)\.toString\(36\)\.slice\(2, 10\)\}`/);
});

test('review_events_v1 uses workspace-core ACTIVE_WORKSPACE_KEY automatically across workspace switches', async () => {
    assert.equal(reviewEvents.ACTIVE_WORKSPACE_KEY, workspaceCore.ACTIVE_WORKSPACE_KEY);
    assert.equal(reviewEvents.ACTIVE_WORKSPACE_KEY, 'smart_reader_active_workspace_id');

    const store = makeMemoryStore();
    await store.setItem(workspaceCore.ACTIVE_WORKSPACE_KEY, 'workspace-english');
    reviewEvents.configureForTest({ store });

    const ts = new Date('2026-12-23T10:00:00+09:00').getTime();
    await reviewEvents.recordEvent({
        eventId: 'ws-ev-en',
        timestamp: ts,
        wordKey: 'a1::id::1',
        direction: 'term',
        rating: 3,
        result: 'known'
    }, true);
    await reviewEvents.flush();

    const enKeys = await store.keys();
    assert.ok(enKeys.includes('review_events_v1:workspace-english:2026-12'));

    await store.setItem(workspaceCore.ACTIVE_WORKSPACE_KEY, 'workspace-zh');
    assert.equal((await reviewEvents.getAllEvents()).length, 0);

    await reviewEvents.recordEvent({
        eventId: 'ws-ev-zh',
        timestamp: ts,
        wordKey: 'a2::id::1',
        direction: 'term',
        rating: 1,
        result: 'wrong'
    }, true);
    await reviewEvents.flush();

    const zhKeys = await store.keys();
    assert.ok(zhKeys.includes('review_events_v1:workspace-zh:2026-12'));
    assert.equal((await reviewEvents.getAllEvents()).length, 1);
    assert.equal((await reviewEvents.buildJsonExport()).workspaceId, 'workspace-zh');
});

function createFlashcardVm(initialNow) {
    let fakeNow = initialNow;
    const makeEl = (tag = 'div') => ({
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        style: {},
        dataset: {},
        innerHTML: '',
        textContent: '',
        hidden: false,
        disabled: false,
        children: [],
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        setAttribute() {},
        getAttribute() { return null; },
        addEventListener() {},
        removeEventListener() {},
        appendChild(c) { this.children.push(c); return c; },
        insertBefore(c) { this.children.push(c); return c; },
        replaceChildren() { this.children = []; },
        append(...items) { this.children.push(...items); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        remove() {},
        focus() {}
    });
    const byId = new Map();
    const doc = {
        readyState: 'complete',
        body: makeEl('body'),
        head: makeEl('head'),
        hidden: false,
        activeElement: null,
        getElementById: id => byId.get(id) || null,
        createElement: tag => new Proxy(makeEl(tag), {
            set(target, prop, val) {
                target[prop] = val;
                if (prop === 'id' && val) byId.set(val, target);
                return true;
            }
        }),
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {}
    };
    const storage = new Map();
    const FakeDate = class extends Date {
        constructor(...args) {
            if (args.length === 0) super(fakeNow);
            else super(...args);
        }
        static now() { return fakeNow; }
    };
    const sandbox = {
        console,
        setTimeout: () => 0,
        clearTimeout: () => {},
        Date: FakeDate,
        Math,
        JSON,
        Number,
        String,
        Array,
        Object,
        Set,
        Map,
        RegExp,
        Promise,
        CustomEvent: class CustomEvent { constructor(t, d) { this.type = t; this.detail = d?.detail; } },
        localStorage: {
            getItem: k => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: k => storage.delete(k)
        },
        document: doc,
        navigator: {},
        speechSynthesis: { cancel() {}, speak() {}, getVoices() { return []; } },
        libraryItems: [],
        hideAllSections() {},
        SmartReaderFsrs: bridge
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.addEventListener = () => {};
    sandbox.dispatchEvent = () => {};

    const src = fs.readFileSync(path.join(root, 'flashcard-study.js'), 'utf8');
    const instrumented = src.replace(
        '            retryActiveSession,',
        '            retryActiveSession,\n            _debugAnswerCurrent: (r) => answerCurrent(r, { deferRender: true }),\n            _debugUndoLast: () => undoLast(),'
    );
    vm.runInNewContext(instrumented, sandbox, { filename: 'flashcard-study.js' });
    return {
        sandbox,
        setNow: ts => { fakeNow = ts; },
        getNow: () => fakeNow
    };
}

test('daily queue holds Learning Steps cards until due and prioritizes them once ready', () => {
    const DAY = 86400000;
    const baseNow = new Date('2026-12-23T09:00:00+09:00').getTime();
    const { sandbox } = createFlashcardVm(baseNow);
    const core = sandbox.SmartReaderStudyCore;

    const stepWord = { id: 's1', word: 'ephemeral', meaning: 'つかの間の', status: 'saved' };
    const sched = bridge.scheduleAnswer(stepWord, {}, 'known', baseNow, 'term');
    stepWord.study = {
        seenCount: 1, knownCount: 1, sessionCount: 1, firstKnownCount: 1,
        level: sched.derivedLevel, difficultyScore: sched.derivedDifficultyScore,
        intervalDays: sched.intervalDays, nextReviewAt: sched.nextReviewAt,
        lastReviewAt: baseNow, lastStudiedAt: baseNow, fsrs: sched.nextFsrs
    };

    const regularDueWord = {
        id: 'r1', word: 'ubiquitous', meaning: '遍在する', status: 'saved',
        study: {
            seenCount: 4, knownCount: 3, sessionCount: 4, level: 3,
            intervalDays: 7, difficultyScore: 45,
            lastReviewAt: baseNow - 7 * DAY, nextReviewAt: baseNow - 60000,
            fsrs: { state: 2, stability: 7, difficulty: 5.05, elapsedDays: 7, scheduledDays: 7, reps: 4, lapses: 0, learningSteps: 0, lastReviewAt: baseNow - 7 * DAY, dueAt: baseNow - 60000 }
        }
    };

    const entries = [
        { key: '1::id::r1', article: { id: 1, name: 'A' }, articleId: 1, articleTitle: 'A', word: regularDueWord, sourceIndex: 0 },
        { key: '1::id::s1', article: { id: 1, name: 'A' }, articleId: 1, articleTitle: 'A', word: stepWord, sourceIndex: 1 }
    ];

    // 1 minute later (still waiting for 10m Learning Step)
    const waitingNow = baseNow + 60000;
    const stepViewWaiting = core.studyView(stepWord, 'term', waitingNow);
    assert.equal(stepViewWaiting.stepWaiting, true);
    assert.equal(stepViewWaiting.due, false);
    const waitingQueue = core.buildDailyQueue(entries, { now: waitingNow });
    assert.equal(waitingQueue.waitingCount, 1);
    assert.equal(waitingQueue.waiting[0].key, '1::id::s1');
    assert.equal(waitingQueue.due.length, 1);
    assert.equal(waitingQueue.due[0].key, '1::id::r1');
    assert.equal(waitingQueue.combined.some(e => e.key === '1::id::s1'), false);

    // 11 minutes later (step ready -> prioritized ahead of regular Review due card)
    const readyNow = baseNow + 11 * 60000;
    const stepViewReady = core.studyView(stepWord, 'term', readyNow);
    assert.equal(stepViewReady.stepWaiting, false);
    assert.equal(stepViewReady.stepReady, true);
    assert.equal(stepViewReady.due, true);
    const readyQueue = core.buildDailyQueue(entries, { now: readyNow });
    assert.equal(readyQueue.waitingCount, 0);
    assert.equal(readyQueue.due.length, 2);
    assert.equal(readyQueue.due[0].key, '1::id::s1');
});

test('active session waits for Learning Step interval before re-queuing and restores waitingSteps on undo', () => {
    const baseNow = new Date('2026-12-23T09:00:00+09:00').getTime();
    const { sandbox, setNow } = createFlashcardVm(baseNow);
    const studyApi = sandbox.SmartReaderStudy;

    const article = { id: 10, type: 'article', name: 'Step Queue Article', words: [] };
    const words = [
        { id: 'a', word: 'alpha', meaning: 'A', status: 'saved' },
        { id: 'b', word: 'beta', meaning: 'B', status: 'saved' },
        { id: 'c', word: 'gamma', meaning: 'C', status: 'saved' }
    ];
    article.words = words;
    const pool = words.map((word, idx) => ({
        key: `10::id::${word.id}`,
        article,
        articleId: 10,
        articleTitle: article.name,
        word,
        sourceIndex: idx
    }));

    studyApi.startEntries(pool, 'Step Test', { preserveOrder: true });
    // Answer A with 'wrong' -> 1m Learning Step, held in waitingSteps (not immediately in queue)
    studyApi._debugAnswerCurrent('wrong');
    assert.equal(studyApi.getActiveSession().waitingStepsCount, 1);

    // Undo restores waitingSteps to 0
    studyApi._debugUndoLast();
    assert.equal(studyApi.getActiveSession().waitingStepsCount, 0);

    // Answer A with 'wrong' again -> waits 1m
    studyApi._debugAnswerCurrent('wrong');
    assert.equal(studyApi.getActiveSession().waitingStepsCount, 1);

    // 10s later (< 1m): answer B with 'known' (10m step) -> waitingStepsCount becomes 2
    setNow(baseNow + 10000);
    studyApi._debugAnswerCurrent('known');
    assert.equal(studyApi.getActiveSession().waitingStepsCount, 2);
    assert.equal(studyApi.getActiveSession().finished, false);

    // 65s later (> 1m): answer C with 'known' (10m step) -> A's 1m step is ready and promoted automatically
    setNow(baseNow + 65000);
    studyApi._debugAnswerCurrent('known');
    const afterC = studyApi.getActiveSession();
    assert.equal(afterC.finished, false, 'Expected session to continue with promoted ready card A');
    assert.equal(afterC.waitingStepsCount, 2, 'B and C remain waiting for their 10m steps');
});

test('active session records initial and confirmation review-event context', () => {
    const baseNow = new Date('2026-12-23T09:00:00+09:00').getTime();
    const { sandbox, setNow } = createFlashcardVm(baseNow);
    const studyApi = sandbox.SmartReaderStudy;
    const recorded = [];
    sandbox.SmartReaderReviewEvents = {
        recordEvent: event => { recorded.push(event); return Promise.resolve(event); },
        markUndone: () => Promise.resolve(true),
        flush: () => Promise.resolve()
    };

    const article = { id: 11, type: 'article', name: 'Log Context Article', words: [] };
    const words = [
        { id: 'a', word: 'alpha', meaning: 'A', status: 'saved' },
        { id: 'b', word: 'beta', meaning: 'B', status: 'saved' },
        { id: 'c', word: 'gamma', meaning: 'C', status: 'saved' }
    ];
    article.words = words;
    const pool = words.map((word, idx) => ({
        key: `11::id::${word.id}`,
        article,
        articleId: 11,
        articleTitle: article.name,
        word,
        sourceIndex: idx,
        _selectionReason: 'due'
    }));

    studyApi.startEntries(pool, 'Log Context Test', { preserveOrder: true });
    studyApi._debugAnswerCurrent('wrong');
    setNow(baseNow + 10000);
    studyApi._debugAnswerCurrent('known');
    setNow(baseNow + 65000);
    studyApi._debugAnswerCurrent('known');
    setNow(baseNow + 70000);
    studyApi._debugAnswerCurrent('known');

    assert.equal(recorded.length, 4);
    assert.ok(recorded.every(event => event.sessionId && event.sessionId === recorded[0].sessionId));
    assert.deepEqual(
        recorded.map(event => [event.wordKey, event.attemptIndex, event.phase, event.isCanonical, event.selectionReason]),
        [
            ['11::id::a', 1, 'initial', true, 'due'],
            ['11::id::b', 1, 'initial', true, 'due'],
            ['11::id::c', 1, 'initial', true, 'due'],
            ['11::id::a', 2, 'confirmation', true, 'retry']
        ]
    );
});

function makeOverdueReviewEntry(id, baseNow, articleId = 20) {
    const DAY = 86400000;
    const word = {
        id,
        word: `word-${id}`,
        meaning: `meaning-${id}`,
        status: 'saved',
        study: {
            seenCount: 4, knownCount: 2, wrongCount: 2, sessionCount: 4, firstKnownCount: 2,
            level: 2, difficultyScore: 70, intervalDays: 1,
            lastReviewAt: baseNow - 31 * DAY, lastStudiedAt: baseNow - 31 * DAY,
            nextReviewAt: baseNow - 30 * DAY,
            fsrs: {
                state: 2, stability: 1, difficulty: 8.8, elapsedDays: 31, scheduledDays: 1,
                reps: 4, lapses: 1, learningSteps: 0,
                lastReviewAt: baseNow - 31 * DAY, dueAt: baseNow - 30 * DAY
            }
        }
    };
    return {
        key: `${articleId}::id::${id}`,
        article: { id: articleId, type: 'article', name: 'Reentry Article', words: [word] },
        articleId,
        articleTitle: 'Reentry Article',
        word,
        sourceIndex: 0,
        _selectionReason: 'due'
    };
}

test('daily queue caps overdue reentry intake at the configured daily limit', () => {
    const baseNow = new Date('2026-12-23T09:00:00+09:00').getTime();
    const { sandbox } = createFlashcardVm(baseNow);
    const core = sandbox.SmartReaderStudyCore;
    const entries = Array.from({ length: 25 }, (_, i) => makeOverdueReviewEntry(`r${i}`, baseNow));

    const built = core.buildDailyQueue(entries, {
        now: baseNow,
        reentryMode: true,
        reentryDailyLimit: 20,
        reentryIntakeKeys: [],
        newLimit: 0
    });
    assert.equal(built.reentryCount, 20);
    assert.equal(built.reentryDeferredCount, 5);
    assert.equal(built.due.length, 20);
    assert.ok(built.due.every(entry => entry._reentryCandidate));

    const exhausted = core.buildDailyQueue(entries, {
        now: baseNow,
        reentryMode: true,
        reentryDailyLimit: 20,
        reentryIntakeKeys: Array.from({ length: 20 }, (_, i) => `done-${i}`),
        newLimit: 0
    });
    assert.equal(exhausted.reentryCount, 0);
    assert.equal(exhausted.reentryDeferredCount, 25);
    assert.equal(exhausted.due.length, 0);
});

test('reentry practice is two-choice, capped at two attempts, and does not update FSRS', () => {
    const DAY = 86400000;
    const baseNow = new Date('2026-12-23T09:00:00+09:00').getTime();
    const { sandbox, setNow } = createFlashcardVm(baseNow);
    const studyApi = sandbox.SmartReaderStudy;
    const recorded = [];
    sandbox.SmartReaderReviewEvents = {
        recordEvent: event => { recorded.push(event); return Promise.resolve(event); },
        markUndone: () => Promise.resolve(true),
        flush: () => Promise.resolve()
    };
    studyApi.updateSettings({ reentryMode: true, reentryDailyLimit: 20 });

    const target = { ...makeOverdueReviewEntry('target', baseNow, 21), _reentryCandidate: true };
    const fillers = ['b', 'c', 'd', 'e', 'f'].map((id, idx) => ({
        key: `21::id::${id}`,
        article: target.article,
        articleId: 21,
        articleTitle: 'Reentry Article',
        word: { id, word: id, meaning: id.toUpperCase(), status: 'saved' },
        sourceIndex: idx + 1,
        _selectionReason: 'new'
    }));

    studyApi.startEntries([target, ...fillers], 'Reentry Test', { preserveOrder: true });
    studyApi._debugAnswerCurrent('wrong');
    assert.deepEqual(
        Array.from(studyApi.getActiveSession().queueKeys),
        ['21::id::b', '21::id::c', '21::id::d', '21::id::e', '21::id::target', '21::id::f']
    );

    for (let i = 0; i < 4; i += 1) studyApi._debugAnswerCurrent('known');
    assert.equal(studyApi.getActiveSession().currentKey, '21::id::target');
    const fsrsBeforePractice = { ...target.word.study.fsrs };
    const seenBeforePractice = target.word.study.seenCount;

    studyApi._debugAnswerCurrent('unsure');
    assert.equal(studyApi.getActiveSession().currentKey, '21::id::target', 'practice ignores unsure');
    studyApi._debugAnswerCurrent('wrong');
    assert.deepEqual(Array.from(studyApi.getActiveSession().queueKeys), ['21::id::f', '21::id::target']);
    assert.deepEqual(target.word.study.fsrs, fsrsBeforePractice);
    assert.equal(target.word.study.seenCount, seenBeforePractice);

    studyApi._debugAnswerCurrent('known');
    setNow(baseNow + 60000);
    studyApi._debugAnswerCurrent('wrong');

    const active = studyApi.getActiveSession();
    assert.deepEqual(Array.from(active.careCandidateKeys), ['21::id::target']);
    assert.equal(target.word.study.nextReviewAt, new Date(2026, 11, 24).getTime());
    assert.ok(target.word.study.nextReviewAt > baseNow + DAY - 12 * 3600000);
    assert.deepEqual(
        recorded.filter(event => event.wordKey === '21::id::target')
            .map(event => [event.attemptIndex, event.phase, event.isCanonical, event.selectionReason]),
        [
            [1, 'initial', true, 'due'],
            [2, 'practice', false, 'retry'],
            [3, 'practice', false, 'retry']
        ]
    );
});

test('reentry practice success schedules confirmation ten minutes later and confirmation miss defers to tomorrow', () => {
    const baseNow = new Date('2026-12-23T09:00:00+09:00').getTime();
    const { sandbox, setNow } = createFlashcardVm(baseNow);
    const studyApi = sandbox.SmartReaderStudy;
    studyApi.updateSettings({ reentryMode: true, reentryDailyLimit: 20 });

    const target = { ...makeOverdueReviewEntry('confirm', baseNow, 22), _reentryCandidate: true };
    const fillers = ['b', 'c', 'd', 'e'].map((id, idx) => ({
        key: `22::id::${id}`,
        article: target.article,
        articleId: 22,
        articleTitle: 'Reentry Article',
        word: { id, word: id, meaning: id.toUpperCase(), status: 'saved' },
        sourceIndex: idx + 1,
        _selectionReason: 'new'
    }));

    studyApi.startEntries([target, ...fillers], 'Reentry Confirmation Test', { preserveOrder: true });
    studyApi._debugAnswerCurrent('wrong');
    for (let i = 0; i < 4; i += 1) studyApi._debugAnswerCurrent('known');
    assert.equal(studyApi.getActiveSession().currentKey, '22::id::confirm');

    setNow(baseNow + 5 * 60000);
    studyApi._debugAnswerCurrent('known');
    assert.equal(target.word.study.nextReviewAt, baseNow + 15 * 60000);
    assert.equal(target.word.study.fsrs.dueAt, baseNow + 15 * 60000);

    assert.equal(studyApi.resumeWaitingSteps(true), true);
    // Fillers were inserted first; answer through them until confirmation is current.
    for (let i = 0; i < 4; i += 1) studyApi._debugAnswerCurrent('known');
    assert.equal(studyApi.getActiveSession().currentKey, '22::id::confirm');
    studyApi._debugAnswerCurrent('wrong');
    assert.deepEqual(Array.from(studyApi.getActiveSession().careCandidateKeys), ['22::id::confirm']);
    assert.equal(target.word.study.nextReviewAt, new Date(2026, 11, 24).getTime());
});

test('adaptive practice experiment assignment is stable and roughly half/half', () => {
    const baseNow = new Date('2026-12-23T09:00:00+09:00').getTime();
    const { sandbox } = createFlashcardVm(baseNow);
    const core = sandbox.SmartReaderStudyCore;
    assert.equal(core.adaptivePracticeExperimentArm('23::id::w0'), 'control');
    assert.equal(core.adaptivePracticeExperimentArm('23::id::w1'), 'adaptive');
    assert.equal(core.adaptivePracticeExperimentArm('23::id::w1'), core.adaptivePracticeExperimentArm('23::id::w1'));
    const arms = Array.from({ length: 1000 }, (_, i) => core.adaptivePracticeExperimentArm(`article::id::word-${i}`));
    const adaptiveCount = arms.filter(arm => arm === 'adaptive').length;
    assert.ok(adaptiveCount > 450 && adaptiveCount < 550, `adaptiveCount=${adaptiveCount}`);
    assert.equal(core.adaptivePracticeInitialGap(95), 1);
    assert.equal(core.adaptivePracticeInitialGap(75), 2);
    assert.equal(core.adaptivePracticeInitialGap(60), 3);
    assert.equal(core.adaptivePracticeInitialGap(30), 5);
    assert.equal(core.adaptivePracticeNextGap(1, 'known'), 3);
    assert.equal(core.adaptivePracticeNextGap(3, 'known'), 7);
    assert.equal(core.adaptivePracticeNextGap(7, 'known'), null);
    assert.equal(core.adaptivePracticeNextGap(7, 'wrong'), 3);
    assert.equal(core.adaptivePracticeNextGap(3, 'wrong'), 1);
});

test('adaptive practice experiment expands and contracts gaps while control keeps waiting step', () => {
    const baseNow = new Date('2026-12-23T09:00:00+09:00').getTime();
    const { sandbox, setNow } = createFlashcardVm(baseNow);
    const studyApi = sandbox.SmartReaderStudy;
    const recorded = [];
    sandbox.SmartReaderReviewEvents = {
        recordEvent: event => { recorded.push(event); return Promise.resolve(event); },
        markUndone: () => Promise.resolve(true),
        flush: () => Promise.resolve()
    };
    studyApi.updateSettings({ adaptivePracticeExperiment: true, reentryDailyLimit: 20 });
    assert.equal(studyApi.getSettings().reentryMode, true);
    assert.equal(studyApi.getSettings().recordReviewEvents, true);

    const target = makeOverdueReviewEntry('w1', baseNow, 23);
    target.word.study.fsrs.difficulty = 10;
    target.word.study.fsrs.lapses = 8;
    target.word.study.lapseCount = 8;
    const fillers = Array.from({ length: 12 }, (_, idx) => {
        const id = `f${idx + 1}`;
        return {
            key: `23::id::${id}`,
            article: target.article,
            articleId: 23,
            articleTitle: 'Reentry Article',
            word: { id, word: id, meaning: id.toUpperCase(), status: 'saved' },
            sourceIndex: idx + 1,
            _selectionReason: 'new'
        };
    });

    studyApi.startEntries([target, ...fillers], 'Adaptive Experiment Test', { preserveOrder: true });
    studyApi._debugAnswerCurrent('wrong');
    assert.deepEqual(Array.from(studyApi.getActiveSession().queueKeys).slice(0, 3), ['23::id::f1', '23::id::w1', '23::id::f2']);

    studyApi._debugAnswerCurrent('known'); // f1
    setNow(baseNow + 30000);
    studyApi._debugAnswerCurrent('known'); // practice at gap 1 -> next gap 3
    assert.deepEqual(Array.from(studyApi.getActiveSession().queueKeys).slice(0, 5), ['23::id::f2', '23::id::f3', '23::id::f4', '23::id::w1', '23::id::f5']);
    for (let i = 0; i < 3; i += 1) studyApi._debugAnswerCurrent('known');
    studyApi._debugAnswerCurrent('wrong'); // practice at gap 3 -> contract to gap 1
    assert.deepEqual(Array.from(studyApi.getActiveSession().queueKeys).slice(0, 3), ['23::id::f5', '23::id::w1', '23::id::f6']);
    studyApi._debugAnswerCurrent('known'); // f5
    setNow(baseNow + 90000);
    studyApi._debugAnswerCurrent('known'); // third practice success -> gap 3
    for (let i = 0; i < 3; i += 1) studyApi._debugAnswerCurrent('known');
    setNow(baseNow + 120000);
    studyApi._debugAnswerCurrent('known'); // fourth/final practice success -> confirmation
    assert.equal(target.word.study.nextReviewAt, baseNow + 120000 + 10 * 60000);
    assert.ok(studyApi.getActiveSession().waitingStepsCount >= 1);

    const targetEvents = recorded.filter(event => event.wordKey === '23::id::w1');
    assert.deepEqual(targetEvents.map(event => [event.phase, event.experiment.arm, event.experiment.plannedGapCards, event.experiment.actualGapCards]), [
        ['initial', 'adaptive', 1, null],
        ['practice', 'adaptive', 1, 1],
        ['practice', 'adaptive', 3, 3],
        ['practice', 'adaptive', 1, 1],
        ['practice', 'adaptive', 3, 3]
    ]);
    assert.ok(targetEvents.every(event => event.experiment.id === 'adaptive-practice-v1'));
    assert.ok(targetEvents.every(event => event.experiment.sessionInitialCount === 13));
    assert.ok(targetEvents[0].experiment.weaknessScore >= 85);
    assert.equal(targetEvents[0].experiment.overdueDays, 30);

    const control = makeOverdueReviewEntry('w0', baseNow, 23);
    studyApi.startEntries([control, ...fillers.slice(0, 3)], 'Adaptive Control Test', { preserveOrder: true });
    studyApi._debugAnswerCurrent('wrong');
    assert.equal(studyApi.getActiveSession().waitingStepsCount, 1);
    assert.ok(!Array.from(studyApi.getActiveSession().queueKeys).includes('23::id::w0'));
    const controlEvent = recorded.find(event => event.wordKey === '23::id::w0');
    assert.equal(controlEvent.experiment.arm, 'control');
    assert.equal(controlEvent.experiment.eligible, true);
    assert.equal(controlEvent.experiment.plannedGapCards, null);

    // An adaptive word answered wrong at the very end of a session has no
    // cards left to create a gap. It must fall back to the same 10-minute
    // confirmation as control, not be deferred to tomorrow as a care
    // candidate, or session position alone would bias the experiment.
    const tail = makeOverdueReviewEntry('w1', baseNow, 23);
    studyApi.startEntries([tail], 'Adaptive Session-End Test', { preserveOrder: true });
    studyApi._debugAnswerCurrent('wrong');
    assert.equal(studyApi.getActiveSession().waitingStepsCount, 1);
    assert.deepEqual(Array.from(studyApi.getActiveSession().careCandidateKeys), []);
    assert.equal(tail.word.study.nextReviewAt, baseNow + 120000 + 10 * 60000);
});

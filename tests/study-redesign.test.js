const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

function extractSlice(source, startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    assert.ok(start !== -1, `Missing marker: ${startMarker}`);
    const end = source.indexOf(endMarker, start);
    assert.ok(end !== -1, `Missing end marker: ${endMarker}`);
    return source.slice(start, end);
}

test('SRS logic: Lv.4+ lapse demotes to Lv.2, clears stale overdue, and Lv.6 extends interval', () => {
    const source = read('flashcard-study.js');
    const applyCode = extractSlice(source, '    function applyStudyResult(', '    function sessionSnapshot(');
    const adaptiveCode = extractSlice(source, '    function adaptiveIntervalDays(', '    function previewNextIntervals(');
    const DAY = 86400000;
    const now = Date.now();
    const localDayAfter = (days, ts = now) => ts + days * DAY;
    const startOfNextLocalDay = (ts = now) => ts + DAY;

    const context = vm.createContext({
        LEVEL_INTERVAL_DAYS: [0, 1, 3, 7, 14, 30, 60],
        DEFAULT_DIFFICULTY: 45,
        clampInteger: (v, min, max, fb = 0) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.trunc(Number(v)))) : fb,
        window: {},
        session: { evaluated: new Set() },
        Date: { now: () => now },
        Math,
        ensureStudy: w => w.study,
        startOfNextLocalDay,
        localDayAfter,
        sessionAttemptState: () => ({ responses: 0, known: 0, unsure: 0, wrong: 0, firstResult: null }),
        adjustDifficulty: (s, d) => { s.difficultyScore = Math.max(0, Math.min(100, s.difficultyScore + d)); }
    });
    vm.runInContext(`${adaptiveCode}\n${applyCode}\nthis.applyStudyResult = applyStudyResult;\nthis.adaptiveIntervalDays = adaptiveIntervalDays;`, context);

    // 1. Lv.5 overdue word answered wrong -> demotes to Lv.2 & clears stale overdue to tomorrow
    const overdueWrong = {
        memorized: true,
        study: {
            level: 5, sessionCount: 5, firstKnownCount: 4, seenCount: 6, knownCount: 4, unsureCount: 1, wrongCount: 1,
            correctStreak: 2, firstResponseCount: 5, lapseCount: 0, difficultyScore: 45, intervalDays: 30,
            nextReviewAt: now - 10 * DAY
        }
    };
    context.applyStudyResult({ key: 'w1', word: overdueWrong }, 'wrong');
    assert.equal(overdueWrong.study.level, 2);
    assert.equal(overdueWrong.study.intervalDays, 1);
    assert.equal(overdueWrong.study.nextReviewAt, now + DAY);
    assert.equal(overdueWrong.memorized, false);

    // 2. Overdue word answered unsure -> clears stale overdue to tomorrow
    const overdueUnsure = {
        memorized: false,
        study: {
            level: 2, sessionCount: 2, firstKnownCount: 1, seenCount: 3, knownCount: 1, unsureCount: 1, wrongCount: 1,
            correctStreak: 0, firstResponseCount: 2, lapseCount: 0, difficultyScore: 50, intervalDays: 3,
            nextReviewAt: now - 7 * DAY
        }
    };
    context.applyStudyResult({ key: 'w2', word: overdueUnsure }, 'unsure');
    assert.equal(overdueUnsure.study.intervalDays, 1);
    assert.equal(overdueUnsure.study.nextReviewAt, now + DAY);

    // 3. Lv.6 word answered known extends interval by 1.6x up to 365
    assert.equal(context.adaptiveIntervalDays(6, 45, 60), 96);
    assert.equal(context.adaptiveIntervalDays(6, 45, 300), 365);
});

test('Study Center uses clean 2-card UI with multi-select sheet, stats/settings sheets, and no sub-tabs', () => {
    const centerJs = read('study-center.js');
    const centerCss = read('study-center.css');

    assert.doesNotMatch(centerJs, /data-study-tab=/);
    assert.match(centerJs, /<h2>今日の復習<\/h2>/);
    assert.match(centerJs, /<h2>絞り込み学習<\/h2>/);
    assert.match(centerJs, /\$\{doneToday\} \/ \$\{dailyGoal\}語/);
    assert.match(centerJs, /study-scope-picker-overlay/);
    assert.match(centerJs, /study-stats-sheet-overlay/);
    assert.match(centerJs, /study-settings-sheet-overlay/);
    assert.match(centerJs, /data-open-scope-picker/);
    assert.match(centerJs, /data-toggle-sort-popover/);
    assert.match(centerCss, /\.study-picker-sheet|\.study-sheet-overlay/);
});

test('Flashcard session uses symbol-only × / △ / ✓ buttons, interval hints, card-back actions, and no UI emojis', () => {
    const studyJs = read('flashcard-study.js');

    assert.doesNotMatch(studyJs, /▶️|⧉|🎴/);
    assert.match(studyJs, /previewNextIntervals/);
    assert.match(studyJs, /SmartReaderStudyCore/);
    assert.match(studyJs, /study-launch-sheet/);
    assert.match(studyJs, /data-study-open-article/);
    assert.match(studyJs, /data-study-mark-mastered/);
    assert.match(studyJs, /タップで答えを表示/);
    assert.match(studyJs, /△・×（\$\{missedEntries\.length\}語）だけもう1周する/);
    assert.match(studyJs, /\[hidden\]\{display:none!important\}/);
});

test('Entry points remove emojis and polish folder bar and word edit icon', () => {
    const folderJs = read('folder-panel-context.js');
    const appJs = read('app.js');

    assert.doesNotMatch(folderJs, /🎴|📁/);
    assert.match(folderJs, /min-height:34px/);
    assert.match(appJs, /class="edit-item-btn"[^>]*aria-label="編集"/);
});

test('custom study count controls exist in both study-center and launch sheet', () => {
  const studyCenterJs = read('study-center.js');
  const flashcardJs = read('flashcard-study.js');
  assert.match(studyCenterJs, /\['custom', 'カスタム'\]/);
  assert.match(studyCenterJs, /data-daily-custom-input/);
  assert.match(studyCenterJs, /data-daily-custom-step/);
  assert.match(flashcardJs, /data-launch-limit="custom"/);
  assert.match(flashcardJs, /id="study-launch-custom-input"/);
  assert.match(flashcardJs, /customLaunchLimit/);
});

(function () {
    'use strict';

    const STUDY_VERSION = 2;
    const LEVEL_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30, 60];
    const DEFAULT_REVIEW_LIMIT = 30;
    const DEFAULT_NEW_LIMIT = 10;
    const DEFAULT_DAILY_GOAL = 20;
    const DEFAULT_CUSTOM_LAUNCH_LIMIT = 30;
    const DEFAULT_DIFFICULTY = 45;
    const DEFAULT_REENTRY_DAILY_LIMIT = 20;
    const ADAPTIVE_PRACTICE_EXPERIMENT_ID = 'adaptive-practice-v1';
    const ADAPTIVE_PRACTICE_MAX_ATTEMPTS = 4;
    const ADAPTIVE_PRACTICE_TARGET_GAP = 7;
    const REENTRY_INTAKE_KEY = 'smart-reader-reentry-intake-v1';
    const EXAMPLE_MODE_KEY = 'smart-reader-study-example-mode';
    const STUDY_SETTINGS_KEY = 'smart-reader-study-settings-v1';
    const STUDY_HISTORY_KEY = 'study_history_v1';
    const STUDY_HISTORY_LIMIT = 500;

    const SVG_ICONS = {
        close: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        undo: '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
        copy: '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
        speak: '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
        check: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        wrong: '<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        unsure: '<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4.5 20 19H4z"/></svg>',
        cards: '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 6V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"/></svg>',
        clock: '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>',
        article: '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
        checkSmall: '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        play: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="7 5 19 12 7 19 7 5"/></svg>',
        pause: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
        settings: '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        edit: '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
        prev: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
        next: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>'
    };

    function clampInteger(value, min, max, fallback = 0) {
        const number = Number(value);
        if (!Number.isFinite(number)) return fallback;
        return Math.min(max, Math.max(min, Math.trunc(number)));
    }

    function loadSavedStudySettings() {
        let saved = {};
        let legacyExampleMode = null;
        try {
            const raw = localStorage.getItem(STUDY_SETTINGS_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') saved = parsed;
            }
            legacyExampleMode = localStorage.getItem(EXAMPLE_MODE_KEY);
        } catch (_) {}

        const exampleMode = ['back', 'always', 'none'].includes(saved.exampleMode)
            ? saved.exampleMode
            : (['back', 'always', 'none'].includes(legacyExampleMode) ? legacyExampleMode : 'back');
        const srsOrder = ['today-first', 'oldest-first'].includes(saved.srsOrder)
            ? saved.srsOrder
            : 'today-first';

        const cardFront = ['term', 'meaning'].includes(saved.cardFront) ? saved.cardFront : 'term';
        const autoplayDelaySec = [2, 3, 5].includes(Number(saved.autoplayDelaySec)) ? Number(saved.autoplayDelaySec) : 3;

        return {
            reviewLimit: clampInteger(saved.reviewLimit, 1, 500, DEFAULT_REVIEW_LIMIT),
            newLimit: clampInteger(saved.newLimit, 0, 200, DEFAULT_NEW_LIMIT),
            dailyGoal: clampInteger(saved.dailyGoal, 1, 500, DEFAULT_DAILY_GOAL),
            customLaunchLimit: clampInteger(saved.customLaunchLimit, 1, 999, DEFAULT_CUSTOM_LAUNCH_LIMIT),
            autoRequeueWrong: typeof saved.autoRequeueWrong === 'boolean' ? saved.autoRequeueWrong : true,
            srsOrder,
            shuffle: typeof saved.shuffle === 'boolean' ? saved.shuffle : true,
            exampleMode,
            cardFront,
            autoSpeakTerm: typeof saved.autoSpeakTerm === 'boolean' ? saved.autoSpeakTerm : true,
            autoSpeakMeaning: typeof saved.autoSpeakMeaning === 'boolean' ? saved.autoSpeakMeaning : false,
            autoplayDelaySec,
            recordReviewEvents: typeof saved.recordReviewEvents === 'boolean' ? saved.recordReviewEvents : true,
            reentryMode: typeof saved.reentryMode === 'boolean' ? saved.reentryMode : false,
            reentryDailyLimit: clampInteger(saved.reentryDailyLimit, 1, 200, DEFAULT_REENTRY_DAILY_LIMIT),
            adaptivePracticeExperiment: typeof saved.adaptivePracticeExperiment === 'boolean' ? saved.adaptivePracticeExperiment : false
        };
    }

    const savedStudySettings = loadSavedStudySettings();
    const scopedGlobalFilter = {
        status: 'all',
        level: 'all',
        seen: 'all',
        wrong: 'all'
    };
    const uiState = {
        reviewLimit: savedStudySettings.reviewLimit,
        newLimit: savedStudySettings.newLimit,
        dailyGoal: savedStudySettings.dailyGoal,
        autoRequeueWrong: savedStudySettings.autoRequeueWrong,
        srsOrder: savedStudySettings.srsOrder,
        shuffle: savedStudySettings.shuffle,
        exampleMode: savedStudySettings.exampleMode,
        cardFront: savedStudySettings.cardFront,
        autoSpeakTerm: savedStudySettings.autoSpeakTerm,
        autoSpeakMeaning: savedStudySettings.autoSpeakMeaning,
        autoplayDelaySec: savedStudySettings.autoplayDelaySec,
        recordReviewEvents: savedStudySettings.recordReviewEvents,
        reentryMode: savedStudySettings.reentryMode,
        reentryDailyLimit: savedStudySettings.reentryDailyLimit,
        adaptivePracticeExperiment: savedStudySettings.adaptivePracticeExperiment,
        contextEntries: null,
        contextLabel: '',
        launchSort: 'weak',
        launchLimit: '20',
        launchDirection: savedStudySettings.cardFront,
        customLaunchLimit: savedStudySettings.customLaunchLimit
    };

    const autoplayState = {
        active: false,
        timer: null,
        token: 0,
        wakeLock: null
    };

    let session = null;
    let saveTimer = null;
    let originalGetFilteredGlobalVocabulary = null;
    let originalRenderGlobalVocabulary = null;
    let originalShowLibrary = null;
    let originalRenderList = null;
    let dragState = null;
    let pendingCommit = null;
    let feedbackTimer = null;
    let stageRewardTimer = null;
    let stepWaitTimer = null;
    let studyHistoryCache = [];
    let studyHistoryLoaded = false;
    let studyHistoryLoadPromise = null;

    function clearStepWaitTimer() {
        if (stepWaitTimer) {
            clearTimeout(stepWaitTimer);
            stepWaitTimer = null;
        }
    }

    function studyHistoryStore() {
        try {
            if (typeof db !== 'undefined' && db?.getItem && db?.setItem) return db;
        } catch (_) {}
        try {
            if (window.localforage?.createInstance) return window.localforage.createInstance({ name: 'ProjectA_DB_v3' });
        } catch (_) {}
        return null;
    }

    async function ensureStudyHistoryLoaded() {
        if (studyHistoryLoaded) return studyHistoryCache;
        if (studyHistoryLoadPromise) return studyHistoryLoadPromise;
        studyHistoryLoadPromise = (async () => {
            try {
                const store = studyHistoryStore();
                const raw = store ? await store.getItem(STUDY_HISTORY_KEY) : [];
                studyHistoryCache = Array.isArray(raw) ? raw.filter(item => item && typeof item === 'object').slice(0, STUDY_HISTORY_LIMIT) : [];
            } catch (error) {
                console.error('Study history load failed', error);
                studyHistoryCache = [];
            }
            studyHistoryLoaded = true;
            studyHistoryLoadPromise = null;
            window.dispatchEvent(new CustomEvent('smartreader:study-history-updated'));
            return studyHistoryCache;
        })();
        return studyHistoryLoadPromise;
    }

    async function persistStudyHistory() {
        try {
            const store = studyHistoryStore();
            if (store) await store.setItem(STUDY_HISTORY_KEY, studyHistoryCache.slice(0, STUDY_HISTORY_LIMIT));
        } catch (error) {
            console.error('Study history save failed', error);
        }
    }

    function resolveStudySenseDisplay(word) {
        const legacy = String(word?.meaning || '').trim();
        let senses = [];
        let contextId = null;
        try {
            const api = window.SmartReaderWordSenses;
            if (api?.getSenseDisplay) {
                const display = api.getSenseDisplay(word);
                const meaning = String(display?.context?.meaning || legacy).trim();
                const otherMeanings = Array.isArray(display?.others)
                    ? display.others.map(sense => String(sense?.meaning || '').trim()).filter(Boolean)
                    : [];
                return { meaning, otherMeanings, contextSenseId: display?.contextSenseId || null };
            }
            if (api?.getWordSenses && api?.getContextSenseId) {
                senses = api.getWordSenses(word);
                contextId = api.getContextSenseId(word, senses);
            }
        } catch (_) {}

        if (!Array.isArray(senses) || !senses.length) {
            senses = Array.isArray(word?.senses)
                ? word.senses.filter(sense => sense && String(sense.meaning || '').trim())
                : [];
            contextId = String(word?.contextSenseId || '');
        }

        const context = senses.find(sense => String(sense?.id || '') === String(contextId || ''))
            || senses[0]
            || null;
        const meaning = String(context?.meaning || legacy).trim();
        const seen = new Set(meaning ? [meaning.toLocaleLowerCase()] : []);
        const otherMeanings = [];
        senses.forEach(sense => {
            if (!sense || sense === context || String(sense?.id || '') === String(context?.id || '')) return;
            const value = String(sense.meaning || '').trim();
            if (!value) return;
            const key = value.toLocaleLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            otherMeanings.push(value);
        });
        return { meaning, otherMeanings, contextSenseId: context?.id || contextId || null };
    }

    function resolveStudyMeaning(word) {
        return resolveStudySenseDisplay(word).meaning;
    }

    async function recordStudySession(current) {
        if (!current || !current.stats || current.stats.responses <= 0) return;
        await ensureStudyHistoryLoaded();
        const completedAt = Date.now();
        const words = [];
        const initialByKey = new Map((current.initialEntries || []).map(entry => [entry.key, entry]));
        (current.attempts instanceof Map ? Array.from(current.attempts.entries()) : []).forEach(([key, attempt]) => {
            if (!attempt || !attempt.responses) return;
            const entry = initialByKey.get(key);
            if (!entry?.word) return;
            const initial = current.initialStates instanceof Map ? current.initialStates.get(key) : null;
            const senseDisplay = resolveStudySenseDisplay(entry.word);
            words.push({
                key,
                articleId: entry.articleId ?? entry.article?.id ?? null,
                articleTitle: String(entry.articleTitle || entry.article?.name || ''),
                chapterId: entry.chapterId ?? null,
                chapterTitle: String(entry.chapterTitle || ''),
                word: String(entry.word.word || entry.word.surfaceText || ''),
                meaning: senseDisplay.meaning,
                otherMeanings: [...senseDisplay.otherMeanings],
                responses: Number(attempt.responses) || 0,
                known: Number(attempt.known) || 0,
                unsure: Number(attempt.unsure) || 0,
                wrong: Number(attempt.wrong) || 0,
                firstResult: attempt.firstResult || null,
                finalResult: entry.word.study?.lastResult || attempt.firstResult || null,
                kind: initial?.isNew ? 'new' : 'review'
            });
        });
        const record = {
            id: `${current.startedAt || completedAt}-${completedAt}-${Math.random().toString(36).slice(2, 8)}`,
            startedAt: current.startedAt || completedAt,
            completedAt,
            finished: !!current.finished,
            label: String(current.label || '学習'),
            initialCount: Number(current.initialCount) || 0,
            round: Number(current.round) || 1,
            stats: { ...current.stats },
            newCount: words.filter(item => item.kind === 'new').length,
            reviewCount: words.filter(item => item.kind !== 'new').length,
            uniqueCount: words.length,
            words
        };
        studyHistoryCache.unshift(record);
        studyHistoryCache = studyHistoryCache.slice(0, STUDY_HISTORY_LIMIT);
        await persistStudyHistory();
        window.dispatchEvent(new CustomEvent('smartreader:study-history-updated', { detail: record }));
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[char]));
    }

    function startOfLocalDay(timestamp = Date.now()) {
        const date = new Date(timestamp);
        return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    }

    function startOfNextLocalDay(timestamp = Date.now()) {
        const date = new Date(timestamp);
        return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
    }

    function localDayAfter(days, timestamp = Date.now()) {
        const date = new Date(timestamp);
        return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days).getTime();
    }

    function isIntraDayStepState(study) {
        const fsrs = study?.fsrs;
        if (!fsrs || typeof fsrs !== 'object') return false;
        const state = Number(fsrs.state);
        const scheduledDays = Number(fsrs.scheduledDays) || 0;
        return (state === 1 || state === 3) && scheduledDays === 0;
    }

    function formatWaitRemaining(dueAt, now = Date.now()) {
        const diffMs = Math.max(0, Number(dueAt) - now);
        if (diffMs <= 0) return '今すぐ';
        if (diffMs < 60000) return `あと${Math.ceil(diffMs / 1000)}秒`;
        if (diffMs < 3600000) return `あと${Math.ceil(diffMs / 60000)}分`;
        return `あと${Math.max(1, Math.round(diffMs / 3600000))}時間`;
    }

    function formatShortDate(timestamp) {
        if (timestamp === null || timestamp === undefined || timestamp === '' || !Number.isFinite(Number(timestamp))) return '未予定';
        const value = Number(timestamp);
        const now = Date.now();
        const today = startOfLocalDay(now);
        const tomorrow = startOfNextLocalDay(now);
        if (value < today) {
            const days = Math.max(1, Math.floor((today - startOfLocalDay(value)) / 86400000));
            return `${days}日超過`;
        }
        if (value > now && value < tomorrow) return formatWaitRemaining(value, now);
        if (value < tomorrow) return '今日';
        const dayAfterTomorrow = localDayAfter(2, now);
        if (value < dayAfterTomorrow) return '明日';
        const date = new Date(value);
        return `${date.getMonth() + 1}/${date.getDate()}`;
    }

    function studyDefaults(word) {
        return {
            version: STUDY_VERSION,
            seenCount: 0,
            knownCount: 0,
            unsureCount: 0,
            wrongCount: 0,
            sessionCount: 0,
            correctStreak: 0,
            level: word?.memorized ? 4 : 0,
            lastResult: null,
            lastStudiedAt: null,
            lastReviewResult: null,
            lastReviewAt: null,
            intervalDays: 0,
            nextReviewAt: null,
            difficultyScore: DEFAULT_DIFFICULTY,
            lapseCount: 0,
            firstResponseCount: 0,
            firstKnownCount: 0,
            lastSessionAttempts: 0,
            lastSessionWrongCount: 0,
            lastSessionUnsureCount: 0,
            lastSessionFirstResult: null,
            lastSessionCompletedAt: null,
            suspended: false,
            suspendedAt: null,
            manualMasteredAt: null
        };
    }

    function readStudy(word, mode = 'term') {
        const isReverse = mode === 'meaning';
        if (!isReverse) window.SmartReaderChinese?.normalizeLearning(word);
        const base = isReverse ? studyDefaults({}) : studyDefaults(word);
        const rawObj = isReverse ? word?.reverseStudy : word?.study;
        const raw = rawObj && typeof rawObj === 'object' ? rawObj : {};
        const merged = { ...base, ...raw };
        merged.seenCount = clampInteger(merged.seenCount, 0, 1000000);
        merged.knownCount = clampInteger(merged.knownCount, 0, 1000000);
        merged.unsureCount = clampInteger(merged.unsureCount, 0, 1000000);
        merged.wrongCount = clampInteger(merged.wrongCount, 0, 1000000);
        merged.sessionCount = clampInteger(merged.sessionCount, 0, 1000000);
        merged.correctStreak = clampInteger(merged.correctStreak, 0, 1000000);
        merged.level = clampInteger(merged.level, 0, 6, !isReverse && word?.memorized ? 4 : 0);
        merged.intervalDays = clampInteger(merged.intervalDays, 0, 3650);
        merged.lapseCount = clampInteger(merged.lapseCount, 0, 1000000);
        merged.firstResponseCount = clampInteger(merged.firstResponseCount, 0, 1000000);
        merged.firstKnownCount = clampInteger(merged.firstKnownCount, 0, 1000000);
        merged.lastSessionAttempts = clampInteger(merged.lastSessionAttempts, 0, 1000000);
        merged.lastSessionWrongCount = clampInteger(merged.lastSessionWrongCount, 0, 1000000);
        merged.lastSessionUnsureCount = clampInteger(merged.lastSessionUnsureCount, 0, 1000000);
        if (Object.prototype.hasOwnProperty.call(raw, 'difficultyScore')) {
            merged.difficultyScore = clampInteger(raw.difficultyScore, 0, 100, DEFAULT_DIFFICULTY);
        } else {
            const historical = DEFAULT_DIFFICULTY
                + Math.min(32, merged.wrongCount * 4 + merged.unsureCount * 2)
                - Math.min(15, merged.correctStreak * 3);
            merged.difficultyScore = clampInteger(historical, 0, 100, DEFAULT_DIFFICULTY);
        }
        const optionalTimestamp = value => value === null || value === undefined || value === ''
            ? null
            : (Number.isFinite(Number(value)) ? Number(value) : null);
        merged.nextReviewAt = optionalTimestamp(merged.nextReviewAt);
        merged.lastStudiedAt = optionalTimestamp(merged.lastStudiedAt);
        merged.lastReviewAt = optionalTimestamp(merged.lastReviewAt);
        merged.lastSessionCompletedAt = optionalTimestamp(merged.lastSessionCompletedAt);
        merged.suspended = !!merged.suspended;
        merged.suspendedAt = optionalTimestamp(merged.suspendedAt);
        merged.manualMasteredAt = optionalTimestamp(merged.manualMasteredAt);
        return merged;
    }

    function difficultyLabel(score) {
        const value = clampInteger(score, 0, 100, DEFAULT_DIFFICULTY);
        if (value <= 25) return '低';
        if (value <= 50) return '普通';
        if (value <= 75) return '高';
        return '非常に高';
    }

    function adjustDifficulty(study, delta) {
        study.difficultyScore = clampInteger((study.difficultyScore ?? DEFAULT_DIFFICULTY) + delta, 0, 100, DEFAULT_DIFFICULTY);
        return study.difficultyScore;
    }

    function weaknessScore(study) {
        if (study?.fsrs && typeof window !== 'undefined' && window.SmartReaderFsrs?.weaknessScoreFromFsrs) {
            return window.SmartReaderFsrs.weaknessScoreFromFsrs(study.fsrs);
        }
        const seen = Math.max(0, Number(study?.seenCount) || 0);
        const known = Math.max(0, Number(study?.knownCount) || 0);
        const attempts = Math.max(0, Number(study?.lastSessionAttempts) || 0);
        const recentWrong = Math.max(0, Number(study?.lastSessionWrongCount) || 0);
        const recentUnsure = Math.max(0, Number(study?.lastSessionUnsureCount) || 0);
        const accuracy = seen ? known / seen : null;
        let score = (Number(study?.difficultyScore) || DEFAULT_DIFFICULTY) * 0.55;

        if (attempts) {
            score += Math.min(25, (recentWrong / attempts) * 25 + (recentUnsure / attempts) * 12);
        }
        const last = String(study?.lastReviewResult || study?.lastResult || '');
        if (last === 'wrong') score += 18;
        else if (last === 'unsure') score += 10;
        else if (last === 'known') score -= 8;

        score += Math.min(18, (Number(study?.lapseCount) || 0) * 6);
        if (accuracy !== null && seen >= 3 && accuracy < 0.7) score += (0.7 - accuracy) * 30;
        score -= Math.min(20, (Number(study?.correctStreak) || 0) * 4);
        return clampInteger(Math.round(score), 0, 100, DEFAULT_DIFFICULTY);
    }

    function adaptiveIntervalDays(level, difficultyScore, currentIntervalDays = 0) {
        const base = LEVEL_INTERVAL_DAYS[level] || 60;
        if (level >= 6 && Number(currentIntervalDays) >= 60) {
            return Math.min(365, Math.round(Math.max(base, Number(currentIntervalDays)) * 1.6));
        }
        if (base <= 1) return Math.max(1, base);
        const factor = Math.min(1.35, Math.max(0.55, 1.45 - clampInteger(difficultyScore, 0, 100, DEFAULT_DIFFICULTY) * 0.009));
        return Math.max(1, Math.round(base * factor));
    }

    function previewNextIntervals(word, options = {}) {
        const mode = options.mode === 'meaning' ? 'meaning' : 'term';
        const study = readStudy(word, mode);
        const fsrsBridge = typeof window !== 'undefined' ? window.SmartReaderFsrs : null;
        if (fsrsBridge?.isAvailable?.()) {
            const fsrsPreview = fsrsBridge.previewIntervals(word, study, Date.now(), mode);
            if (fsrsPreview) return fsrsPreview;
        }
        const autoRequeue = typeof options.autoRequeueWrong === 'boolean'
            ? options.autoRequeueWrong
            : uiState.autoRequeueWrong;
        const alreadyEvaluated = !!options.alreadyEvaluated;
        if (alreadyEvaluated) {
            return {
                wrong: autoRequeue ? '今回中' : '1日後',
                unsure: '1日後',
                known: `${Math.max(1, study.intervalDays || 1)}日後`
            };
        }
        const firstEverKnown = study.sessionCount === 0 && study.level === 0 && (mode === 'meaning' || !word?.memorized);
        const nextLevel = firstEverKnown ? 2 : Math.min(6, study.level + 1);
        const nextDiff = clampInteger(study.difficultyScore + (firstEverKnown ? -18 : -9), 0, 100, DEFAULT_DIFFICULTY);
        const knownDays = adaptiveIntervalDays(nextLevel, nextDiff, study.level >= 6 ? study.intervalDays : 0);
        return {
            wrong: autoRequeue ? '今回中' : '1日後',
            unsure: '1日後',
            known: `${knownDays}日後`
        };
    }

    function sessionAttemptState(entryKey) {
        if (!session) return { responses: 0, wrong: 0, unsure: 0, known: 0, firstResult: null };
        let attempt = session.attempts.get(entryKey);
        if (!attempt) {
            attempt = { responses: 0, wrong: 0, unsure: 0, known: 0, firstResult: null };
            session.attempts.set(entryKey, attempt);
        }
        return attempt;
    }

    function ensureStudy(word, mode = 'term') {
        const isReverse = mode === 'meaning';
        const normalized = readStudy(word, mode);
        if (isReverse) {
            word.reverseStudy = { ...(word.reverseStudy && typeof word.reverseStudy === 'object' ? word.reverseStudy : {}), ...normalized, version: STUDY_VERSION };
            return word.reverseStudy;
        }
        word.study = { ...(word.study && typeof word.study === 'object' ? word.study : {}), ...normalized, version: STUDY_VERSION };
        return word.study;
    }

    function studyView(word, mode = 'term', now = Date.now()) {
        const isReverse = mode === 'meaning';
        const study = readStudy(word, mode);
        const isNew = study.seenCount === 0
            && study.knownCount === 0
            && study.unsureCount === 0
            && study.wrongCount === 0
            && (isReverse || !word?.memorized);
        const today = startOfLocalDay(now);
        const tomorrow = startOfNextLocalDay(now);
        const next = study.nextReviewAt;
        const intraDayStep = isIntraDayStepState(study);
        const stepWaiting = intraDayStep && next !== null && next > now;
        const stepReady = intraDayStep && next !== null && next <= now;
        const overdue = next !== null && next < today;
        const dueToday = next !== null && next >= today && next < tomorrow && !stepWaiting;
        const due = next !== null && next < tomorrow && !stepWaiting;
        const suspended = !!study.suspended;
        const manualMastered = !isReverse && !!study.manualMasteredAt && !!word?.memorized;
        const mastered = isReverse
            ? study.level >= 4
            : (window.SmartReaderLearningTargets?.managed(word) ? !!word?.memorized : manualMastered || !!word?.memorized || study.level >= 4);
        const learning = !suspended && !isNew && !mastered;
        const accuracy = study.seenCount ? study.knownCount / study.seenCount : null;
        const weakScore = weaknessScore(study);
        const difficult = !suspended && !manualMastered && weakScore >= 65;
        return { study, isNew, overdue, dueToday, due, intraDayStep, stepWaiting, stepReady, mastered, manualMastered, suspended, learning, difficult, weaknessScore: weakScore, accuracy };
    }

    function articleTitle(article) {
        return String(article?.name || article?.title || article?.sourceName || '無題');
    }

    function chapterInfo(article, word) {
        const chapterId = word?.chapterId === undefined || word?.chapterId === null || word?.chapterId === ''
            ? null
            : String(word.chapterId);
        if (chapterId === null) return { id: null, title: '章未設定' };
        const chapters = Array.isArray(article?.chapters) ? article.chapters : [];
        const chapter = chapters.find(item => String(item?.id) === chapterId);
        return { id: chapterId, title: String(chapter?.title || '章未設定') };
    }

    function makeEntry(article, word, sourceIndex) {
        const chapter = chapterInfo(article, word);
        const wordId = word?.id;
        const key = wordId !== undefined && wordId !== null && String(wordId) !== ''
            ? `${String(article.id)}::id::${String(wordId)}`
            : `${String(article.id)}::index::${String(sourceIndex)}`;
        return {
            key,
            article,
            articleId: article.id,
            articleTitle: articleTitle(article),
            chapterId: chapter.id,
            chapterTitle: chapter.title,
            word,
            sourceIndex
        };
    }

    function getAllStudyEntries() {
        const entries = [];
        (window.SmartReaderReaderArticles?.all?.() || (Array.isArray(window.libraryItems) ? window.libraryItems : (typeof libraryItems !== 'undefined' ? libraryItems : [])))
            .filter(item => item && item.type === 'article')
            .forEach(article => {
                (Array.isArray(article.words) ? article.words : []).forEach((word, index) => {
                    if (word && word.status !== 'pending') entries.push(makeEntry(article, word, index));
                });
            });
        return entries;
    }

    function dedupeEntries(entries) {
        const seen = new Set();
        return (entries || []).filter(entry => {
            if (!entry?.word || entry.word.status === 'pending' || studyView(entry.word).suspended || seen.has(entry.key)) return false;
            seen.add(entry.key);
            return true;
        });
    }

    function entriesFromGlobalFiltered() {
        if (typeof getFilteredGlobalVocabulary !== 'function') return [];
        try {
            return dedupeEntries(getFilteredGlobalVocabulary().map(globalEntry => {
                const article = window.SmartReaderReaderArticles?.find?.(globalEntry.articleId) || (Array.isArray(libraryItems) ? libraryItems : []).find(item => item && item.type === 'article' && String(item.id) === String(globalEntry.articleId));
                if (!article || !globalEntry.word) return null;
                return makeEntry(article, globalEntry.word, globalEntry.sourceIndex);
            }).filter(Boolean));
        } catch (_) {
            return [];
        }
    }

    function currentRangeEntries() {
        if (typeof currentArticle === 'undefined' || !currentArticle) return [];
        let entries = (Array.isArray(currentArticle.words) ? currentArticle.words : [])
            .map((word, index) => ({ word, index }))
            .filter(({ word }) => word && word.status !== 'pending')
            .map(({ word, index }) => makeEntry(currentArticle, word, index));
        const scope = window.SmartReaderChapterScope?.scope || 'chapter';
        if (scope === 'chapter') {
            let chapterId = null;
            try {
                chapterId = typeof getActiveChapterIdForItem === 'function' ? getActiveChapterIdForItem() : null;
            } catch (_) {}
            if (chapterId !== null && chapterId !== undefined) {
                entries = entries.filter(entry => entry.chapterId !== null && String(entry.chapterId) === String(chapterId));
            }
        }
        return entries;
    }

    function currentRangeLabel() {
        if (typeof currentArticle === 'undefined' || !currentArticle) return 'この範囲';
        const scope = window.SmartReaderChapterScope?.scope || 'chapter';
        if (scope === 'article') return 'この記事全体';
        let chapterId = null;
        try { chapterId = typeof getActiveChapterIdForItem === 'function' ? getActiveChapterIdForItem() : null; } catch (_) {}
        const chapter = (Array.isArray(currentArticle.chapters) ? currentArticle.chapters : []).find(item => String(item?.id) === String(chapterId));
        return chapter ? `この章 · ${chapter.title || '本文'}` : 'この章';
    }

    function summarizeEntries(entries = getAllStudyEntries(), now = Date.now()) {
        const summary = { total: 0, overdue: 0, dueToday: 0, due: 0, fresh: 0, difficult: 0, learning: 0, mastered: 0, waitingSteps: 0, nextStepDueAt: null };
        (entries || []).forEach(entry => {
            const view = studyView(entry.word, 'term', now);
            if (view.suspended || view.manualMastered) return;
            summary.total += 1;
            if (view.overdue) summary.overdue += 1;
            if (view.dueToday) summary.dueToday += 1;
            if (view.due) summary.due += 1;
            if (view.stepWaiting) {
                summary.waitingSteps += 1;
                const dueTs = Number(view.study?.nextReviewAt);
                if (Number.isFinite(dueTs) && (summary.nextStepDueAt === null || dueTs < summary.nextStepDueAt)) {
                    summary.nextStepDueAt = dueTs;
                }
            }
            if (view.isNew) summary.fresh += 1;
            if (view.difficult) summary.difficult += 1;
            if (view.learning) summary.learning += 1;
            if (view.mastered) summary.mastered += 1;
        });
        return summary;
    }

    function isRecentMiss(view) {
        if (!view?.due || view?.suspended || view?.manualMastered) return false;
        const last = String(view.study?.lastReviewResult || view.study?.lastResult || '');
        return last === 'wrong' || last === 'unsure';
    }

    function duePriority(entry, srsOrder = uiState.srsOrder, now = Date.now()) {
        const view = studyView(entry.word, 'term', now);
        const study = view.study;
        let score = 0;
        if (view.stepReady) {
            score += 80000;
        }
        if (isRecentMiss(view)) {
            score += 50000;
            if (study.lastReviewResult === 'wrong' || study.lastResult === 'wrong') score += 2500;
            else score += 1500;
        }
        if (srsOrder === 'oldest-first') {
            if (view.overdue) {
                const overdueDays = Math.max(1, Math.floor((startOfLocalDay(now) - startOfLocalDay(study.nextReviewAt)) / 86400000));
                score += 20000 + Math.min(365, overdueDays) * 40;
            } else if (view.dueToday) {
                score += 12000;
            }
        } else {
            // Default FSRS-style: due today first, then shallow overdue before deep backlog.
            if (view.dueToday) {
                score += 24000;
            } else if (view.overdue) {
                const overdueDays = Math.max(1, Math.floor((startOfLocalDay(now) - startOfLocalDay(study.nextReviewAt)) / 86400000));
                score += 20000 - Math.min(365, overdueDays) * 20;
            }
        }
        score += (6 - study.level) * 100;
        score += Math.min(180, study.wrongCount * 10);
        score += view.weaknessScore * 4;
        score += Math.min(600, study.lapseCount * 150);
        return score;
    }

    function sortDue(entries, srsOrder = uiState.srsOrder, now = Date.now()) {
        return [...entries].sort((left, right) => {
            const leftView = studyView(left.word, 'term', now);
            const rightView = studyView(right.word, 'term', now);
            const score = duePriority(right, srsOrder, now) - duePriority(left, srsOrder, now);
            if (score !== 0) return score;
            const a = leftView.study.nextReviewAt || 0;
            const b = rightView.study.nextReviewAt || 0;
            if (leftView.stepReady && rightView.stepReady) return a - b;
            return srsOrder === 'oldest-first' ? (a - b) : (b - a);
        });
    }

    function shuffleEntries(entries) {
        const result = [...entries];
        for (let i = result.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [result[i], result[j]] = [result[j], result[i]];
        }
        return result;
    }

    function sortEntriesByMode(entries, mode = 'weak', direction = 'term') {
        const dir = direction === 'meaning' ? 'meaning' : 'term';
        const list = [...(entries || [])];
        if (mode === 'random') return shuffleEntries(list);
        if (mode === 'due') {
            if (dir === 'meaning') {
                return list.sort((a, b) => {
                    const ra = readStudy(a.word, dir).nextReviewAt;
                    const rb = readStudy(b.word, dir).nextReviewAt;
                    if (ra === null && rb === null) return 0;
                    if (ra === null) return 1;
                    if (rb === null) return -1;
                    return uiState.srsOrder === 'oldest-first' ? (ra - rb) : (rb - ra);
                });
            }
            return sortDue(list, uiState.srsOrder);
        }
        if (mode === 'unlearned') {
            return list.sort((a, b) => {
                const va = studyView(a.word, dir);
                const vb = studyView(b.word, dir);
                const rankA = va.isNew ? 0 : (va.mastered ? 2 : 1);
                const rankB = vb.isNew ? 0 : (vb.mastered ? 2 : 1);
                if (rankA !== rankB) return rankA - rankB;
                return (va.study.level - vb.study.level) || (vb.weaknessScore - va.weaknessScore);
            });
        }
        // Default: weak (苦手優先)
        return list.sort((a, b) => {
            const va = studyView(a.word, dir);
            const vb = studyView(b.word, dir);
            return (vb.weaknessScore - va.weaknessScore)
                || ((vb.due ? 1 : 0) - (va.due ? 1 : 0))
                || (vb.study.lapseCount - va.study.lapseCount)
                || (vb.study.wrongCount - va.study.wrongCount);
        });
    }

    function reentryIntakeRecord(now = Date.now()) {
        const today = startOfLocalDay(now);
        let workspaceId = 'workspace-main';
        try { workspaceId = localStorage.getItem('smart_reader_active_workspace_id') || workspaceId; } catch (_) {}
        try {
            const parsed = JSON.parse(localStorage.getItem(REENTRY_INTAKE_KEY) || 'null');
            if (parsed && parsed.workspaceId === workspaceId && Number(parsed.day) === today && Array.isArray(parsed.keys)) {
                return { workspaceId, day: today, keys: [...new Set(parsed.keys.map(String))] };
            }
        } catch (_) {}
        return { workspaceId, day: today, keys: [] };
    }

    function recordReentryIntake(entries, now = Date.now()) {
        const keys = (entries || []).filter(entry => entry?._reentryCandidate).map(entry => String(entry.key));
        if (!keys.length) return;
        const record = reentryIntakeRecord(now);
        record.keys = [...new Set([...record.keys, ...keys])];
        try { localStorage.setItem(REENTRY_INTAKE_KEY, JSON.stringify(record)); } catch (_) {}
    }

    function isReentryCandidate(entry, now = Date.now()) {
        const view = studyView(entry.word, 'term', now);
        if (!view.due || !view.overdue || view.suspended || view.manualMastered) return false;
        const state = view.study.fsrs?.state;
        return state === 2 || (state === undefined && Number(view.study.seenCount) > 0);
    }

    function adaptivePracticeExperimentArm(wordKey, direction = 'term') {
        const text = `${ADAPTIVE_PRACTICE_EXPERIMENT_ID}:${direction === 'meaning' ? 'meaning' : 'term'}:${String(wordKey || '')}`;
        let hash = 0x811c9dc5;
        for (let i = 0; i < text.length; i += 1) {
            hash ^= text.charCodeAt(i);
            hash = Math.imul(hash, 0x01000193);
        }
        return (hash >>> 0) % 2 === 0 ? 'control' : 'adaptive';
    }

    function adaptivePracticeInitialGap(weakness) {
        const score = clampInteger(weakness, 0, 100, DEFAULT_DIFFICULTY);
        if (score >= 85) return 1;
        if (score >= 70) return 2;
        if (score >= 50) return 3;
        return 5;
    }

    function adaptivePracticeNextGap(currentGap, result) {
        const gap = clampInteger(currentGap, 1, ADAPTIVE_PRACTICE_TARGET_GAP, 1);
        if (result === 'known') {
            if (gap >= ADAPTIVE_PRACTICE_TARGET_GAP) return null;
            return Math.min(ADAPTIVE_PRACTICE_TARGET_GAP, gap * 2 + 1);
        }
        return Math.max(1, Math.floor(gap / 2));
    }

    function experimentContext(entry, preStudy, now, extra = {}) {
        if (!uiState.adaptivePracticeExperiment) return null;
        const direction = session?.direction === 'meaning' ? 'meaning' : 'term';
        const nextReviewAt = Number(preStudy?.nextReviewAt);
        const overdueDays = Number.isFinite(nextReviewAt)
            ? Math.max(0, Math.round((startOfLocalDay(now) - startOfLocalDay(nextReviewAt)) / 86400000))
            : null;
        return {
            id: ADAPTIVE_PRACTICE_EXPERIMENT_ID,
            arm: entry?._experimentArm || adaptivePracticeExperimentArm(entry?.key, direction),
            eligible: extra.eligible === true,
            weaknessScore: extra.weaknessScore !== undefined ? extra.weaknessScore : weaknessScore(preStudy),
            overdueDays: extra.overdueDays !== undefined ? extra.overdueDays : overdueDays,
            wrongCount: Math.max(0, Number(preStudy?.wrongCount) || 0),
            sessionInitialCount: Number(session?.initialCount) || null,
            responseIndex: Number(session?.stats?.responses || 0) + 1,
            plannedGapCards: extra.plannedGapCards ?? null,
            actualGapCards: extra.actualGapCards ?? null,
            actualGapSec: extra.actualGapSec ?? null,
            practiceAttempt: extra.practiceAttempt ?? null,
            practiceSuccessStreak: extra.practiceSuccessStreak ?? null
        };
    }

    function buildDailyQueue(entries = getAllStudyEntries(), options = {}) {
        const srsOrder = options.srsOrder || uiState.srsOrder;
        const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
        const newLimit = options.newLimit !== undefined ? clampInteger(options.newLimit, 0, 200, uiState.newLimit) : uiState.newLimit;
        const active = dedupeEntries(entries).filter(entry => !studyView(entry.word, 'term', now).manualMastered);
        const reentryMode = typeof options.reentryMode === 'boolean' ? options.reentryMode : uiState.reentryMode === true;
        const reentryDailyLimit = options.reentryDailyLimit !== undefined
            ? clampInteger(options.reentryDailyLimit, 1, 200, DEFAULT_REENTRY_DAILY_LIMIT)
            : uiState.reentryDailyLimit;
        let due = sortDue(active.filter(entry => studyView(entry.word, 'term', now).due), srsOrder, now)
            .map(entry => ({ ...entry, _selectionReason: 'due' }));
        let reentryCount = 0;
        let reentryDeferredCount = 0;
        if (reentryMode) {
            const intakeKeys = new Set(Array.isArray(options.reentryIntakeKeys)
                ? options.reentryIntakeKeys.map(String)
                : reentryIntakeRecord(now).keys);
            let acceptedNew = 0;
            const kept = [];
            due.forEach(entry => {
                if (!isReentryCandidate(entry, now)) {
                    kept.push(entry);
                    return;
                }
                const alreadyIntaken = intakeKeys.has(String(entry.key));
                const allowance = Math.max(0, reentryDailyLimit - intakeKeys.size - acceptedNew);
                if (alreadyIntaken || allowance > 0) {
                    if (!alreadyIntaken) acceptedNew += 1;
                    reentryCount += 1;
                    kept.push({ ...entry, _reentryCandidate: true });
                } else {
                    reentryDeferredCount += 1;
                }
            });
            due = kept;
        }
        const waiting = active
            .filter(entry => studyView(entry.word, 'term', now).stepWaiting)
            .sort((a, b) => (readStudy(a.word).nextReviewAt || 0) - (readStudy(b.word).nextReviewAt || 0));
        const dueKeys = new Set(due.map(entry => entry.key));
        const waitingKeys = new Set(waiting.map(entry => entry.key));
        const fresh = active
            .filter(entry => studyView(entry.word, 'term', now).isNew && !dueKeys.has(entry.key) && !waitingKeys.has(entry.key))
            .slice(0, newLimit)
            .map(entry => ({ ...entry, _selectionReason: 'new' }));
        const combined = [...due, ...fresh];
        return {
            due,
            fresh,
            waiting,
            combined,
            reviewCount: due.length,
            newCount: fresh.length,
            waitingCount: waiting.length,
            reentryCount,
            reentryDeferredCount,
            nextWaitingDueAt: waiting.length ? (readStudy(waiting[0].word).nextReviewAt ?? null) : null
        };
    }

    function selectTodayEntries(limit = null) {
        const built = buildDailyQueue();
        const cap = limit !== null && limit !== undefined ? Math.max(1, Number(limit)) : (uiState.reviewLimit + uiState.newLimit);
        return built.combined.slice(0, cap);
    }

    function getTodayStudiedCount() {
        const todayStart = startOfLocalDay();
        const todayEnd = startOfNextLocalDay();
        const fromHistory = (studyHistoryCache || []).reduce((sum, item) => {
            const stamp = Number(item.completedAt || item.startedAt) || 0;
            if (stamp >= todayStart && stamp < todayEnd) {
                return sum + (Number(item.uniqueCount) || Number(item.stats?.responses) || 0);
            }
            return sum;
        }, 0);
        const activeCount = session ? (session.answeredUnique?.size || 0) : 0;
        return fromHistory + activeCount;
    }

    function cloneStudy(value) {
        if (!value || typeof value !== 'object') return value;
        try { return JSON.parse(JSON.stringify(value)); } catch (_) { return { ...value }; }
    }

    function scheduleSave() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
            saveTimer = null;
            try {
                const result = typeof saveToDB === 'function' ? saveToDB() : null;
                if (result && typeof result.catch === 'function') result.catch(error => console.error('Study save failed', error));
            } catch (error) {
                console.error('Study save failed', error);
            }
        }, 180);
    }

    function flushSave() {
        clearTimeout(saveTimer);
        saveTimer = null;
        try {
            const result = typeof saveToDB === 'function' ? saveToDB() : null;
            if (result && typeof result.catch === 'function') result.catch(error => console.error('Study save failed', error));
        } catch (error) {
            console.error('Study save failed', error);
        }
    }

    function applyStudyResult(entry, result) {
        const word = entry.word;
        const isReverse = session?.direction === 'meaning';
        const studyMode = isReverse ? 'meaning' : 'term';
        const study = ensureStudy(word, studyMode);
        const timestamp = Date.now();
        const previousNextReviewAt = study.nextReviewAt;
        const wasDueBeforeAnswer = previousNextReviewAt !== null
            && previousNextReviewAt < startOfNextLocalDay(timestamp);
        const firstEvaluation = !session.evaluated.has(entry.key);
        const previousLevel = study.level;
        const previousSessionCount = study.sessionCount;
        const wasPreviouslyLearned = previousLevel > 0 || (!isReverse && !!word.memorized) || study.firstKnownCount > 0;
        const manualMasteredBeforeAnswer = !isReverse && !!study.manualMasteredAt && !!word.memorized;
        const attempt = sessionAttemptState(entry.key);

        if (!isReverse && result === 'wrong' && study.manualMasteredAt) {
            study.manualMasteredAt = null;
            word.memorized = false;
        }

        const preAnswerStudy = { ...study, fsrs: study.fsrs ? { ...study.fsrs } : null };

        attempt.responses += 1;
        attempt[result] += 1;
        if (!attempt.firstResult) attempt.firstResult = result;

        study.seenCount += 1;
        if (result === 'known') study.knownCount += 1;
        if (result === 'unsure') study.unsureCount += 1;
        if (result === 'wrong') study.wrongCount += 1;
        study.lastResult = result;
        study.lastStudiedAt = timestamp;

        let promoted = false;
        let demoted = false;
        let lapse = false;
        let fsrsSchedule = null;
        const fsrsBridge = typeof window !== 'undefined' ? window.SmartReaderFsrs : null;
        if (fsrsBridge?.isAvailable?.()) {
            const rawPreScheduled = preAnswerStudy.fsrs?.scheduledDays;
            const preScheduledDays = (rawPreScheduled !== null && rawPreScheduled !== undefined && rawPreScheduled !== '' && Number.isFinite(Number(rawPreScheduled)))
                ? Number(rawPreScheduled)
                : (Number(preAnswerStudy.intervalDays) || null);
            fsrsSchedule = fsrsBridge.scheduleAnswer(word, preAnswerStudy, result, timestamp, studyMode);
            if (fsrsSchedule) {
                fsrsSchedule.preScheduledDays = preScheduledDays;
                study.fsrs = fsrsSchedule.nextFsrs;
                study.level = fsrsSchedule.derivedLevel;
                study.difficultyScore = fsrsSchedule.derivedDifficultyScore;
                study.intervalDays = fsrsSchedule.intervalDays;
                study.nextReviewAt = fsrsSchedule.nextReviewAt;
                if (firstEvaluation) {
                    session.evaluated.add(entry.key);
                    study.sessionCount += 1;
                    study.firstResponseCount += 1;
                    study.lastReviewResult = result;
                    study.lastReviewAt = timestamp;
                    study.lastSessionFirstResult = result;
                    if (result === 'known') {
                        study.firstKnownCount += 1;
                        study.correctStreak += 1;
                    } else {
                        study.correctStreak = 0;
                        if (result === 'wrong' && wasPreviouslyLearned) {
                            lapse = true;
                            study.lapseCount += 1;
                        }
                    }
                }
                if (!isReverse) {
                    word.memorized = manualMasteredBeforeAnswer && result !== 'wrong'
                        ? true
                        : fsrsSchedule.autoMastered;
                    window.SmartReaderChinese?.normalizeLearning(word, entry.article);
                }
                promoted = study.level > previousLevel;
                demoted = study.level < previousLevel;
            }
        } else if (firstEvaluation) {
            session.evaluated.add(entry.key);
            study.sessionCount += 1;
            study.firstResponseCount += 1;
            study.lastReviewResult = result;
            study.lastReviewAt = timestamp;
            study.lastSessionFirstResult = result;

            if (result === 'known') {
                study.firstKnownCount += 1;
                study.correctStreak += 1;
                const firstEverKnown = previousSessionCount === 0 && previousLevel === 0 && (isReverse || !word.memorized);
                study.level = firstEverKnown ? 2 : Math.min(6, study.level + 1);
                adjustDifficulty(study, firstEverKnown ? -18 : -9);
                study.intervalDays = adaptiveIntervalDays(study.level, study.difficultyScore, previousLevel >= 6 ? study.intervalDays : 0);
                study.nextReviewAt = localDayAfter(study.intervalDays, timestamp);
            } else if (result === 'unsure') {
                study.correctStreak = 0;
                adjustDifficulty(study, 8);
                study.intervalDays = 1;
                study.nextReviewAt = localDayAfter(1, timestamp);
            } else {
                study.correctStreak = 0;
                lapse = wasPreviouslyLearned;
                if (lapse) {
                    study.lapseCount += 1;
                    adjustDifficulty(study, 10);
                }
                adjustDifficulty(study, 15);
                study.level = study.level >= 4 ? 2 : Math.max(0, study.level - 1);
                study.intervalDays = 1;
                study.nextReviewAt = localDayAfter(1, timestamp);
            }

            if (!isReverse) {
                word.memorized = manualMasteredBeforeAnswer && result !== 'wrong'
                    ? true
                    : study.level >= 4;
                // SRS updates the schedule without overwriting individual learning flags.
                window.SmartReaderChinese?.normalizeLearning(word, entry.article);
            }
            promoted = study.level > previousLevel;
            demoted = study.level < previousLevel;
        } else {
            if (result === 'wrong') adjustDifficulty(study, 6);
            else if (result === 'unsure') adjustDifficulty(study, 3);
            else if (result === 'known' && wasDueBeforeAnswer) {
                study.intervalDays = Math.max(1, study.intervalDays || 1);
                study.nextReviewAt = localDayAfter(study.intervalDays, timestamp);
            }
        }

        study.lastSessionAttempts = attempt.responses;
        study.lastSessionWrongCount = attempt.wrong;
        study.lastSessionUnsureCount = attempt.unsure;
        if (result === 'known') study.lastSessionCompletedAt = timestamp;

        if (isReverse) word.reverseStudy = study;
        else word.study = study;
        return { firstEvaluation, previousLevel, nextLevel: study.level, promoted, demoted, lapse, fsrsSchedule };
    }

    function sessionSnapshot(entry) {
        const word = entry.word;
        return {
            entry,
            hadStudy: Object.prototype.hasOwnProperty.call(word, 'study'),
            study: cloneStudy(word.study),
            hadReverseStudy: Object.prototype.hasOwnProperty.call(word, 'reverseStudy'),
            reverseStudy: cloneStudy(word.reverseStudy),
            memorized: !!word.memorized,
            sessionState: {
                queue: [...session.queue],
                nextRound: [...session.nextRound],
                waitingSteps: (session.waitingSteps || []).map(item => ({ ...item, entry: { ...item.entry } })),
                index: session.index,
                round: session.round,
                finished: session.finished,
                stats: { ...session.stats },
                evaluated: [...session.evaluated],
                answeredUnique: [...session.answeredUnique],
                attempts: Array.from(session.attempts.entries()).map(([key, value]) => [key, { ...value }]),
                careCandidates: (session.careCandidates || []).map(item => ({ ...item }))
            }
        };
    }

    function restoreSnapshot(snapshot) {
        if (!snapshot || !session) return;
        if (snapshot.hadStudy) snapshot.entry.word.study = cloneStudy(snapshot.study);
        else delete snapshot.entry.word.study;
        if (snapshot.hadReverseStudy) snapshot.entry.word.reverseStudy = cloneStudy(snapshot.reverseStudy);
        else delete snapshot.entry.word.reverseStudy;
        snapshot.entry.word.memorized = snapshot.memorized;
        session.queue = [...snapshot.sessionState.queue];
        session.nextRound = [...snapshot.sessionState.nextRound];
        session.waitingSteps = (snapshot.sessionState.waitingSteps || []).map(item => ({ ...item, entry: { ...item.entry } }));
        session.index = snapshot.sessionState.index;
        session.round = snapshot.sessionState.round;
        session.finished = snapshot.sessionState.finished;
        session.stats = { ...snapshot.sessionState.stats };
        session.evaluated = new Set(snapshot.sessionState.evaluated);
        session.answeredUnique = new Set(snapshot.sessionState.answeredUnique);
        session.attempts = new Map((snapshot.sessionState.attempts || []).map(([key, value]) => [key, { ...value }]));
        session.careCandidates = (snapshot.sessionState.careCandidates || []).map(item => ({ ...item }));
        scheduleSave();
    }

    function promoteReadyWaitingSteps(now = Date.now()) {
        if (!session || !Array.isArray(session.waitingSteps) || !session.waitingSteps.length) return 0;
        const ready = [];
        const stillWaiting = [];
        session.waitingSteps.forEach(item => {
            if (!item?.entry) return;
            if ((Number(item.dueAt) || 0) <= now) ready.push(item);
            else stillWaiting.push(item);
        });
        if (!ready.length) return 0;
        ready.sort((a, b) => (Number(a.dueAt) || 0) - (Number(b.dueAt) || 0));
        session.waitingSteps = stillWaiting;
        const upcomingKeys = new Set(session.queue.slice(session.index).map(item => item?.key));
        const toInsert = ready
            .filter(item => item.entry.key && !upcomingKeys.has(item.entry.key))
            .map(item => {
                upcomingKeys.add(item.entry.key);
                return { ...item.entry, _requeued: true };
            });
        if (toInsert.length) {
            session.queue.splice(session.index, 0, ...toInsert);
            session.finished = false;
        }
        return toInsert.length;
    }

    function resumeWaitingSteps(includePending = false) {
        if (!session || !Array.isArray(session.waitingSteps) || !session.waitingSteps.length) return false;
        clearStepWaitTimer();
        if (includePending) {
            const pending = [...session.waitingSteps]
                .filter(item => item?.entry)
                .sort((a, b) => (Number(a.dueAt) || 0) - (Number(b.dueAt) || 0));
            const upcomingKeys = new Set(session.queue.slice(session.index).map(item => item?.key));
            const toInsert = pending
                .filter(item => item.entry.key && !upcomingKeys.has(item.entry.key))
                .map(item => {
                    upcomingKeys.add(item.entry.key);
                    return { ...item.entry, _requeued: true };
                });
            session.waitingSteps = [];
            if (!toInsert.length) return false;
            session.queue.splice(session.index, 0, ...toInsert);
            session.finished = false;
        } else {
            const promoted = promoteReadyWaitingSteps(Date.now());
            if (!promoted) return false;
        }
        renderSession();
        return true;
    }

    function addCareCandidate(entry) {
        if (!Array.isArray(session.careCandidates)) session.careCandidates = [];
        if (!session.careCandidates.some(item => item.key === entry.key)) {
            session.careCandidates.push({ ...entry });
        }
    }

    function deferReentryToTomorrow(entry, now = Date.now()) {
        const study = ensureStudy(entry.word, session.direction === 'meaning' ? 'meaning' : 'term');
        const dueAt = localDayAfter(1, now);
        study.nextReviewAt = dueAt;
        study.intervalDays = 1;
        if (study.fsrs) {
            study.fsrs = { ...study.fsrs, dueAt, scheduledDays: 1 };
        }
        addCareCandidate(entry);
        return dueAt;
    }

    function scheduleReentryConfirmation(entry, answerNow, result) {
        const dueAt = answerNow + 10 * 60000;
        const study = ensureStudy(entry.word, session.direction === 'meaning' ? 'meaning' : 'term');
        study.nextReviewAt = dueAt;
        if (study.fsrs) study.fsrs = { ...study.fsrs, dueAt, scheduledDays: 0 };
        if (!Array.isArray(session.waitingSteps)) session.waitingSteps = [];
        session.waitingSteps = session.waitingSteps.filter(item => item?.entry?.key !== entry.key);
        session.waitingSteps.push({
            entry: { ...entry, _requeued: true, _reentryPractice: false, _reentryConfirmation: true, _stepDueAt: dueAt },
            dueAt,
            result
        });
        session.waitingSteps.sort((a, b) => (Number(a.dueAt) || 0) - (Number(b.dueAt) || 0));
        return dueAt;
    }

    function insertReentryPractice(entry, practiceAttempt, options = {}) {
        const upcoming = session.queue.slice(session.index + 1).filter(item => item.key !== entry.key);
        if (!upcoming.length) return false;
        const plannedGapCards = clampInteger(options.plannedGapCards, 1, 50, 4);
        const insertAt = session.index + 1 + Math.min(plannedGapCards, upcoming.length);
        session.queue.splice(insertAt, 0, {
            ...entry,
            _requeued: true,
            _reentryPractice: true,
            _practiceAttempt: practiceAttempt,
            _practiceGapCards: plannedGapCards,
            _practiceSuccessStreak: clampInteger(options.successStreak, 0, 20, 0),
            _practiceScheduledAfterResponses: Number(session.stats?.responses) || 0,
            _practicePreviousAnswerAt: Number(options.previousAnswerAt) || Date.now(),
            _experimentArm: options.experimentArm || entry._experimentArm || null,
            _experimentWeaknessScore: options.weaknessScore ?? entry._experimentWeaknessScore ?? null,
            _experimentOverdueDays: options.overdueDays ?? entry._experimentOverdueDays ?? null,
            _selectionReason: 'retry'
        });
        return true;
    }

    function answerReentryPractice(entry, result, snapshot, answerNow, answerTimeMs, deferRender) {
        if (result === 'unsure') return null;
        const preStudy = readStudy(entry.word, session.direction === 'meaning' ? 'meaning' : 'term');
        const attempt = sessionAttemptState(entry.key);
        attempt.responses += 1;
        attempt[result] += 1;
        if (!attempt.firstResult) attempt.firstResult = result;
        const actualGapCards = Math.max(0, (Number(session.stats?.responses) || 0) - (Number(entry._practiceScheduledAfterResponses) || 0));
        const actualGapSec = entry._practicePreviousAnswerAt
            ? Math.max(0, Math.round((answerNow - Number(entry._practicePreviousAnswerAt)) / 1000))
            : null;
        const experiment = experimentContext(entry, preStudy, answerNow, {
            eligible: true,
            weaknessScore: entry._experimentWeaknessScore ?? undefined,
            overdueDays: entry._experimentOverdueDays ?? undefined,
            plannedGapCards: entry._practiceGapCards ?? null,
            actualGapCards,
            actualGapSec,
            practiceAttempt: Number(entry._practiceAttempt) || null,
            practiceSuccessStreak: Number(entry._practiceSuccessStreak) || 0
        });

        if (uiState.recordReviewEvents !== false && typeof window !== 'undefined' && window.SmartReaderReviewEvents?.recordEvent) {
            const eventId = `${answerNow}-${Math.random().toString(36).slice(2, 8)}`;
            snapshot.reviewEventId = eventId;
            snapshot.reviewEventTimestamp = answerNow;
            void window.SmartReaderReviewEvents.recordEvent({
                eventId,
                timestamp: answerNow,
                wordKey: entry.key,
                direction: session.direction === 'meaning' ? 'meaning' : 'term',
                rating: result === 'wrong' ? 1 : 3,
                result,
                selectionReason: 'retry',
                sessionId: session.id || null,
                attemptIndex: attempt.responses,
                phase: 'practice',
                isCanonical: false,
                experiment,
                preState: {
                    state: preStudy.fsrs?.state ?? 3,
                    stability: preStudy.fsrs?.stability ?? (Number(preStudy.intervalDays) || 0),
                    difficulty: preStudy.fsrs?.difficulty ?? 5.05,
                    reps: preStudy.fsrs?.reps ?? preStudy.sessionCount,
                    lapses: preStudy.fsrs?.lapses ?? preStudy.lapseCount,
                    lastReviewAt: preStudy.lastReviewAt,
                    nextReviewAt: preStudy.nextReviewAt
                },
                scheduledDays: preStudy.fsrs?.scheduledDays ?? null,
                answerTimeMs
            }, true);
        }

        session.history.push(snapshot);
        if (session.history.length > 30) session.history.shift();
        session.answeredUnique.add(entry.key);
        session.stats.responses += 1;
        session.stats[result] += 1;
        if (!Array.isArray(session.waitingSteps)) session.waitingSteps = [];
        session.waitingSteps = session.waitingSteps.filter(item => item?.entry?.key !== entry.key);

        const isAdaptiveExperiment = uiState.adaptivePracticeExperiment && entry._experimentArm === 'adaptive';
        const nextGap = isAdaptiveExperiment
            ? adaptivePracticeNextGap(entry._practiceGapCards, result)
            : (result === 'known' ? null : 4);
        const maxPracticeAttempts = isAdaptiveExperiment ? ADAPTIVE_PRACTICE_MAX_ATTEMPTS : 2;
        if (result === 'known' && (nextGap === null || Number(entry._practiceAttempt) >= maxPracticeAttempts)) {
            scheduleReentryConfirmation(entry, answerNow, result);
        } else if (Number(entry._practiceAttempt) < maxPracticeAttempts && insertReentryPractice(entry, Number(entry._practiceAttempt) + 1, {
            plannedGapCards: nextGap,
            successStreak: result === 'known' ? (Number(entry._practiceSuccessStreak) || 0) + 1 : 0,
            previousAnswerAt: answerNow,
            experimentArm: entry._experimentArm,
            weaknessScore: entry._experimentWeaknessScore,
            overdueDays: entry._experimentOverdueDays
        })) {
            // Adaptive practice expands after success and contracts after failure.
        } else if (isAdaptiveExperiment && Number(entry._practiceAttempt) < maxPracticeAttempts) {
            // No cards remain to create the planned gap. Use the same
            // 10-minute confirmation as the control arm instead of
            // deferring only adaptive words to tomorrow.
            scheduleReentryConfirmation(entry, answerNow, result);
        } else {
            deferReentryToTomorrow(entry, answerNow);
        }

        if (result !== 'known' && !session.nextRound.some(item => item.key === entry.key)) {
            session.nextRound.push(entry);
        }
        session.index += 1;
        promoteReadyWaitingSteps(answerNow);
        if (session.index >= session.queue.length) session.finished = true;
        scheduleSave();
        if (!deferRender) {
            refreshStudySurfaces();
            renderSession();
        }
        return { practice: true, firstEvaluation: false, fsrsSchedule: null };
    }

    function answerCurrent(result, { deferRender = false } = {}) {
        if (!session || session.finished || !session.queue[session.index]) return;
        const entry = session.queue[session.index];
        const snapshot = sessionSnapshot(entry);
        const answerNow = Date.now();
        const answerTimeMs = session.cardShownAt ? Math.max(0, answerNow - session.cardShownAt) : 0;
        if (entry._reentryPractice) {
            return answerReentryPractice(entry, result, snapshot, answerNow, answerTimeMs, deferRender);
        }
        const preStudy = readStudy(entry.word, session.direction === 'meaning' ? 'meaning' : 'term');
        const experimentDirection = session.direction === 'meaning' ? 'meaning' : 'term';
        const experimentArm = uiState.adaptivePracticeExperiment
            ? (entry._experimentArm || adaptivePracticeExperimentArm(entry.key, experimentDirection))
            : null;
        const experimentWeaknessScore = entry._experimentWeaknessScore ?? weaknessScore(preStudy);
        const experimentOverdueDays = entry._experimentOverdueDays ?? (preStudy.nextReviewAt !== null
            ? Math.max(0, Math.round((startOfLocalDay(answerNow) - startOfLocalDay(preStudy.nextReviewAt)) / 86400000))
            : null);
        const experimentEligible = !!uiState.adaptivePracticeExperiment
            && !entry._requeued
            && Number(preStudy.fsrs?.state ?? (preStudy.seenCount > 0 ? 2 : 0)) === 2
            && preStudy.nextReviewAt !== null
            && preStudy.nextReviewAt < startOfNextLocalDay(answerNow);
        const experiment = experimentContext({ ...entry, _experimentArm: experimentArm }, preStudy, answerNow, {
            eligible: experimentEligible,
            weaknessScore: experimentWeaknessScore,
            overdueDays: experimentOverdueDays,
            plannedGapCards: experimentEligible && experimentArm === 'adaptive' && result === 'wrong'
                ? adaptivePracticeInitialGap(experimentWeaknessScore)
                : null
        });
        const effect = applyStudyResult(entry, result);
        if (uiState.recordReviewEvents !== false && typeof window !== 'undefined' && window.SmartReaderReviewEvents?.recordEvent) {
            const eventId = `${answerNow}-${Math.random().toString(36).slice(2, 8)}`;
            snapshot.reviewEventId = eventId;
            snapshot.reviewEventTimestamp = answerNow;
            const fsrsInfo = effect.fsrsSchedule;
            const preFsrs = fsrsInfo?.preFsrs || {
                state: preStudy.fsrs?.state ?? (preStudy.seenCount > 0 ? 2 : 0),
                stability: preStudy.fsrs?.stability ?? (Number(preStudy.intervalDays) || 0),
                difficulty: preStudy.fsrs?.difficulty ?? 5.05,
                reps: preStudy.fsrs?.reps ?? preStudy.sessionCount,
                lapses: preStudy.fsrs?.lapses ?? preStudy.lapseCount,
                lastReviewAt: preStudy.lastReviewAt,
                nextReviewAt: preStudy.nextReviewAt
            };
            const attemptIndex = Math.max(1, Number(session.attempts?.get(entry.key)?.responses) || 1);
            const preStateValue = Number(preFsrs.state);
            const phase = (preStateValue === 1 || preStateValue === 3)
                ? 'confirmation'
                : ((entry._requeued || attemptIndex > 1) ? 'practice' : 'initial');
            const selectionReason = entry._requeued
                ? 'retry'
                : (entry._selectionReason
                    || session.selectionReason
                    || (preStudy.nextReviewAt !== null ? 'due' : 'new'));
            void window.SmartReaderReviewEvents.recordEvent({
                eventId,
                timestamp: answerNow,
                wordKey: entry.key,
                direction: session.direction === 'meaning' ? 'meaning' : 'term',
                rating: fsrsInfo?.rating || (result === 'wrong' ? 1 : result === 'unsure' ? 2 : 3),
                result,
                selectionReason,
                sessionId: session.id || null,
                attemptIndex,
                phase,
                isCanonical: phase !== 'practice',
                experiment,
                fsrsVersion: fsrsInfo?.fsrsVersion || 'FSRS-6.0',
                fsrsParamsId: fsrsInfo?.fsrsParamsId || 'fsrs-6-default-r90',
                preState: { ...preFsrs, nextReviewAt: preStudy.nextReviewAt },
                scheduledDays: fsrsInfo ? fsrsInfo.preScheduledDays : (preStudy.intervalDays || null),
                answerTimeMs
            }, true);
        }
        session.history.push(snapshot);
        if (session.history.length > 30) session.history.shift();
        session.answeredUnique.add(entry.key);
        session.stats.responses += 1;
        session.stats[result] += 1;
        if (effect.promoted) session.stats.promoted += 1;
        if (effect.demoted) session.stats.demoted += 1;
        if (effect.lapse) session.stats.lapses += 1;

        if (!Array.isArray(session.waitingSteps)) session.waitingSteps = [];
        session.waitingSteps = session.waitingSteps.filter(item => item?.entry?.key !== entry.key);
        if (experimentEligible && experimentArm === 'adaptive' && result === 'wrong') {
            if (!insertReentryPractice(entry, 1, {
                plannedGapCards: adaptivePracticeInitialGap(experimentWeaknessScore),
                successStreak: 0,
                previousAnswerAt: answerNow,
                experimentArm,
                weaknessScore: experimentWeaknessScore,
                overdueDays: experimentOverdueDays
            })) {
                // Session-end words cannot get a card gap; keep them on the
                // control arm's 10-minute confirmation rather than tomorrow.
                scheduleReentryConfirmation({
                    ...entry,
                    _experimentArm: experimentArm,
                    _experimentWeaknessScore: experimentWeaknessScore,
                    _experimentOverdueDays: experimentOverdueDays
                }, answerNow, result);
            }
        } else if (uiState.adaptivePracticeExperiment && entry._reentryConfirmation && entry._experimentArm === 'adaptive' && result === 'wrong') {
            deferReentryToTomorrow(entry, answerNow);
        } else if (!uiState.adaptivePracticeExperiment && uiState.reentryMode && entry._reentryCandidate && result === 'wrong' && !entry._requeued) {
            if (!insertReentryPractice(entry, 1)) deferReentryToTomorrow(entry, answerNow);
        } else if (!uiState.adaptivePracticeExperiment && uiState.reentryMode && entry._reentryConfirmation && result === 'wrong') {
            deferReentryToTomorrow(entry, answerNow);
        } else if (effect.fsrsSchedule?.isIntraDayStep) {
            if (result !== 'wrong' || uiState.autoRequeueWrong) {
                session.waitingSteps.push({
                    entry: { ...entry, _requeued: true, _stepDueAt: effect.fsrsSchedule.nextReviewAt },
                    dueAt: effect.fsrsSchedule.nextReviewAt,
                    result
                });
                session.waitingSteps.sort((a, b) => (Number(a.dueAt) || 0) - (Number(b.dueAt) || 0));
            }
        } else if (result === 'wrong' && uiState.autoRequeueWrong) {
            const upcoming = session.queue.slice(session.index + 1);
            if (!upcoming.some(item => item.key === entry.key)) {
                session.queue.push({ ...entry, _requeued: true });
            }
        }

        if (result !== 'known' && !session.nextRound.some(item => item.key === entry.key)) {
            session.nextRound.push(entry);
        }

        session.index += 1;
        promoteReadyWaitingSteps(answerNow);
        if (session.index >= session.queue.length) {
            session.finished = true;
        }

        scheduleSave();
        if (!deferRender) {
            refreshStudySurfaces();
            renderSession();
        }
        return effect;
    }

    function markCurrentMastered() {
        const entry = currentSessionEntry();
        if (!entry || !session || pendingCommit) return;
        session.history.push(sessionSnapshot(entry));
        if (session.history.length > 30) session.history.shift();
        const study = ensureStudy(entry.word);
        study.manualMasteredAt = Date.now();
        study.suspended = false;
        study.suspendedAt = null;
        entry.word.memorized = true;
        if (window.SmartReaderLearningTargets?.managed(entry.word)) {
            window.SmartReaderChinese?.setAllLearning?.(entry.word, true, entry.article);
        }
        session.answeredUnique.add(entry.key);
        session.index += 1;
        if (session.index >= session.queue.length) {
            session.finished = true;
        }
        scheduleSave();
        refreshStudySurfaces();
        renderSession();
    }

    function openCurrentArticle() {
        openEntryArticle(currentSessionEntry());
    }

    function undoLast() {
        if (!session) return;

        clearStepWaitTimer();
        if (pendingCommit) {
            clearTimeout(pendingCommit.timerId);
            pendingCommit = null;
        }

        if (!session.history.length) {
            resetCardPosition(document.getElementById('study-flashcard'));
            renderSessionHeader();
            return;
        }
        const snapshot = session.history.pop();
        if (snapshot?.reviewEventId && typeof window !== 'undefined' && window.SmartReaderReviewEvents?.markUndone) {
            void window.SmartReaderReviewEvents.markUndone(snapshot.reviewEventId, snapshot.reviewEventTimestamp);
        }
        restoreSnapshot(snapshot);
        renderSession();
        refreshStudySurfaces();
    }

    function closeSession(force = false) {
        if (!session) return;
        if (!force && !session.finished && session.stats.responses > 0) {
            if (!window.confirm('学習を途中で終了しますか？ここまでの結果は保存されます。')) return;
        }
        clearStepWaitTimer();
        if (pendingCommit) {
            clearTimeout(pendingCommit.timerId);
            pendingCommit = null;
        }
        stopAutoplay();
        closeSessionSettingsSheet();
        clearAnswerFeedback();
        syncSessionStreak(0);
        setSummaryLayoutMode(false);
        flushSave();
        void recordStudySession(session);
        if (typeof window !== 'undefined' && window.SmartReaderReviewEvents?.flush) {
            void window.SmartReaderReviewEvents.flush();
        }
        session = null;
        const overlay = document.getElementById('study-session-overlay');
        if (overlay) overlay.classList.remove('show');
        document.body.classList.remove('study-session-open');
        refreshStudySurfaces();
    }

    function currentSessionEntry() {
        return session && !session.finished ? session.queue[session.index] || null : null;
    }

    function currentWordText() {
        const entry = currentSessionEntry();
        const word = entry?.word || {};
        const surface = String(word.surfaceText || '').trim();
        return String(word.word || '').trim() || surface || '';
    }

    function currentVisibleCardText() {
        const card = document.getElementById('study-flashcard');
        if (!card) return '';
        const selector = card.classList.contains('flipped') ? '.study-card-back' : '.study-card-front';
        const face = card.querySelector(selector);
        return String(face?.innerText || face?.textContent || '').trim();
    }

    function fallbackCopyText(text) {
        try {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'fixed';
            textarea.style.left = '-9999px';
            document.body.appendChild(textarea);
            textarea.select();
            textarea.setSelectionRange(0, textarea.value.length);
            const copied = document.execCommand('copy');
            textarea.remove();
            return copied;
        } catch (_) {
            return false;
        }
    }

    async function copyCurrentCard(button) {
        const text = currentVisibleCardText();
        if (!text) return;
        let copied = false;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                copied = true;
            }
        } catch (_) {}
        if (!copied) copied = fallbackCopyText(text);

        if (button && copied) {
            button.innerHTML = SVG_ICONS.checkSmall;
            button.setAttribute('aria-label', 'コピーしました');
            window.setTimeout(() => {
                if (!button.isConnected) return;
                button.innerHTML = SVG_ICONS.copy;
                button.setAttribute('aria-label', '表示中のカード内容をコピー');
            }, 900);
        }
    }

    function speakText(text, lang = 'en-US', rate = 0.9, onEnd = null) {
        const cleaned = String(text || '').trim();
        if (!cleaned || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
            if (typeof onEnd === 'function') onEnd();
            return false;
        }
        try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(cleaned);
            utterance.lang = lang;
            utterance.rate = rate;
            if (typeof onEnd === 'function') {
                let done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    onEnd();
                };
                utterance.onend = finish;
                utterance.onerror = finish;
                window.setTimeout(finish, Math.max(2500, Math.min(12000, cleaned.length * 140)));
            }
            window.speechSynthesis.speak(utterance);
            return true;
        } catch (_) {
            if (typeof onEnd === 'function') onEnd();
            return false;
        }
    }

    function speakCurrentWord(onEnd = null) {
        return speakText(currentWordText(), 'en-US', 0.9, onEnd);
    }

    function speakCurrentMeaning(onEnd = null) {
        const entry = currentSessionEntry();
        const meaning = entry?.word ? resolveStudySenseDisplay(entry.word).meaning : '';
        return speakText(meaning, 'ja-JP', 1.0, onEnd);
    }

    function speakForCardFace(isFlipped, onEnd = null) {
        const isReverse = session?.direction === 'meaning';
        if (!isFlipped) {
            if (!isReverse && uiState.autoSpeakTerm) return speakCurrentWord(onEnd);
            if (isReverse && uiState.autoSpeakMeaning) return speakCurrentMeaning(onEnd);
        } else {
            if (isReverse && uiState.autoSpeakTerm) return speakCurrentWord(onEnd);
            if (!isReverse && uiState.autoSpeakMeaning) return speakCurrentMeaning(onEnd);
        }
        if (typeof onEnd === 'function') onEnd();
        return false;
    }

    function releaseWakeLock() {
        try {
            autoplayState.wakeLock?.release?.();
        } catch (_) {}
        autoplayState.wakeLock = null;
    }

    function requestWakeLock() {
        try {
            if (navigator.wakeLock?.request && !autoplayState.wakeLock) {
                navigator.wakeLock.request('screen').then(lock => {
                    autoplayState.wakeLock = lock;
                    lock?.addEventListener?.('release', () => { autoplayState.wakeLock = null; });
                }).catch(() => {});
            }
        } catch (_) {}
    }

    function stopAutoplay() {
        autoplayState.active = false;
        autoplayState.token += 1;
        if (autoplayState.timer) {
            clearTimeout(autoplayState.timer);
            autoplayState.timer = null;
        }
        try { window.speechSynthesis?.cancel?.(); } catch (_) {}
        releaseWakeLock();
        updateAutoplayControls();
    }

    function updateAutoplayControls() {
        const btn = document.getElementById('study-session-autoplay');
        if (btn) {
            btn.classList.toggle('is-active', autoplayState.active);
            btn.setAttribute('aria-pressed', String(autoplayState.active));
            btn.setAttribute('aria-label', autoplayState.active ? '聞き流しを一時停止' : '聞き流し自動再生');
            btn.title = autoplayState.active ? '聞き流しを一時停止' : '聞き流し自動再生';
            btn.innerHTML = autoplayState.active ? SVG_ICONS.pause : SVG_ICONS.play;
        }
        const bar = document.getElementById('study-autoplay-bar');
        const touch = document.querySelector('.study-touch-actions');
        if (bar) bar.hidden = !autoplayState.active;
        if (touch) touch.hidden = autoplayState.active;
        const toggle = document.getElementById('study-ss-autoplay');
        if (toggle) toggle.checked = autoplayState.active;
    }

    function scheduleAutoplayStep() {
        if (!autoplayState.active || !session || session.finished) {
            stopAutoplay();
            return;
        }
        if (autoplayState.timer) {
            clearTimeout(autoplayState.timer);
            autoplayState.timer = null;
        }
        const token = ++autoplayState.token;
        const delayMs = (uiState.autoplayDelaySec || 3) * 1000;
        const card = document.getElementById('study-flashcard');
        if (!card) return;
        const isFlipped = card.classList.contains('flipped');

        if (!isFlipped) {
            speakForCardFace(false, () => {
                if (!autoplayState.active || autoplayState.token !== token) return;
                autoplayState.timer = window.setTimeout(() => {
                    if (!autoplayState.active || autoplayState.token !== token) return;
                    const currentCard = document.getElementById('study-flashcard');
                    if (currentCard && !currentCard.classList.contains('flipped')) {
                        currentCard.classList.add('flipped');
                    }
                    speakForCardFace(true, () => {
                        if (!autoplayState.active || autoplayState.token !== token) return;
                        autoplayState.timer = window.setTimeout(() => {
                            if (!autoplayState.active || autoplayState.token !== token) return;
                            stepAutoplayCard(1);
                        }, 1800);
                    });
                }, delayMs);
            });
        } else {
            speakForCardFace(true, () => {
                if (!autoplayState.active || autoplayState.token !== token) return;
                autoplayState.timer = window.setTimeout(() => {
                    if (!autoplayState.active || autoplayState.token !== token) return;
                    stepAutoplayCard(1);
                }, 1800);
            });
        }
    }

    function stepAutoplayCard(delta) {
        if (!session || session.finished) return;
        if (autoplayState.timer) {
            clearTimeout(autoplayState.timer);
            autoplayState.timer = null;
        }
        try { window.speechSynthesis?.cancel?.(); } catch (_) {}
        const nextIndex = session.index + delta;
        if (nextIndex < 0) return;
        if (nextIndex >= session.queue.length) {
            stopAutoplay();
            session.finished = true;
            renderSession();
            return;
        }
        session.index = nextIndex;
        renderSession();
    }

    function toggleAutoplay(forceState = null) {
        const next = forceState === null ? !autoplayState.active : !!forceState;
        if (next === autoplayState.active) {
            updateAutoplayControls();
            return;
        }
        if (!next) {
            stopAutoplay();
            return;
        }
        if (!session || session.finished) return;
        autoplayState.active = true;
        requestWakeLock();
        updateAutoplayControls();
        scheduleAutoplayStep();
    }

    function hasActiveTextSelection() {
        try {
            return !!window.getSelection?.().toString().trim();
        } catch (_) {
            return false;
        }
    }

    function isCardControlTarget(target) {
        return !!target?.closest?.('.study-card-corner-action, .study-card-back-action, .chinese-study-controls, button');
    }

    function renderCardContent(entry) {
        const word = entry.word || {};
        const isReverse = session?.direction === 'meaning';
        const view = studyView(word, isReverse ? 'meaning' : 'term');
        const study = view.study;
        const surface = String(word.surfaceText || '').trim();
        const wordText = String(word.word || '').trim() || surface || '—';
        const senseDisplay = resolveStudySenseDisplay(word);
        const meaning = senseDisplay.meaning || '意味未登録';
        const otherMeanings = senseDisplay.otherMeanings;
        const memo = String(word.memo || '').trim();
        const context = String(word.context || '').trim();
        const showContextFront = !!context && uiState.exampleMode === 'always' && !isReverse;
        const showContextBack = !!context && uiState.exampleMode !== 'none';
        const tags = Array.isArray(word.tags) ? word.tags.filter(Boolean) : [];
        const part = String(word.partOfSpeech || '').trim();
        if (session) session.cardShownAt = Date.now();
        const card = document.getElementById('study-flashcard');
        if (!card) return;
        card.classList.remove('flipped', 'is-committing');
        card.style.transform = '';
        card.style.removeProperty('--study-feedback-alpha');
        card.dataset.direction = '';
        card.dataset.cardFront = isReverse ? 'meaning' : 'term';

        const statusPill = entry._requeued
            ? '<span class="study-card-pill is-requeue">再出題</span>'
            : (isReverse
                ? '<span class="study-card-pill is-reverse">逆向き</span>'
                : (view.isNew ? '<span class="study-card-pill is-new">新規</span>' : ''));

        const front = card.querySelector('.study-card-front');
        const back = card.querySelector('.study-card-back');
        if (front) {
            if (isReverse) {
                front.innerHTML = `
                    ${statusPill}
                    <div class="study-card-front-body">
                        <div class="study-card-meaning-front study-card-selectable">${escapeHtml(meaning)}</div>
                        ${otherMeanings.length ? `<div class="study-card-other-meanings study-card-selectable">${otherMeanings.slice(0, 2).map(item => `<div>${escapeHtml(item)}</div>`).join('')}</div>` : ''}
                        ${(part || tags.length) ? `<div class="study-card-meta">${part ? `<span class="study-card-selectable">${escapeHtml(part)}</span>` : ''}${tags.slice(0, 3).map(tag => `<span class="study-card-selectable">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
                    </div>
                    <div class="study-card-tap-hint" aria-hidden="true">タップで用語を表示</div>
                `;
            } else {
                front.innerHTML = `
                    ${statusPill}
                    <div class="study-card-front-body">
                        <div class="study-card-word study-card-selectable">${escapeHtml(wordText)}</div>
                        ${surface && surface.toLocaleLowerCase() !== wordText.toLocaleLowerCase() ? `<div class="study-card-surface study-card-selectable">${escapeHtml(surface)}</div>` : ''}
                        ${(part || tags.length) ? `<div class="study-card-meta">${part ? `<span class="study-card-selectable">${escapeHtml(part)}</span>` : ''}${tags.slice(0, 3).map(tag => `<span class="study-card-selectable">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
                        ${showContextFront ? `<div class="study-card-context study-card-context-front study-card-selectable">${escapeHtml(context)}</div>` : ''}
                    </div>
                    <div class="study-card-tap-hint" aria-hidden="true">タップで答えを表示</div>
                `;
            }
        }
        if (back) {
            back.innerHTML = `
                ${statusPill}
                <div class="study-card-back-body">
                    <div class="study-card-back-word study-card-selectable">${escapeHtml(wordText)}</div>
                    <div class="study-card-meaning study-card-selectable">${escapeHtml(meaning)}</div>
                    ${otherMeanings.length ? `<div class="study-card-other-meanings study-card-selectable" aria-label="その他の意味">${otherMeanings.map(item => `<div>${escapeHtml(item)}</div>`).join('')}</div>` : ''}
                    ${memo ? `<div class="study-card-memo study-card-selectable">${escapeHtml(memo)}</div>` : ''}
                    ${showContextBack ? `<div class="study-card-context study-card-selectable">${escapeHtml(context)}</div>` : ''}
                    <div class="study-card-source study-card-selectable">${escapeHtml(entry.articleTitle)}${entry.chapterTitle ? ` / ${escapeHtml(entry.chapterTitle)}` : ''}</div>
                    <div class="study-card-studyline study-card-selectable">${isReverse ? '逆向き ' : ''}Lv.${study.level} · 苦手度 ${escapeHtml(difficultyLabel(study.difficultyScore))} · 次回 ${escapeHtml(formatShortDate(study.nextReviewAt))}</div>
                </div>
                <div class="study-card-back-actions">
                    <button type="button" class="study-card-back-action" data-study-open-article>${SVG_ICONS.article}<span>元記事を開く</span></button>
                    <button type="button" class="study-card-back-action" data-study-mark-mastered>${SVG_ICONS.checkSmall}<span>習得済み</span></button>
                </div>
            `;
        }
        if (back && window.SmartReaderLearningTargets?.managed(word)) {
            const body = back.querySelector('.study-card-back-body') || back;
            const help = document.createElement('p');
            help.className = 'chinese-study-help';
            help.textContent = '判定は単語全体の復習予定を更新します。習得は各項目でチェックします。';
            body.appendChild(help);
            window.SmartReaderChinese.attachStudyControls(body, word, entry.article, (target, learned) => {
                window.SmartReaderChinese.setLearning(word, target, learned, entry.article);
                const currentCard = document.getElementById('study-flashcard');
                const flipped = currentCard?.classList.contains('flipped');
                renderCardContent(entry);
                if (flipped) currentCard.classList.add('flipped');
                scheduleSave();
            });
        }
        back?.querySelector('[data-study-open-article]')?.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            openCurrentArticle();
        });
        back?.querySelector('[data-study-mark-mastered]')?.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            markCurrentMastered();
        });
    }

    function renderSessionHeader() {
        const entry = currentSessionEntry();
        const progress = document.getElementById('study-session-progress');
        const round = document.getElementById('study-session-round');
        const undo = document.getElementById('study-session-undo');
        const source = document.getElementById('study-session-source');
        const fill = document.getElementById('study-session-progress-fill');
        const total = session?.queue?.length || 1;
        const doneCount = session?.finished ? total : Math.min(session?.index || 0, total);
        if (progress) progress.textContent = session?.finished ? `${session.initialCount}語 完了` : `${Math.min(session.index + 1, total)} / ${total}`;
        if (round) round.textContent = session?.label || '';
        syncSessionStreak(session?.stats?.currentStreak || 0);
        if (undo) undo.disabled = !(session?.history.length || pendingCommit);
        if (source) source.textContent = entry ? `${entry.articleTitle}${entry.chapterTitle ? ` / ${entry.chapterTitle}` : ''}` : '';
        if (fill) fill.style.width = `${Math.min(100, Math.round((doneCount / Math.max(1, total)) * 100))}%`;
    }

    function getRemainingContinuePool() {
        if (!session) return [];
        const completed = session.completedKeys instanceof Set ? new Set(session.completedKeys) : new Set();
        (session.initialEntries || []).forEach(entry => {
            if (entry?.key) completed.add(entry.key);
        });
        if (session.continueSource === 'daily') {
            const daily = buildDailyQueue(getAllStudyEntries());
            const combined = Array.isArray(daily?.combined) ? daily.combined : [];
            return combined.filter(entry => !completed.has(entry.key));
        }
        if (Array.isArray(session.sourcePool) && session.sourcePool.length) {
            return dedupeEntries(session.sourcePool).filter(entry => !completed.has(entry.key));
        }
        return [];
    }

    function continueNextSession(count) {
        if (!session) return;
        const remaining = getRemainingContinuePool();
        if (!remaining.length) return;
        const requested = clampInteger(count, 1, 999, session.requestedCount || session.initialCount || 10);
        const sliced = remaining.slice(0, requested);
        const completedKeys = new Set(session.completedKeys instanceof Set ? session.completedKeys : []);
        (session.initialEntries || []).forEach(entry => {
            if (entry?.key) completedKeys.add(entry.key);
        });
        const baseLabel = String(session.baseLabel || session.label || '学習').replace(/\s*·\s*\d+語$/, '');
        const nextLabel = `${baseLabel} · ${sliced.length}語`;
        const nextOptions = {
            preserveOrder: true,
            direction: session.direction || uiState.cardFront,
            continueSource: session.continueSource || 'pool',
            sourcePool: session.sourcePool || null,
            completedKeys,
            requestedCount: requested,
            baseLabel
        };
        flushSave();
        void recordStudySession(session);
        startSession(sliced, nextLabel, nextOptions);
    }

    function setSummaryLayoutMode(active) {
        const isSummary = !!active;
        const stage = document.getElementById('study-session-stage');
        const overlay = document.getElementById('study-session-overlay');
        const shell = stage?.closest?.('.study-session-shell') || overlay?.querySelector?.('.study-session-shell') || document.querySelector('.study-session-shell');
        stage?.classList?.toggle('study-summary-active', isSummary);
        shell?.classList?.toggle('study-summary-mode', isSummary);
        overlay?.classList?.toggle('study-summary-mode', isSummary);
    }

    const summaryTableState = { hideWord: false, hideMeaning: false, sortWrongFirst: true, revealed: new Set() };

    function summaryWordEntries() {
        const seen = new Set();
        const entries = (session?.initialEntries || []).filter(entry => {
            if (!entry || seen.has(entry.key)) return false;
            seen.add(entry.key);
            return true;
        });
        if (!summaryTableState.sortWrongFirst) return entries;
        const attempts = session?.attempts instanceof Map ? session.attempts : new Map();
        const rank = entry => ({ wrong: 0, unsure: 1, known: 3 }[attempts.get(entry.key)?.firstResult] ?? 2);
        return entries
            .map((entry, index) => ({ entry, index }))
            .sort((a, b) => rank(a.entry) - rank(b.entry) || a.index - b.index)
            .map(item => item.entry);
    }

    function renderSummaryWordTable() {
        const entries = summaryWordEntries();
        if (!entries.length) return '';
        const attempts = session.attempts instanceof Map ? session.attempts : new Map();
        const markFor = entry => {
            const first = attempts.get(entry.key)?.firstResult;
            if (first === 'wrong') return '<span class="study-summary-mark-wrong" aria-label="×">×</span>';
            if (first === 'unsure') return '<span class="study-summary-mark-unsure" aria-label="△">△</span>';
            if (first === 'known') return '<span class="study-summary-mark-known" aria-label="✓">✓</span>';
            return '<span class="study-summary-mark-none" aria-label="未回答">−</span>';
        };
        const cell = (entry, kind, text) => {
            const hideMode = kind === 'word' ? summaryTableState.hideWord : summaryTableState.hideMeaning;
            if (!hideMode) return `<span class="study-summary-cell">${escapeHtml(text || '')}</span>`;
            const hidden = !summaryTableState.revealed.has(`${entry.key}:${kind}`);
            return hidden
                ? `<button type="button" class="study-summary-cell is-hidden" data-summary-reveal="${escapeHtml(entry.key)}:${kind}" aria-label="タップで表示">・・・</button>`
                : `<button type="button" class="study-summary-cell" data-summary-reveal="${escapeHtml(entry.key)}:${kind}" aria-label="タップで隠す">${escapeHtml(text || '')}</button>`;
        };
        const rows = entries.map((entry, index) => `
            <tr>
                <td class="study-summary-td-mark">${markFor(entry)}</td>
                <td>${cell(entry, 'word', entry.word?.word)}</td>
                <td>${cell(entry, 'meaning', entry.word?.meaning)}</td>
                <td class="study-summary-td-actions">
                    <button type="button" class="study-summary-row-btn" data-summary-edit="${index}" aria-label="単語を編集" title="編集">${SVG_ICONS.edit}</button>
                    <button type="button" class="study-summary-row-btn" data-summary-article="${index}" aria-label="元記事を開く" title="元記事">${SVG_ICONS.article}</button>
                </td>
            </tr>`).join('');
        return `
            <div class="study-summary-words">
                <div class="study-summary-words-head">
                    <strong>出題された単語（${entries.length}語）</strong>
                    <div class="study-summary-hide-chips">
                        <button type="button" data-summary-hide="word" class="${summaryTableState.hideWord ? 'active' : ''}" aria-pressed="${summaryTableState.hideWord}">英単語を隠す</button>
                        <button type="button" data-summary-hide="meaning" class="${summaryTableState.hideMeaning ? 'active' : ''}" aria-pressed="${summaryTableState.hideMeaning}">意味を隠す</button>
                        <button type="button" data-summary-sort class="${summaryTableState.sortWrongFirst ? 'active' : ''}" aria-pressed="${summaryTableState.sortWrongFirst}">間違いを上に</button>
                    </div>
                </div>
                <table class="study-summary-table">
                    <thead><tr><th aria-label="判定"></th><th>英単語</th><th>意味</th><th aria-label="操作"></th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>`;
    }

    function openEntryArticle(entry) {
        if (!entry) return;
        const articleId = entry.articleId ?? entry.article?.id ?? null;
        const wordId = entry.word?.id ?? null;
        closeSession(true);
        if (articleId === null || articleId === undefined) return;
        window.setTimeout(() => {
            try {
                if (wordId !== null && typeof openArticleAndJump === 'function') {
                    openArticleAndJump(articleId, wordId, 'word');
                } else if (typeof openArticle === 'function') {
                    openArticle(articleId);
                } else if (typeof window.openArticle === 'function') {
                    window.openArticle(articleId);
                }
            } catch (error) {
                console.error('Failed to open source article from study', error);
            }
        }, 40);
    }

    function bindSummaryWordTable(stage) {
        const entries = summaryWordEntries();
        stage.querySelectorAll('[data-summary-hide]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.summaryHide === 'word') summaryTableState.hideWord = !summaryTableState.hideWord;
                else summaryTableState.hideMeaning = !summaryTableState.hideMeaning;
                summaryTableState.revealed.clear();
                rerenderSummaryPreservingScroll();
            });
        });
        stage.querySelectorAll('[data-summary-reveal]').forEach(btn => {
            btn.addEventListener('click', () => {
                const key = btn.dataset.summaryReveal;
                if (summaryTableState.revealed.has(key)) summaryTableState.revealed.delete(key);
                else summaryTableState.revealed.add(key);
                rerenderSummaryPreservingScroll();
            });
        });
        stage.querySelector('[data-summary-sort]')?.addEventListener('click', () => {
            summaryTableState.sortWrongFirst = !summaryTableState.sortWrongFirst;
            rerenderSummaryPreservingScroll();
        });
        stage.querySelectorAll('[data-summary-edit]').forEach(btn => {
            btn.addEventListener('click', () => {
                const entry = entries[Number(btn.dataset.summaryEdit)];
                if (!entry) return;
                window.SmartReaderWordEditor?.openByRef?.(
                    entry.articleId ?? entry.article?.id,
                    entry.word?.id,
                    entry.sourceIndex ?? null
                );
            });
        });
        stage.querySelectorAll('[data-summary-article]').forEach(btn => {
            btn.addEventListener('click', () => {
                openEntryArticle(entries[Number(btn.dataset.summaryArticle)]);
            });
        });
    }

    function rerenderSummaryPreservingScroll() {
        const overlay = document.getElementById('study-session-overlay');
        const scrollTop = overlay ? overlay.scrollTop : 0;
        renderSessionSummary();
        if (overlay) overlay.scrollTop = scrollTop;
    }

    function refreshSummaryEntriesAfterEdit(event) {
        if (!session?.finished) return;
        const detail = event?.detail || {};
        (session.initialEntries || []).forEach(entry => {
            if (String(entry.articleId ?? entry.article?.id) !== String(detail.articleId)) return;
            const words = Array.isArray(entry.article?.words) ? entry.article.words : [];
            const fresh = detail.deleted
                ? null
                : words.find(word => word && String(word.id) === String(detail.wordId))
                    || words[detail.sourceIndex]
                    || null;
            if (fresh) entry.word = fresh;
            else if (detail.deleted) entry.word = { ...entry.word, word: '（削除済み）', meaning: '' };
        });
        rerenderSummaryPreservingScroll();
    }

    window.addEventListener('smartreader:word-edited', refreshSummaryEntriesAfterEdit);

    function renderSessionSummary() {
        stopAutoplay();
        clearStepWaitTimer();
        const stage = document.getElementById('study-session-stage');
        if (!stage || !session) return;
        setSummaryLayoutMode(true);
        const now = Date.now();
        const waitingList = Array.isArray(session.waitingSteps) ? [...session.waitingSteps].filter(item => item?.entry) : [];
        waitingList.sort((a, b) => (Number(a.dueAt) || 0) - (Number(b.dueAt) || 0));
        const readySteps = waitingList.filter(item => (Number(item.dueAt) || 0) <= now);
        const pendingSteps = waitingList.filter(item => (Number(item.dueAt) || 0) > now);
        const attempts = session.attempts instanceof Map ? session.attempts : new Map();
        const missedEntries = (session.initialEntries || []).filter(entry => {
            const attempt = attempts.get(entry.key);
            return attempt && ((Number(attempt.wrong) || 0) + (Number(attempt.unsure) || 0) > 0);
        });
        const remainingPool = getRemainingContinuePool();
        const remainingCount = remainingPool.length;
        const defaultNextCount = remainingCount > 0
            ? Math.min(remainingCount, clampInteger(session.requestedCount || session.initialCount || 10, 1, 999, 10))
            : 0;
        let nextContinueCount = defaultNextCount;

        const todayDone = getTodayStudiedCount();
        const remainingGoal = Math.max(0, uiState.dailyGoal - todayDone);
        const goalNote = remainingGoal === 0
            ? `今日の目標達成（${todayDone} / ${uiState.dailyGoal}語）`
            : `今日の目標まであと ${remainingGoal}語（${todayDone} / ${uiState.dailyGoal}語）`;

        const careCandidates = Array.isArray(session.careCandidates) ? session.careCandidates : [];
        const careBoxHtml = careCandidates.length ? `
            <div class="study-summary-care-box">
                <p class="study-summary-care-note">明日に回した語: ${careCandidates.length}語</p>
                ${careCandidates.map(entry => {
                    const study = readStudy(entry.word, session.direction === 'meaning' ? 'meaning' : 'term');
                    const term = entry.word?.word || entry.word?.surfaceText || '';
                    const meaning = entry.word?.meaning || '';
                    return `<div class="study-summary-care-row">
                        <span>${escapeHtml(term)}${meaning ? ` · ${escapeHtml(meaning)}` : ''}</span>
                        <button type="button" data-care-suspend="${escapeHtml(entry.key)}" ${study.suspended ? 'disabled' : ''}>${study.suspended ? '一時停止中' : '一時停止'}</button>
                    </div>`;
                }).join('')}
            </div>
        ` : '';

        const waitingBoxHtml = waitingList.length ? `
            <div class="study-summary-waiting-box">
                <p class="study-summary-waiting-note">${readySteps.length
                    ? `待機していた${readySteps.length}語の復習タイミングになりました`
                    : `Learning 待機中: ${pendingSteps.length}語（次は ${escapeHtml(formatWaitRemaining(pendingSteps[0].dueAt, now))}）`}</p>
                <button type="button" id="study-summary-resume-waiting" class="study-summary-waiting-btn">${readySteps.length
                    ? `準備できた${readySteps.length}語を続けて復習`
                    : `待機中の${pendingSteps.length}語を今すぐ確認`}</button>
            </div>
        ` : '';

        stage.innerHTML = `
            <div class="study-session-summary">
                <div class="study-summary-mark">${SVG_ICONS.check}</div>
                <h2>お疲れさまでした</h2>
                <div class="study-summary-main"><strong>${session.answeredUnique.size || session.initialCount}</strong><span>語を学習</span></div>
                <p class="study-summary-goal-note">${escapeHtml(goalNote)}</p>
                <div class="study-summary-judges" aria-label="判定内訳">
                    <div class="study-judge-stat wrong"><span>${SVG_ICONS.wrong}</span><strong>${session.stats.wrong}</strong></div>
                    <div class="study-judge-stat unsure"><span>${SVG_ICONS.unsure}</span><strong>${session.stats.unsure}</strong></div>
                    <div class="study-judge-stat known"><span>${SVG_ICONS.check}</span><strong>${session.stats.known}</strong></div>
                </div>
                <div class="study-summary-actions-stack">
                    ${careBoxHtml}
                    ${waitingBoxHtml}
                    ${remainingCount > 0 ? `
                        <div class="study-summary-continue-box">
                            <button type="button" id="study-summary-continue" class="study-primary-action study-summary-continue-btn">続けて次の${nextContinueCount}語を学習</button>
                            <div class="study-summary-continue-controls">
                                <span class="study-summary-continue-label">次の出題数</span>
                                <div class="study-launch-stepper">
                                    <button type="button" class="study-launch-step-btn" data-continue-step="-5" aria-label="5語減らす">−5</button>
                                    <input type="number" id="study-summary-continue-input" inputmode="numeric" min="1" max="${remainingCount}" step="1" value="${nextContinueCount}" aria-label="次の出題数">
                                    <span class="study-launch-custom-unit">語</span>
                                    <button type="button" class="study-launch-step-btn" data-continue-step="5" aria-label="5語増やす">+5</button>
                                </div>
                                <button type="button" class="study-summary-all-chip" data-continue-all>残り全部 (${remainingCount})</button>
                            </div>
                        </div>
                    ` : ''}
                    ${missedEntries.length ? `<button type="button" id="study-summary-retry-missed" class="study-summary-retry-btn">△・×（${missedEntries.length}語）だけもう1周する</button>` : ''}
                    <div class="study-summary-actions">
                        <button type="button" id="study-summary-undo" class="study-icon-action" ${session.history.length ? '' : 'disabled'} aria-label="直前の判定を戻す">${SVG_ICONS.undo}</button>
                        <button type="button" id="study-summary-close" class="${remainingCount > 0 ? 'study-summary-close-secondary' : 'study-primary-action'}">終了</button>
                    </div>
                </div>
                ${renderSummaryWordTable()}
            </div>
        `;
        const updateContinueUi = value => {
            nextContinueCount = clampInteger(value, 1, remainingCount, defaultNextCount);
            const btn = stage.querySelector('#study-summary-continue');
            const input = stage.querySelector('#study-summary-continue-input');
            if (btn) btn.textContent = `続けて次の${nextContinueCount}語を学習`;
            if (input && document.activeElement !== input) input.value = String(nextContinueCount);
        };
        stage.querySelectorAll('[data-care-suspend]').forEach(btn => {
            btn.addEventListener('click', () => {
                const entry = (session.careCandidates || []).find(item => item.key === btn.dataset.careSuspend);
                if (!entry) return;
                const study = ensureStudy(entry.word, session.direction === 'meaning' ? 'meaning' : 'term');
                study.suspended = true;
                study.suspendedAt = Date.now();
                scheduleSave();
                refreshStudySurfaces();
                renderSessionSummary();
            });
        });
        stage.querySelector('#study-summary-resume-waiting')?.addEventListener('click', () => {
            resumeWaitingSteps(readySteps.length === 0);
        });
        stage.querySelector('#study-summary-continue')?.addEventListener('click', () => continueNextSession(nextContinueCount));
        stage.querySelectorAll('[data-continue-step]').forEach(btn => {
            btn.addEventListener('click', () => updateContinueUi(nextContinueCount + (Number(btn.dataset.continueStep) || 0)));
        });
        stage.querySelector('[data-continue-all]')?.addEventListener('click', () => updateContinueUi(remainingCount));
        const contInput = stage.querySelector('#study-summary-continue-input');
        contInput?.addEventListener('input', () => {
            const parsed = Number(contInput.value);
            if (!Number.isFinite(parsed) || parsed < 1) return;
            nextContinueCount = clampInteger(parsed, 1, remainingCount, defaultNextCount);
            const btn = stage.querySelector('#study-summary-continue');
            if (btn) btn.textContent = `続けて次の${nextContinueCount}語を学習`;
        });
        contInput?.addEventListener('change', () => {
            updateContinueUi(contInput.value);
            if (contInput) contInput.value = String(nextContinueCount);
        });
        stage.querySelector('#study-summary-retry-missed')?.addEventListener('click', () => retryActiveSession('missed'));
        stage.querySelector('#study-summary-undo')?.addEventListener('click', undoLast);
        stage.querySelector('#study-summary-close')?.addEventListener('click', () => closeSession(true));
        bindSummaryWordTable(stage);
        if (pendingSteps.length > 0 && !readySteps.length) {
            const delay = Math.min(Math.max(1000, Number(pendingSteps[0].dueAt) - now + 150), 30000);
            stepWaitTimer = window.setTimeout(() => {
                stepWaitTimer = null;
                if (session?.finished) renderSessionSummary();
            }, delay);
        }
    }

    function renderSession() {
        if (!session) return;
        const overlay = document.getElementById('study-session-overlay');
        const stage = document.getElementById('study-session-stage');
        if (!overlay || !stage) return;
        overlay.classList.add('show');
        document.body.classList.add('study-session-open');
        renderSessionHeader();

        if (session.finished) {
            renderSessionSummary();
            return;
        }
        setSummaryLayoutMode(false);

        const entry = currentSessionEntry();
        const isReentryPractice = !!entry?._reentryPractice;
        const intervals = previewNextIntervals(entry?.word, {
            alreadyEvaluated: entry ? session.evaluated.has(entry.key) : false,
            mode: session.direction === 'meaning' ? 'meaning' : 'term'
        });

        stage.innerHTML = `
            <div class="study-gesture-field">
                <div class="study-direction-hint hint-wrong" aria-hidden="true">×</div>
                <div class="study-direction-hint hint-unsure" aria-hidden="true">△</div>
                <div class="study-direction-hint hint-known" aria-hidden="true">✓</div>
                <div id="study-flashcard" class="study-flashcard" tabindex="0" role="button" aria-label="カード。タップで表裏を切り替え">
                    <button type="button" class="study-card-corner-action study-card-copy" aria-label="表示中のカード内容をコピー">${SVG_ICONS.copy}</button>
                    <button type="button" class="study-card-corner-action study-card-speak" aria-label="単語を再生">${SVG_ICONS.speak}</button>
                    <div class="study-card-judge" aria-hidden="true"></div>
                    <div class="study-flashcard-inner">
                        <section class="study-card-face study-card-front"></section>
                        <section class="study-card-face study-card-back"></section>
                    </div>
                </div>
            </div>
            <div class="study-touch-actions${isReentryPractice ? ' is-reentry-practice' : ''}" aria-label="判定操作" ${autoplayState.active ? 'hidden' : ''}>
                <div class="study-judge-control">
                    <button type="button" class="study-judge-button wrong" data-result="wrong" aria-label="${isReentryPractice ? 'まだ覚えていない' : '思い出せなかった'}">${SVG_ICONS.wrong}</button>
                    <small class="study-judge-interval">${isReentryPractice ? 'まだ' : `忘れた · ${escapeHtml(intervals.wrong)}`}</small>
                </div>
                ${isReentryPractice ? '' : `<div class="study-judge-control">
                    <button type="button" class="study-judge-button unsure" data-result="unsure" aria-label="思い出せたが怪しい">${SVG_ICONS.unsure}</button>
                    <small class="study-judge-interval">怪しい · ${escapeHtml(intervals.unsure)}</small>
                </div>`}
                <div class="study-judge-control">
                    <button type="button" class="study-judge-button known" data-result="known" aria-label="思い出せた">${SVG_ICONS.check}</button>
                    <small class="study-judge-interval">${isReentryPractice ? '覚えた · 10分後確認' : `覚えた · ${escapeHtml(intervals.known)}`}</small>
                </div>
            </div>
            <div id="study-autoplay-bar" class="study-autoplay-bar" aria-label="聞き流し操作" ${autoplayState.active ? '' : 'hidden'}>
                <button type="button" class="study-autoplay-btn" data-autoplay-prev aria-label="前のカード">${SVG_ICONS.prev}</button>
                <button type="button" class="study-autoplay-btn is-primary" data-autoplay-pause aria-label="一時停止">${SVG_ICONS.pause}<span>一時停止</span></button>
                <button type="button" class="study-autoplay-btn" data-autoplay-next aria-label="次のカード">${SVG_ICONS.next}</button>
            </div>
        `;
        renderCardContent(entry);
        bindCardInteractions();
        stage.querySelector('[data-autoplay-prev]')?.addEventListener('click', () => stepAutoplayCard(-1));
        stage.querySelector('[data-autoplay-pause]')?.addEventListener('click', () => stopAutoplay());
        stage.querySelector('[data-autoplay-next]')?.addEventListener('click', () => stepAutoplayCard(1));
        updateAutoplayControls();
        if (autoplayState.active) {
            scheduleAutoplayStep();
        } else {
            speakForCardFace(false);
        }
    }

    function resultDirection(dx, dy) {
        const ax = Math.abs(dx);
        const ay = Math.abs(dy);
        if (ax < 12 && ay < 12) return null;
        if (ax >= ay * 0.9) return dx >= 0 ? 'known' : 'wrong';
        if (dy < 0) return 'unsure';
        return null;
    }

    function resultSymbol(result) {
        return result === 'known' ? '✓' : result === 'wrong' ? '×' : result === 'unsure' ? '△' : '';
    }

    function dragDistanceFor(result, dx, dy) {
        if (result === 'known' || result === 'wrong') return Math.abs(dx);
        if (result === 'unsure') return Math.abs(Math.min(0, dy));
        return 0;
    }

    function resetCardPosition(card) {
        if (!card) return;
        card.classList.remove('is-dragging', 'is-committing');
        card.dataset.direction = '';
        card.style.transform = '';
        card.style.setProperty('--study-feedback-alpha', '0');
        const judge = card.querySelector('.study-card-judge');
        if (judge) judge.textContent = '';
    }

    function prefersReducedMotion() {
        try {
            return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        } catch (_) {
            return false;
        }
    }

    function syncSessionStreak(count = 0) {
        const streak = document.getElementById('study-session-streak');
        if (!streak) return;
        const value = Number(count) || 0;
        streak.hidden = value < 2;
        streak.textContent = value >= 2 ? `🔥 ${value}` : '';
    }

    function clearAnswerFeedback() {
        if (feedbackTimer) {
            window.clearTimeout(feedbackTimer);
            feedbackTimer = null;
        }
        if (stageRewardTimer) {
            window.clearTimeout(stageRewardTimer);
            stageRewardTimer = null;
        }
        const node = document.getElementById('study-answer-feedback');
        node?.classList?.remove('show', 'known', 'unsure', 'wrong', 'special');
        const stage = document.getElementById('study-session-stage');
        stage?.classList?.remove('reward-known', 'reward-special');
    }

    function rewardCopy(detail) {
        const before = Number(detail?.beforeWeakness);
        const after = Number(detail?.afterWeakness);
        const hasDelta = Number.isFinite(before) && Number.isFinite(after) && before !== after;
        const deltaText = hasDelta ? `苦手度 ${before} → ${after}` : '';
        const intervalLabel = detail?.nextIntervalLabel ? String(detail.nextIntervalLabel) : '';
        const isIntraDay = !!detail?.isIntraDayStep;
        if (detail?.weakCleared) return { title: '🎉 苦手克服！', sub: deltaText || '苦手判定を抜けました', special: true };
        if (detail?.result === 'known' && Number(detail?.currentStreak) >= 5) {
            return { title: `🔥 ${detail.currentStreak} streak`, sub: deltaText || (intervalLabel && isIntraDay ? `${intervalLabel}にもう一度確認` : 'いい流れです'), special: true };
        }
        if (detail?.result === 'known' && Number(detail?.currentStreak) >= 3) {
            return { title: `🔥 ${detail.currentStreak}連続`, sub: deltaText || (intervalLabel && isIntraDay ? `${intervalLabel}にもう一度確認` : '連続正解'), special: true };
        }
        if (detail?.result === 'known') {
            return { title: '✓ Nice!', sub: deltaText || (intervalLabel && isIntraDay ? `${intervalLabel}にもう一度確認` : (detail?.levelUp ? 'レベルアップ' : '定着中')), special: !!detail?.levelUp };
        }
        if (detail?.result === 'unsure') {
            if (intervalLabel) {
                return { title: isIntraDay ? '△ もう一度確認' : '△ また復習', sub: `${intervalLabel}に再出題します`, special: false };
            }
            return { title: '△ 明日また復習', sub: '1日後に再出題します', special: false };
        }
        if (intervalLabel && isIntraDay) {
            return { title: '× もう一度出題', sub: `${intervalLabel}に再出題します`, special: false };
        }
        return { title: '× もう一度出題', sub: 'このセッション内で再出題します', special: false };
    }

    function makeRewardBurst(detail) {
        if (prefersReducedMotion() || (!detail?.weakCleared && Number(detail?.currentStreak) < 3)) return;
        const shell = document.querySelector('.study-session-shell');
        if (!shell) return;
        const burst = document.createElement('div');
        burst.className = `study-reward-burst ${detail.weakCleared ? 'is-weak-clear' : 'is-streak'}`;
        burst.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 10; i += 1) {
            const particle = document.createElement('i');
            particle.style.setProperty('--reward-i', String(i));
            burst.appendChild(particle);
        }
        shell.appendChild(burst);
        window.setTimeout(() => burst.remove(), 850);
    }

    function showAnswerReward(detail = {}) {
        const copy = rewardCopy(detail);
        const node = document.getElementById('study-answer-feedback');
        if (node) {
            node.className = 'study-answer-feedback';
            node.classList?.remove('show', 'known', 'unsure', 'wrong', 'special');
            if (typeof node.replaceChildren === 'function') node.replaceChildren();
            else node.innerHTML = '';
            const title = document.createElement('strong');
            title.textContent = copy.title;
            const sub = document.createElement('span');
            sub.textContent = copy.sub;
            if (typeof node.append === 'function') node.append(title, sub);
            else {
                node.appendChild(title);
                node.appendChild(sub);
            }
            node.classList?.add(detail?.result || 'known');
            if (copy.special) node.classList?.add('special');
            void node.offsetWidth;
            node.classList?.add('show');
            if (feedbackTimer) window.clearTimeout(feedbackTimer);
            feedbackTimer = window.setTimeout(() => {
                feedbackTimer = null;
                node.classList?.remove('show', 'known', 'unsure', 'wrong', 'special');
            }, 980);
        }

        syncSessionStreak(detail?.currentStreak);

        const stage = document.getElementById('study-session-stage');
        if (stage) {
            stage.classList?.remove('reward-known', 'reward-special');
            if (detail?.result === 'known') stage.classList?.add('reward-known');
            if (copy.special) stage.classList?.add('reward-special');
            if (stageRewardTimer) window.clearTimeout(stageRewardTimer);
            stageRewardTimer = window.setTimeout(() => {
                stageRewardTimer = null;
                stage.classList?.remove('reward-known', 'reward-special');
            }, 360);
        }
        makeRewardBurst(detail);
    }

    function commitResult(result) {
        const card = document.getElementById('study-flashcard');
        if (!card || !session || session.finished || pendingCommit) return;
        if (result === 'unsure' && session.queue[session.index]?._reentryPractice) return;
        if (autoplayState.active) stopAutoplay();
        card.classList.add('is-committing');
        card.dataset.direction = result;
        const judge = card.querySelector('.study-card-judge');
        if (judge) judge.textContent = resultSymbol(result);
        card.style.setProperty('--study-feedback-alpha', '1');
        if (result === 'known') card.style.transform = 'translate3d(120vw, 0, 0) rotate(15deg)';
        if (result === 'wrong') card.style.transform = 'translate3d(-120vw, 0, 0) rotate(-15deg)';
        if (result === 'unsure') card.style.transform = 'translate3d(0, -110vh, 0)';

        const rewardEntry = session.queue[session.index] || null;
        const rewardStudyMode = session.direction === 'meaning' ? 'meaning' : 'term';
        let rewardBefore = null;
        try {
            if (rewardEntry?.word) rewardBefore = studyView(rewardEntry.word, rewardStudyMode);
        } catch (_) {}

        const answerEffect = answerCurrent(result, { deferRender: true });

        try {
            if (session && rewardEntry?.word) {
                const rewardAfter = studyView(rewardEntry.word, rewardStudyMode);
                const fsrsInfo = answerEffect?.fsrsSchedule || null;
                const isIntraDayStep = !!fsrsInfo?.isIntraDayStep;
                let nextIntervalLabel = '';
                if (fsrsInfo) {
                    if (isIntraDayStep) {
                        const diffMin = Math.max(1, Math.round((Number(fsrsInfo.nextReviewAt) - Date.now()) / 60000));
                        nextIntervalLabel = diffMin < 60 ? `${diffMin}分後` : `${Math.max(1, Math.round(diffMin / 60))}時間後`;
                    } else if (Number(fsrsInfo.intervalDays) >= 1) {
                        nextIntervalLabel = `${Number(fsrsInfo.intervalDays)}日後`;
                    }
                }
                const currentStreak = result === 'known'
                    ? (Number(session.stats.currentStreak) || 0) + 1
                    : 0;
                session.stats.currentStreak = currentStreak;
                session.stats.bestStreak = Math.max(Number(session.stats.bestStreak) || 0, currentStreak);

                const beforeWeakness = Number(rewardBefore?.weaknessScore);
                const afterWeakness = Number(rewardAfter?.weaknessScore);
                const weakCleared = result === 'known' && !!rewardBefore?.difficult && !rewardAfter?.difficult;
                if (weakCleared) session.stats.weakCleared = (Number(session.stats.weakCleared) || 0) + 1;

                const feedbackDetail = {
                    result,
                    key: rewardEntry.key || '',
                    word: String(rewardEntry.word.word || rewardEntry.word.surfaceText || ''),
                    beforeWeakness: Number.isFinite(beforeWeakness) ? beforeWeakness : null,
                    afterWeakness: Number.isFinite(afterWeakness) ? afterWeakness : null,
                    weakCleared,
                    currentStreak,
                    bestStreak: Number(session.stats.bestStreak) || 0,
                    levelUp: Number(rewardAfter?.study?.level) > Number(rewardBefore?.study?.level),
                    mastered: !!rewardAfter?.mastered,
                    isIntraDayStep,
                    nextIntervalLabel
                };
                showAnswerReward(feedbackDetail);
                window.dispatchEvent(new CustomEvent('smartreader:study-answer-feedback', { detail: feedbackDetail }));
            }
        } catch (error) {
            console.warn('Study reward feedback skipped', error);
        }

        const timerId = window.setTimeout(() => {
            if (!pendingCommit || pendingCommit.timerId !== timerId) return;
            pendingCommit = null;
            refreshStudySurfaces();
            renderSession();
        }, 190);
        pendingCommit = { result, timerId };
        const undo = document.getElementById('study-session-undo');
        if (undo) undo.disabled = false;
    }

    function bindCardInteractions() {
        const card = document.getElementById('study-flashcard');
        if (!card) return;
        const threshold = Math.max(44, Math.min(84, card.getBoundingClientRect().width * 0.15));

        card.querySelector('.study-card-copy')?.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            copyCurrentCard(event.currentTarget);
        });
        card.querySelector('.study-card-speak')?.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            speakCurrentWord();
        });

        function makeDragState(clientX, clientY, extra = {}) {
            return {
                startX: clientX,
                startY: clientY,
                dx: 0,
                dy: 0,
                moved: false,
                axis: null,
                threshold,
                startedAt: performance.now(),
                captured: false,
                ...extra
            };
        }

        function updateDragPosition(state, clientX, clientY) {
            if (!state) return;
            let dx = clientX - state.startX;
            let dy = clientY - state.startY;
            const ax = Math.abs(dx);
            const ay = Math.abs(dy);

            if (!state.axis && (ax > 7 || ay > 7)) {
                state.axis = ax >= ay * 0.8 ? 'x' : 'y';
            }
            if (state.axis === 'x') dy = 0;
            if (state.axis === 'y') dx *= 0.18;

            state.dx = dx;
            state.dy = Math.min(0, dy);
            if (Math.abs(state.dx) > 7 || Math.abs(state.dy) > 7) state.moved = true;

            const result = resultDirection(state.dx, state.dy);
            const distance = dragDistanceFor(result, state.dx, state.dy);
            const alpha = Math.min(1, distance / state.threshold);
            card.dataset.direction = result || '';
            card.style.setProperty('--study-feedback-alpha', String(alpha));
            card.style.transform = `translate3d(${state.dx}px, ${state.dy}px, 0) rotate(${state.dx * 0.035}deg)`;
            const judge = card.querySelector('.study-card-judge');
            if (judge) judge.textContent = resultSymbol(result);
        }

        function finishDrag(state, clientX, clientY) {
            if (!state) return;
            if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
                updateDragPosition(state, clientX, clientY);
            }
            card.classList.remove('is-dragging');

            const result = resultDirection(state.dx, state.dy);
            const distance = dragDistanceFor(result, state.dx, state.dy);
            const elapsed = Math.max(1, performance.now() - (state.startedAt || performance.now()));
            const velocity = distance / elapsed;
            const isQuickFlick = distance >= 30 && velocity >= 0.22;
            if (result && (distance >= state.threshold || isQuickFlick)) {
                commitResult(result);
                return;
            }
            resetCardPosition(card);
            if (!state.moved && !hasActiveTextSelection()) {
                const flipped = card.classList.toggle('flipped');
                if (!autoplayState.active) speakForCardFace(flipped);
            }
        }

        card.addEventListener('touchstart', event => {
            if (isCardControlTarget(event.target) || event.touches.length !== 1 || pendingCommit) return;
            const touch = event.touches[0];
            dragState = makeDragState(touch.clientX, touch.clientY, {
                input: 'touch',
                touchId: touch.identifier
            });
            card.classList.add('is-dragging');
        }, { passive: true });

        card.addEventListener('touchmove', event => {
            if (!dragState || dragState.input !== 'touch') return;
            if (hasActiveTextSelection()) {
                dragState = null;
                resetCardPosition(card);
                return;
            }
            const touch = Array.from(event.touches).find(item => item.identifier === dragState.touchId);
            if (!touch) return;
            updateDragPosition(dragState, touch.clientX, touch.clientY);
            if (dragState.moved) event.preventDefault();
        }, { passive: false });

        card.addEventListener('touchend', event => {
            if (!dragState || dragState.input !== 'touch') return;
            const state = dragState;
            const touch = Array.from(event.changedTouches).find(item => item.identifier === state.touchId);
            dragState = null;
            if (state.moved) event.preventDefault();
            finishDrag(state, touch?.clientX, touch?.clientY);
        }, { passive: false });

        card.addEventListener('touchcancel', () => {
            if (dragState?.input !== 'touch') return;
            dragState = null;
            resetCardPosition(card);
        }, { passive: true });

        card.addEventListener('pointerdown', event => {
            if (event.pointerType === 'touch') return;
            if (isCardControlTarget(event.target)) return;
            if (event.button !== undefined && event.button !== 0) return;
            dragState = makeDragState(event.clientX, event.clientY, {
                input: 'pointer',
                pointerId: event.pointerId
            });
            card.setPointerCapture?.(event.pointerId);
            dragState.captured = true;
            card.classList.add('is-dragging');
        });

        card.addEventListener('pointermove', event => {
            if (!dragState || dragState.input !== 'pointer' || dragState.pointerId !== event.pointerId) return;
            updateDragPosition(dragState, event.clientX, event.clientY);
        });

        card.addEventListener('pointerup', event => {
            if (!dragState || dragState.input !== 'pointer' || dragState.pointerId !== event.pointerId) return;
            const state = dragState;
            dragState = null;
            if (state.captured && card.hasPointerCapture?.(event.pointerId)) {
                try { card.releasePointerCapture(event.pointerId); } catch (_) {}
            }
            finishDrag(state, event.clientX, event.clientY);
        });

        card.addEventListener('pointercancel', event => {
            if (!dragState || dragState.input !== 'pointer' || dragState.pointerId !== event.pointerId) return;
            if (dragState.captured && card.hasPointerCapture?.(event.pointerId)) {
                try { card.releasePointerCapture(event.pointerId); } catch (_) {}
            }
            dragState = null;
            resetCardPosition(card);
        });

        card.addEventListener('lostpointercapture', event => {
            if (dragState?.input !== 'pointer' || dragState.pointerId !== event.pointerId) return;
            dragState.captured = false;
        });

        card.addEventListener('keydown', event => {
            if (isCardControlTarget(event.target)) return;
            if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                if (!hasActiveTextSelection()) {
                    const flipped = card.classList.toggle('flipped');
                    if (!autoplayState.active) speakForCardFace(flipped);
                }
            } else if (event.key === 'ArrowLeft') {
                event.preventDefault();
                commitResult('wrong');
            } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                commitResult('known');
            } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                commitResult('unsure');
            }
        });

        document.querySelectorAll('.study-judge-button').forEach(button => {
            button.addEventListener('click', () => commitResult(button.dataset.result));
        });
    }

    function startSession(entries, label, options = {}) {
        const selected = dedupeEntries(entries);
        const hubStatus = document.getElementById('study-hub-status');
        if (!selected.length) {
            if (hubStatus) hubStatus.textContent = 'この条件で学習する単語はありません。';
            return;
        }
        const shouldShuffle = options.shuffle === true || (!options.preserveOrder && uiState.shuffle);
        const queue = shouldShuffle ? shuffleEntries(selected) : [...selected];
        stopAutoplay();
        clearStepWaitTimer();
        clearAnswerFeedback();
        pendingCommit = null;
        const direction = ['term', 'meaning'].includes(options.direction) ? options.direction : uiState.cardFront;
        const studyMode = direction === 'meaning' ? 'meaning' : 'term';
        session = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
            label: label || '学習',
            baseLabel: options.baseLabel || label || '学習',
            direction,
            continueSource: options.continueSource || (Array.isArray(options.sourcePool) ? 'pool' : null),
            sourcePool: Array.isArray(options.sourcePool) ? options.sourcePool : null,
            completedKeys: options.completedKeys instanceof Set ? new Set(options.completedKeys) : new Set(),
            requestedCount: clampInteger(options.requestedCount, 1, 999, selected.length),
            startedAt: Date.now(),
            cardShownAt: Date.now(),
            selectionReason: options.selectionReason || null,
            initialEntries: [...selected],
            initialStates: new Map(selected.map(entry => {
                const view = studyView(entry.word, studyMode);
                return [entry.key, { isNew: view.isNew, due: view.due, difficult: view.difficult, level: view.study.level }];
            })),
            initialCount: selected.length,
            queue,
            nextRound: [],
            waitingSteps: [],
            index: 0,
            round: 1,
            finished: false,
            evaluated: new Set(),
            answeredUnique: new Set(),
            attempts: new Map(),
            careCandidates: [],
            history: [],
            stats: { responses: 0, known: 0, unsure: 0, wrong: 0, promoted: 0, demoted: 0, lapses: 0, currentStreak: 0, bestStreak: 0, weakCleared: 0 }
        };
        recordReentryIntake(selected);
        summaryTableState.hideWord = false;
        summaryTableState.hideMeaning = false;
        summaryTableState.sortWrongFirst = true;
        summaryTableState.revealed.clear();
        closeStudyHub();
        renderSession();
    }

    function updateLaunchSheet() {
        const overlay = document.getElementById('study-hub-overlay');
        if (!overlay) return;
        const pool = uiState.contextEntries || [];
        const total = pool.length;
        const titleEl = document.getElementById('study-hub-title');
        const countEl = document.getElementById('study-launch-count');
        const statusEl = document.getElementById('study-hub-status');
        const startBtn = document.getElementById('study-launch-start');

        if (titleEl) titleEl.textContent = uiState.contextLabel || 'カード学習';
        if (countEl) countEl.textContent = `${total}語`;
        if (statusEl) statusEl.textContent = total === 0 ? 'この範囲に学習できる単語はありません。' : '';

        overlay.querySelectorAll('[data-launch-sort]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.launchSort === uiState.launchSort);
            btn.setAttribute('aria-pressed', String(btn.dataset.launchSort === uiState.launchSort));
        });
        overlay.querySelectorAll('[data-launch-limit]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.launchLimit === uiState.launchLimit);
            btn.setAttribute('aria-pressed', String(btn.dataset.launchLimit === uiState.launchLimit));
        });
        overlay.querySelectorAll('[data-launch-direction]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.launchDirection === uiState.launchDirection);
            btn.setAttribute('aria-pressed', String(btn.dataset.launchDirection === uiState.launchDirection));
        });

        const customRow = document.getElementById('study-launch-custom-row');
        const customInput = document.getElementById('study-launch-custom-input');
        const isCustom = uiState.launchLimit === 'custom';
        if (customRow) customRow.hidden = !isCustom;
        if (customInput && document.activeElement !== customInput) {
            customInput.value = String(clampInteger(uiState.customLaunchLimit, 1, 999, DEFAULT_CUSTOM_LAUNCH_LIMIT));
        }

        const plannedCount = uiState.launchLimit === 'all'
            ? total
            : uiState.launchLimit === 'custom'
                ? Math.min(total, clampInteger(uiState.customLaunchLimit, 1, 999, DEFAULT_CUSTOM_LAUNCH_LIMIT))
                : Math.min(total, Number(uiState.launchLimit) || 20);
        if (startBtn) {
            startBtn.disabled = total === 0;
            startBtn.textContent = total > 0 ? `学習をはじめる（${plannedCount}語）` : '学習をはじめる';
        }
    }

    function openStudyHub(contextEntries = null, contextLabel = '') {
        const resolvedEntries = contextEntries ? dedupeEntries(contextEntries) : selectTodayEntries();
        uiState.contextEntries = resolvedEntries;
        uiState.contextLabel = contextLabel || (contextEntries ? '選択した範囲' : '今日の復習');
        uiState.launchSort = 'weak';
        uiState.launchLimit = resolvedEntries.length <= 10 ? 'all' : '20';
        uiState.launchDirection = uiState.cardFront || 'term';
        const overlay = document.getElementById('study-hub-overlay');
        if (!overlay) return;
        updateLaunchSheet();
        overlay.classList.add('show');
    }

    function closeStudyHub() {
        document.getElementById('study-hub-overlay')?.classList.remove('show');
    }

    function persistStudySettings() {
        try {
            localStorage.setItem(STUDY_SETTINGS_KEY, JSON.stringify({
                reviewLimit: uiState.reviewLimit,
                newLimit: uiState.newLimit,
                dailyGoal: uiState.dailyGoal,
                customLaunchLimit: uiState.customLaunchLimit,
                autoRequeueWrong: uiState.autoRequeueWrong,
                srsOrder: uiState.srsOrder,
                shuffle: uiState.shuffle,
                exampleMode: uiState.exampleMode,
                cardFront: uiState.cardFront,
                autoSpeakTerm: uiState.autoSpeakTerm,
                autoSpeakMeaning: uiState.autoSpeakMeaning,
                autoplayDelaySec: uiState.autoplayDelaySec,
                recordReviewEvents: uiState.recordReviewEvents !== false,
                reentryMode: uiState.reentryMode === true,
                reentryDailyLimit: uiState.reentryDailyLimit,
                adaptivePracticeExperiment: uiState.adaptivePracticeExperiment === true
            }));
            localStorage.setItem(EXAMPLE_MODE_KEY, uiState.exampleMode);
        } catch (_) {}
    }

    function getSettings() {
        return {
            reviewLimit: uiState.reviewLimit,
            newLimit: uiState.newLimit,
            dailyGoal: uiState.dailyGoal,
            customLaunchLimit: uiState.customLaunchLimit,
            autoRequeueWrong: uiState.autoRequeueWrong,
            srsOrder: uiState.srsOrder,
            shuffle: uiState.shuffle,
            exampleMode: uiState.exampleMode,
            cardFront: uiState.cardFront,
            autoSpeakTerm: uiState.autoSpeakTerm,
            autoSpeakMeaning: uiState.autoSpeakMeaning,
            autoplayDelaySec: uiState.autoplayDelaySec,
            recordReviewEvents: uiState.recordReviewEvents !== false,
            reentryMode: uiState.reentryMode === true,
            reentryDailyLimit: uiState.reentryDailyLimit,
            adaptivePracticeExperiment: uiState.adaptivePracticeExperiment === true
        };
    }

    function updateSettings(patch = {}) {
        if (!patch || typeof patch !== 'object') return getSettings();
        if (patch.reviewLimit !== undefined) uiState.reviewLimit = clampInteger(patch.reviewLimit, 1, 500, DEFAULT_REVIEW_LIMIT);
        if (patch.newLimit !== undefined) uiState.newLimit = clampInteger(patch.newLimit, 0, 200, DEFAULT_NEW_LIMIT);
        if (patch.dailyGoal !== undefined) uiState.dailyGoal = clampInteger(patch.dailyGoal, 1, 500, DEFAULT_DAILY_GOAL);
        if (patch.customLaunchLimit !== undefined) uiState.customLaunchLimit = clampInteger(patch.customLaunchLimit, 1, 999, DEFAULT_CUSTOM_LAUNCH_LIMIT);
        if (typeof patch.autoRequeueWrong === 'boolean') uiState.autoRequeueWrong = patch.autoRequeueWrong;
        if (['today-first', 'oldest-first'].includes(patch.srsOrder)) uiState.srsOrder = patch.srsOrder;
        if (typeof patch.shuffle === 'boolean') uiState.shuffle = patch.shuffle;
        if (['back', 'always', 'none'].includes(patch.exampleMode)) uiState.exampleMode = patch.exampleMode;
        if (['term', 'meaning'].includes(patch.cardFront)) uiState.cardFront = patch.cardFront;
        if (typeof patch.autoSpeakTerm === 'boolean') uiState.autoSpeakTerm = patch.autoSpeakTerm;
        if (typeof patch.autoSpeakMeaning === 'boolean') uiState.autoSpeakMeaning = patch.autoSpeakMeaning;
        if (typeof patch.recordReviewEvents === 'boolean') uiState.recordReviewEvents = patch.recordReviewEvents;
        if (typeof patch.reentryMode === 'boolean') uiState.reentryMode = patch.reentryMode;
        if (patch.reentryDailyLimit !== undefined) uiState.reentryDailyLimit = clampInteger(patch.reentryDailyLimit, 1, 200, DEFAULT_REENTRY_DAILY_LIMIT);
        if (typeof patch.adaptivePracticeExperiment === 'boolean') {
            uiState.adaptivePracticeExperiment = patch.adaptivePracticeExperiment;
            if (patch.adaptivePracticeExperiment) {
                uiState.reentryMode = true;
                uiState.recordReviewEvents = true;
            }
        }
        if ([2, 3, 5].includes(Number(patch.autoplayDelaySec))) uiState.autoplayDelaySec = Number(patch.autoplayDelaySec);
        persistStudySettings();
        window.dispatchEvent(new CustomEvent('smartreader:study-settings-updated', { detail: getSettings() }));
        return getSettings();
    }

    function launchFromSheet() {
        const pool = uiState.contextEntries || [];
        if (!pool.length) return;
        const direction = uiState.launchDirection === 'meaning' ? 'meaning' : 'term';
        const ordered = sortEntriesByMode(pool, uiState.launchSort, direction);
        const sliced = uiState.launchLimit === 'all'
            ? ordered
            : uiState.launchLimit === 'custom'
                ? ordered.slice(0, clampInteger(uiState.customLaunchLimit, 1, 999, DEFAULT_CUSTOM_LAUNCH_LIMIT))
                : ordered.slice(0, Number(uiState.launchLimit) || 20);
        startSession(sliced, uiState.contextLabel || '学習', {
            preserveOrder: true,
            direction,
            continueSource: 'pool',
            sourcePool: ordered,
            requestedCount: sliced.length,
            baseLabel: uiState.contextLabel || '学習'
        });
    }

    function matchesStudyFilter(word) {
        const view = studyView(word);
        const study = view.study;
        const status = scopedGlobalFilter.status;
        if (status === 'due' && !view.due) return false;
        if (status === 'overdue' && !view.overdue) return false;
        if (status === 'new' && !view.isNew) return false;
        if (status === 'learning' && !view.learning) return false;
        if (status === 'mastered' && !view.mastered) return false;
        if (status === 'difficult' && !view.difficult) return false;
        if (status === 'unsure' && !(study.lastResult === 'unsure' || study.lastReviewResult === 'unsure')) return false;

        if (scopedGlobalFilter.level !== 'all' && study.level !== Number(scopedGlobalFilter.level)) return false;
        if (scopedGlobalFilter.seen === '0' && study.seenCount !== 0) return false;
        if (scopedGlobalFilter.seen === '1-2' && !(study.seenCount >= 1 && study.seenCount <= 2)) return false;
        if (scopedGlobalFilter.seen === '3-5' && !(study.seenCount >= 3 && study.seenCount <= 5)) return false;
        if (scopedGlobalFilter.seen === '6+' && study.seenCount < 6) return false;
        if (scopedGlobalFilter.wrong === '0' && study.wrongCount !== 0) return false;
        if (scopedGlobalFilter.wrong === '1' && study.wrongCount !== 1) return false;
        if (scopedGlobalFilter.wrong === '2+' && study.wrongCount < 2) return false;
        if (scopedGlobalFilter.wrong === '3+' && study.wrongCount < 3) return false;
        return true;
    }

    function installGlobalVocabularyFilter() {
        if (typeof getFilteredGlobalVocabulary !== 'function' || originalGetFilteredGlobalVocabulary) return;
        originalGetFilteredGlobalVocabulary = getFilteredGlobalVocabulary;
        const wrapped = function () {
            const entries = originalGetFilteredGlobalVocabulary.apply(this, arguments);
            return (Array.isArray(entries) ? entries : []).filter(entry => matchesStudyFilter(entry.word));
        };
        try { getFilteredGlobalVocabulary = wrapped; } catch (_) {}
        window.getFilteredGlobalVocabulary = wrapped;
    }

    function injectGlobalStudyControls() {
        if (document.getElementById('global-study-controls')) return;
        const controls = document.querySelector('#vocabulary-section .vocabulary-controls');
        if (!controls) return;
        const group = document.createElement('div');
        group.id = 'global-study-controls';
        group.className = 'global-study-controls';
        group.innerHTML = `
            <select id="global-study-status" aria-label="復習状態">
                <option value="all">復習状態: すべて</option>
                <option value="due">要復習</option>
                <option value="overdue">期限超過</option>
                <option value="new">未学習</option>
                <option value="learning">学習中</option>
                <option value="mastered">暗記済み</option>
                <option value="difficult">苦手</option>
                <option value="unsure">前回 △</option>
            </select>
            <select id="global-study-level" aria-label="暗記レベル">
                <option value="all">Lv: すべて</option>
                ${[0,1,2,3,4,5,6].map(level => `<option value="${level}">Lv.${level}</option>`).join('')}
            </select>
            <select id="global-study-seen" aria-label="学習回数">
                <option value="all">学習回数: すべて</option>
                <option value="0">0回</option>
                <option value="1-2">1–2回</option>
                <option value="3-5">3–5回</option>
                <option value="6+">6回以上</option>
            </select>
            <select id="global-study-wrong" aria-label="赤判定回数">
                <option value="all">×回数: すべて</option>
                <option value="0">0回</option>
                <option value="1">1回</option>
                <option value="2+">2回以上</option>
                <option value="3+">3回以上</option>
            </select>
            <button type="button" id="global-study-filtered" class="study-inline-primary">${SVG_ICONS.cards}<span>絞り込み結果を学習</span><span id="global-study-filtered-count" class="study-inline-count">0</span></button>
            <button type="button" id="global-study-today" class="study-inline-secondary">今日 <span id="global-study-due-badge">0</span></button>
        `;
        controls.appendChild(group);

        const bindings = [
            ['global-study-status', 'status'], ['global-study-level', 'level'], ['global-study-seen', 'seen'], ['global-study-wrong', 'wrong']
        ];
        bindings.forEach(([id, key]) => {
            document.getElementById(id)?.addEventListener('change', event => {
                scopedGlobalFilter[key] = event.target.value;
                try { if (typeof renderGlobalVocabulary === 'function') renderGlobalVocabulary(); } catch (_) {}
            });
        });
        document.getElementById('global-study-filtered')?.addEventListener('click', () => {
            const entries = entriesFromGlobalFiltered();
            openStudyHub(entries, '絞り込み結果');
        });
        document.getElementById('global-study-today')?.addEventListener('click', () => openStudyHub());
    }

    function refreshGlobalStudyUi() {
        injectGlobalStudyControls();
        const filtered = entriesFromGlobalFiltered();
        const filteredCount = document.getElementById('global-study-filtered-count');
        if (filteredCount) filteredCount.textContent = String(filtered.length);
        const dueBadge = document.getElementById('global-study-due-badge');
        if (dueBadge) dueBadge.textContent = String(summarizeEntries().due);
    }

    function wrapGlobalRender() {
        if (typeof renderGlobalVocabulary !== 'function' || originalRenderGlobalVocabulary) return;
        originalRenderGlobalVocabulary = renderGlobalVocabulary;
        const wrapped = function () {
            const result = originalRenderGlobalVocabulary.apply(this, arguments);
            window.setTimeout(refreshGlobalStudyUi, 0);
            return result;
        };
        try { renderGlobalVocabulary = wrapped; } catch (_) {}
        window.renderGlobalVocabulary = wrapped;
    }

    function injectLibraryStudyCard() {
        if (document.getElementById('study-today-card')) return;
        const library = document.getElementById('library-section');
        const list = document.getElementById('library-list');
        if (!library || !list) return;
        const card = document.createElement('section');
        card.id = 'study-today-card';
        card.className = 'study-today-card';
        card.innerHTML = `
            <div class="study-today-heading">
                <div>
                    <span class="study-today-eyebrow">FLASHCARDS</span>
                    <h2>今日の学習</h2>
                </div>
                <button type="button" id="study-open-hub" class="study-primary-action">学習を始める</button>
            </div>
            <div class="study-today-stats">
                <div class="overdue"><span>期限超過</span><strong id="study-library-overdue">0</strong></div>
                <div class="due"><span>今日</span><strong id="study-library-due">0</strong></div>
                <div class="new"><span>新規</span><strong id="study-library-new">0</strong></div>
                <div class="total"><span>今日のセット</span><strong id="study-library-set">0</strong></div>
            </div>
            <div id="study-library-message" class="study-library-message"></div>
        `;
        library.insertBefore(card, list);
        document.getElementById('study-open-hub')?.addEventListener('click', () => openStudyHub());
    }

    function refreshLibraryStudyCard() {
        injectLibraryStudyCard();
        const summary = summarizeEntries();
        const selected = selectTodayEntries();
        const mapping = {
            'study-library-overdue': summary.overdue,
            'study-library-due': summary.dueToday,
            'study-library-new': summary.fresh,
            'study-library-set': selected.length
        };
        Object.entries(mapping).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = String(value);
        });
        const button = document.getElementById('study-open-hub');
        if (button) button.disabled = summary.total === 0;
        const message = document.getElementById('study-library-message');
        if (message) {
            if (!summary.total) message.textContent = '単語を登録すると、復習予定をここで管理できます。';
            else if (!summary.due && !summary.fresh) message.textContent = '今日が期限の復習はありません。';
            else if (summary.overdue) message.textContent = `復習 ${summary.due}語・新規 ${summary.fresh}語から今日のセットを作ります。`;
            else message.textContent = '復習期限と新規単語から今日のセットを自動で作ります。';
        }
    }

    function injectSidebarStudyControls() {
        if (document.getElementById('sidebar-study-controls')) return;
        const controls = document.getElementById('vocabulary-controls');
        if (!controls) return;
        const row = document.createElement('div');
        row.id = 'sidebar-study-controls';
        row.className = 'sidebar-study-controls';
        row.innerHTML = `
            <button type="button" id="sidebar-study-range" class="study-inline-primary">${SVG_ICONS.cards}<span id="sidebar-study-range-label">この章をカード出題</span><span id="sidebar-study-range-count" class="study-inline-count">0</span></button>
            <button type="button" id="sidebar-study-due" class="study-inline-secondary" aria-label="この範囲の要復習を学習">${SVG_ICONS.clock}<span id="sidebar-study-due-count">0</span></button>
        `;
        controls.appendChild(row);
        document.getElementById('sidebar-study-range')?.addEventListener('click', () => {
            const entries = currentRangeEntries();
            openStudyHub(entries, currentRangeLabel());
        });
        document.getElementById('sidebar-study-due')?.addEventListener('click', () => {
            const due = currentRangeEntries().filter(entry => studyView(entry.word).due);
            openStudyHub(due, `${currentRangeLabel()} · 要復習`);
        });
    }

    function refreshSidebarStudyControls() {
        injectSidebarStudyControls();
        const controls = document.getElementById('sidebar-study-controls');
        if (!controls) return;
        const active = typeof currentArticle !== 'undefined' && !!currentArticle;
        controls.hidden = !active;
        if (!active) return;
        const entries = currentRangeEntries();
        const due = entries.filter(entry => studyView(entry.word).due);
        const label = document.getElementById('sidebar-study-range-label');
        const rangeCount = document.getElementById('sidebar-study-range-count');
        const dueCount = document.getElementById('sidebar-study-due-count');
        if (label) label.textContent = window.SmartReaderChapterScope?.scope === 'article' ? 'この記事をカード出題' : 'この章をカード出題';
        if (rangeCount) rangeCount.textContent = String(entries.length);
        if (dueCount) dueCount.textContent = String(due.length);
        document.getElementById('sidebar-study-range')?.toggleAttribute('disabled', entries.length === 0);
        document.getElementById('sidebar-study-due')?.toggleAttribute('disabled', due.length === 0);
    }

    function wrapExistingViews() {
        if (typeof showLibrary === 'function' && !originalShowLibrary) {
            originalShowLibrary = showLibrary;
            const wrapped = function () {
                const result = originalShowLibrary.apply(this, arguments);
                window.setTimeout(refreshLibraryStudyCard, 0);
                return result;
            };
            try { showLibrary = wrapped; } catch (_) {}
            window.showLibrary = wrapped;
        }
        if (typeof renderList === 'function' && !originalRenderList) {
            originalRenderList = renderList;
            const wrapped = function () {
                const result = originalRenderList.apply(this, arguments);
                window.setTimeout(refreshSidebarStudyControls, 0);
                return result;
            };
            try { renderList = wrapped; } catch (_) {}
            window.renderList = wrapped;
        }
    }

    function refreshStudySurfaces() {
        refreshLibraryStudyCard();
        refreshGlobalStudyUi();
        refreshSidebarStudyControls();
        if (document.getElementById('study-hub-overlay')?.classList.contains('show')) updateLaunchSheet();
    }

    function injectStudyOverlays() {
        if (!document.getElementById('study-hub-overlay')) {
            const hub = document.createElement('div');
            hub.id = 'study-hub-overlay';
            hub.className = 'study-overlay';
            hub.innerHTML = `
                <div class="study-hub study-launch-sheet" role="dialog" aria-modal="true" aria-labelledby="study-hub-title">
                    <div class="study-sheet-handle" aria-hidden="true"></div>
                    <div class="study-hub-header">
                        <div class="study-launch-title-group">
                            <h2 id="study-hub-title">カード学習</h2>
                            <span id="study-launch-count" class="study-launch-count-badge">0語</span>
                        </div>
                        <button type="button" id="study-hub-close" class="study-icon-action" aria-label="閉じる">${SVG_ICONS.close}</button>
                    </div>
                    <div class="study-launch-group study-launch-inline-group">
                        <span class="study-launch-label">カードの向き</span>
                        <div class="study-launch-segment study-launch-dir-segment" role="group" aria-label="カードの向き">
                            <button type="button" data-launch-direction="term" class="active" aria-pressed="true">通常</button>
                            <button type="button" data-launch-direction="meaning" aria-pressed="false">逆向き</button>
                        </div>
                    </div>
                    <div class="study-launch-group">
                        <span class="study-launch-label">出題順</span>
                        <div class="study-launch-segment study-launch-sort-grid" role="group" aria-label="出題順">
                            <button type="button" data-launch-sort="weak" class="active" aria-pressed="true">苦手優先</button>
                            <button type="button" data-launch-sort="due" aria-pressed="false">期限優先</button>
                            <button type="button" data-launch-sort="unlearned" aria-pressed="false">未習得優先</button>
                            <button type="button" data-launch-sort="random" aria-pressed="false">ランダム</button>
                        </div>
                    </div>
                    <div class="study-launch-group">
                        <span class="study-launch-label">出題数</span>
                        <div class="study-launch-segment" role="group" aria-label="出題数">
                            <button type="button" data-launch-limit="10" aria-pressed="false">10語</button>
                            <button type="button" data-launch-limit="20" class="active" aria-pressed="true">20語</button>
                            <button type="button" data-launch-limit="all" aria-pressed="false">全部</button>
                            <button type="button" data-launch-limit="custom" aria-pressed="false">カスタム</button>
                        </div>
                        <div id="study-launch-custom-row" class="study-launch-custom-row" hidden>
                            <span class="study-launch-custom-label">指定語数</span>
                            <div class="study-launch-stepper">
                                <button type="button" class="study-launch-step-btn" data-launch-custom-step="-5" aria-label="5語減らす">−5</button>
                                <input type="number" id="study-launch-custom-input" inputmode="numeric" min="1" max="999" step="1" value="30" aria-label="カスタム出題数">
                                <span class="study-launch-custom-unit">語</span>
                                <button type="button" class="study-launch-step-btn" data-launch-custom-step="5" aria-label="5語増やす">+5</button>
                            </div>
                        </div>
                    </div>
                    <p id="study-hub-status" class="study-hub-status" role="status" aria-live="polite"></p>
                    <button type="button" id="study-launch-start" class="study-primary-action study-launch-cta">学習をはじめる</button>
                </div>
            `;
            document.body.appendChild(hub);
            hub.querySelector('#study-hub-close')?.addEventListener('click', closeStudyHub);
            hub.querySelectorAll('[data-launch-direction]').forEach(btn => {
                btn.addEventListener('click', () => {
                    uiState.launchDirection = btn.dataset.launchDirection;
                    updateSettings({ cardFront: uiState.launchDirection });
                    updateLaunchSheet();
                });
            });
            hub.querySelectorAll('[data-launch-sort]').forEach(btn => {
                btn.addEventListener('click', () => {
                    uiState.launchSort = btn.dataset.launchSort;
                    updateLaunchSheet();
                });
            });
            hub.querySelectorAll('[data-launch-limit]').forEach(btn => {
                btn.addEventListener('click', () => {
                    uiState.launchLimit = btn.dataset.launchLimit;
                    updateLaunchSheet();
                    if (uiState.launchLimit === 'custom') {
                        hub.querySelector('#study-launch-custom-input')?.focus();
                    }
                });
            });
            hub.querySelectorAll('[data-launch-custom-step]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const delta = Number(btn.dataset.launchCustomStep) || 0;
                    uiState.customLaunchLimit = clampInteger(uiState.customLaunchLimit + delta, 1, 999, DEFAULT_CUSTOM_LAUNCH_LIMIT);
                    persistStudySettings();
                    updateLaunchSheet();
                });
            });
            const launchCustomInput = hub.querySelector('#study-launch-custom-input');
            launchCustomInput?.addEventListener('input', () => {
                const parsed = Number(launchCustomInput.value);
                if (!Number.isFinite(parsed) || parsed < 1) return;
                uiState.customLaunchLimit = clampInteger(parsed, 1, 999, DEFAULT_CUSTOM_LAUNCH_LIMIT);
                persistStudySettings();
                updateLaunchSheet();
            });
            launchCustomInput?.addEventListener('change', () => {
                uiState.customLaunchLimit = clampInteger(launchCustomInput.value, 1, 999, DEFAULT_CUSTOM_LAUNCH_LIMIT);
                launchCustomInput.value = String(uiState.customLaunchLimit);
                persistStudySettings();
                updateLaunchSheet();
            });
            hub.querySelector('#study-launch-start')?.addEventListener('click', launchFromSheet);
            hub.addEventListener('click', event => { if (event.target === hub) closeStudyHub(); });
        }

        if (!document.getElementById('study-session-overlay')) {
            const overlay = document.createElement('div');
            overlay.id = 'study-session-overlay';
            overlay.className = 'study-session-overlay';
            overlay.innerHTML = `
                <div class="study-session-shell" role="dialog" aria-modal="true" aria-label="フラッシュカード学習">
                    <header class="study-session-header">
                        <button type="button" id="study-session-close" class="study-icon-action" aria-label="学習を終了">${SVG_ICONS.close}</button>
                        <div class="study-session-progress-wrap"><strong id="study-session-progress">1 / 1</strong><span id="study-session-round">学習</span><span id="study-session-streak" class="study-session-streak" hidden></span></div>
                        <div class="study-session-header-right">
                            <button type="button" id="study-session-undo" class="study-icon-action" aria-label="直前の判定を戻す">${SVG_ICONS.undo}</button>
                            <button type="button" id="study-session-autoplay" class="study-icon-action" aria-label="聞き流し自動再生" aria-pressed="false" title="聞き流し自動再生">${SVG_ICONS.play}</button>
                            <button type="button" id="study-session-settings" class="study-icon-action" aria-label="フラッシュカード設定" title="フラッシュカード設定">${SVG_ICONS.settings}</button>
                        </div>
                    </header>
                    <div class="study-session-progress-bar" aria-hidden="true"><span id="study-session-progress-fill"></span></div>
                    <div id="study-answer-feedback" class="study-answer-feedback" aria-live="polite"></div>
                    <div id="study-session-stage" class="study-session-stage"></div>
                    <div id="study-session-source" class="study-session-source"></div>
                    <div id="study-session-settings-backdrop" class="study-ss-backdrop" hidden>
                        <div class="study-ss-sheet" role="dialog" aria-modal="true" aria-labelledby="study-ss-title">
                            <div class="study-sheet-handle" aria-hidden="true"></div>
                            <div class="study-hub-header">
                                <h2 id="study-ss-title">カード設定</h2>
                                <button type="button" id="study-ss-close" class="study-icon-action" aria-label="閉じる">${SVG_ICONS.close}</button>
                            </div>
                            <div class="study-ss-group">
                                <div class="study-ss-row-head">
                                    <span class="study-launch-label">カードの表</span>
                                    <div class="study-launch-segment study-ss-seg-2" role="group" aria-label="カードの表">
                                        <button type="button" data-ss-front="term" aria-pressed="true">用語</button>
                                        <button type="button" data-ss-front="meaning" aria-pressed="false">意味</button>
                                    </div>
                                </div>
                                <p class="study-ss-hint">「意味」にすると逆向き専用の成績として別カウントされます</p>
                            </div>
                            <div class="study-ss-group">
                                <span class="study-launch-label">音声再生</span>
                                <label class="study-ss-toggle">
                                    <span>用語を自動読み上げ</span>
                                    <input type="checkbox" id="study-ss-speak-term">
                                </label>
                                <label class="study-ss-toggle">
                                    <span>意味（日本語）も読み上げ</span>
                                    <input type="checkbox" id="study-ss-speak-meaning">
                                </label>
                                <label class="study-ss-toggle">
                                    <span>聞き流し自動進行</span>
                                    <input type="checkbox" id="study-ss-autoplay">
                                </label>
                                <div class="study-ss-row-head" style="margin-top:6px;">
                                    <span class="study-ss-sub-label">めくるまでの間</span>
                                    <div class="study-launch-segment study-ss-seg-3" role="group" aria-label="めくるまでの間">
                                        <button type="button" data-ss-delay="2" aria-pressed="false">2秒</button>
                                        <button type="button" data-ss-delay="3" aria-pressed="true">3秒</button>
                                        <button type="button" data-ss-delay="5" aria-pressed="false">5秒</button>
                                    </div>
                                </div>
                            </div>
                            <div class="study-ss-group">
                                <div class="study-ss-row-head">
                                    <span class="study-launch-label">例文表示</span>
                                    <div class="study-launch-segment study-ss-seg-3" role="group" aria-label="例文表示">
                                        <button type="button" data-ss-example="back" aria-pressed="true">裏面</button>
                                        <button type="button" data-ss-example="always" aria-pressed="false">常に</button>
                                        <button type="button" data-ss-example="none" aria-pressed="false">なし</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);
            overlay.querySelector('#study-session-close')?.addEventListener('click', () => closeSession(false));
            overlay.querySelector('#study-session-undo')?.addEventListener('click', undoLast);
            overlay.querySelector('#study-session-autoplay')?.addEventListener('click', () => toggleAutoplay());
            overlay.querySelector('#study-session-settings')?.addEventListener('click', openSessionSettingsSheet);
            overlay.querySelector('#study-ss-close')?.addEventListener('click', closeSessionSettingsSheet);
            overlay.querySelector('#study-session-settings-backdrop')?.addEventListener('click', event => {
                if (event.target.id === 'study-session-settings-backdrop') closeSessionSettingsSheet();
            });
            overlay.querySelectorAll('[data-ss-front]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const nextFront = btn.dataset.ssFront === 'meaning' ? 'meaning' : 'term';
                    updateSettings({ cardFront: nextFront });
                    if (session) {
                        session.direction = nextFront;
                        if (!session.finished) renderSession();
                    }
                    syncSessionSettingsSheet();
                });
            });
            overlay.querySelector('#study-ss-speak-term')?.addEventListener('change', event => {
                updateSettings({ autoSpeakTerm: !!event.target.checked });
            });
            overlay.querySelector('#study-ss-speak-meaning')?.addEventListener('change', event => {
                updateSettings({ autoSpeakMeaning: !!event.target.checked });
            });
            overlay.querySelector('#study-ss-autoplay')?.addEventListener('change', event => {
                toggleAutoplay(!!event.target.checked);
            });
            overlay.querySelectorAll('[data-ss-delay]').forEach(btn => {
                btn.addEventListener('click', () => {
                    updateSettings({ autoplayDelaySec: Number(btn.dataset.ssDelay) || 3 });
                    syncSessionSettingsSheet();
                });
            });
            overlay.querySelectorAll('[data-ss-example]').forEach(btn => {
                btn.addEventListener('click', () => {
                    updateSettings({ exampleMode: btn.dataset.ssExample });
                    if (session && !session.finished) renderCardContent(currentSessionEntry());
                    syncSessionSettingsSheet();
                });
            });
        }
    }

    function syncSessionSettingsSheet() {
        const backdrop = document.getElementById('study-session-settings-backdrop');
        if (!backdrop) return;
        const activeFront = session?.direction || uiState.cardFront || 'term';
        backdrop.querySelectorAll('[data-ss-front]').forEach(btn => {
            const active = btn.dataset.ssFront === activeFront;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        const termEl = backdrop.querySelector('#study-ss-speak-term');
        if (termEl) termEl.checked = !!uiState.autoSpeakTerm;
        const meanEl = backdrop.querySelector('#study-ss-speak-meaning');
        if (meanEl) meanEl.checked = !!uiState.autoSpeakMeaning;
        const autoEl = backdrop.querySelector('#study-ss-autoplay');
        if (autoEl) autoEl.checked = !!autoplayState.active;
        backdrop.querySelectorAll('[data-ss-delay]').forEach(btn => {
            const active = Number(btn.dataset.ssDelay) === Number(uiState.autoplayDelaySec || 3);
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        backdrop.querySelectorAll('[data-ss-example]').forEach(btn => {
            const active = btn.dataset.ssExample === uiState.exampleMode;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    }

    function openSessionSettingsSheet() {
        if (autoplayState.active) {
            autoplayState.token += 1;
            if (autoplayState.timer) {
                clearTimeout(autoplayState.timer);
                autoplayState.timer = null;
            }
            try { window.speechSynthesis?.cancel?.(); } catch (_) {}
        }
        syncSessionSettingsSheet();
        const backdrop = document.getElementById('study-session-settings-backdrop');
        if (backdrop) backdrop.hidden = false;
    }

    function closeSessionSettingsSheet() {
        const backdrop = document.getElementById('study-session-settings-backdrop');
        const wasOpen = !!backdrop && !backdrop.hidden;
        if (backdrop) backdrop.hidden = true;
        if (wasOpen && autoplayState.active && session && !session.finished) {
            scheduleAutoplayStep();
        }
    }

    function injectStyles() {
        if (document.getElementById('flashcard-study-style')) return;
        const style = document.createElement('style');
        style.id = 'flashcard-study-style';
        style.textContent = `
            :root{--study-red:#b84b44;--study-red-bg:#faecea;--study-green:#367d56;--study-green-bg:#eaf4ee;--study-amber:#996b2b;--study-amber-bg:#f8f0e2;--study-paper:#fffdf9;--study-ink:#3f352d;--study-border:#e4d9ce}
            [hidden]{display:none!important}
            .study-today-card{margin:14px 0 18px;padding:16px;border:1px solid var(--study-border);border-radius:14px;background:linear-gradient(135deg,#fffdf9,#f8f2eb)}
            .study-today-heading{display:flex;align-items:center;justify-content:space-between;gap:14px}.study-today-heading h2,.study-hub-header h2{margin:0;color:var(--study-ink)}
            .study-today-eyebrow{font-size:.68rem;letter-spacing:.12em;font-weight:800;color:#8b7765}.study-today-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:14px}
            .study-today-stats>div{padding:10px;border-radius:10px;background:#fff;border:1px solid #ece3da;min-width:0}.study-today-stats span{display:block;color:#7e7267;font-size:.75rem}.study-today-stats strong{display:block;margin-top:2px;font-size:1.35rem;color:#493f36}
            .study-today-stats .overdue strong{color:var(--study-red)}.study-today-stats .total strong{color:var(--sr-primary,#7a5534)}.study-library-message{margin-top:10px;color:#776b60;font-size:.8rem}
            .study-primary-action{border:1px solid var(--sr-primary,#7a5534);background:var(--sr-primary,#7a5534);color:#fff;font-weight:700;min-height:40px;padding:8px 16px;border-radius:10px;cursor:pointer}
            .study-inline-primary{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:5px 11px;border:1px solid var(--sr-border,#e4d9ce);border-radius:9px;background:var(--sr-surface-hover,#f4ede4);color:var(--sr-primary,#7a5534);font-weight:700;font-size:.82rem;white-space:nowrap;cursor:pointer}
            .study-inline-primary:hover{background:#ece2d6}
            .study-inline-secondary{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:34px;padding:5px 10px;border:1px solid var(--sr-border,#dfd4c8);border-radius:9px;background:var(--sr-surface,#fff);color:#6b5c4e;font-weight:700;font-size:.8rem;white-space:nowrap;cursor:pointer}
            .study-inline-count{display:inline-flex;min-width:20px;justify-content:center;padding:1px 6px;border-radius:999px;background:rgba(122,85,52,.12);color:var(--sr-primary,#7a5534);font-size:.74rem;font-weight:800}
            .global-study-controls{display:contents}.global-study-controls select{min-width:118px}
            .sidebar-study-controls{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;margin:6px 0 2px}.sidebar-study-controls[hidden]{display:none!important}.sidebar-study-controls button:disabled,.study-primary-action:disabled{opacity:.42;cursor:not-allowed}
            .study-overlay{position:fixed;inset:0;z-index:12000;display:none;align-items:flex-end;justify-content:center;padding:16px;background:rgba(36,29,23,.42);backdrop-filter:blur(4px)}.study-overlay.show{display:flex}
            .study-launch-sheet{width:min(480px,100%);padding:10px 18px calc(18px + env(safe-area-inset-bottom));border-radius:20px;background:var(--sr-surface,#fffdf9);box-shadow:0 20px 56px rgba(36,29,23,.22);border:1px solid var(--sr-border,#e5dbd1)}
            .study-sheet-handle{width:36px;height:4px;margin:0 auto 12px;border-radius:999px;background:#d8cdc2}
            .study-hub-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
            .study-launch-title-group{display:flex;align-items:center;gap:8px;min-width:0}
            .study-launch-title-group h2{font-size:1.05rem;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
            .study-launch-count-badge{flex:0 0 auto;padding:2px 8px;border-radius:999px;background:#f2ebe3;color:#745e4b;font-size:.76rem;font-weight:800}
            .study-icon-action{width:38px;height:38px;border-radius:50%;border:1px solid #e2d8ce;background:#fff;color:#65594d;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 auto}.study-icon-action:disabled{opacity:.35;cursor:default}
            .study-launch-group{margin-bottom:12px}
            .study-launch-label{display:block;margin-bottom:6px;font-size:.74rem;font-weight:700;color:#85776b}
            .study-launch-segment{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:3px;border-radius:10px;background:#f3ede6}
            .study-launch-custom-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;padding:6px 10px;border-radius:10px;background:#f9f6f1;border:1px solid #ebe2d8}
            .study-launch-custom-label{font-size:.78rem;font-weight:700;color:#77695c}
            .study-launch-stepper{display:inline-flex;align-items:center;gap:6px}
            .study-launch-step-btn{min-width:38px;min-height:30px;padding:0 8px;border:1px solid #e2d7cb;border-radius:8px;background:#fff;color:#5b4c3f;font-size:.78rem;font-weight:800;cursor:pointer}
            .study-launch-stepper input{width:64px;min-height:32px;padding:2px 6px;border:1px solid #dfd4c8;border-radius:8px;background:#fff;color:#2f2620;font-size:16px;font-weight:800;text-align:center;font-variant-numeric:tabular-nums}
            .study-launch-custom-unit{font-size:.8rem;font-weight:700;color:#6b5c4e}
            .study-launch-sort-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
            .study-launch-segment button{min-height:32px;padding:4px 6px;border:0;border-radius:8px;background:transparent;color:#77695c;font-size:.78rem;font-weight:700;cursor:pointer;white-space:nowrap}
            .study-launch-segment button.active{background:#fff;color:#3f352d;box-shadow:0 1px 4px rgba(55,44,35,.1)}
            .study-launch-cta{width:100%;min-height:42px;margin-top:6px;font-size:.92rem}
            .study-hub-status{min-height:1em;margin:4px 0 6px;color:var(--study-red);font-size:.8rem}
            .study-session-overlay{position:fixed;inset:0;z-index:13000;display:none;background:#f6f2ed;overflow:auto;overscroll-behavior:none}.study-session-overlay.show{display:block}.study-session-open{overflow:hidden}
            .study-session-shell{position:relative;width:min(640px,100%);min-height:100%;margin:0 auto;padding:max(12px,env(safe-area-inset-top)) 16px max(18px,env(safe-area-inset-bottom));display:flex;flex-direction:column}
            .study-session-header{display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:8px}
            .study-session-header-right{display:inline-flex;align-items:center;gap:4px}
            .study-icon-action.is-active{background:var(--sr-primary,#7a5534);color:#fff;border-color:var(--sr-primary,#7a5534)}
            .study-launch-inline-group{display:flex;align-items:center;justify-content:space-between;gap:10px}
            .study-launch-dir-segment{grid-template-columns:repeat(2,minmax(0,1fr));min-width:136px}
            .study-card-meaning-front{font-size:clamp(1.25rem,5vw,1.65rem);font-weight:800;line-height:1.45;color:#2f2620;word-break:break-word}
            .study-card-pill.is-reverse{background:#ece6f8;color:#5b4291}
            .study-autoplay-bar{display:flex;align-items:center;justify-content:center;gap:10px;width:min(300px,100%)}
            .study-autoplay-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:46px;height:44px;padding:0 14px;border:1px solid #e2d7cb;border-radius:12px;background:#fff;color:#4f4236;font-size:.84rem;font-weight:800;cursor:pointer}
            .study-autoplay-btn.is-primary{flex:1;border-color:transparent;background:var(--sr-primary,#7a5534);color:#fff}
            .study-ss-backdrop{position:fixed;inset:0;z-index:13200;display:flex;align-items:flex-end;justify-content:center;background:rgba(36,28,22,.36);padding:0}
            .study-ss-sheet{width:min(520px,100%);max-height:84vh;overflow:auto;padding:10px 18px max(20px,env(safe-area-inset-bottom));border-radius:20px 20px 0 0;background:#fffdf9;box-shadow:0 -12px 32px rgba(45,35,28,.18)}
            .study-ss-group{padding:12px 0;border-top:1px solid #efe7de}
            .study-ss-group:first-of-type{border-top:0;padding-top:4px}
            .study-ss-row-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
            .study-ss-seg-2{grid-template-columns:repeat(2,minmax(0,1fr));min-width:140px}
            .study-ss-seg-3{grid-template-columns:repeat(3,minmax(0,1fr));min-width:168px}
            .study-ss-hint{margin:6px 0 0;font-size:.74rem;color:#8a7c6e}
            .study-ss-sub-label{font-size:.8rem;font-weight:700;color:#6c5e51}
            .study-ss-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:38px;font-size:.86rem;font-weight:700;color:#3f352d;cursor:pointer}
            .study-ss-toggle input{width:18px;height:18px;accent-color:var(--sr-primary,#7a5534)}
            .study-summary-continue-box{display:flex;flex-direction:column;gap:8px;width:100%;padding:12px;border:1px solid #e6ddd3;border-radius:14px;background:#faf6f1}
            .study-summary-continue-btn{width:100%;min-height:42px}
            .study-summary-continue-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px}
            .study-summary-continue-label{font-size:.76rem;font-weight:700;color:#7a6c5f}
            .study-summary-all-chip{min-height:30px;padding:0 10px;border:1px solid #dfd4c8;border-radius:999px;background:#fff;color:#5e4f42;font-size:.74rem;font-weight:700;cursor:pointer}
            .study-summary-close-secondary{flex:1;min-height:42px;padding:8px 14px;border:1px solid #dfd4c8;border-radius:12px;background:#fff;color:#5b4d40;font-size:.88rem;font-weight:800;cursor:pointer}.study-session-progress-wrap{text-align:center;min-width:0}.study-session-progress-wrap strong{display:block;font-size:.98rem;color:#3f352d}.study-session-progress-wrap>span{display:inline-block;margin:1px 3px 0;color:#817568;font-size:.74rem;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.study-session-streak{padding:2px 7px;border-radius:999px;background:#fff0d5;color:#9b5b08!important;font-weight:800}.study-session-streak[hidden]{display:none!important}
            .study-session-progress-bar{height:4px;margin:8px 46px 0;border-radius:999px;background:#e8dfd6;overflow:hidden}.study-session-progress-bar span{display:block;width:0;height:100%;border-radius:inherit;background:var(--sr-primary,#7a5534);transition:width .24s ease}
            .study-answer-feedback{position:absolute;z-index:20;top:72px;left:50%;transform:translate(-50%,-8px) scale(.94);display:flex;flex-direction:column;align-items:center;gap:2px;min-width:140px;max-width:82%;padding:8px 14px;border:1px solid #dfd5cb;border-radius:14px;background:rgba(255,253,249,.96);box-shadow:0 8px 24px rgba(67,57,48,.12);opacity:0;pointer-events:none}.study-answer-feedback.show{animation:study-feedback-pop .2s ease-out forwards}.study-answer-feedback strong{font-size:.94rem;color:#433930}.study-answer-feedback span{font-size:.7rem;color:#76695e}@keyframes study-feedback-pop{from{opacity:0;transform:translate(-50%,-8px) scale(.94)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
            .study-session-stage{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-height:420px;padding:8px 0}
            .study-gesture-field{position:relative;width:min(460px,92vw);padding:26px 0 6px}
            .study-flashcard{--study-feedback-alpha:0;position:relative;width:100%;height:min(520px,60dvh);min-height:320px;max-height:560px;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;transition:transform .22s ease;transform-origin:center center;outline:none}.study-flashcard.is-dragging{cursor:grabbing;transition:none}.study-flashcard.is-committing{transition:transform .19s ease-out}
            .study-flashcard-inner{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .28s ease}.study-flashcard.flipped .study-flashcard-inner{transform:rotateY(180deg)}
            .study-card-face{position:absolute;inset:0;backface-visibility:hidden;border:1px solid #e2d7cc;border-radius:20px;background:var(--study-paper);box-shadow:0 12px 32px rgba(72,58,46,.1);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:48px 22px 16px;text-align:center;overflow:auto}.study-card-back{transform:rotateY(180deg)}
            .study-card-front-body,.study-card-back-body{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:safe center;width:100%;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;padding:4px 2px;touch-action:pan-y}
            .study-card-pill{position:absolute;top:16px;left:16px;padding:3px 9px;border-radius:999px;font-size:.68rem;font-weight:800;letter-spacing:.02em}
            .study-card-pill.is-requeue{background:var(--study-red-bg);color:var(--study-red)}
            .study-card-pill.is-new{background:#f0eae2;color:#786452}
            .study-card-tap-hint{margin-top:12px;font-size:.72rem;color:#a09386;letter-spacing:.02em}
            .study-card-back-actions{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid #efe7de;width:100%;flex-shrink:0}
            .study-card-back-action{display:inline-flex;align-items:center;gap:5px;min-height:32px;padding:4px 11px;border:1px solid #e3d9ce;border-radius:999px;background:#faf6f1;color:#66584b;font-size:.74rem;font-weight:700;cursor:pointer}
            .study-card-back-action:hover{background:#f1e9df}
            .study-card-selectable{user-select:text!important;-webkit-user-select:text!important;-webkit-touch-callout:default;touch-action:auto;cursor:text}
            .study-card-corner-action{position:absolute;z-index:9;top:12px;width:36px;height:36px;border:1px solid #e5dcd2;border-radius:50%;background:rgba(255,253,249,.95);color:#6e6054;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation}.study-card-copy{right:56px}.study-card-speak{right:14px}
            .study-card-judge{position:absolute;z-index:5;top:58px;right:18px;width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:1.7rem;font-weight:900;opacity:var(--study-feedback-alpha);pointer-events:none}.study-flashcard[data-direction=wrong] .study-card-judge{background:var(--study-red)}.study-flashcard[data-direction=known] .study-card-judge{background:var(--study-green)}.study-flashcard[data-direction=unsure] .study-card-judge{background:var(--study-amber)}
            .study-card-word{font-size:clamp(1.9rem,7vw,3rem);font-weight:800;color:#3f352d;line-height:1.15;overflow-wrap:anywhere}.study-card-surface{margin-top:8px;color:#7d7064;font-size:.94rem}.study-card-meta{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;margin-top:12px}.study-card-meta span{padding:2px 8px;border-radius:999px;background:#eee7df;color:#716458;font-size:.7rem}.study-card-back-word{font-size:1.05rem;font-weight:800;color:#7b6b5c;padding:0 48px}.study-card-meaning{margin-top:10px;font-size:clamp(1.15rem,4.5vw,1.6rem);font-weight:750;color:#352e28;line-height:1.4;padding:0 40px}.study-card-other-meanings{display:grid;gap:2px;margin-top:6px;color:#8b7f74;font-size:.84rem;font-weight:500;line-height:1.4}.study-card-other-meanings>div::before{content:'・'}.study-card-memo{margin-top:10px;color:#6f6257;font-size:.82rem;line-height:1.45}.study-card-context{width:100%;margin-top:12px;padding:10px 12px;border-radius:10px;background:#f5f0ea;color:#65594e;font-size:.8rem;line-height:1.45;text-align:left;flex-shrink:0}.study-card-context-front{margin-top:12px;max-height:36%;overflow:auto;font-size:.8rem}.study-card-source{margin-top:10px;color:#95887b;font-size:.7rem}.study-card-studyline{max-width:100%;margin-top:3px;color:#8c7c6d;font-size:.68rem;line-height:1.4;text-align:center}
            .study-direction-hint{position:absolute;z-index:0;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:.95rem;font-weight:800;opacity:.32;pointer-events:none}.hint-wrong{left:-4px;top:50%;transform:translateY(-50%);background:var(--study-red)}.hint-known{right:-4px;top:50%;transform:translateY(-50%);background:var(--study-green)}.hint-unsure{left:50%;top:0;transform:translateX(-50%);background:var(--study-amber)}
            .study-touch-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;width:100%;max-width:300px;margin:2px auto 0}.study-touch-actions.is-reentry-practice{grid-template-columns:repeat(2,minmax(0,1fr));max-width:220px}
            .study-judge-control{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:0}
            .study-judge-button{width:100%;height:48px;border:1px solid transparent;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .12s ease,background .12s ease}
            .study-judge-button:active{transform:scale(.96)}
            .study-judge-button.wrong{background:var(--study-red-bg);border-color:#e8c5c2;color:var(--study-red)}
            .study-judge-button.unsure{background:var(--study-amber-bg);border-color:#e5d2b3;color:var(--study-amber)}
            .study-judge-button.known{background:var(--study-green-bg);border-color:#bddbc9;color:var(--study-green)}
            .study-judge-interval{font-size:.72rem;font-weight:700;color:#84776b;line-height:1}
            .study-session-source{text-align:center;color:#8a7c70;font-size:.72rem;min-height:1.2em;margin-top:4px}
            .study-session-summary{width:min(440px,94vw);padding:24px 20px;border:1px solid #e3d9cf;border-radius:20px;background:#fffdf9;text-align:center;box-shadow:0 12px 34px rgba(70,55,44,.09)}
            .study-summary-mark{width:48px;height:48px;margin:0 auto 10px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--study-green-bg);color:var(--study-green)}
            .study-session-summary h2{margin:0 0 6px;font-size:1.2rem;color:#3f352d}
            .study-summary-main{display:flex;align-items:baseline;justify-content:center;gap:6px}.study-summary-main strong{font-size:2.1rem;color:#3f352d}.study-summary-main span{color:#7b6e62;font-size:.88rem}
            .study-summary-goal-note{margin:8px 0 0;font-size:.8rem;font-weight:700;color:#7a6551}
            .study-summary-judges{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:16px 0}
            .study-judge-stat{display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 8px;border-radius:12px;background:#f7f3ee}
            .study-judge-stat span{display:inline-flex;align-items:center;justify-content:center}
            .study-judge-stat.wrong{color:var(--study-red);background:var(--study-red-bg)}
            .study-judge-stat.unsure{color:var(--study-amber);background:var(--study-amber-bg)}
            .study-judge-stat.known{color:var(--study-green);background:var(--study-green-bg)}
            .study-judge-stat strong{font-size:1.05rem}
            .study-summary-actions-stack{display:grid;gap:10px;margin-top:14px}
            .study-summary-waiting-box,.study-summary-care-box{display:grid;gap:8px;padding:11px 12px;border:1px solid #ecd9b5;border-radius:12px;background:#fcf6eb;text-align:center}.study-summary-care-note{margin:0;font-size:.8rem;font-weight:700;color:#7f5a1f}.study-summary-care-row{display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left;font-size:.84rem}.study-summary-care-row span{min-width:0;overflow-wrap:anywhere}.study-summary-care-row button{flex:0 0 auto;min-height:34px;padding:5px 10px;border:1px solid #e2c897;border-radius:9px;background:#fff;color:#75511b;font-weight:700;cursor:pointer}.study-summary-care-row button:disabled{opacity:.55;cursor:default}
            .study-summary-waiting-note{margin:0;font-size:.8rem;font-weight:700;color:#7f5a1f;line-height:1.4}
            .study-summary-waiting-btn{width:100%;min-height:40px;padding:7px 12px;border:1px solid #e2c897;border-radius:10px;background:#fff;color:#75511b;font-size:.86rem;font-weight:700;cursor:pointer}
            .study-summary-retry-btn{width:100%;min-height:42px;padding:8px 14px;border:1px solid #e2d2c0;border-radius:11px;background:#f6eee4;color:#734f2d;font-size:.88rem;font-weight:700;cursor:pointer}
            .study-summary-actions{display:flex;align-items:center;justify-content:center;gap:10px}
            .study-summary-words{margin-top:18px;text-align:left}
            .study-summary-words-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
            .study-summary-words-head strong{font-size:.9rem;color:#3f352d}
            .study-summary-hide-chips{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px}
            .study-summary-hide-chips button{min-height:30px;padding:4px 11px;border:1px solid #e2d7cc;border-radius:999px;background:#fff;color:#77695c;font-size:.76rem;font-weight:700;cursor:pointer}
            .study-summary-hide-chips button.active{border-color:var(--sr-primary,#7a5534);color:var(--sr-primary,#7a5534);background:#f5eee6}
            .study-summary-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:.86rem}
            .study-summary-table th{padding:6px 6px;border-bottom:1.5px solid #e6ddd3;color:#8a7c6e;font-size:.72rem;font-weight:800;text-align:left}
            .study-summary-table td{padding:7px 6px;border-bottom:1px solid #f0e8de;color:#3f352d;vertical-align:middle;overflow-wrap:anywhere}
            .study-summary-table th:first-child,.study-summary-td-mark{width:26px;text-align:center;font-weight:900}
            .study-summary-table th:last-child,.study-summary-td-actions{width:72px;text-align:right;white-space:nowrap}
            .study-summary-mark-wrong{color:var(--study-red)}
            .study-summary-mark-unsure{color:var(--study-amber)}
            .study-summary-mark-known{color:var(--study-green)}
            .study-summary-mark-none{color:#b7a99a}
            .study-summary-cell{display:block;min-width:0}
            button.study-summary-cell{border:0;background:transparent;padding:0;color:#b7a99a;font-size:.86rem;cursor:pointer;text-align:left}
            .study-summary-row-btn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:1px solid #e3d9ce;border-radius:9px;background:#faf6f1;color:#66584b;cursor:pointer;margin-left:4px}
            .study-summary-row-btn:hover{background:#f1e9df}
            .study-summary-actions .study-primary-action{flex:1}
            .study-session-stage.reward-known .study-card-face{box-shadow:0 18px 44px rgba(54,143,87,.2)}
            .study-session-stage.reward-special .study-card-face{box-shadow:0 20px 54px rgba(226,154,42,.27)}
            .study-reward-burst{position:absolute;z-index:24;left:50%;top:42%;width:10px;height:10px;pointer-events:none}
            .study-reward-burst i{--a:calc(var(--reward-i) * 36deg);position:absolute;left:0;top:0;width:7px;height:7px;border-radius:2px;background:#e5a83d;animation:study-reward-particle .72s ease-out forwards;transform:rotate(var(--a)) translateY(-8px)}
            .study-reward-burst.is-weak-clear i:nth-child(3n){background:#64ad7d}.study-reward-burst i:nth-child(2n){border-radius:50%;background:#d87562}
            @keyframes study-reward-particle{0%{opacity:1;transform:rotate(var(--a)) translateY(-8px) scale(1)}100%{opacity:0;transform:rotate(var(--a)) translateY(-115px) scale(.3)}}
            .study-session-overlay.study-summary-mode{overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain}
            .study-session-shell.study-summary-mode{height:auto;min-height:100%;overflow:visible;padding-top:max(8px,env(safe-area-inset-top));padding-bottom:max(18px,env(safe-area-inset-bottom))}
            .study-session-stage.study-summary-active{flex:0 0 auto;min-height:0;padding:8px 0 12px}
            .study-session-stage.study-summary-active .study-session-summary{box-sizing:border-box;width:min(480px,94vw);margin:0 auto;padding:18px 16px 16px;border-radius:18px}
            .study-session-stage.study-summary-active .study-summary-mark{width:44px;height:44px;margin-bottom:6px}
            .study-session-stage.study-summary-active .study-session-summary h2{margin:0 0 4px;font-size:1.18rem}
            .study-session-stage.study-summary-active .study-summary-main strong{font-size:1.95rem}
            .study-session-stage.study-summary-active .study-summary-main span{font-size:.84rem}
            .study-session-stage.study-summary-active .study-summary-judges{gap:8px;margin:12px 0}
            @media(max-width:520px){.study-session-stage.study-summary-active .study-session-summary{width:100%;padding:15px 14px 14px}}
            @media(prefers-reduced-motion:reduce){.study-reward-burst{display:none}.study-session-stage.reward-known .study-card-face,.study-session-stage.reward-special .study-card-face{box-shadow:0 12px 32px rgba(72,58,46,.1)}}
            @media(max-width:700px){.study-overlay{padding:0}.study-launch-sheet{width:100%;border-radius:20px 20px 0 0;border-bottom:0}.study-today-card{margin:10px 0 14px;padding:12px}.study-today-stats{grid-template-columns:1fr 1fr}.global-study-controls{display:grid;grid-template-columns:1fr 1fr;grid-column:1/-1;gap:6px;width:100%}.global-study-controls select,.global-study-controls button{width:100%;min-width:0;font-size:13px}.study-session-shell{padding:max(10px,env(safe-area-inset-top)) 12px max(14px,env(safe-area-inset-bottom))}.study-session-stage{min-height:0}.study-gesture-field{width:min(92vw,440px)}.study-card-face{padding:44px 18px 14px}}
        `;
        document.head.appendChild(style);
    }

    function bindGlobalKeyboard() {
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                if (document.getElementById('study-hub-overlay')?.classList.contains('show')) closeStudyHub();
                else if (session) closeSession(false);
            }
        });
    }

    function getActiveSessionSnapshot() {
        if (!session) return null;
        const snapStudyMode = session.direction === 'meaning' ? 'meaning' : 'term';
        const entries = (Array.isArray(session.initialEntries) ? session.initialEntries : []).map(entry => {
            const attempt = session.attempts instanceof Map ? session.attempts.get(entry.key) : null;
            const senseDisplay = resolveStudySenseDisplay(entry.word || {});
            const view = entry.word ? studyView(entry.word, snapStudyMode) : null;
            return {
                key: entry.key || '',
                articleId: entry.articleId ?? entry.article?.id ?? null,
                articleTitle: String(entry.articleTitle || entry.article?.name || ''),
                chapterId: entry.chapterId ?? null,
                chapterTitle: String(entry.chapterTitle || ''),
                word: String(entry.word?.word || entry.word?.surfaceText || ''),
                meaning: senseDisplay.meaning,
                otherMeanings: [...senseDisplay.otherMeanings],
                weaknessScore: Number(view?.weaknessScore) || 0,
                difficult: !!view?.difficult,
                mastered: !!view?.mastered,
                attempt: attempt ? { ...attempt } : { responses: 0, known: 0, unsure: 0, wrong: 0, firstResult: null }
            };
        });
        const waitingList = Array.isArray(session.waitingSteps) ? session.waitingSteps : [];
        return {
            label: String(session.label || '学習'),
            startedAt: Number(session.startedAt) || null,
            finished: !!session.finished,
            initialCount: Number(session.initialCount) || entries.length,
            round: Number(session.round) || 1,
            waitingStepsCount: waitingList.length,
            careCandidateKeys: (session.careCandidates || []).map(entry => entry.key),
            currentKey: session.queue?.[session.index]?.key || null,
            queueKeys: (session.queue || []).slice(session.index).map(entry => entry.key),
            nextStepDueAt: waitingList.length ? (Number(waitingList[0]?.dueAt) || null) : null,
            stats: { ...(session.stats || {}) },
            entries
        };
    }

    function retryActiveSession(mode = 'missed') {
        if (!session || !session.finished) return false;
        const attempts = session.attempts instanceof Map ? session.attempts : new Map();
        const selected = (Array.isArray(session.initialEntries) ? session.initialEntries : []).filter(entry => {
            const attempt = attempts.get(entry.key);
            if (!attempt) return false;
            if (mode === 'wrong') return (Number(attempt.wrong) || 0) > 0;
            if (mode === 'unsure') return (Number(attempt.unsure) || 0) > 0;
            return (Number(attempt.wrong) || 0) + (Number(attempt.unsure) || 0) > 0;
        });
        if (!selected.length) return false;
        const label = mode === 'wrong'
            ? `×だけ再挑戦 · ${selected.length}語`
            : (mode === 'unsure' ? `△をもう一度 · ${selected.length}語` : `△・×を再挑戦 · ${selected.length}語`);
        const direction = session.direction || uiState.cardFront || 'term';
        closeSession(true);
        window.setTimeout(() => startSession(selected, label, { preserveOrder: true, direction, selectionReason: 'custom' }), 0);
        return true;
    }

    function init() {
        injectStyles();
        injectStudyOverlays();
        installGlobalVocabularyFilter();
        wrapGlobalRender();
        wrapExistingViews();
        injectGlobalStudyControls();
        injectLibraryStudyCard();
        injectSidebarStudyControls();
        bindGlobalKeyboard();
        refreshStudySurfaces();
        void ensureStudyHistoryLoaded();

        const coreApi = {
            readStudy,
            studyView,
            isIntraDayStepState,
            weaknessScore,
            adaptiveIntervalDays,
            previewNextIntervals,
            getSettings,
            updateSettings,
            buildDailyQueue,
            adaptivePracticeExperimentArm,
            adaptivePracticeInitialGap,
            adaptivePracticeNextGap,
            sortEntriesByMode,
            getTodayStudiedCount,
            handlesAutoAudio: true
        };
        window.SmartReaderStudyCore = coreApi;

        window.SmartReaderStudy = {
            ...coreApi,
            open: openStudyHub,
            startEntries: (entries, label = '学習', options = {}) => startSession(entries, label, options),
            startToday: () => startSession(selectTodayEntries(), '今日の復習', { preserveOrder: true }),
            startCurrentRange: () => openStudyHub(currentRangeEntries(), currentRangeLabel()),
            startFiltered: () => openStudyHub(entriesFromGlobalFiltered(), '絞り込み結果'),
            getSummary: () => summarizeEntries(),
            getWordStudy: word => readStudy(word),
            getWordView: word => studyView(word),
            getWordMeaning: word => resolveStudyMeaning(word),
            getHistory: () => studyHistoryCache.map(item => ({ ...item, stats: { ...(item.stats || {}) }, words: Array.isArray(item.words) ? item.words.map(word => ({ ...word })) : [] })),
            getActiveSession: getActiveSessionSnapshot,
            resumeWaitingSteps,
            retryActiveSession,
            loadHistory: () => ensureStudyHistoryLoaded(),
            isHistoryLoaded: () => studyHistoryLoaded,
            getReviewEvents: () => window.SmartReaderReviewEvents?.getAllEvents?.() || Promise.resolve([]),
            getReviewEventCounts: () => window.SmartReaderReviewEvents?.getCounts?.() || Promise.resolve({ total: 0, valid: 0 }),
            exportReviewEventsJson: () => window.SmartReaderReviewEvents?.buildJsonExport?.() || Promise.resolve(null),
            clearReviewEvents: () => window.SmartReaderReviewEvents?.clearAllEvents?.() || Promise.resolve(false),
            refresh: refreshStudySurfaces
        };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
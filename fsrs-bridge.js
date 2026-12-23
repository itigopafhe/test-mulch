(function (root, factory) {
    const fsrsLib = typeof module === 'object' && module.exports
        ? require('./vendor/ts-fsrs-5.4.2.umd.js')
        : root.FSRS;
    const api = factory(fsrsLib);
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderFsrs = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (FSRS) {
    'use strict';

    const TS_FSRS_VERSION = '5.4.2';
    const FSRS_VERSION = 'FSRS-6.0';
    const PARAMS_ID = 'fsrs-6-default-r90';
    const DAY_MS = 86400000;
    const DEFAULT_RETENTION = 0.9;
    const MAX_INTERVAL_DAYS = 365;
    const LEARNING_STEPS = ['1m', '10m'];
    const RELEARNING_STEPS = ['10m'];

    function finiteOrNull(value) {
        if (value === null || value === undefined || value === '') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function clampNumber(value, min, max, fallback) {
        const n = finiteOrNull(value);
        if (n === null) return fallback;
        return Math.min(max, Math.max(min, n));
    }

    function startOfLocalDay(ts) {
        const d = new Date(ts);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }

    function localDayAfter(days, ts) {
        const d = new Date(ts);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate() + Math.max(0, Math.round(days))).getTime();
    }

    function createScheduler(overrides = {}) {
        if (!FSRS || typeof FSRS.fsrs !== 'function' || typeof FSRS.generatorParameters !== 'function') {
            return null;
        }
        const params = FSRS.generatorParameters({
            request_retention: clampNumber(overrides.request_retention, 0.7, 0.99, DEFAULT_RETENTION),
            maximum_interval: clampNumber(overrides.maximum_interval, 30, 3650, MAX_INTERVAL_DAYS),
            enable_fuzz: false,
            enable_short_term: true,
            learning_steps: Array.isArray(overrides.learning_steps) ? overrides.learning_steps : LEARNING_STEPS,
            relearning_steps: Array.isArray(overrides.relearning_steps) ? overrides.relearning_steps : RELEARNING_STEPS
        });
        return FSRS.fsrs(params);
    }

    const defaultScheduler = createScheduler();

    function isAvailable() {
        return !!defaultScheduler;
    }

    function mapResultToRating(result) {
        if (!FSRS || !FSRS.Rating) return 3;
        if (result === 'wrong') return FSRS.Rating.Again;
        if (result === 'unsure') return FSRS.Rating.Hard;
        return FSRS.Rating.Good;
    }

    function stabilityToLevel(stability, state) {
        const s = Number(stability) || 0;
        if (state === 0 || s < 1) return 0;
        if (s < 3) return 1;
        if (s < 7) return 2;
        if (s < 14) return 3;
        if (s < 30) return 4;
        if (s < 60) return 5;
        return 6;
    }

    function difficultyToScore(difficulty) {
        const d = clampNumber(difficulty, 1, 10, 5.05);
        return Math.round(((d - 1) / 9) * 100);
    }

    function scoreToDifficulty(score) {
        const s = clampNumber(score, 0, 100, 45);
        return Number(clampNumber(1 + (s / 100) * 9, 1, 10, 5.05).toFixed(4));
    }

    function migrateLegacyStudyToFsrs(word, study, mode = 'term', now = Date.now()) {
        const isReverse = mode === 'meaning';
        const s = study && typeof study === 'object' ? study : {};
        if (s.fsrs && typeof s.fsrs === 'object' && finiteOrNull(s.fsrs.state) !== null) {
            return {
                state: clampNumber(s.fsrs.state, 0, 3, 0),
                stability: Math.max(0, Number(s.fsrs.stability) || 0),
                difficulty: clampNumber(s.fsrs.difficulty, 1, 10, scoreToDifficulty(s.difficultyScore)),
                elapsedDays: Math.max(0, Number(s.fsrs.elapsedDays) || 0),
                scheduledDays: Math.max(0, Number(s.fsrs.scheduledDays) || 0),
                reps: Math.max(0, Math.trunc(Number(s.fsrs.reps) || 0)),
                lapses: Math.max(0, Math.trunc(Number(s.fsrs.lapses) || 0)),
                learningSteps: Math.max(0, Math.trunc(Number(s.fsrs.learningSteps) || 0)),
                lastReviewAt: finiteOrNull(s.fsrs.lastReviewAt),
                dueAt: finiteOrNull(s.fsrs.dueAt) ?? finiteOrNull(s.nextReviewAt)
            };
        }

        const seen = Math.max(0, Number(s.seenCount) || 0);
        const memorized = !isReverse && !!word?.memorized;
        const isNew = seen === 0 && !memorized && (s.nextReviewAt === null || s.nextReviewAt === undefined);
        if (isNew) {
            return {
                state: 0,
                stability: 0,
                difficulty: scoreToDifficulty(s.difficultyScore ?? 45),
                elapsedDays: 0,
                scheduledDays: 0,
                reps: 0,
                lapses: 0,
                learningSteps: 0,
                lastReviewAt: null,
                dueAt: null
            };
        }

        const legacyInterval = Math.max(0, Number(s.intervalDays) || 0);
        const levelFallbackDays = [0.5, 1, 3, 7, 14, 30, 60][clampNumber(s.level, 0, 6, memorized ? 4 : 0)] || 1;
        const stability = legacyInterval > 0 ? legacyInterval : (memorized ? 14 : levelFallbackDays);
        const lastReviewAt = finiteOrNull(s.lastReviewAt) ?? finiteOrNull(s.lastStudiedAt) ?? (now - stability * DAY_MS);
        const dueAt = finiteOrNull(s.nextReviewAt);

        return {
            state: 2, // Review
            stability: Number(stability.toFixed(4)),
            difficulty: scoreToDifficulty(s.difficultyScore ?? 45),
            elapsedDays: Math.max(0, Math.round((now - lastReviewAt) / DAY_MS)),
            scheduledDays: legacyInterval > 0 ? legacyInterval : Math.max(1, Math.round(stability)),
            reps: Math.max(1, Math.trunc(Number(s.sessionCount) || Number(s.knownCount) || seen || 1)),
            lapses: Math.max(0, Math.trunc(Number(s.lapseCount) || 0)),
            learningSteps: 0,
            lastReviewAt,
            dueAt
        };
    }

    function toFsrsCard(fsrsState, now = Date.now()) {
        const empty = FSRS.createEmptyCard(new Date(now));
        if (!fsrsState || fsrsState.state === 0) return empty;
        const lastReviewTs = finiteOrNull(fsrsState.lastReviewAt) ?? now;
        const dueTs = finiteOrNull(fsrsState.dueAt) ?? now;
        return {
            due: new Date(dueTs),
            stability: Math.max(0.01, Number(fsrsState.stability) || 0.5),
            difficulty: clampNumber(fsrsState.difficulty, 1, 10, 5.05),
            elapsed_days: Math.max(0, Number(fsrsState.elapsedDays) || 0),
            scheduled_days: Math.max(0, Number(fsrsState.scheduledDays) || 0),
            reps: Math.max(0, Math.trunc(Number(fsrsState.reps) || 0)),
            lapses: Math.max(0, Math.trunc(Number(fsrsState.lapses) || 0)),
            learning_steps: Math.max(0, Math.trunc(Number(fsrsState.learningSteps) || 0)),
            state: clampNumber(fsrsState.state, 0, 3, 2),
            last_review: new Date(lastReviewTs)
        };
    }

    function getRetrievability(fsrsState, now = Date.now()) {
        if (!defaultScheduler || !fsrsState || fsrsState.state === 0) return null;
        try {
            const card = toFsrsCard(fsrsState, now);
            const r = defaultScheduler.get_retrievability(card, new Date(now), false);
            const num = finiteOrNull(r);
            return num !== null ? clampNumber(num, 0, 1, 0.9) : null;
        } catch (_) {
            return null;
        }
    }

    function weaknessScoreFromFsrs(fsrsState, now = Date.now()) {
        if (!fsrsState || fsrsState.state === 0) return 45;
        const dNorm = (clampNumber(fsrsState.difficulty, 1, 10, 5.05) - 1) / 9; // 0..1
        const lapses = Math.max(0, Number(fsrsState.lapses) || 0);
        const lapsePart = Math.min(1, Math.log1p(lapses) / Math.log1p(8)); // smooth saturation, avoids 100-ceiling on 3 wrongs
        const r = getRetrievability(fsrsState, now);
        const decayPart = r === null ? 0.1 : Math.max(0, 1 - r);
        const raw = dNorm * 58 + lapsePart * 26 + decayPart * 16;
        return Math.round(clampNumber(raw, 0, 99, 45));
    }

    function formatStepInterval(card, now) {
        const scheduledDays = Math.max(0, Number(card?.scheduled_days) || 0);
        if (scheduledDays >= 1) return `${scheduledDays}日後`;
        const dueMs = card?.due instanceof Date ? card.due.getTime() : Number(card?.due) || now;
        const diffMin = Math.max(1, Math.round((dueMs - now) / 60000));
        if (diffMin < 60) return `${diffMin}分後`;
        const diffHr = Math.max(1, Math.round(diffMin / 60));
        return `${diffHr}時間後`;
    }

    function previewIntervals(word, study, now = Date.now(), mode = 'term') {
        if (!defaultScheduler) return null;
        const fsrsState = migrateLegacyStudyToFsrs(word, study, mode, now);
        const card = toFsrsCard(fsrsState, now);
        const outcomes = defaultScheduler.repeat(card, new Date(now));
        return {
            wrong: formatStepInterval(outcomes[FSRS.Rating.Again].card, now),
            unsure: formatStepInterval(outcomes[FSRS.Rating.Hard].card, now),
            known: formatStepInterval(outcomes[FSRS.Rating.Good].card, now)
        };
    }

    function scheduleAnswer(word, study, result, now = Date.now(), mode = 'term') {
        if (!defaultScheduler) return null;
        const preFsrs = migrateLegacyStudyToFsrs(word, study, mode, now);
        const card = toFsrsCard(preFsrs, now);
        const rating = mapResultToRating(result);
        const record = defaultScheduler.repeat(card, new Date(now))[rating];
        const nextCard = record.card;
        const scheduledDays = Math.max(0, Math.round(Number(nextCard.scheduled_days) || 0));
        const isIntraDayStep = (nextCard.state === FSRS.State.Learning || nextCard.state === FSRS.State.Relearning) && scheduledDays === 0;
        const nextReviewAt = isIntraDayStep
            ? nextCard.due.getTime()
            : localDayAfter(Math.max(1, scheduledDays), now);

        const nextFsrs = {
            state: nextCard.state,
            stability: Number((Number(nextCard.stability) || 0).toFixed(4)),
            difficulty: Number(clampNumber(nextCard.difficulty, 1, 10, 5.05).toFixed(4)),
            elapsedDays: Math.max(0, Math.round(Number(nextCard.elapsed_days) || 0)),
            scheduledDays,
            reps: Math.max(0, Math.trunc(Number(nextCard.reps) || 0)),
            lapses: Math.max(0, Math.trunc(Number(nextCard.lapses) || 0)),
            learningSteps: Math.max(0, Math.trunc(Number(nextCard.learning_steps) || 0)),
            lastReviewAt: now,
            dueAt: nextReviewAt
        };

        const derivedLevel = stabilityToLevel(nextFsrs.stability, nextFsrs.state);
        const derivedDifficultyScore = difficultyToScore(nextFsrs.difficulty);
        const derivedWeaknessScore = weaknessScoreFromFsrs(nextFsrs, now);

        return {
            rating,
            preFsrs,
            nextFsrs,
            isIntraDayStep,
            intervalDays: scheduledDays,
            nextReviewAt,
            derivedLevel,
            derivedDifficultyScore,
            derivedWeaknessScore,
            autoMastered: nextFsrs.state === FSRS.State.Review && nextFsrs.stability >= 14,
            fsrsVersion: FSRS_VERSION,
            fsrsParamsId: PARAMS_ID
        };
    }

    return {
        TS_FSRS_VERSION,
        FSRS_VERSION,
        PARAMS_ID,
        LEARNING_STEPS,
        RELEARNING_STEPS,
        isAvailable,
        mapResultToRating,
        stabilityToLevel,
        difficultyToScore,
        scoreToDifficulty,
        migrateLegacyStudyToFsrs,
        getRetrievability,
        weaknessScoreFromFsrs,
        previewIntervals,
        scheduleAnswer
    };
});

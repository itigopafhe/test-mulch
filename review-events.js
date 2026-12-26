(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderReviewEvents = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const SCHEMA_VERSION = 3;
    const PREFIX = 'review_events_v1';
    const ACTIVE_WORKSPACE_KEY = 'smart_reader_active_workspace_id';
    const DEFAULT_WORKSPACE_ID = 'workspace-main';
    const MAX_EVENTS = 20000;
    const ANSWER_TIME_CAP_MS = 60000;
    const DEBOUNCE_MS = 1000;
    const DAY_MS = 86400000;

    let storeOverride = null;
    let workspaceIdOverride = null;
    const bucketCache = new Map(); // bucketKey -> array
    const dirtyBuckets = new Set();
    let indexCache = null; // { workspaceId, months: string[], count: number }
    let flushTimer = null;

    function getStore() {
        if (storeOverride) return storeOverride;
        try {
            if (typeof db !== 'undefined' && db?.getItem && db?.setItem) return db;
        } catch (_) {}
        try {
            if (typeof window !== 'undefined' && window.localforage?.createInstance) {
                return window.localforage.createInstance({ name: 'ProjectA_DB_v3' });
            }
        } catch (_) {}
        return null;
    }

    async function resolveWorkspaceId() {
        if (workspaceIdOverride) return String(workspaceIdOverride);
        const activeKey = (typeof window !== 'undefined' && window.SmartReaderWorkspace?.ACTIVE_WORKSPACE_KEY)
            || ACTIVE_WORKSPACE_KEY;
        try {
            const store = getStore();
            if (store?.getItem) {
                const active = await store.getItem(activeKey);
                if (active && String(active).trim()) return String(active).trim();
            }
        } catch (_) {}
        return (typeof window !== 'undefined' && window.SmartReaderWorkspace?.DEFAULT_WORKSPACE_ID)
            || DEFAULT_WORKSPACE_ID;
    }

    function monthKeyFromTs(ts = Date.now()) {
        const d = new Date(Number(ts) || Date.now());
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }

    function startOfLocalDay(ts) {
        const d = new Date(Number(ts) || Date.now());
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }

    function indexKeyFor(workspaceId) {
        return `${PREFIX}:${workspaceId}:index`;
    }

    function bucketKeyFor(workspaceId, month) {
        return `${PREFIX}:${workspaceId}:${month}`;
    }

    async function listBucketMonths(workspaceId) {
        const store = getStore();
        const months = new Set();
        if (store?.getItem) {
            try {
                const idx = await store.getItem(indexKeyFor(workspaceId));
                if (idx && Array.isArray(idx.months)) {
                    idx.months.forEach(m => { if (/^\d{4}-\d{2}$/.test(String(m))) months.add(String(m)); });
                }
            } catch (_) {}
        }
        if (store?.keys) {
            try {
                const allKeys = await store.keys();
                const prefix = `${PREFIX}:${workspaceId}:`;
                (Array.isArray(allKeys) ? allKeys : []).forEach(k => {
                    if (typeof k === 'string' && k.startsWith(prefix)) {
                        const suffix = k.slice(prefix.length);
                        if (/^\d{4}-\d{2}$/.test(suffix)) months.add(suffix);
                    }
                });
            } catch (_) {}
        }
        return Array.from(months).sort();
    }

    async function loadBucket(workspaceId, month) {
        const key = bucketKeyFor(workspaceId, month);
        if (bucketCache.has(key)) return bucketCache.get(key);
        const store = getStore();
        let list = [];
        if (store?.getItem) {
            try {
                const raw = await store.getItem(key);
                if (Array.isArray(raw)) list = raw.filter(item => item && typeof item === 'object');
            } catch (_) {}
        }
        bucketCache.set(key, list);
        return list;
    }

    async function flush() {
        if (flushTimer) {
            clearTimeout(flushTimer);
            flushTimer = null;
        }
        const store = getStore();
        if (!store?.setItem || dirtyBuckets.size === 0) return;
        const toWrite = Array.from(dirtyBuckets);
        dirtyBuckets.clear();
        const touchedWorkspaces = new Set();
        for (const key of toWrite) {
            const list = bucketCache.get(key) || [];
            try {
                await store.setItem(key, list);
                const parts = key.split(':');
                if (parts.length >= 3) touchedWorkspaces.add(parts[1]);
            } catch (error) {
                console.error('Review events save failed', error);
            }
        }
        for (const wsId of touchedWorkspaces) {
            const months = await listBucketMonths(wsId);
            let total = 0;
            for (const m of months) {
                const b = await loadBucket(wsId, m);
                total += b.length;
            }
            // Enforce MAX_EVENTS cap by trimming oldest month buckets
            if (total > MAX_EVENTS) {
                let excess = total - MAX_EVENTS;
                for (const m of months) {
                    if (excess <= 0) break;
                    const bKey = bucketKeyFor(wsId, m);
                    const b = await loadBucket(wsId, m);
                    if (b.length <= excess) {
                        excess -= b.length;
                        bucketCache.set(bKey, []);
                        if (store.removeItem) await store.removeItem(bKey);
                        else await store.setItem(bKey, []);
                    } else {
                        const trimmed = b.slice(excess);
                        excess = 0;
                        bucketCache.set(bKey, trimmed);
                        await store.setItem(bKey, trimmed);
                    }
                }
            }
            const remainingMonths = [];
            let validCount = 0;
            let totalCount = 0;
            for (const m of await listBucketMonths(wsId)) {
                const b = await loadBucket(wsId, m);
                if (b.length > 0) {
                    remainingMonths.push(m);
                    totalCount += b.length;
                    validCount += b.filter(ev => !ev.undone).length;
                }
            }
            indexCache = { workspaceId: wsId, months: remainingMonths, totalCount, validCount };
            try {
                await store.setItem(indexKeyFor(wsId), indexCache);
            } catch (_) {}
        }
    }

    function scheduleFlush() {
        if (flushTimer) clearTimeout(flushTimer);
        flushTimer = setTimeout(() => { void flush(); }, DEBOUNCE_MS);
    }

    function finiteOrNull(value) {
        if (value === null || value === undefined || value === '') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function buildReviewEvent(input) {
        const ts = Number(input.timestamp) || Date.now();
        const pre = input.preState || {};
        const preLast = finiteOrNull(pre.lastReviewAt);
        const preNext = finiteOrNull(pre.nextReviewAt);
        const isEarlyReview = preNext !== null && startOfLocalDay(ts) < startOfLocalDay(preNext);
        const actualElapsedDays = preLast !== null ? Math.round(((ts - preLast) / DAY_MS) * 100) / 100 : null;
        const elapsedCalendarDays = preLast !== null ? Math.round((startOfLocalDay(ts) - startOfLocalDay(preLast)) / DAY_MS) : null;
        const answerNum = finiteOrNull(input.answerTimeMs);
        const rawAnswerMs = answerNum !== null ? Math.max(0, Math.round(answerNum)) : 0;
        const schedNum = finiteOrNull(input.scheduledDays);
        const sessionId = input.sessionId === null || input.sessionId === undefined || String(input.sessionId).trim() === ''
            ? null
            : String(input.sessionId).trim().slice(0, 128);
        const attemptNum = finiteOrNull(input.attemptIndex);
        const attemptIndex = attemptNum !== null && attemptNum >= 1 ? Math.trunc(attemptNum) : null;
        const phase = ['initial', 'practice', 'confirmation'].includes(input.phase) ? input.phase : 'initial';
        const isCanonical = typeof input.isCanonical === 'boolean' ? input.isCanonical : phase !== 'practice';
        const rawExperiment = input.experiment && typeof input.experiment === 'object' ? input.experiment : null;
        const experimentNumber = value => {
            const n = finiteOrNull(value);
            return n === null ? null : Math.round(n * 100) / 100;
        };
        const experiment = rawExperiment ? {
            id: String(rawExperiment.id || '').slice(0, 64) || null,
            arm: ['control', 'adaptive'].includes(rawExperiment.arm) ? rawExperiment.arm : null,
            eligible: rawExperiment.eligible === true,
            weaknessScore: experimentNumber(rawExperiment.weaknessScore),
            overdueDays: experimentNumber(rawExperiment.overdueDays),
            wrongCount: experimentNumber(rawExperiment.wrongCount),
            sessionInitialCount: experimentNumber(rawExperiment.sessionInitialCount),
            responseIndex: experimentNumber(rawExperiment.responseIndex),
            plannedGapCards: experimentNumber(rawExperiment.plannedGapCards),
            actualGapCards: experimentNumber(rawExperiment.actualGapCards),
            actualGapSec: experimentNumber(rawExperiment.actualGapSec),
            practiceAttempt: experimentNumber(rawExperiment.practiceAttempt),
            practiceSuccessStreak: experimentNumber(rawExperiment.practiceSuccessStreak)
        } : null;

        return {
            schemaVersion: SCHEMA_VERSION,
            eventId: String(input.eventId || `${ts}-${Math.random().toString(36).slice(2, 8)}`),
            timestamp: ts,
            wordKey: String(input.wordKey || ''),
            direction: input.direction === 'meaning' ? 'meaning' : 'term',
            rating: Number(input.rating) || (input.result === 'wrong' ? 1 : input.result === 'unsure' ? 2 : 3),
            result: ['wrong', 'unsure', 'known'].includes(input.result) ? input.result : 'known',
            selectionReason: ['due', 'new', 'weak', 'custom', 'retry'].includes(input.selectionReason) ? input.selectionReason : 'custom',
            sessionId,
            attemptIndex,
            phase,
            isCanonical,
            experiment,
            isEarlyReview,
            fsrsVersion: String(input.fsrsVersion || 'FSRS-6.0'),
            fsrsParamsId: String(input.fsrsParamsId || 'fsrs-6-default-r90'),
            preState: {
                state: finiteOrNull(pre.state) ?? 0,
                stability: finiteOrNull(pre.stability) ?? 0,
                difficulty: finiteOrNull(pre.difficulty) ?? 5.05,
                reps: Math.max(0, Math.trunc(Number(pre.reps) || 0)),
                lapses: Math.max(0, Math.trunc(Number(pre.lapses) || 0)),
                lastReviewAt: preLast,
                nextReviewAt: preNext
            },
            scheduledDays: preLast !== null && schedNum !== null ? schedNum : null,
            actualElapsedDays,
            elapsedCalendarDays,
            answerTimeMs: Math.min(ANSWER_TIME_CAP_MS, rawAnswerMs),
            undone: false
        };
    }

    async function recordEvent(input, enabled = true) {
        if (!enabled) return null;
        const event = buildReviewEvent(input);
        const wsId = await resolveWorkspaceId();
        const month = monthKeyFromTs(event.timestamp);
        const key = bucketKeyFor(wsId, month);
        const list = await loadBucket(wsId, month);
        list.push(event);
        dirtyBuckets.add(key);
        scheduleFlush();
        return event;
    }

    async function markUndone(eventId, timestamp) {
        if (!eventId) return false;
        const wsId = await resolveWorkspaceId();
        const month = monthKeyFromTs(timestamp || Date.now());
        const key = bucketKeyFor(wsId, month);
        const list = await loadBucket(wsId, month);
        const target = list.find(ev => ev.eventId === eventId);
        if (!target) return false;
        target.undone = true;
        dirtyBuckets.add(key);
        scheduleFlush();
        return true;
    }

    async function getAllEvents() {
        await flush();
        const wsId = await resolveWorkspaceId();
        const months = await listBucketMonths(wsId);
        const all = [];
        for (const m of months) {
            const list = await loadBucket(wsId, m);
            all.push(...list);
        }
        return all;
    }

    async function getCounts() {
        const events = await getAllEvents();
        const valid = events.filter(ev => !ev.undone).length;
        return { total: events.length, valid };
    }

    async function buildJsonExport() {
        const wsId = await resolveWorkspaceId();
        const events = await getAllEvents();
        return {
            schemaVersion: SCHEMA_VERSION,
            exportedAt: new Date().toISOString(),
            workspaceId: wsId,
            totalEvents: events.length,
            validEvents: events.filter(ev => !ev.undone).length,
            events
        };
    }

    async function clearAllEvents() {
        if (flushTimer) {
            clearTimeout(flushTimer);
            flushTimer = null;
        }
        dirtyBuckets.clear();
        const wsId = await resolveWorkspaceId();
        const store = getStore();
        const months = await listBucketMonths(wsId);
        for (const m of months) {
            const key = bucketKeyFor(wsId, m);
            bucketCache.delete(key);
            if (store?.removeItem) await store.removeItem(key);
            else if (store?.setItem) await store.setItem(key, []);
        }
        if (store?.removeItem) await store.removeItem(indexKeyFor(wsId));
        else if (store?.setItem) await store.setItem(indexKeyFor(wsId), { workspaceId: wsId, months: [], totalCount: 0, validCount: 0 });
        indexCache = null;
        return true;
    }

    function configureForTest({ store, workspaceId } = {}) {
        storeOverride = store || null;
        workspaceIdOverride = workspaceId || null;
        bucketCache.clear();
        dirtyBuckets.clear();
        indexCache = null;
        if (flushTimer) {
            clearTimeout(flushTimer);
            flushTimer = null;
        }
    }

    if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) void flush();
        });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('pagehide', () => { void flush(); });
    }

    return {
        SCHEMA_VERSION,
        ACTIVE_WORKSPACE_KEY,
        MAX_EVENTS,
        ANSWER_TIME_CAP_MS,
        buildReviewEvent,
        recordEvent,
        markUndone,
        flush,
        getAllEvents,
        getCounts,
        buildJsonExport,
        clearAllEvents,
        configureForTest
    };
});

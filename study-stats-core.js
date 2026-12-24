(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderStudyStats = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const MATURE_DAYS = 21;

    function startOfLocalDay(ts) {
        const d = new Date(ts);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }

    function calendarDayDiff(fromTs, toTs) {
        // Calendar days between local midnights; DST-safe enough via rounding.
        return Math.round((startOfLocalDay(toTs) - startOfLocalDay(fromTs)) / 86400000);
    }

    // cards: [{ state, scheduledDays, nextReviewAt, suspended, manualMastered, retrievability }]
    // state follows FSRS: 0 New, 1 Learning, 2 Review, 3 Relearning.
    function computeCardStats(cards, now = Date.now()) {
        const list = Array.isArray(cards) ? cards : [];
        const states = { fresh: 0, learning: 0, review: 0, mature: 0, suspended: 0 };
        const forecast7 = [0, 0, 0, 0, 0, 0, 0];
        const forecast30 = [0, 0, 0, 0, 0]; // today, week1..week4
        const backlog = { today: 0, week: 0, month: 0, older: 0 };
        let estimatedKnown = 0;

        list.forEach(card => {
            if (!card) return;
            if (card.suspended) {
                states.suspended += 1;
                return;
            }
            const state = Number(card.state) || 0;
            if (card.manualMastered) states.mature += 1;
            else if (state === 0) states.fresh += 1;
            else if (state === 1 || state === 3) states.learning += 1;
            else if ((Number(card.scheduledDays) || 0) >= MATURE_DAYS) states.mature += 1;
            else states.review += 1;

            if (state !== 0) {
                const r = Number(card.retrievability);
                if (Number.isFinite(r)) estimatedKnown += Math.min(1, Math.max(0, r));
                else if (card.manualMastered) estimatedKnown += 1;
            }

            const dueAt = Number(card.nextReviewAt);
            if (!Number.isFinite(dueAt) || dueAt <= 0 || card.manualMastered) return;
            const diff = calendarDayDiff(now, dueAt); // >0 future, <0 overdue
            if (diff <= 0) {
                forecast7[0] += 1;
                forecast30[0] += 1;
                const late = -diff;
                if (late === 0) backlog.today += 1;
                else if (late <= 7) backlog.week += 1;
                else if (late <= 30) backlog.month += 1;
                else backlog.older += 1;
            } else {
                if (diff < 7) forecast7[diff] += 1;
                if (diff <= 30) forecast30[Math.min(4, Math.ceil(diff / 7))] += 1;
            }
        });

        return {
            total: list.length,
            estimatedKnown: Math.round(estimatedKnown),
            states,
            forecast7,
            forecast30,
            backlog,
            backlogTotal: backlog.today + backlog.week + backlog.month + backlog.older
        };
    }

    // Retention from review events: first canonical initial answer per card
    // per day, Review-state cards only. Retained = rating above Again
    // (Hard counts as recalled). Legacy events have no phase/isCanonical.
    function computeRetention(events, now = Date.now()) {
        const list = (Array.isArray(events) ? events : [])
            .filter(event => event
                && !event.undone
                && event.isCanonical !== false
                && (!event.phase || event.phase === 'initial')
                && Number(event.preState?.state) === 2)
            .sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
        const seen = new Set();
        const firsts = [];
        list.forEach(event => {
            const ts = Number(event.timestamp) || 0;
            if (!ts) return;
            const key = `${startOfLocalDay(ts)}::${event.direction || 'term'}::${event.wordKey || ''}`;
            if (seen.has(key)) return;
            seen.add(key);
            firsts.push(event);
        });
        const summarize = days => {
            const from = startOfLocalDay(now) - (days - 1) * 86400000;
            const inWindow = firsts.filter(event => Number(event.timestamp) >= from);
            if (!inWindow.length) return { rate: null, count: 0 };
            const retained = inWindow.filter(event => (Number(event.rating) || 0) > 1).length;
            return { rate: Math.round((retained / inWindow.length) * 100), count: inWindow.length };
        };
        return { last7: summarize(7), last30: summarize(30) };
    }

    return { MATURE_DAYS, computeCardStats, computeRetention, calendarDayDiff };
});

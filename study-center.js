(function () {
    'use strict';

    const SECTION_ID = 'study-center-section';
    const NAV_BUTTON_ID = 'study-center-library-button';
    const DAY_MS = 86400000;
    const SETTINGS_KEY = 'smart-reader-study-center-settings-v1';
    const DEFAULT_QUICK_REVIEW_LIMIT = 20;
    const DEFAULT_CUSTOM_DAILY_LIMIT = 30;

    let originalHideAllSections = null;
    let activityCalendarMonth = null;
    let stepRefreshTimer = null;
    let studyCenterSettings = loadStudyCenterSettings();

    function clearStepRefreshTimer() {
        if (stepRefreshTimer) {
            clearTimeout(stepRefreshTimer);
            stepRefreshTimer = null;
        }
    }

    function formatWaitRemaining(dueAt, now = Date.now()) {
        const diffMs = Math.max(0, Number(dueAt) - now);
        if (diffMs <= 0) return '今すぐ';
        if (diffMs < 60000) return `あと${Math.ceil(diffMs / 1000)}秒`;
        if (diffMs < 3600000) return `あと${Math.ceil(diffMs / 60000)}分`;
        return `あと${Math.max(1, Math.round(diffMs / 3600000))}時間`;
    }

    function normalizeCustomLimit(value) {
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) return DEFAULT_CUSTOM_DAILY_LIMIT;
        return Math.min(999, Math.max(1, Math.trunc(parsed)));
    }

    const uiState = {
        dailyLimit: '20',
        customDailyLimit: DEFAULT_CUSTOM_DAILY_LIMIT,
        scope: 'all', // 'all' | 'folder' | 'article' | 'tag'
        selectedFolders: new Set(),
        selectedArticles: new Set(),
        selectedTags: new Set(),
        sort: 'weak', // 'weak' | 'due' | 'unlearned' | 'random'
        direction: 'term', // 'term' | 'meaning'
        sortPopoverOpen: false,
        pickerSearch: '',
        pickerDraft: new Set()
    };

    const SVG = {
        stats: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
        settings: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        chevronRight: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
        chevronDown: '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
        close: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        search: '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
        check: '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
    };

    const SORT_LABELS = {
        weak: '苦手優先',
        due: '期限順',
        unlearned: '未習得',
        random: 'ランダム'
    };

    function normalizeQuickReviewLimit(value) {
        const number = Math.round(Number(value));
        if (!Number.isFinite(number)) return DEFAULT_QUICK_REVIEW_LIMIT;
        return Math.max(1, Math.min(999, number));
    }

    function loadStudyCenterSettings() {
        try {
            const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
            const dailyLimit = ['10', '20', 'all', 'custom'].includes(String(raw.dailyLimit)) ? String(raw.dailyLimit) : '20';
            return {
                quickReviewLimit: normalizeQuickReviewLimit(raw.quickReviewLimit),
                dailyLimit,
                customDailyLimit: normalizeCustomLimit(raw.customDailyLimit)
            };
        } catch (_) {
            return {
                quickReviewLimit: DEFAULT_QUICK_REVIEW_LIMIT,
                dailyLimit: '20',
                customDailyLimit: DEFAULT_CUSTOM_DAILY_LIMIT
            };
        }
    }

    function saveStudyCenterSettings() {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(studyCenterSettings));
        } catch (error) {
            console.warn('Study Center settings could not be saved', error);
        }
    }

    uiState.dailyLimit = studyCenterSettings.dailyLimit || '20';
    uiState.customDailyLimit = normalizeCustomLimit(studyCenterSettings.customDailyLimit);

    function resolveDailyLimit(total) {
        if (uiState.dailyLimit === 'all') return total;
        if (uiState.dailyLimit === 'custom') return Math.min(total, normalizeCustomLimit(uiState.customDailyLimit));
        return Math.min(total, Number(uiState.dailyLimit) || 20);
    }

    function startOfLocalDay(timestamp = Date.now()) {
        const date = new Date(timestamp);
        return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    }

    function localDayAfter(days, timestamp = Date.now()) {
        const date = new Date(timestamp);
        return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days).getTime();
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[char]));
    }

    function rawLibraryItems() {
        if (Array.isArray(window.libraryItems)) return window.libraryItems;
        try {
            if (typeof libraryItems !== 'undefined' && Array.isArray(libraryItems)) return libraryItems;
        } catch (_) {}
        const shared = window.SmartReaderReaderArticles?.all?.();
        if (Array.isArray(shared)) return shared;
        return [];
    }

    function articleTitle(article) {
        return String(article?.name || article?.title || article?.sourceName || '無題');
    }

    function chapterTitle(article, word) {
        const chapterId = word?.chapterId;
        if (chapterId === undefined || chapterId === null || chapterId === '') return '';
        const chapter = (Array.isArray(article?.chapters) ? article.chapters : [])
            .find(item => String(item?.id) === String(chapterId));
        return String(chapter?.title || '章未設定');
    }

    function entryKey(article, word, sourceIndex) {
        if (word?.id !== undefined && word?.id !== null && String(word.id) !== '') {
            return `${String(article.id)}::id::${String(word.id)}`;
        }
        return `${String(article.id)}::index::${String(sourceIndex)}`;
    }

    function allEntries() {
        const entries = [];
        rawLibraryItems().filter(item => item && item.type === 'article').forEach(article => {
            (Array.isArray(article.words) ? article.words : []).forEach((word, sourceIndex) => {
                if (!word || word.status === 'pending') return;
                entries.push({
                    key: entryKey(article, word, sourceIndex),
                    article,
                    articleId: article.id,
                    articleTitle: articleTitle(article),
                    chapterId: word.chapterId ?? null,
                    chapterTitle: chapterTitle(article, word),
                    word,
                    sourceIndex
                });
            });
        });
        return entries;
    }

    function wordView(word) {
        const apiView = window.SmartReaderStudy?.getWordView?.(word) || window.SmartReaderStudyCore?.studyView?.(word);
        if (apiView) return apiView;
        const raw = word?.study && typeof word.study === 'object' ? word.study : {};
        const seenCount = Number(raw.seenCount) || 0;
        const knownCount = Number(raw.knownCount) || 0;
        const unsureCount = Number(raw.unsureCount) || 0;
        const wrongCount = Number(raw.wrongCount) || 0;
        const nextReviewAt = (raw.nextReviewAt !== null && raw.nextReviewAt !== undefined && raw.nextReviewAt !== '' && Number.isFinite(Number(raw.nextReviewAt))) ? Number(raw.nextReviewAt) : null;
        const today = startOfLocalDay();
        const tomorrow = localDayAfter(1);
        const now = Date.now();
        const fsrsState = raw.fsrs && typeof raw.fsrs === 'object' ? raw.fsrs : null;
        const intraDayStep = !!fsrsState && (Number(fsrsState.state) === 1 || Number(fsrsState.state) === 3) && (Number(fsrsState.scheduledDays) || 0) === 0;
        const stepWaiting = intraDayStep && nextReviewAt !== null && nextReviewAt > now;
        const isNew = seenCount === 0 && knownCount === 0 && unsureCount === 0 && wrongCount === 0 && !word?.memorized;
        const overdue = nextReviewAt !== null && nextReviewAt < today;
        const dueToday = nextReviewAt !== null && nextReviewAt >= today && nextReviewAt < tomorrow && !stepWaiting;
        const due = nextReviewAt !== null && nextReviewAt < tomorrow && !stepWaiting;
        const suspended = !!raw.suspended;
        const manualMastered = !!raw.manualMasteredAt && !!word?.memorized;
        const level = Number(raw.level) || (word?.memorized ? 4 : 0);
        const mastered = manualMastered || !!word?.memorized || level >= 4;
        const weakness = (raw.difficultyScore !== null && raw.difficultyScore !== undefined && raw.difficultyScore !== '' && Number.isFinite(Number(raw.difficultyScore))) ? Number(raw.difficultyScore) : 45;
        return {
            study: { ...raw, level, nextReviewAt, seenCount, knownCount, unsureCount, wrongCount, lapseCount: Number(raw.lapseCount) || 0, difficultyScore: weakness },
            isNew, overdue, dueToday, due, intraDayStep, stepWaiting, mastered, manualMastered, suspended,
            difficult: !suspended && !manualMastered && weakness >= 65,
            weaknessScore: weakness,
            accuracy: seenCount ? knownCount / seenCount : null
        };
    }

    function studySettings() {
        return window.SmartReaderStudy?.getSettings?.() || {
            dailyGoal: 20,
            autoRequeueWrong: true,
            srsOrder: 'today-first',
            exampleMode: 'back',
            newLimit: 10,
            reviewLimit: 30
        };
    }

    function buildDailyModel(entries = allEntries()) {
        if (window.SmartReaderStudy?.buildDailyQueue) {
            const built = window.SmartReaderStudy.buildDailyQueue(entries) || {};
            return {
                ...built,
                due: Array.isArray(built.due) ? built.due : [],
                fresh: Array.isArray(built.fresh) ? built.fresh : [],
                waiting: Array.isArray(built.waiting) ? built.waiting : [],
                combined: Array.isArray(built.combined) ? built.combined : [],
                reviewCount: Number(built.reviewCount) || 0,
                newCount: Number(built.newCount) || 0,
                waitingCount: Number(built.waitingCount) || 0,
                nextWaitingDueAt: built.nextWaitingDueAt ?? null
            };
        }
        const active = entries.filter(entry => {
            const view = wordView(entry.word);
            return !view.suspended && !view.manualMastered;
        });
        const due = active.filter(entry => wordView(entry.word).due);
        const waiting = active
            .filter(entry => wordView(entry.word).stepWaiting)
            .sort((a, b) => (Number(wordView(a.word).study?.nextReviewAt) || 0) - (Number(wordView(b.word).study?.nextReviewAt) || 0));
        const excludedKeys = new Set([...due.map(entry => entry.key), ...waiting.map(entry => entry.key)]);
        const fresh = active.filter(entry => wordView(entry.word).isNew && !excludedKeys.has(entry.key)).slice(0, 10);
        return {
            due,
            fresh,
            waiting,
            combined: [...due, ...fresh],
            reviewCount: due.length,
            newCount: fresh.length,
            waitingCount: waiting.length,
            nextWaitingDueAt: waiting.length ? (wordView(waiting[0].word).study?.nextReviewAt ?? null) : null
        };
    }

    function reviewModel() {
        const entries = allEntries();
        const daily = buildDailyModel(entries);
        const urgent = daily.due.filter(entry => {
            const view = wordView(entry.word);
            const last = String(view.study?.lastReviewResult || view.study?.lastResult || '');
            return view.overdue || last === 'wrong' || last === 'unsure';
        });
        const difficult = entries.filter(entry => wordView(entry.word).difficult);
        const held = entries.filter(entry => wordView(entry.word).suspended);
        return {
            entries,
            dueNow: daily.due,
            urgent,
            newWords: daily.fresh,
            waiting: daily.waiting || [],
            dailyQueue: daily.combined,
            reviewCount: daily.reviewCount,
            newCount: daily.newCount,
            waitingCount: Number(daily.waitingCount) || 0,
            nextWaitingDueAt: daily.nextWaitingDueAt ?? null,
            difficult,
            held
        };
    }

    function folderDescendantIds(folderId) {
        const items = rawLibraryItems();
        const ids = new Set([String(folderId)]);
        let changed = true;
        while (changed) {
            changed = false;
            items.forEach(item => {
                if (!item || item.type !== 'folder') return;
                const parent = item.parentId === null || item.parentId === undefined ? '' : String(item.parentId);
                const key = String(item.id);
                if (ids.has(parent) && !ids.has(key)) {
                    ids.add(key);
                    changed = true;
                }
            });
        }
        return ids;
    }

    function buildFolderTreeOptions(entries) {
        const items = rawLibraryItems().filter(item => item && item.type === 'folder');
        const byParent = new Map();
        const allFolderIds = new Set(items.map(f => String(f.id)));
        items.forEach(folder => {
            const rawParent = folder.parentId === null || folder.parentId === undefined ? '' : String(folder.parentId);
            const parentKey = rawParent && allFolderIds.has(rawParent) ? rawParent : '';
            if (!byParent.has(parentKey)) byParent.set(parentKey, []);
            byParent.get(parentKey).push(folder);
        });
        const result = [];
        const walk = (parentKey, depth) => {
            const children = (byParent.get(parentKey) || []).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ja'));
            children.forEach(folder => {
                const desc = folderDescendantIds(folder.id);
                const count = entries.filter(entry => {
                    const pid = entry.article?.parentId;
                    return pid !== null && pid !== undefined && desc.has(String(pid));
                }).length;
                result.push({
                    id: String(folder.id),
                    label: String(folder.name || 'フォルダ'),
                    depth,
                    count
                });
                walk(String(folder.id), depth + 1);
            });
        };
        walk('', 0);
        return result;
    }

    function buildArticleOptions(entries) {
        const counts = new Map();
        entries.forEach(entry => {
            const key = String(entry.articleId);
            counts.set(key, (counts.get(key) || 0) + 1);
        });
        return rawLibraryItems()
            .filter(item => item && item.type === 'article')
            .map(article => ({
                id: String(article.id),
                label: articleTitle(article),
                depth: 0,
                count: counts.get(String(article.id)) || 0
            }))
            .filter(item => item.count > 0)
            .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ja'));
    }

    function buildTagOptions(entries) {
        const counts = new Map();
        entries.forEach(entry => {
            const tags = Array.isArray(entry.word?.tags) ? entry.word.tags : [];
            tags.forEach(tag => {
                const clean = String(tag || '').trim();
                if (!clean) return;
                counts.set(clean, (counts.get(clean) || 0) + 1);
            });
        });
        return Array.from(counts.entries())
            .map(([tag, count]) => ({ id: tag, label: tag, depth: 0, count }))
            .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ja'));
    }

    function activeSelectionSet(scope = uiState.scope) {
        if (scope === 'folder') return uiState.selectedFolders;
        if (scope === 'article') return uiState.selectedArticles;
        if (scope === 'tag') return uiState.selectedTags;
        return new Set();
    }

    function optionsForScope(scope, entries) {
        if (scope === 'folder') return buildFolderTreeOptions(entries);
        if (scope === 'article') return buildArticleOptions(entries);
        if (scope === 'tag') return buildTagOptions(entries);
        return [];
    }

    function filterEntriesByScope(entries, scope = uiState.scope, selectedSet = activeSelectionSet(scope)) {
        const active = entries.filter(entry => !wordView(entry.word).suspended);
        if (scope === 'all') return active;
        if (!selectedSet || selectedSet.size === 0) return [];
        if (scope === 'folder') {
            const matchedFolderIds = new Set();
            selectedSet.forEach(id => {
                folderDescendantIds(id).forEach(descId => matchedFolderIds.add(descId));
            });
            return active.filter(entry => {
                const pid = entry.article?.parentId;
                return pid !== null && pid !== undefined && matchedFolderIds.has(String(pid));
            });
        }
        if (scope === 'article') {
            return active.filter(entry => selectedSet.has(String(entry.articleId)));
        }
        if (scope === 'tag') {
            return active.filter(entry => {
                const tags = Array.isArray(entry.word?.tags) ? entry.word.tags : [];
                return tags.some(tag => selectedSet.has(String(tag || '').trim()));
            });
        }
        return active;
    }

    function scopeTriggerSummary(scope, entries) {
        const selected = activeSelectionSet(scope);
        const options = optionsForScope(scope, entries);
        const placeholders = { folder: 'フォルダを選択', article: '記事を選択', tag: 'タグを選択' };
        if (!selected.size) {
            return { text: placeholders[scope] || '選択してください', count: 0, isPlaceholder: true };
        }
        const byId = new Map(options.map(opt => [opt.id, opt.label]));
        const names = Array.from(selected).map(id => byId.get(id)).filter(Boolean);
        if (!names.length) {
            return { text: placeholders[scope] || '選択してください', count: 0, isPlaceholder: true };
        }
        const preview = names.slice(0, 2).join('、') + (names.length > 2 ? ' ほか' : '');
        return { text: preview, count: names.length, isPlaceholder: false };
    }

    function historySessions() {
        const list = window.SmartReaderStudy?.getHistory?.();
        return Array.isArray(list) ? list : [];
    }

    function localDateKey(timestamp) {
        const date = new Date(Number(timestamp) || Date.now());
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function todayStudiedCount() {
        if (window.SmartReaderStudy?.getTodayStudiedCount) {
            return window.SmartReaderStudy.getTodayStudiedCount();
        }
        const todayKey = localDateKey(Date.now());
        return historySessions().reduce((sum, item) => {
            if (localDateKey(item.completedAt || item.startedAt) === todayKey) {
                return sum + (Number(item.uniqueCount) || 0);
            }
            return sum;
        }, 0);
    }

    function consecutiveStudyDays(sessions) {
        const keys = new Set(sessions.map(item => localDateKey(item.completedAt || item.startedAt)));
        let count = 0;
        let cursor = startOfLocalDay();
        while (keys.has(localDateKey(cursor))) {
            count += 1;
            cursor = localDayAfter(-count);
        }
        return count;
    }

    function renderStudyActivityBars(sessions) {
        const days = Array.from({ length: 7 }, (_, index) => {
            const offset = index - 6;
            const start = localDayAfter(offset);
            const end = localDayAfter(offset + 1);
            const matching = sessions.filter(item => {
                const stamp = Number(item.completedAt || item.startedAt) || 0;
                return stamp >= start && stamp < end;
            });
            const count = matching.reduce((sum, item) => sum + (Number(item.uniqueCount) || 0), 0);
            return { offset, count, start };
        });
        const max = Math.max(1, ...days.map(item => item.count));
        return `<div class="study-center-activity-bars">${days.map(day => {
            const date = new Date(day.start);
            const height = Math.max(day.count ? 14 : 2, Math.round((day.count / max) * 100));
            return `<div><strong>${day.count}</strong><span class="bar"><i style="height:${height}%"></i></span><small>${date.getMonth() + 1}/${date.getDate()}</small></div>`;
        }).join('')}</div>`;
    }

    function renderTwoCardHome(model) {
        const settings = studySettings();
        if (settings.cardFront === 'term' || settings.cardFront === 'meaning') {
            uiState.direction = settings.cardFront;
        }
        const dailyGoal = Math.max(1, Number(settings.dailyGoal) || 20);
        const doneToday = todayStudiedCount();
        const pct = Math.min(100, Math.round((doneToday / dailyGoal) * 100));
        const goalMet = doneToday >= dailyGoal;
        const dailyTotal = model.dailyQueue.length;
        const plannedDaily = resolveDailyLimit(dailyTotal);

        const customEntries = filterEntriesByScope(model.entries);
        const trigger = scopeTriggerSummary(uiState.scope, model.entries);

        return `
            <div class="study-home-stack">
                <section class="study-card study-card-daily" aria-label="今日の復習">
                    <div class="study-card-top">
                        <h2>今日の復習</h2>
                        <div class="study-goal-readout">
                            ${goalMet ? '<span class="study-goal-badge">目標達成</span>' : ''}
                            <strong>${doneToday} / ${dailyGoal}語</strong>
                        </div>
                    </div>
                    <div class="study-progress-track" aria-hidden="true">
                        <span class="study-progress-fill ${goalMet ? 'is-complete' : ''}" style="width:${pct}%"></span>
                    </div>
                    <div class="study-queue-dots">
                        <span><i class="study-dot is-review"></i>復習 ${model.reviewCount}</span>
                        <span><i class="study-dot is-new"></i>新規 ${model.newCount}</span>
                        ${model.waitingCount ? `<span><i class="study-dot is-waiting"></i>待機 ${model.waitingCount}</span>` : ''}
                    </div>
                    <div class="study-slim-segment" role="group" aria-label="復習語数">
                        ${[['10', '10語'], ['20', '20語'], ['all', '全部'], ['custom', 'カスタム']].map(([val, label]) => `
                            <button type="button" data-daily-limit="${val}" class="${uiState.dailyLimit === val ? 'active' : ''}" aria-pressed="${uiState.dailyLimit === val}">${label}</button>
                        `).join('')}
                    </div>
                    ${uiState.dailyLimit === 'custom' ? `
                        <div class="study-custom-limit-row">
                            <span class="study-custom-limit-label">出題数</span>
                            <div class="study-custom-stepper">
                                <button type="button" class="study-stepper-btn" data-daily-custom-step="-5" aria-label="5語減らす">−5</button>
                                <input type="number" inputmode="numeric" min="1" max="999" step="1" value="${uiState.customDailyLimit}" data-daily-custom-input aria-label="カスタム出題数">
                                <span class="study-custom-limit-unit">語</span>
                                <button type="button" class="study-stepper-btn" data-daily-custom-step="5" aria-label="5語増やす">+5</button>
                            </div>
                        </div>
                    ` : ''}
                    <button type="button" class="study-daily-cta" data-start-daily ${dailyTotal ? '' : 'disabled'}>
                        ${dailyTotal ? `復習をはじめる（${plannedDaily}語）` : (model.waitingCount > 0 ? `次の復習まで ${formatWaitRemaining(model.nextWaitingDueAt)}（待機 ${model.waitingCount}語）` : '今日の復習は完了です')}
                    </button>
                </section>

                <section class="study-card study-card-custom" aria-label="絞り込み学習">
                    <div class="study-card-top">
                        <h2>絞り込み学習</h2>
                        <div class="study-slim-segment study-dir-segment" role="group" aria-label="カードの向き">
                            <button type="button" data-custom-direction="term" class="${uiState.direction === 'term' ? 'active' : ''}" aria-pressed="${uiState.direction === 'term'}">通常</button>
                            <button type="button" data-custom-direction="meaning" class="${uiState.direction === 'meaning' ? 'active' : ''}" aria-pressed="${uiState.direction === 'meaning'}">逆向き</button>
                        </div>
                    </div>
                    <div class="study-slim-segment study-scope-segment" role="group" aria-label="絞り込み範囲">
                        ${[['all', 'すべて'], ['folder', 'フォルダ'], ['article', '記事'], ['tag', 'タグ']].map(([val, label]) => `
                            <button type="button" data-custom-scope="${val}" class="${uiState.scope === val ? 'active' : ''}" aria-pressed="${uiState.scope === val}">${label}</button>
                        `).join('')}
                    </div>
                    ${uiState.scope !== 'all' ? `
                        <button type="button" class="study-picker-trigger ${trigger.isPlaceholder ? 'is-placeholder' : ''}" data-open-scope-picker>
                            <span class="study-picker-trigger-text">${escapeHtml(trigger.text)}</span>
                            <span class="study-picker-trigger-right">
                                ${trigger.count ? `<span class="study-picker-count-pill">${trigger.count}件</span>` : ''}
                                ${SVG.chevronRight}
                            </span>
                        </button>
                    ` : ''}
                    <div class="study-custom-meta-row">
                        <div class="study-sort-chip-wrap">
                            <button type="button" class="study-sort-chip" data-toggle-sort-popover aria-expanded="${uiState.sortPopoverOpen}">
                                <span>出題順：${escapeHtml(SORT_LABELS[uiState.sort] || '苦手優先')}</span>
                                ${SVG.chevronDown}
                            </button>
                            <div class="study-sort-popover" role="menu" ${uiState.sortPopoverOpen ? '' : 'hidden'}>
                                ${Object.entries(SORT_LABELS).map(([key, label]) => `
                                    <button type="button" role="menuitem" data-select-sort="${key}" class="${uiState.sort === key ? 'active' : ''}">
                                        <span>${escapeHtml(label)}</span>
                                        ${uiState.sort === key ? SVG.check : ''}
                                    </button>
                                `).join('')}
                            </div>
                        </div>
                        <span class="study-match-count">該当 ${customEntries.length}語</span>
                    </div>
                    <button type="button" class="study-custom-cta" data-start-custom ${customEntries.length ? '' : 'disabled'}>
                        この条件ではじめる
                    </button>
                </section>
            </div>
        `;
    }

    function render() {
        const section = document.getElementById(SECTION_ID);
        if (!section) return;
        clearStepRefreshTimer();
        const model = reviewModel();
        const content = section.querySelector('[data-study-content]');
        if (content) content.innerHTML = renderTwoCardHome(model);
        updateNavBadge(model);
        if (model.waitingCount > 0 && model.nextWaitingDueAt && section.style?.display !== 'none') {
            const delay = Math.min(Math.max(1000, Number(model.nextWaitingDueAt) - Date.now() + 200), 60000);
            stepRefreshTimer = setTimeout(() => {
                stepRefreshTimer = null;
                const currentSection = document.getElementById(SECTION_ID);
                if (currentSection && currentSection.style?.display !== 'none') render();
            }, delay);
        }
    }

    // --- Multi-select Scope Picker Bottom Sheet ---
    function ensureScopePickerOverlay() {
        let overlay = document.getElementById('study-scope-picker-overlay');
        if (overlay) return overlay;
        overlay = document.createElement('div');
        overlay.id = 'study-scope-picker-overlay';
        overlay.className = 'study-sheet-overlay';
        overlay.hidden = true;
        overlay.innerHTML = `
            <div class="study-sheet study-picker-sheet" role="dialog" aria-modal="true" aria-labelledby="study-picker-title">
                <div class="study-sheet-handle" aria-hidden="true"></div>
                <div class="study-sheet-head">
                    <h2 id="study-picker-title">選択</h2>
                    <button type="button" class="study-sheet-close" data-close-picker aria-label="閉じる">${SVG.close}</button>
                </div>
                <div class="study-picker-search-wrap">
                    ${SVG.search}
                    <input type="search" id="study-picker-search" placeholder="検索..." autocomplete="off">
                </div>
                <div class="study-picker-toolbar">
                    <span id="study-picker-selected-label">0件選択中</span>
                    <div class="study-picker-toolbar-actions">
                        <button type="button" data-picker-select-all>すべて選択</button>
                        <button type="button" data-picker-clear>クリア</button>
                    </div>
                </div>
                <div id="study-picker-list" class="study-picker-list"></div>
                <div class="study-picker-footer">
                    <button type="button" id="study-picker-apply" class="study-daily-cta">適用する</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        overlay.addEventListener('click', event => {
            if (event.target === overlay || event.target.closest('[data-close-picker]')) {
                closeScopePicker();
                return;
            }
            if (event.target.closest('[data-picker-select-all]')) {
                const entries = allEntries();
                const opts = filteredPickerOptions(optionsForScope(uiState.scope, entries));
                opts.forEach(opt => uiState.pickerDraft.add(opt.id));
                renderScopePickerBody();
                return;
            }
            if (event.target.closest('[data-picker-clear]')) {
                uiState.pickerDraft.clear();
                renderScopePickerBody();
                return;
            }
            const row = event.target.closest('[data-picker-id]');
            if (row) {
                const id = row.dataset.pickerId;
                if (uiState.pickerDraft.has(id)) uiState.pickerDraft.delete(id);
                else uiState.pickerDraft.add(id);
                renderScopePickerBody();
                return;
            }
            if (event.target.closest('#study-picker-apply')) {
                const target = activeSelectionSet(uiState.scope);
                target.clear();
                uiState.pickerDraft.forEach(id => target.add(id));
                closeScopePicker();
                render();
            }
        });
        overlay.querySelector('#study-picker-search')?.addEventListener('input', event => {
            uiState.pickerSearch = String(event.target.value || '').trim().toLowerCase();
            renderScopePickerBody();
        });
        return overlay;
    }

    function filteredPickerOptions(options) {
        if (!uiState.pickerSearch) return options;
        return options.filter(opt => opt.label.toLowerCase().includes(uiState.pickerSearch));
    }

    function renderScopePickerBody() {
        const overlay = document.getElementById('study-scope-picker-overlay');
        if (!overlay) return;
        const entries = allEntries();
        const allOptions = optionsForScope(uiState.scope, entries);
        const visible = filteredPickerOptions(allOptions);
        const titles = { folder: 'フォルダを選択', article: '記事を選択', tag: 'タグを選択' };
        const titleEl = overlay.querySelector('#study-picker-title');
        if (titleEl) titleEl.textContent = titles[uiState.scope] || '選択';

        const selectedLabel = overlay.querySelector('#study-picker-selected-label');
        if (selectedLabel) selectedLabel.textContent = `${uiState.pickerDraft.size}件選択中`;

        const listEl = overlay.querySelector('#study-picker-list');
        if (listEl) {
            if (!visible.length) {
                listEl.innerHTML = '<div class="study-picker-empty">一致する項目がありません。</div>';
            } else {
                listEl.innerHTML = visible.map(opt => {
                    const checked = uiState.pickerDraft.has(opt.id);
                    const pad = opt.depth ? `style="padding-left:${12 + opt.depth * 16}px"` : '';
                    return `
                        <button type="button" class="study-picker-row ${checked ? 'is-selected' : ''}" data-picker-id="${escapeHtml(opt.id)}" ${pad}>
                            <span class="study-picker-check">${checked ? SVG.check : ''}</span>
                            <span class="study-picker-row-label">${escapeHtml(opt.label)}</span>
                            <span class="study-picker-row-count">${opt.count}語</span>
                        </button>
                    `;
                }).join('');
            }
        }

        const matchedCount = filterEntriesByScope(entries, uiState.scope, uiState.pickerDraft).length;
        const applyBtn = overlay.querySelector('#study-picker-apply');
        if (applyBtn) {
            applyBtn.textContent = uiState.pickerDraft.size
                ? `この${uiState.pickerDraft.size}件を適用（該当 ${matchedCount}語）`
                : '選択をクリアして戻る';
        }
    }

    function openScopePicker() {
        const overlay = ensureScopePickerOverlay();
        uiState.pickerSearch = '';
        uiState.pickerDraft = new Set(activeSelectionSet(uiState.scope));
        const input = overlay.querySelector('#study-picker-search');
        if (input) input.value = '';
        renderScopePickerBody();
        overlay.hidden = false;
    }

    function closeScopePicker() {
        const overlay = document.getElementById('study-scope-picker-overlay');
        if (overlay) overlay.hidden = true;
    }

    // --- Stats & History Bottom Sheet ---
    function ensureStatsSheetOverlay() {
        let overlay = document.getElementById('study-stats-sheet-overlay');
        if (overlay) return overlay;
        overlay = document.createElement('div');
        overlay.id = 'study-stats-sheet-overlay';
        overlay.className = 'study-sheet-overlay';
        overlay.hidden = true;
        overlay.innerHTML = `
            <div class="study-sheet" role="dialog" aria-modal="true" aria-labelledby="study-stats-sheet-title">
                <div class="study-sheet-handle" aria-hidden="true"></div>
                <div class="study-sheet-head">
                    <h2 id="study-stats-sheet-title">統計・履歴</h2>
                    <button type="button" class="study-sheet-close" data-close-stats aria-label="閉じる">${SVG.close}</button>
                </div>
                <div id="study-stats-sheet-body" class="study-sheet-body"></div>
            </div>
        `;
        document.body.appendChild(overlay);
        overlay.addEventListener('click', event => {
            if (event.target === overlay || event.target.closest('[data-close-stats]')) {
                overlay.hidden = true;
                return;
            }
            const rangeBtn = event.target.closest('[data-stats-range]');
            if (rangeBtn) {
                uiState.statsRange = rangeBtn.dataset.statsRange === '30' ? 30 : 7;
                renderStatsForecast(overlay);
                return;
            }
            if (event.target.closest('[data-open-activity-calendar]')) {
                overlay.hidden = true;
                openActivityCalendar();
                return;
            }
            if (event.target.closest('[data-export-review-events]')) {
                void (async () => {
                    const payload = await window.SmartReaderStudy?.exportReviewEventsJson?.();
                    if (!payload) return;
                    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `smart-reader-review-events-${localDateKey(Date.now())}.json`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                })();
                return;
            }
            if (event.target.closest('[data-clear-review-events]')) {
                if (!window.confirm('このスペースの学習分析ログをすべて削除しますか？（単語データや復習予定は消えません）')) return;
                void (async () => {
                    await window.SmartReaderStudy?.clearReviewEvents?.();
                    openStatsSheet();
                })();
            }
        });
        return overlay;
    }

    let lastCardStats = null;

    function computeCardStats(now) {
        const core = window.SmartReaderStudyStats;
        if (!core?.computeCardStats) return null;
        const bridge = window.SmartReaderFsrs;
        const cards = allEntries().map(entry => {
            const view = wordView(entry.word);
            const fsrs = bridge?.migrateLegacyStudyToFsrs
                ? bridge.migrateLegacyStudyToFsrs(entry.word, view.study, 'term', now)
                : null;
            return {
                state: fsrs ? fsrs.state : (view.isNew ? 0 : 2),
                scheduledDays: fsrs ? fsrs.scheduledDays : (Number(view.study?.intervalDays) || 0),
                nextReviewAt: view.study?.nextReviewAt ?? null,
                suspended: view.suspended,
                manualMastered: view.manualMastered,
                retrievability: fsrs && bridge?.getRetrievability ? bridge.getRetrievability(fsrs, now) : null
            };
        });
        return core.computeCardStats(cards, now);
    }

    function renderStatsForecast(overlay) {
        const host = overlay.querySelector('#study-stats-forecast');
        if (!host || !lastCardStats) return;
        const range = uiState.statsRange === 30 ? 30 : 7;
        overlay.querySelectorAll('[data-stats-range]').forEach(btn => {
            btn.classList.toggle('active', Number(btn.dataset.statsRange) === range);
        });
        const now = Date.now();
        const labels = range === 7
            ? lastCardStats.forecast7.map((_, i) => {
                if (i === 0) return '今日';
                if (i === 1) return '明日';
                const d = new Date(localDayAfter(i, now));
                return `${d.getMonth() + 1}/${d.getDate()}`;
            })
            : ['今日', '1週', '2週', '3週', '4週'];
        const values = range === 7 ? lastCardStats.forecast7 : lastCardStats.forecast30;
        const max = Math.max(1, ...values);
        host.innerHTML = values.map((value, i) => `
            <div class="${i === 0 ? 'is-today' : ''}">
                <strong>${value}</strong>
                <span class="bar"><i style="height:${Math.max(3, Math.round((value / max) * 100))}%"></i></span>
                <small>${labels[i]}</small>
            </div>
        `).join('');
    }

    function renderCardStatsBlocks(cardStats, streak) {
        if (!cardStats) return '';
        const s = cardStats.states;
        const total = Math.max(1, cardStats.total);
        const pct = n => ((n / total) * 100).toFixed(1);
        const b = cardStats.backlog;
        return `
            <div class="study-stats-kpi-grid is-3">
                <div><span>覚えている推定</span><strong>${cardStats.estimatedKnown.toLocaleString()}</strong></div>
                <div><span>全単語</span><strong>${cardStats.total.toLocaleString()}</strong></div>
                <div><span>連続</span><strong>${streak}日</strong></div>
            </div>
            <div class="study-sheet-block">
                <div class="study-sheet-block-head"><h3>復習予定</h3></div>
                <div class="study-slim-segment" role="group" aria-label="復習予定の期間">
                    <button type="button" data-stats-range="7">7日</button>
                    <button type="button" data-stats-range="30">30日</button>
                </div>
                <div id="study-stats-forecast" class="study-stats-forecast"></div>
            </div>
            <div class="study-sheet-block">
                <div class="study-sheet-block-head"><h3>状態</h3></div>
                <div class="study-stats-stack">
                    <i style="width:${pct(s.fresh)}%;background:#c9b8a3"></i>
                    <i style="width:${pct(s.learning)}%;background:#e0a458"></i>
                    <i style="width:${pct(s.review)}%;background:#8b572a"></i>
                    <i style="width:${pct(s.mature)}%;background:#3d7a52"></i>
                    <i style="width:${pct(s.suspended)}%;background:#9a9a9a"></i>
                </div>
                <div class="study-stats-legend">
                    <div><span class="dot" style="background:#c9b8a3"></span>新規<b>${s.fresh}</b></div>
                    <div><span class="dot" style="background:#e0a458"></span>学習中<b>${s.learning}</b></div>
                    <div><span class="dot" style="background:#8b572a"></span>復習中<b>${s.review}</b></div>
                    <div><span class="dot" style="background:#3d7a52"></span>定着<b>${s.mature}</b></div>
                    <div><span class="dot" style="background:#9a9a9a"></span>停止中<b>${s.suspended}</b></div>
                </div>
            </div>
            <div class="study-sheet-block">
                <div class="study-sheet-block-head"><h3>保持率</h3></div>
                <div id="study-stats-retention"><p class="study-sheet-empty">—</p></div>
            </div>
            <div class="study-sheet-block">
                <div class="study-sheet-block-head"><h3>滞留 ${cardStats.backlogTotal}</h3></div>
                <div class="study-stats-age">
                    <div><span>今日</span><b>${b.today}</b></div>
                    <div><span>1〜7日</span><b>${b.week}</b></div>
                    <div><span>8〜30日</span><b>${b.month}</b></div>
                    <div class="is-hot"><span>30日〜</span><b>${b.older}</b></div>
                </div>
            </div>
        `;
    }

    function openStatsSheet() {
        const overlay = ensureStatsSheetOverlay();
        const body = overlay.querySelector('#study-stats-sheet-body');
        const sessions = historySessions();
        const now = Date.now();
        const last7 = sessions.filter(item => Number(item.completedAt || item.startedAt) >= now - 7 * DAY_MS);
        const last30 = sessions.filter(item => Number(item.completedAt || item.startedAt) >= now - 30 * DAY_MS);
        const responses7 = last7.reduce((sum, item) => sum + (Number(item.stats?.responses) || 0), 0);
        const known7 = last7.reduce((sum, item) => sum + (Number(item.stats?.known) || 0), 0);
        const words7 = last7.reduce((sum, item) => sum + (Number(item.uniqueCount) || 0), 0);
        const words30 = last30.reduce((sum, item) => sum + (Number(item.uniqueCount) || 0), 0);
        const streak = consecutiveStudyDays(sessions);
        const accuracy = responses7 ? Math.round((known7 / responses7) * 100) : 0;

        const recentRows = sessions.slice(0, 6).map(item => {
            const stamp = Number(item.completedAt || item.startedAt) || Date.now();
            const d = new Date(stamp);
            const dateStr = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            const k = Number(item.stats?.known) || 0;
            const u = Number(item.stats?.unsure) || 0;
            const w = Number(item.stats?.wrong) || 0;
            return `
                <div class="study-recent-session-row">
                    <div class="study-recent-session-left">
                        <strong>${escapeHtml(item.label || '学習')}</strong>
                        <span>${escapeHtml(dateStr)}</span>
                    </div>
                    <div class="study-recent-session-right">
                        <b>${Number(item.uniqueCount) || 0}語</b>
                        <small>✓${k} △${u} ×${w}</small>
                    </div>
                </div>
            `;
        }).join('');

        lastCardStats = computeCardStats(now);
        if (body) {
            body.innerHTML = `
                ${lastCardStats ? renderCardStatsBlocks(lastCardStats, streak) : `
                <div class="study-stats-kpi-grid">
                    <div><span>連続学習</span><strong>${streak}日</strong></div>
                    <div><span>直近7日</span><strong>${words7}語</strong></div>
                    <div><span>正解率(7日)</span><strong>${accuracy}%</strong></div>
                    <div><span>直近30日</span><strong>${words30}語</strong></div>
                </div>`}
                <div class="study-sheet-block">
                    <div class="study-sheet-block-head">
                        <h3>直近7日間</h3>
                        <button type="button" class="study-center-link" data-open-activity-calendar>カレンダーを見る</button>
                    </div>
                    ${renderStudyActivityBars(sessions)}
                </div>
                <div class="study-sheet-block">
                    <div class="study-sheet-block-head">
                        <h3>最近の履歴</h3>
                    </div>
                    ${recentRows || '<p class="study-sheet-empty">まだ学習履歴がありません。</p>'}
                </div>
                <div class="study-sheet-block">
                    <div class="study-sheet-block-head">
                        <h3>FSRS 分析ログ</h3>
                        <span id="study-review-events-count" class="study-center-muted">読み込み中...</span>
                    </div>
                    <div class="study-slim-segment" role="group" aria-label="分析ログ操作">
                        <button type="button" data-export-review-events>JSON 書き出し</button>
                        <button type="button" data-clear-review-events>ログ削除</button>
                    </div>
                </div>
            `;
            renderStatsForecast(overlay);
            void window.SmartReaderStudy?.getReviewEvents?.().then(events => {
                const host = document.getElementById('study-stats-retention');
                const core = window.SmartReaderStudyStats;
                if (!host || !core?.computeRetention) return;
                const retention = core.computeRetention(events, Date.now());
                const row = (label, item) => `
                    <div class="study-stats-retention-row"><span>${label}</span><b>${item.rate === null ? '—' : `${item.rate}%`}</b></div>
                    <div class="study-stats-meter"><i style="width:${item.rate ?? 0}%"></i><em style="left:90%"></em></div>
                `;
                host.innerHTML = row('7日', retention.last7) + row('30日', retention.last30);
            }).catch(() => undefined);
            void window.SmartReaderStudy?.getReviewEventCounts?.().then(counts => {
                const el = document.getElementById('study-review-events-count');
                if (el && counts) el.textContent = `記録済み ${counts.valid}件`;
            });
        }
        overlay.hidden = false;
    }

    // --- Study Settings Bottom Sheet ---
    function ensureSettingsSheetOverlay() {
        let overlay = document.getElementById('study-settings-sheet-overlay');
        if (overlay) return overlay;
        overlay = document.createElement('div');
        overlay.id = 'study-settings-sheet-overlay';
        overlay.className = 'study-sheet-overlay';
        overlay.hidden = true;
        overlay.innerHTML = `
            <div class="study-sheet" role="dialog" aria-modal="true" aria-labelledby="study-settings-sheet-title">
                <div class="study-sheet-handle" aria-hidden="true"></div>
                <div class="study-sheet-head">
                    <h2 id="study-settings-sheet-title">学習設定</h2>
                    <button type="button" class="study-sheet-close" data-close-settings aria-label="閉じる">${SVG.close}</button>
                </div>
                <div id="study-settings-sheet-body" class="study-sheet-body"></div>
            </div>
        `;
        document.body.appendChild(overlay);
        overlay.addEventListener('click', event => {
            if (event.target === overlay || event.target.closest('[data-close-settings]')) {
                overlay.hidden = true;
                return;
            }
            const goalBtn = event.target.closest('[data-set-daily-goal]');
            if (goalBtn) {
                window.SmartReaderStudy?.updateSettings?.({ dailyGoal: Number(goalBtn.dataset.setDailyGoal) });
                renderSettingsSheetBody();
                render();
                return;
            }
            const orderBtn = event.target.closest('[data-set-srs-order]');
            if (orderBtn) {
                window.SmartReaderStudy?.updateSettings?.({ srsOrder: orderBtn.dataset.setSrsOrder });
                renderSettingsSheetBody();
                render();
                return;
            }
            const exBtn = event.target.closest('[data-set-example-mode]');
            if (exBtn) {
                window.SmartReaderStudy?.updateSettings?.({ exampleMode: exBtn.dataset.setExampleMode });
                renderSettingsSheetBody();
                return;
            }
        });
        overlay.addEventListener('change', event => {
            if (event.target?.id === 'study-setting-requeue') {
                window.SmartReaderStudy?.updateSettings?.({ autoRequeueWrong: !!event.target.checked });
            } else if (event.target?.id === 'study-setting-record-events') {
                window.SmartReaderStudy?.updateSettings?.({ recordReviewEvents: !!event.target.checked });
            }
        });
        return overlay;
    }

    function renderSettingsSheetBody() {
        const overlay = document.getElementById('study-settings-sheet-overlay');
        const body = overlay?.querySelector('#study-settings-sheet-body');
        if (!body) return;
        const s = studySettings();
        body.innerHTML = `
            <label class="study-setting-toggle-row">
                <div>
                    <strong>× の語をセッション内で再出題</strong>
                    <span>間違えたカードを最後に1回出し直します</span>
                </div>
                <input type="checkbox" id="study-setting-requeue" ${s.autoRequeueWrong ? 'checked' : ''}>
            </label>
            <label class="study-setting-toggle-row">
                <div>
                    <strong>学習分析ログを記録する</strong>
                    <span>FSRS最適化用の最小回答ログを端末内に保存します</span>
                </div>
                <input type="checkbox" id="study-setting-record-events" ${s.recordReviewEvents !== false ? 'checked' : ''}>
            </label>
            <div class="study-setting-group">
                <span class="study-setting-group-label">1日の復習目標</span>
                <div class="study-slim-segment" role="group" aria-label="1日の復習目標">
                    ${[10, 20, 30, 50].map(val => `<button type="button" data-set-daily-goal="${val}" class="${Number(s.dailyGoal) === val ? 'active' : ''}">${val}語</button>`).join('')}
                </div>
            </div>
            <div class="study-setting-group">
                <span class="study-setting-group-label">復習キューの優先順</span>
                <div class="study-slim-segment" role="group" aria-label="復習キューの優先順">
                    <button type="button" data-set-srs-order="today-first" class="${s.srsOrder !== 'oldest-first' ? 'active' : ''}">今日予定を優先</button>
                    <button type="button" data-set-srs-order="oldest-first" class="${s.srsOrder === 'oldest-first' ? 'active' : ''}">遅れが古い順</button>
                </div>
            </div>
            <div class="study-setting-group">
                <span class="study-setting-group-label">例文表示</span>
                <div class="study-slim-segment" role="group" aria-label="例文表示">
                    ${[['back', '裏面'], ['always', '常に'], ['none', 'なし']].map(([val, label]) => `<button type="button" data-set-example-mode="${val}" class="${s.exampleMode === val ? 'active' : ''}">${label}</button>`).join('')}
                </div>
            </div>
        `;
    }

    function openSettingsSheet() {
        const overlay = ensureSettingsSheetOverlay();
        renderSettingsSheetBody();
        overlay.hidden = false;
    }

    // --- Activity Calendar (preserved from existing app) ---
    function startOfLocalMonth(timestamp = Date.now()) {
        const date = new Date(Number(timestamp) || Date.now());
        return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
    }

    function shiftLocalMonth(timestamp, delta) {
        const date = new Date(startOfLocalMonth(timestamp));
        return new Date(date.getFullYear(), date.getMonth() + Number(delta || 0), 1).getTime();
    }

    function activityMonthModel(sessions, monthTimestamp) {
        const start = startOfLocalMonth(monthTimestamp);
        const end = shiftLocalMonth(start, 1);
        const date = new Date(start);
        const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
        const days = Array.from({ length: daysInMonth }, (_, index) => ({
            day: index + 1, words: 0, responses: 0, sessions: 0
        }));
        (sessions || []).forEach(session => {
            const stamp = Number(session.completedAt || session.startedAt) || 0;
            if (stamp < start || stamp >= end) return;
            const day = new Date(stamp).getDate();
            const item = days[day - 1];
            if (!item) return;
            item.words += Number(session.uniqueCount) || 0;
            item.responses += Number(session.stats?.responses) || 0;
            item.sessions += 1;
        });
        const totalWords = days.reduce((sum, item) => sum + item.words, 0);
        const totalResponses = days.reduce((sum, item) => sum + item.responses, 0);
        const activeDays = days.filter(item => item.sessions > 0).length;
        const maxWords = Math.max(1, ...days.map(item => item.words));
        return { start, end, days, totalWords, totalResponses, activeDays, maxWords };
    }

    function activityMonthLabel(timestamp) {
        return new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long' }).format(new Date(startOfLocalMonth(timestamp)));
    }

    function renderActivityCalendar() {
        const overlay = document.getElementById('study-activity-calendar-overlay');
        const body = overlay?.querySelector('[data-activity-calendar-body]');
        if (!overlay || !body) return;
        const sessions = historySessions();
        const currentMonth = startOfLocalMonth();
        if (!Number.isFinite(Number(activityCalendarMonth))) activityCalendarMonth = currentMonth;
        activityCalendarMonth = Math.min(startOfLocalMonth(activityCalendarMonth), currentMonth);
        const model = activityMonthModel(sessions, activityCalendarMonth);
        const firstWeekday = new Date(model.start).getDay();
        const todayKey = localDateKey(Date.now());
        const cells = [];
        for (let index = 0; index < firstWeekday; index += 1) {
            cells.push('<div class="study-center-calendar-day is-empty" aria-hidden="true"></div>');
        }
        model.days.forEach(item => {
            const stamp = new Date(new Date(model.start).getFullYear(), new Date(model.start).getMonth(), item.day).getTime();
            const isToday = localDateKey(stamp) === todayKey;
            const level = item.words ? Math.max(1, Math.min(4, Math.ceil(item.words / model.maxWords * 4))) : 0;
            cells.push(`
                <div class="study-center-calendar-day ${isToday ? 'is-today' : ''}" data-level="${level}" title="${item.words}語・${item.responses}回答・${item.sessions}セッション">
                    <span>${item.day}</span>
                    <strong>${item.words ? `${item.words}語` : '—'}</strong>
                    <small>${item.responses ? `${item.responses}回答` : ''}</small>
                </div>
            `);
        });
        while (cells.length % 7) cells.push('<div class="study-center-calendar-day is-empty" aria-hidden="true"></div>');
        body.innerHTML = `
            <div class="study-center-calendar-head">
                <button type="button" data-activity-month="-1" aria-label="前の月">‹</button>
                <div><strong>${escapeHtml(activityMonthLabel(activityCalendarMonth))}</strong><span>${model.activeDays}日学習・合計 ${model.totalWords}語</span></div>
                <button type="button" data-activity-month="1" aria-label="次の月" ${activityCalendarMonth >= currentMonth ? 'disabled' : ''}>›</button>
            </div>
            <div class="study-center-calendar-weekdays" aria-hidden="true"><span>日</span><span>月</span><span>火</span><span>水</span><span>木</span><span>金</span><span>土</span></div>
            <div class="study-center-calendar-grid">${cells.join('')}</div>
            <div class="study-center-calendar-summary"><span>学習日 <b>${model.activeDays}</b>日</span><span>学習した語 <b>${model.totalWords}</b>語</span><span>回答 <b>${model.totalResponses}</b>回</span></div>
        `;
    }

    function openActivityCalendar() {
        const overlay = document.getElementById('study-activity-calendar-overlay');
        if (!overlay) return;
        activityCalendarMonth = startOfLocalMonth(activityCalendarMonth || Date.now());
        renderActivityCalendar();
        overlay.hidden = false;
        overlay.setAttribute('aria-hidden', 'false');
        document.body.classList.add('study-center-calendar-open');
    }

    function closeActivityCalendar() {
        const overlay = document.getElementById('study-activity-calendar-overlay');
        if (!overlay) return;
        overlay.hidden = true;
        overlay.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('study-center-calendar-open');
    }

    function injectActivityCalendar() {
        if (document.getElementById('study-activity-calendar-overlay')) return;
        const overlay = document.createElement('div');
        overlay.id = 'study-activity-calendar-overlay';
        overlay.className = 'study-center-calendar-overlay';
        overlay.hidden = true;
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML = `
            <section class="study-center-calendar-modal" role="dialog" aria-modal="true" aria-label="学習Activity詳細">
                <div class="study-center-calendar-titlebar"><div><span class="study-center-eyebrow">ACTIVITY</span><h2>学習カレンダー</h2></div><button type="button" data-activity-calendar-close aria-label="閉じる">${SVG.close}</button></div>
                <div data-activity-calendar-body></div>
            </section>
        `;
        document.body.appendChild(overlay);
        overlay.addEventListener('click', event => {
            if (event.target === overlay || event.target.closest('[data-activity-calendar-close]')) {
                closeActivityCalendar();
                return;
            }
            const move = event.target.closest('[data-activity-month]');
            if (move && !move.disabled) {
                activityCalendarMonth = shiftLocalMonth(activityCalendarMonth || Date.now(), Number(move.dataset.activityMonth));
                renderActivityCalendar();
            }
        });
    }

    function updateNavBadge(model = reviewModel()) {
        const count = model.dueNow.length;
        const hosts = document.querySelectorAll('.study-center-entry-button, [data-study-badge-host], #' + NAV_BUTTON_ID);
        hosts.forEach(host => {
            const container = host.querySelector('.mobile-tabbar-icon') || host;
            let badge = host.querySelector('.study-center-nav-badge');
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'study-center-nav-badge';
                container.appendChild(badge);
            }
            badge.textContent = String(count);
            badge.hidden = count === 0;
            badge.classList.toggle('urgent', model.urgent.length > 0);
        });
    }

    function hideStudySection() {
        const section = document.getElementById(SECTION_ID);
        if (section) section.style.display = 'none';
        document.getElementById('main-reader')?.classList.remove('study-center-active');
    }

    function wrapHideAllSections() {
        if (originalHideAllSections) return;
        const existing = typeof window.hideAllSections === 'function' ? window.hideAllSections : null;
        if (!existing) return;
        originalHideAllSections = existing;
        const wrapped = function () {
            const result = originalHideAllSections.apply(this, arguments);
            hideStudySection();
            return result;
        };
        try { hideAllSections = wrapped; } catch (_) {}
        window.hideAllSections = wrapped;
    }

    function showStudyCenter() {
        try { if (typeof flushReadingPositionSave === 'function') flushReadingPositionSave(); } catch (_) {}
        if (typeof window.hideAllSections === 'function') window.hideAllSections();
        window.SmartReaderMainNavigation?.setActiveTab?.('study');
        const sidePanel = document.getElementById('side-panel');
        sidePanel?.classList.remove('is-open');
        const add = document.getElementById('add-btn');
        const fab = document.getElementById('fab-toggle');
        if (add) add.style.display = 'none';
        if (fab) fab.style.display = 'none';
        const section = document.getElementById(SECTION_ID);
        if (!section) return;
        const main = document.getElementById('main-reader');
        main?.classList.add('study-center-active');
        if (main) main.scrollTop = 0;
        section.style.display = 'block';
        section.scrollTop = 0;
        uiState.sortPopoverOpen = false;
        render();
        const historyLoad = window.SmartReaderStudy?.loadHistory?.();
        if (historyLoad && typeof historyLoad.then === 'function') {
            historyLoad.then(() => {
                if (section.style.display !== 'none') render();
            });
        }
        window.scrollTo?.({ top: 0, behavior: 'instant' });
    }

    function injectSection() {
        if (document.getElementById(SECTION_ID)) return;
        const main = document.getElementById('main-reader');
        if (!main) return;
        const section = document.createElement('section');
        section.id = SECTION_ID;
        section.className = 'study-center-section';
        section.style.display = 'none';
        section.innerHTML = `
            <div class="study-center-shell">
                <nav class="learning-section-tabs" data-main-nav data-active-tab="study" aria-label="メインセクション"></nav>
                <header class="study-center-header">
                    <div class="learning-section-heading"><span class="study-center-eyebrow">STUDY</span><h1>学習</h1></div>
                    <div class="study-header-actions">
                        <button type="button" class="study-header-icon-btn" data-open-stats-sheet aria-label="統計と履歴" title="統計・履歴">${SVG.stats}</button>
                        <button type="button" class="study-header-icon-btn" data-open-settings-sheet aria-label="学習設定" title="学習設定">${SVG.settings}</button>
                    </div>
                </header>
                <div class="study-center-content" data-study-content></div>
            </div>
        `;
        window.SmartReaderMainNavigation?.mount(section);
        const firstSection = main.firstElementChild;
        if (firstSection) main.insertBefore(section, firstSection);
        else main.appendChild(section);
    }

    function makeStudyNavButton(id) {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = id;
        button.className = 'btn-sub study-center-entry-button';
        button.textContent = 'Study';
        button.addEventListener('click', showStudyCenter);
        return button;
    }

    function injectNavigation() {
        const libraryActions = document.querySelector('#library-section .library-actions');
        if (libraryActions && !document.getElementById(NAV_BUTTON_ID)) {
            const vocabulary = Array.from(libraryActions.querySelectorAll('button')).find(button => button.textContent.trim() === 'Vocabulary');
            const studyButton = makeStudyNavButton(NAV_BUTTON_ID);
            if (vocabulary?.nextSibling) libraryActions.insertBefore(studyButton, vocabulary.nextSibling);
            else libraryActions.prepend(studyButton);
        }
    }

    function startDirectSession(entries, label, extraOptions = {}) {
        if (!entries.length) return;
        if (window.SmartReaderStudy?.startEntries) {
            window.SmartReaderStudy.startEntries(entries, label, { preserveOrder: true, ...extraOptions });
        } else if (window.SmartReaderStudy?.open) {
            window.SmartReaderStudy.open(entries, label);
        }
    }

    function bindEvents() {
        const section = document.getElementById(SECTION_ID);
        if (!section) return;

        section.addEventListener('click', event => {
            if (event.target.closest('[data-open-stats-sheet]')) {
                uiState.sortPopoverOpen = false;
                openStatsSheet();
                return;
            }
            if (event.target.closest('[data-open-settings-sheet]')) {
                uiState.sortPopoverOpen = false;
                openSettingsSheet();
                return;
            }

            const dailyLimitBtn = event.target.closest('[data-daily-limit]');
            if (dailyLimitBtn) {
                uiState.dailyLimit = dailyLimitBtn.dataset.dailyLimit;
                studyCenterSettings = { ...studyCenterSettings, dailyLimit: uiState.dailyLimit };
                saveStudyCenterSettings();
                render();
                if (uiState.dailyLimit === 'custom') {
                    section.querySelector('[data-daily-custom-input]')?.focus();
                }
                return;
            }

            const dailyStepBtn = event.target.closest('[data-daily-custom-step]');
            if (dailyStepBtn) {
                const delta = Number(dailyStepBtn.dataset.dailyCustomStep) || 0;
                uiState.customDailyLimit = normalizeCustomLimit(uiState.customDailyLimit + delta);
                studyCenterSettings = { ...studyCenterSettings, customDailyLimit: uiState.customDailyLimit };
                saveStudyCenterSettings();
                const input = section.querySelector('[data-daily-custom-input]');
                if (input) input.value = String(uiState.customDailyLimit);
                const cta = section.querySelector('[data-start-daily]');
                const dailyTotal = reviewModel().dailyQueue.length;
                if (cta && dailyTotal > 0) {
                    cta.textContent = `復習をはじめる（${resolveDailyLimit(dailyTotal)}語）`;
                }
                return;
            }

            if (event.target.closest('[data-start-daily]')) {
                const model = reviewModel();
                const limit = resolveDailyLimit(model.dailyQueue.length);
                const selected = model.dailyQueue.slice(0, limit);
                startDirectSession(selected, `今日の復習 · ${selected.length}語`, {
                    continueSource: 'daily',
                    requestedCount: limit,
                    baseLabel: '今日の復習',
                    direction: 'term'
                });
                return;
            }

            const dirBtn = event.target.closest('[data-custom-direction]');
            if (dirBtn) {
                uiState.direction = dirBtn.dataset.customDirection === 'meaning' ? 'meaning' : 'term';
                window.SmartReaderStudyCore?.updateSettings?.({ cardFront: uiState.direction });
                render();
                return;
            }

            const scopeBtn = event.target.closest('[data-custom-scope]');
            if (scopeBtn) {
                const nextScope = scopeBtn.dataset.customScope;
                uiState.scope = nextScope;
                uiState.sortPopoverOpen = false;
                render();
                return;
            }

            if (event.target.closest('[data-open-scope-picker]')) {
                uiState.sortPopoverOpen = false;
                openScopePicker();
                return;
            }

            if (event.target.closest('[data-toggle-sort-popover]')) {
                uiState.sortPopoverOpen = !uiState.sortPopoverOpen;
                render();
                return;
            }

            const sortItem = event.target.closest('[data-select-sort]');
            if (sortItem) {
                uiState.sort = sortItem.dataset.selectSort;
                uiState.sortPopoverOpen = false;
                render();
                return;
            }

            if (event.target.closest('[data-start-custom]')) {
                const entries = filterEntriesByScope(allEntries());
                const ordered = window.SmartReaderStudy?.sortEntriesByMode
                    ? window.SmartReaderStudy.sortEntriesByMode(entries, uiState.sort, uiState.direction)
                    : entries;
                const scopeNames = { all: 'すべて', folder: 'フォルダ', article: '記事', tag: 'タグ' };
                const baseLabel = `絞り込み（${scopeNames[uiState.scope] || '学習'}）`;
                startDirectSession(ordered, `${baseLabel} · ${ordered.length}語`, {
                    direction: uiState.direction,
                    continueSource: 'pool',
                    sourcePool: ordered,
                    requestedCount: ordered.length,
                    baseLabel
                });
                return;
            }

            if (uiState.sortPopoverOpen && !event.target.closest('.study-sort-chip-wrap')) {
                uiState.sortPopoverOpen = false;
                render();
            }
        });

        section.addEventListener('input', event => {
            const customInput = event.target.closest('[data-daily-custom-input]');
            if (!customInput) return;
            const parsed = Number(customInput.value);
            if (!Number.isFinite(parsed) || parsed < 1) return;
            uiState.customDailyLimit = normalizeCustomLimit(parsed);
            studyCenterSettings = { ...studyCenterSettings, customDailyLimit: uiState.customDailyLimit };
            saveStudyCenterSettings();
            const cta = section.querySelector('[data-start-daily]');
            const dailyTotal = reviewModel().dailyQueue.length;
            if (cta && dailyTotal > 0) {
                cta.textContent = `復習をはじめる（${resolveDailyLimit(dailyTotal)}語）`;
            }
        });

        section.addEventListener('change', event => {
            const customInput = event.target.closest('[data-daily-custom-input]');
            if (!customInput) return;
            uiState.customDailyLimit = normalizeCustomLimit(customInput.value);
            customInput.value = String(uiState.customDailyLimit);
            studyCenterSettings = { ...studyCenterSettings, customDailyLimit: uiState.customDailyLimit };
            saveStudyCenterSettings();
            const cta = section.querySelector('[data-start-daily]');
            const dailyTotal = reviewModel().dailyQueue.length;
            if (cta && dailyTotal > 0) {
                cta.textContent = `復習をはじめる（${resolveDailyLimit(dailyTotal)}語）`;
            }
        });

        document.addEventListener('click', event => {
            if (uiState.sortPopoverOpen && !event.target.closest('.study-sort-chip-wrap')) {
                uiState.sortPopoverOpen = false;
                if (document.getElementById(SECTION_ID)?.style.display !== 'none') render();
            }
            if (event.target.closest('.study-judge-button, #study-session-undo, #study-summary-undo, #study-summary-close')) {
                window.setTimeout(() => {
                    if (document.getElementById(SECTION_ID)?.style.display !== 'none') render();
                    else updateNavBadge();
                }, 260);
            }
        }, true);

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) updateNavBadge();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                closeScopePicker();
                const statsOverlay = document.getElementById('study-stats-sheet-overlay');
                if (statsOverlay && !statsOverlay.hidden) statsOverlay.hidden = true;
                const settingsOverlay = document.getElementById('study-settings-sheet-overlay');
                if (settingsOverlay && !settingsOverlay.hidden) settingsOverlay.hidden = true;
                if (!document.getElementById('study-activity-calendar-overlay')?.hidden) closeActivityCalendar();
                if (uiState.sortPopoverOpen) {
                    uiState.sortPopoverOpen = false;
                    if (document.getElementById(SECTION_ID)?.style.display !== 'none') render();
                }
            }
        });
        window.addEventListener('smartreader:study-history-updated', () => {
            if (document.getElementById(SECTION_ID)?.style.display !== 'none') render();
            else updateNavBadge();
        });
        window.addEventListener('smartreader:study-settings-updated', event => {
            const front = event?.detail?.cardFront || studySettings().cardFront;
            if (front === 'term' || front === 'meaning') uiState.direction = front;
            if (document.getElementById(SECTION_ID)?.style.display !== 'none') render();
        });
    }

    function init() {
        wrapHideAllSections();
        injectSection();
        injectNavigation();
        injectActivityCalendar();
        bindEvents();
        updateNavBadge();
        window.showStudyCenter = showStudyCenter;
        window.SmartReaderStudyCenter = {
            show: showStudyCenter,
            refresh: render,
            getReviewModel: reviewModel,
            openActivityCalendar,
            openStatsSheet,
            openSettingsSheet,
            getSettings: () => ({ ...studyCenterSettings })
        };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();

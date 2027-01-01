import {
    BAR_POS_KEY,
    DEFAULT_APP_URL,
    FAB_TOP_KEY,
    HOST_ID,
    SELECTION_CACHE_TTL_MS,
    createJumpArrowSvg,
    createSpeakerSvg,
    createSvgIcon,
    findNextPendingWord,
    generateUuid,
    normalizeTags,
    normalizeUrl,
    speakWord
} from './constants.js';
import { extractReadableArticle, refreshDomHighlights } from './highlights.js';
import { gmGetJson, gmSetJson, readAppUrl, readPages, writePages } from './storage.js';
import { COMPANION_STYLES } from './styles.js';

export const state = {
    cachedSelection: { text: '', context: '', cachedAt: 0 },
    quickSelection: { text: '', context: '' },
    currentModalMode: 'word',
    editingTarget: null,
    currentListTab: 'words',
    hideMemorized: false,
    pendingReviewActive: false,
    cachedAppUrl: DEFAULT_APP_URL,
    isBarOpen: false,
    isQuickOpen: false,
    savedBarPos: null,
    savedFabTopRatio: null,
    lastGripTapAt: 0,
    toastTimer: null,
    viewportSyncRaf: 0,
    viewportListenersBound: false,
    itemCount: 0
};

export function isNodeInsideHost(node) {
    if (!node) return false;
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return Boolean(el && el.closest && el.closest(`#${HOST_ID}`));
}

export function isEventInsideHost(event) {
    const host = document.getElementById(HOST_ID);
    if (!host) return false;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    return path.includes(host);
}

export function extractSelectionPayload(sel) {
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const text = sel.toString().trim();
    if (!text || text.length > 500) return null;
    const range = sel.getRangeAt(0);
    if (isNodeInsideHost(range.startContainer) || isNodeInsideHost(range.endContainer)) return null;
    const containerText = String(range.commonAncestorContainer?.textContent || text).trim();
    return {
        text,
        context: containerText.slice(0, 300),
        range
    };
}

export function resolveSelection() {
    const live = extractSelectionPayload(window.getSelection?.());
    if (live) {
        state.cachedSelection = { text: live.text, context: live.context, cachedAt: Date.now() };
        return { text: live.text, context: live.context };
    }
    if (
        state.cachedSelection.text &&
        Date.now() - state.cachedSelection.cachedAt <= SELECTION_CACHE_TTL_MS
    ) {
        return { text: state.cachedSelection.text, context: state.cachedSelection.context };
    }
    return null;
}

export function clearSelectionCache() {
    state.cachedSelection = { text: '', context: '', cachedAt: 0 };
}

export function showToast(message) {
    const shadow = ensureShadowUi();
    const toastEl = shadow.getElementById('sr-toast');
    if (!toastEl) return;
    toastEl.textContent = String(message || '');
    toastEl.classList.add('show');
    positionToast();
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
        toastEl.classList.remove('show');
    }, 2200);
}

export function positionToast() {
    const host = document.getElementById(HOST_ID);
    const shadow = host?.shadowRoot;
    if (!shadow) return;
    const toastEl = shadow.getElementById('sr-toast');
    if (!toastEl || !toastEl.classList.contains('show')) return;

    const vw = window.innerWidth || document.documentElement.clientWidth || 390;
    const vh = window.innerHeight || document.documentElement.clientHeight || 667;
    const tRect = toastEl.getBoundingClientRect();
    const tw = tRect.width || 200;
    const th = tRect.height || 34;

    const bar = shadow.getElementById('sr-bar');
    if (bar && state.isBarOpen) {
        const bRect = bar.getBoundingClientRect();
        if (bRect.width > 0 && bRect.height > 0) {
            const rawLeft = bRect.left + bRect.width / 2 - tw / 2;
            const left = Math.round(Math.max(10, Math.min(vw - tw - 10, rawLeft)));
            const barInLowerHalf = bRect.top + bRect.height / 2 > vh / 2;
            const top = barInLowerHalf
                ? Math.round(Math.max(10, bRect.top - th - 10))
                : Math.round(Math.min(vh - th - 10, bRect.bottom + 10));
            toastEl.style.left = `${left}px`;
            toastEl.style.top = `${top}px`;
            toastEl.style.bottom = 'auto';
            toastEl.style.transform = 'none';
            return;
        }
    }

    toastEl.style.left = '50%';
    toastEl.style.top = 'auto';
    toastEl.style.bottom = '24px';
    toastEl.style.transform = 'translateX(-50%)';
}

export function applySavedBarPosition() {
    const host = document.getElementById(HOST_ID);
    const shadow = host?.shadowRoot;
    if (!shadow || !state.isBarOpen) return;
    const bar = shadow.getElementById('sr-bar');
    if (!bar) return;

    if (!state.savedBarPos || typeof state.savedBarPos.xRatio !== 'number' || typeof state.savedBarPos.yRatio !== 'number') {
        bar.style.left = '';
        bar.style.top = '';
        bar.style.bottom = '';
        bar.style.transform = '';
        return;
    }

    const rect = bar.getBoundingClientRect();
    const bw = rect.width || 320;
    const bh = rect.height || 44;
    const margin = 8;
    const vw = window.innerWidth || document.documentElement.clientWidth || 390;
    const vh = window.innerHeight || document.documentElement.clientHeight || 667;
    const availW = Math.max(0, vw - bw - margin * 2);
    const availH = Math.max(0, vh - bh - margin * 2);
    const left = Math.round(margin + Math.max(0, Math.min(1, state.savedBarPos.xRatio)) * availW);
    const top = Math.round(margin + Math.max(0, Math.min(1, state.savedBarPos.yRatio)) * availH);
    bar.style.left = `${left}px`;
    bar.style.top = `${top}px`;
    bar.style.bottom = 'auto';
    bar.style.transform = 'none';
}

export function applySavedFabPosition() {
    const host = document.getElementById(HOST_ID);
    const shadow = host?.shadowRoot;
    if (!shadow) return;
    const fab = shadow.getElementById('sr-list-fab');
    if (!fab) return;
    if (typeof state.savedFabTopRatio !== 'number') return;

    const vh = window.innerHeight || document.documentElement.clientHeight || 667;
    const margin = 12;
    const availH = Math.max(0, vh - 44 - margin * 2);
    const top = Math.round(margin + Math.max(0, Math.min(1, state.savedFabTopRatio)) * availH);
    fab.style.top = `${top}px`;
}

export function updateFabAppearance() {
    const host = document.getElementById(HOST_ID);
    const shadow = host?.shadowRoot;
    if (!shadow) return;
    const fab = shadow.getElementById('sr-list-fab');
    const iconSlot = shadow.getElementById('sr-fab-icon');
    const badge = shadow.getElementById('sr-fab-badge');
    if (!fab || !iconSlot || !badge) return;

    iconSlot.replaceChildren(createSvgIcon(state.isBarOpen ? 'close' : 'book', 19));
    fab.classList.toggle('open', state.isBarOpen);
    fab.setAttribute('aria-label', state.isBarOpen ? 'ツールバーを閉じる' : 'Smart Reader ツールバーを開く');
    badge.textContent = String(state.itemCount);
    badge.classList.toggle('show', state.itemCount > 0 && !state.isBarOpen);
}

export function setBarOpen(open) {
    const shadow = ensureShadowUi();
    const bar = shadow.getElementById('sr-bar');
    state.isBarOpen = Boolean(open);
    if (bar) {
        bar.classList.toggle('show', state.isBarOpen);
        if (state.isBarOpen) {
            applySavedBarPosition();
        }
    }
    updateFabAppearance();
    positionToast();
}

export function closeQuickPopover() {
    const host = document.getElementById(HOST_ID);
    const shadow = host?.shadowRoot;
    if (!shadow) return;
    const pop = shadow.getElementById('sr-quick-popover');
    if (pop) pop.classList.remove('show');
    state.isQuickOpen = false;
}

export function openQuickPopover(selectionPayload, anchorX, anchorY) {
    const shadow = ensureShadowUi();
    const pop = shadow.getElementById('sr-quick-popover');
    if (!pop) return;

    state.quickSelection = {
        text: selectionPayload.text,
        context: selectionPayload.context
    };
    pop.classList.add('show');
    state.isQuickOpen = true;

    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    const rect = pop.getBoundingClientRect();
    const pw = rect.width || 240;
    const ph = rect.height || 40;
    const margin = 8;

    const left = Math.round(Math.max(margin, Math.min(vw - pw - margin, anchorX - pw / 2)));
    let top = Math.round(anchorY - ph - 10);
    if (top < margin) {
        top = Math.round(Math.min(vh - ph - margin, anchorY + 24));
    }
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
}

export function syncViewportUi() {
    const host = document.getElementById(HOST_ID);
    const shadow = host?.shadowRoot;
    if (!shadow) return;

    const vw = window.innerWidth || document.documentElement.clientWidth || 390;
    const isDesktop = vw >= 768;

    ['sr-overlay', 'sr-drawer-overlay'].forEach(id => {
        const el = shadow.getElementById(id);
        if (!el) return;
        el.classList.toggle('sr-desktop', isDesktop);
    });

    if (state.isBarOpen) {
        applySavedBarPosition();
    }
    applySavedFabPosition();
    positionToast();
}

export function scheduleViewportSync() {
    if (state.viewportSyncRaf) return;
    state.viewportSyncRaf = requestAnimationFrame(() => {
        state.viewportSyncRaf = 0;
        syncViewportUi();
    });
}

export async function ensureCurrentPageRecord(pages) {
    const urlKey = normalizeUrl(location.href);
    if (!urlKey) return { urlKey: '', page: null };
    if (!pages[urlKey]) {
        const extracted = extractReadableArticle();
        const now = Date.now();
        pages[urlKey] = {
            uuid: generateUuid(),
            url: extracted.url,
            title: extracted.title,
            content: extracted.content,
            words: [],
            notes: [],
            synced: false,
            createdAt: now,
            updatedAt: now
        };
    }
    if (!Array.isArray(pages[urlKey].words)) pages[urlKey].words = [];
    if (!Array.isArray(pages[urlKey].notes)) pages[urlKey].notes = [];
    return { urlKey, page: pages[urlKey] };
}

export async function saveItemOnPage(type, payload) {
    const pages = await readPages();
    const { urlKey, page } = await ensureCurrentPageRecord(pages);
    if (!urlKey || !page) return null;
    const now = Date.now();

    if (state.editingTarget && state.editingTarget.type === type) {
        const list = type === 'note' ? page.notes : page.words;
        const target = list.find(item => item.uuid === state.editingTarget.uuid);
        if (target) {
            if (type === 'note') {
                target.originalText = String(payload.originalText || '').trim();
                target.translation = String(payload.translation || '').trim();
                target.extra = String(payload.extra || '').trim();
            } else {
                const meaning = String(payload.meaning || '').trim();
                target.word = String(payload.word || '').trim();
                target.surfaceText = String(payload.surfaceText || target.surfaceText || target.word).trim();
                target.meaning = meaning;
                target.partOfSpeech = String(payload.partOfSpeech || '');
                target.tags = normalizeTags(payload.tags);
                target.memo = String(payload.memo || '');
                target.context = String(payload.context || '');
                target.status = meaning ? 'registered' : 'pending';
                if (typeof payload.memorized === 'boolean') {
                    target.memorized = payload.memorized;
                }
            }
            target.updatedAt = now;
        }
    } else if (type === 'note') {
        page.notes.push({
            uuid: generateUuid(),
            originalText: String(payload.originalText || '').trim(),
            translation: String(payload.translation || '').trim(),
            extra: String(payload.extra || '').trim(),
            createdAt: now,
            updatedAt: now
        });
    } else {
        const wordText = String(payload.word || '').trim();
        if (!wordText) return null;
        const meaning = String(payload.meaning || '').trim();
        page.words.push({
            uuid: generateUuid(),
            word: wordText,
            surfaceText: String(payload.surfaceText || wordText).trim(),
            meaning,
            partOfSpeech: String(payload.partOfSpeech || ''),
            tags: normalizeTags(payload.tags),
            memo: String(payload.memo || ''),
            context: String(payload.context || ''),
            status: payload.status === 'pending' && !meaning ? 'pending' : (meaning ? 'registered' : 'pending'),
            memorized: Boolean(payload.memorized),
            createdAt: now,
            updatedAt: now
        });
    }

    page.synced = false;
    page.updatedAt = now;
    await writePages(pages);
    refreshDomHighlights(page);
    await refreshFloatingControls(page);
    return page;
}

export async function toggleWordMemorized(uuid, memorized) {
    const pages = await readPages();
    const urlKey = normalizeUrl(location.href);
    const page = urlKey ? pages[urlKey] : null;
    if (!page || !Array.isArray(page.words)) return null;
    const target = page.words.find(w => w.uuid === uuid);
    if (!target) return null;
    const now = Date.now();
    target.memorized = Boolean(memorized);
    target.updatedAt = now;
    page.synced = false;
    page.updatedAt = now;
    await writePages(pages);
    refreshDomHighlights(page);
    await refreshFloatingControls(page);
    renderListContent(page);
    return page;
}

export async function deleteItemOnPage(type, uuid) {
    const pages = await readPages();
    const urlKey = normalizeUrl(location.href);
    const page = urlKey ? pages[urlKey] : null;
    if (!page) return;
    if (type === 'note') {
        page.notes = (page.notes || []).filter(n => n.uuid !== uuid);
    } else {
        page.words = (page.words || []).filter(w => w.uuid !== uuid);
    }
    page.updatedAt = Date.now();
    await writePages(pages);
    refreshDomHighlights(page);
    await refreshFloatingControls(page);
    renderListContent(page);
    return page;
}

export async function startPendingMarkerReview() {
    const pages = await readPages();
    const urlKey = normalizeUrl(location.href);
    const page = urlKey ? pages[urlKey] : null;
    const words = Array.isArray(page?.words) ? page.words : [];
    const firstPending = words.find(w => w && w.status === 'pending');
    if (!firstPending) return;
    state.pendingReviewActive = true;
    openModal('word', firstPending, { pendingReview: true, page });
}

function getVersionString() {
    return typeof __SR_COMPANION_VERSION__ !== 'undefined' ? __SR_COMPANION_VERSION__ : '0.4.0';
}

function handleActionFromSelection(action, explicitSelection = null) {
    const picked = explicitSelection || resolveSelection();
    closeQuickPopover();
    if (!picked || !picked.text) {
        showToast('先に本文の文字を選択してください');
        return;
    }

    if (action === 'pending') {
        state.editingTarget = null;
        state.pendingReviewActive = false;
        void saveItemOnPage('word', {
            word: picked.text,
            meaning: '',
            context: picked.context,
            status: 'pending'
        }).then(() => {
            clearSelectionCache();
            try {
                window.getSelection?.()?.removeAllRanges();
            } catch (_) {}
            showToast(`「${picked.text.slice(0, 24)}」を仮マークしました`);
        });
        return;
    }

    if (action === 'note') {
        openModal('note', null, { originalText: picked.text });
        clearSelectionCache();
        return;
    }

    openModal('word', null, { word: picked.text, context: picked.context });
    clearSelectionCache();
}

export function ensureShadowUi() {
    let host = document.getElementById(HOST_ID);
    if (host) return host.shadowRoot;
    host = document.createElement('div');
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });
    const version = getVersionString();

    shadow.innerHTML = `
        <style>${COMPANION_STYLES}</style>
        <button type="button" class="sr-list-fab" id="sr-list-fab" title="Smart Reader Companion v${version}">
            <span id="sr-fab-icon"></span>
            <span class="sr-fab-badge" id="sr-fab-badge">0</span>
        </button>
        <div class="sr-bar" id="sr-bar" role="toolbar" aria-label="Smart Reader ツールバー">
            <button type="button" class="sr-bar-grip" id="sr-bar-grip" title="ドラッグで位置を移動（ダブルタップで中央下へ戻す）" aria-label="ツールバーの位置を移動"></button>
            <div class="sr-bar-group">
                <button type="button" class="sr-bar-btn word" id="sr-bar-add"></button>
                <button type="button" class="sr-bar-btn note" id="sr-bar-note"></button>
                <button type="button" class="sr-bar-btn pending" id="sr-bar-pending"></button>
            </div>
            <span class="sr-bar-sep" aria-hidden="true"></span>
            <div class="sr-bar-group">
                <button type="button" class="sr-bar-btn" id="sr-bar-list" aria-label="このページの保存一覧">
                    <span id="sr-bar-list-icon"></span>
                    <span class="sr-bar-count" id="sr-bar-count">0</span>
                </button>
                <button type="button" class="sr-bar-btn sr-bar-close" id="sr-bar-close" title="ツールバーを閉じる" aria-label="ツールバーを閉じる"></button>
            </div>
        </div>
        <div class="sr-quick-popover" id="sr-quick-popover" role="toolbar" aria-label="選択テキストのクイック操作">
            <button type="button" class="word" id="sr-qp-add"></button>
            <button type="button" class="note" id="sr-qp-note"></button>
            <button type="button" class="pending" id="sr-qp-pending"></button>
        </div>
        <div class="sr-toast" id="sr-toast" role="status" aria-live="polite"></div>
        <div class="sr-overlay" id="sr-overlay">
            <form class="sr-modal" id="sr-form">
                <h3 id="sr-modal-title">Smart Reader に追加</h3>
                <div class="sr-mode-switch" id="sr-mode-switch">
                    <button type="button" data-mode="word" class="active">単語</button>
                    <button type="button" data-mode="note">ノート</button>
                </div>
                <div id="sr-word-fields">
                    <label for="sr-word">単語 / フレーズ</label>
                    <input type="text" id="sr-word">
                    <label for="sr-meaning">意味</label>
                    <input type="text" id="sr-meaning" placeholder="意味を入力...">
                    <label for="sr-surface">本文中の表記</label>
                    <input type="text" id="sr-surface" placeholder="本文中に実際に出現した表記">
                    <label for="sr-pos">品詞</label>
                    <select id="sr-pos">
                        <option value="">未設定</option>
                        <option value="noun">名詞</option>
                        <option value="verb">動詞</option>
                        <option value="adjective">形容詞</option>
                        <option value="adverb">副詞</option>
                        <option value="phrase">句・フレーズ</option>
                        <option value="preposition">前置詞</option>
                        <option value="conjunction">接続詞</option>
                        <option value="other">その他</option>
                    </select>
                    <label for="sr-tags">タグ（カンマ区切り）</label>
                    <input type="text" id="sr-tags" placeholder="英語, 語彙, 苦手">
                    <label for="sr-memo">メモ (任意)</label>
                    <textarea id="sr-memo" rows="2"></textarea>
                    <label for="sr-context">例文 / Context</label>
                    <textarea id="sr-context" rows="2"></textarea>
                </div>
                <div id="sr-note-fields" hidden>
                    <label for="sr-note-orig">対象の原文</label>
                    <textarea id="sr-note-orig" rows="3"></textarea>
                    <label for="sr-note-trans">訳・意味</label>
                    <textarea id="sr-note-trans" rows="3"></textarea>
                    <label for="sr-note-extra">解説・解釈 (任意)</label>
                    <textarea id="sr-note-extra" rows="2"></textarea>
                </div>
                <div class="sr-actions">
                    <button type="button" id="sr-cancel">中止</button>
                    <button type="button" id="sr-delete" class="del" hidden>削除</button>
                    <button type="submit" class="save">保存</button>
                </div>
            </form>
        </div>
        <div class="sr-drawer-overlay" id="sr-drawer-overlay">
            <div class="sr-drawer">
                <div class="sr-drawer-header">
                    <div class="sr-drawer-title-wrap">
                        <h3>このページの保存一覧</h3>
                        <span class="sr-version-tag">v${version}</span>
                    </div>
                    <button type="button" class="sr-drawer-close" id="sr-drawer-close" aria-label="閉じる">×</button>
                </div>
                <div class="sr-sync-bar" id="sr-sync-bar"></div>
                <div class="sr-drawer-tabs" id="sr-drawer-tabs">
                    <button type="button" data-tab="words" class="active" id="sr-tab-words">単語</button>
                    <button type="button" data-tab="notes" id="sr-tab-notes">ノート</button>
                </div>
                <div class="sr-drawer-controls" id="sr-drawer-controls">
                    <label class="sr-toggle-label" for="sr-hide-memorized">
                        <input type="checkbox" id="sr-hide-memorized">
                        <span>覚えた単語を隠す</span>
                    </label>
                </div>
                <div class="sr-pending-banner" id="sr-pending-banner" hidden>
                    <span id="sr-pending-count">仮マーカー: 0件</span>
                    <button type="button" id="sr-pending-start">順番に登録</button>
                </div>
                <div id="sr-drawer-list" style="display:flex;flex-direction:column;gap:6px;"></div>
            </div>
        </div>
    `;
    (document.body || document.documentElement).appendChild(host);

    // アイコン注入
    const setBtnIconLabel = (el, iconName, label, size = 14) => {
        if (!el) return;
        el.replaceChildren(createSvgIcon(iconName, size));
        if (label) {
            const span = document.createElement('span');
            span.textContent = label;
            el.appendChild(span);
        }
    };

    shadow.getElementById('sr-bar-grip').appendChild(createSvgIcon('grip', 15));
    setBtnIconLabel(shadow.getElementById('sr-bar-add'), 'word', '単語登録');
    setBtnIconLabel(shadow.getElementById('sr-bar-note'), 'note', 'ノート');
    setBtnIconLabel(shadow.getElementById('sr-bar-pending'), 'marker', '仮マーク');
    shadow.getElementById('sr-bar-list-icon').appendChild(createSvgIcon('list', 15));
    shadow.getElementById('sr-bar-close').appendChild(createSvgIcon('close', 14));

    setBtnIconLabel(shadow.getElementById('sr-qp-add'), 'word', '単語登録', 13);
    setBtnIconLabel(shadow.getElementById('sr-qp-note'), 'note', 'ノート', 13);
    setBtnIconLabel(shadow.getElementById('sr-qp-pending'), 'marker', '仮マーク', 13);

    updateFabAppearance();

    if (!state.viewportListenersBound) {
        state.viewportListenersBound = true;
        window.visualViewport?.addEventListener('resize', scheduleViewportSync);
        window.addEventListener('resize', scheduleViewportSync, { passive: true });
        window.addEventListener('scroll', () => {
            if (state.isQuickOpen) closeQuickPopover();
        }, { passive: true });
    }
    syncViewportUi();

    const fab = shadow.getElementById('sr-list-fab');
    const bar = shadow.getElementById('sr-bar');
    const gripBtn = shadow.getElementById('sr-bar-grip');
    const quickPop = shadow.getElementById('sr-quick-popover');
    const overlay = shadow.getElementById('sr-overlay');
    const drawerOverlay = shadow.getElementById('sr-drawer-overlay');
    const form = shadow.getElementById('sr-form');

    // iOS Safari でのボタン押下によるテキスト選択解除を防止
    const preventBlur = e => e.preventDefault();
    [bar, quickPop].forEach(el => {
        el.addEventListener('pointerdown', preventBlur);
        el.addEventListener('mousedown', preventBlur);
    });

    // 常駐FAB：上下ドラッグ退避＆タップでツールバー開閉
    let fabDragStartY = 0;
    let fabStartTop = 0;
    let fabMoved = false;
    fab.addEventListener('pointerdown', e => {
        e.preventDefault();
        fab.setPointerCapture(e.pointerId);
        fabDragStartY = e.clientY;
        fabStartTop = fab.getBoundingClientRect().top;
        fabMoved = false;
    });
    fab.addEventListener('pointermove', e => {
        if (!fab.hasPointerCapture(e.pointerId)) return;
        const dy = e.clientY - fabDragStartY;
        if (Math.abs(dy) > 6) {
            fabMoved = true;
            const vh = window.innerHeight || document.documentElement.clientHeight || 667;
            const nextTop = Math.max(12, Math.min(vh - 56, fabStartTop + dy));
            fab.style.top = `${nextTop}px`;
        }
    });
    fab.addEventListener('pointerup', async e => {
        if (fab.hasPointerCapture(e.pointerId)) {
            fab.releasePointerCapture(e.pointerId);
        }
        if (fabMoved) {
            const vh = window.innerHeight || document.documentElement.clientHeight || 667;
            const margin = 12;
            const availH = Math.max(1, vh - 44 - margin * 2);
            const rect = fab.getBoundingClientRect();
            state.savedFabTopRatio = Math.max(0, Math.min(1, (rect.top - margin) / availH));
            await gmSetJson(FAB_TOP_KEY, state.savedFabTopRatio);
        } else {
            setBarOpen(!state.isBarOpen);
        }
    });

    // ツールバー左端グリップ：自由ドラッグ移動・比率保存・ダブルタップリセット
    let barDragStartX = 0;
    let barDragStartY = 0;
    let barStartLeft = 0;
    let barStartTop = 0;
    let barMoved = false;

    gripBtn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        gripBtn.setPointerCapture(e.pointerId);
        const rect = bar.getBoundingClientRect();
        barDragStartX = e.clientX;
        barDragStartY = e.clientY;
        barStartLeft = rect.left;
        barStartTop = rect.top;
        barMoved = false;
        bar.classList.add('dragging');
    });
    gripBtn.addEventListener('pointermove', e => {
        if (!gripBtn.hasPointerCapture(e.pointerId)) return;
        const dx = e.clientX - barDragStartX;
        const dy = e.clientY - barDragStartY;
        if (!barMoved && Math.hypot(dx, dy) > 4) {
            barMoved = true;
        }
        if (barMoved) {
            const rect = bar.getBoundingClientRect();
            const margin = 8;
            const vw = window.innerWidth || document.documentElement.clientWidth || 390;
            const vh = window.innerHeight || document.documentElement.clientHeight || 667;
            const maxLeft = Math.max(margin, vw - rect.width - margin);
            const maxTop = Math.max(margin, vh - rect.height - margin);
            const nextLeft = Math.round(Math.max(margin, Math.min(maxLeft, barStartLeft + dx)));
            const nextTop = Math.round(Math.max(margin, Math.min(maxTop, barStartTop + dy)));
            bar.style.left = `${nextLeft}px`;
            bar.style.top = `${nextTop}px`;
            bar.style.bottom = 'auto';
            bar.style.transform = 'none';
            positionToast();
        }
    });
    gripBtn.addEventListener('pointerup', async e => {
        if (gripBtn.hasPointerCapture(e.pointerId)) {
            gripBtn.releasePointerCapture(e.pointerId);
        }
        bar.classList.remove('dragging');
        if (barMoved) {
            const rect = bar.getBoundingClientRect();
            const margin = 8;
            const vw = window.innerWidth || document.documentElement.clientWidth || 390;
            const vh = window.innerHeight || document.documentElement.clientHeight || 667;
            const availW = Math.max(1, vw - rect.width - margin * 2);
            const availH = Math.max(1, vh - rect.height - margin * 2);
            state.savedBarPos = {
                xRatio: Math.max(0, Math.min(1, (rect.left - margin) / availW)),
                yRatio: Math.max(0, Math.min(1, (rect.top - margin) / availH))
            };
            await gmSetJson(BAR_POS_KEY, state.savedBarPos);
            positionToast();
        } else {
            const now = Date.now();
            if (now - state.lastGripTapAt < 350) {
                state.lastGripTapAt = 0;
                state.savedBarPos = null;
                await gmSetJson(BAR_POS_KEY, null);
                applySavedBarPosition();
                showToast('バーの位置を中央下へ戻しました');
            } else {
                state.lastGripTapAt = now;
            }
        }
    });
    gripBtn.addEventListener('pointercancel', () => {
        bar.classList.remove('dragging');
    });

    // バー内ボタン
    shadow.getElementById('sr-bar-add').onclick = () => handleActionFromSelection('word');
    shadow.getElementById('sr-bar-note').onclick = () => handleActionFromSelection('note');
    shadow.getElementById('sr-bar-pending').onclick = () => handleActionFromSelection('pending');
    shadow.getElementById('sr-bar-list').onclick = () => {
        closeQuickPopover();
        void openListDrawer(state.currentListTab);
    };
    shadow.getElementById('sr-bar-close').onclick = () => setBarOpen(false);

    // PCクイックポップオーバー内ボタン
    shadow.getElementById('sr-qp-add').onclick = () => handleActionFromSelection('word', state.quickSelection);
    shadow.getElementById('sr-qp-note').onclick = () => handleActionFromSelection('note', state.quickSelection);
    shadow.getElementById('sr-qp-pending').onclick = () => handleActionFromSelection('pending', state.quickSelection);

    // 一覧ドロワー・モーダル
    shadow.getElementById('sr-drawer-close').onclick = () => drawerOverlay.classList.remove('show');
    drawerOverlay.onclick = e => { if (e.target === drawerOverlay) drawerOverlay.classList.remove('show'); };
    shadow.querySelectorAll('#sr-drawer-tabs button').forEach(btn => {
        btn.onclick = async () => {
            state.currentListTab = btn.dataset.tab;
            const pages = await readPages();
            const urlKey = normalizeUrl(location.href);
            renderListContent(urlKey ? pages[urlKey] : null);
        };
    });
    shadow.getElementById('sr-hide-memorized').onchange = async e => {
        state.hideMemorized = Boolean(e.target.checked);
        const pages = await readPages();
        const urlKey = normalizeUrl(location.href);
        renderListContent(urlKey ? pages[urlKey] : null);
    };
    shadow.getElementById('sr-pending-start').onclick = () => void startPendingMarkerReview();

    shadow.querySelectorAll('#sr-mode-switch button').forEach(btn => {
        btn.onclick = () => switchModalMode(btn.dataset.mode);
    });

    shadow.getElementById('sr-cancel').onclick = () => {
        state.pendingReviewActive = false;
        overlay.classList.remove('show');
    };
    shadow.getElementById('sr-delete').onclick = async () => {
        if (!state.editingTarget) return;
        if (typeof confirm === 'function' && !confirm('消去しますか？')) return;
        const deletedType = state.editingTarget.type;
        const deletedUuid = state.editingTarget.uuid;
        const wasPendingReview = state.pendingReviewActive && deletedType === 'word';
        const updatedPage = await deleteItemOnPage(deletedType, deletedUuid);
        if (wasPendingReview) {
            const nextPending = findNextPendingWord(updatedPage?.words, deletedUuid);
            if (nextPending) {
                state.pendingReviewActive = true;
                openModal('word', nextPending, { pendingReview: true, page: updatedPage });
                return;
            }
        }
        state.pendingReviewActive = false;
        overlay.classList.remove('show');
        showToast('削除しました');
    };

    form.onsubmit = async e => {
        e.preventDefault();
        await submitModalForm(state.pendingReviewActive && state.currentModalMode === 'word');
    };

    return shadow;
}

export async function submitModalForm(advanceToNextPending) {
    const shadow = ensureShadowUi();
    const overlay = shadow.getElementById('sr-overlay');
    const drawerOverlay = shadow.getElementById('sr-drawer-overlay');
    let updatedPage = null;
    const savedUuid = state.editingTarget?.uuid;

    if (state.currentModalMode === 'note') {
        const originalText = shadow.getElementById('sr-note-orig').value.trim();
        if (!originalText) return;
        updatedPage = await saveItemOnPage('note', {
            originalText,
            translation: shadow.getElementById('sr-note-trans').value.trim(),
            extra: shadow.getElementById('sr-note-extra').value.trim()
        });
        state.pendingReviewActive = false;
        overlay.classList.remove('show');
        if (drawerOverlay.classList.contains('show')) {
            renderListContent(updatedPage);
        }
        showToast('ノートを保存しました');
        return;
    }

    const word = shadow.getElementById('sr-word').value.trim();
    if (!word) return;
    const surfaceInput = shadow.getElementById('sr-surface').value.trim();
    updatedPage = await saveItemOnPage('word', {
        word,
        surfaceText: surfaceInput || word,
        meaning: shadow.getElementById('sr-meaning').value.trim(),
        partOfSpeech: shadow.getElementById('sr-pos').value,
        tags: normalizeTags(shadow.getElementById('sr-tags').value),
        memo: shadow.getElementById('sr-memo').value,
        context: shadow.getElementById('sr-context').value
    });

    if (drawerOverlay.classList.contains('show')) {
        renderListContent(updatedPage);
    }

    if (advanceToNextPending) {
        const nextPending = findNextPendingWord(updatedPage?.words, savedUuid);
        if (nextPending) {
            state.pendingReviewActive = true;
            openModal('word', nextPending, { pendingReview: true, page: updatedPage });
            return;
        }
    }
    state.pendingReviewActive = false;
    overlay.classList.remove('show');
    showToast('単語を保存しました');
}

export function switchModalMode(mode) {
    state.currentModalMode = mode === 'note' ? 'note' : 'word';
    const shadow = ensureShadowUi();
    shadow.getElementById('sr-word-fields').hidden = state.currentModalMode !== 'word';
    shadow.getElementById('sr-note-fields').hidden = state.currentModalMode !== 'note';
    shadow.querySelectorAll('#sr-mode-switch button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === state.currentModalMode);
    });
}

export function openModal(mode, editItem, seed = {}) {
    const shadow = ensureShadowUi();
    syncViewportUi();
    state.editingTarget = editItem ? { type: mode, uuid: editItem.uuid } : null;
    shadow.getElementById('sr-mode-switch').style.display = editItem ? 'none' : 'flex';
    shadow.getElementById('sr-modal-title').textContent = editItem ? '登録内容を編集' : 'Smart Reader に追加';
    switchModalMode(mode);

    const delBtn = shadow.getElementById('sr-delete');
    delBtn.hidden = !editItem;
    if (mode === 'note') {
        state.pendingReviewActive = false;
        shadow.getElementById('sr-note-orig').value = editItem ? (editItem.originalText || '') : (seed.originalText || '');
        shadow.getElementById('sr-note-trans').value = editItem ? (editItem.translation || '') : '';
        shadow.getElementById('sr-note-extra').value = editItem ? (editItem.extra || '') : '';
        shadow.getElementById('sr-overlay').classList.add('show');
        shadow.getElementById('sr-note-trans').focus();
    } else {
        state.pendingReviewActive = Boolean(seed.pendingReview);
        const wordText = editItem ? (editItem.word || '') : (seed.word || '');
        const surfaceText = editItem ? (editItem.surfaceText || editItem.word || '') : (seed.surfaceText || wordText);
        const tags = editItem && Array.isArray(editItem.tags) ? editItem.tags.join(', ') : '';

        shadow.getElementById('sr-word').value = wordText;
        shadow.getElementById('sr-meaning').value = editItem ? (editItem.meaning || '') : '';
        shadow.getElementById('sr-surface').value = surfaceText;
        shadow.getElementById('sr-pos').value = editItem ? (editItem.partOfSpeech || '') : '';
        shadow.getElementById('sr-tags').value = tags;
        shadow.getElementById('sr-memo').value = editItem ? (editItem.memo || '') : '';
        shadow.getElementById('sr-context').value = editItem ? (editItem.context || '') : (seed.context || '');
        shadow.getElementById('sr-overlay').classList.add('show');
        shadow.getElementById('sr-meaning').focus();
    }
}

export function jumpToHighlight(uuid) {
    const mark = document.querySelector(`mark.sr-ext-highlight[data-uuid="${CSS.escape(uuid)}"]`);
    if (!mark) return;
    ensureShadowUi().getElementById('sr-drawer-overlay').classList.remove('show');
    mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    mark.classList.add('sr-ext-pulse');
    setTimeout(() => mark.classList.remove('sr-ext-pulse'), 2200);
}

function renderWordCard(item, page) {
    const card = document.createElement('div');
    const isPending = item.status === 'pending';
    const isMemorized = Boolean(item.memorized);
    card.className = `sr-card ${isPending ? 'pending' : ''} ${isMemorized ? 'memorized' : ''}`.trim();
    card.onclick = () => {
        if (isPending) openModal('word', item, { page });
    };

    const wordRow = document.createElement('div');
    wordRow.className = 'sr-word-row';

    const wordLeft = document.createElement('div');
    wordLeft.className = 'sr-word-left';

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'sr-check';
    check.checked = isMemorized;
    check.setAttribute('aria-label', '暗記済み');
    check.onclick = ev => ev.stopPropagation();
    check.onchange = () => void toggleWordMemorized(item.uuid, check.checked);

    const audioBtn = document.createElement('button');
    audioBtn.type = 'button';
    audioBtn.className = 'sr-audio-btn';
    audioBtn.setAttribute('aria-label', '発音を聞く');
    audioBtn.title = '発音';
    audioBtn.appendChild(createSpeakerSvg());
    audioBtn.onclick = ev => {
        ev.stopPropagation();
        speakWord(item.word || '');
    };

    const wordText = document.createElement('span');
    wordText.className = 'sr-word-text';
    wordText.textContent = item.word || '';

    wordLeft.append(check, audioBtn, wordText);
    if (isPending) {
        const badge = document.createElement('span');
        badge.className = 'sr-badge';
        badge.textContent = '仮';
        wordLeft.appendChild(badge);
    }

    const meaningRight = document.createElement('div');
    meaningRight.className = 'sr-meaning-right';
    if (isPending && !String(item.meaning || '').trim()) {
        const badge = document.createElement('span');
        badge.className = 'sr-badge';
        badge.textContent = '仮マーク・未登録';
        meaningRight.appendChild(badge);
    } else {
        meaningRight.textContent = item.meaning || '';
    }

    wordRow.append(wordLeft, meaningRight);
    card.appendChild(wordRow);

    const actions = document.createElement('div');
    actions.className = 'sr-card-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.textContent = '編';
    editBtn.setAttribute('aria-label', '編集');
    editBtn.onclick = ev => {
        ev.stopPropagation();
        openModal('word', item, { page });
    };

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'sr-jump-btn';
    jumpBtn.setAttribute('aria-label', 'ページ内の該当箇所へ移動');
    jumpBtn.title = '場所へ移動';
    jumpBtn.appendChild(createJumpArrowSvg());
    jumpBtn.onclick = ev => {
        ev.stopPropagation();
        jumpToHighlight(item.uuid);
    };

    actions.append(editBtn, jumpBtn);
    card.appendChild(actions);

    if (item.memo) {
        const memoRow = document.createElement('div');
        memoRow.className = 'sr-memo-row';
        memoRow.textContent = item.memo;
        card.appendChild(memoRow);
    }

    return card;
}

function renderNoteCard(item) {
    const card = document.createElement('div');
    card.className = 'sr-card note';

    const orig = document.createElement('div');
    orig.className = 'sr-note-orig';
    orig.textContent = item.originalText || '';

    const divider = document.createElement('hr');
    divider.className = 'sr-note-divider';

    const trans = document.createElement('div');
    trans.className = 'sr-note-trans';
    trans.textContent = item.translation || '';

    card.append(orig, divider, trans);

    if (item.extra) {
        const extra = document.createElement('div');
        extra.className = 'sr-note-extra';
        extra.textContent = item.extra;
        card.appendChild(extra);
    }

    const footer = document.createElement('div');
    footer.className = 'sr-note-footer';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.textContent = '編';
    editBtn.setAttribute('aria-label', '編集');
    editBtn.onclick = () => openModal('note', item);

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'sr-jump-btn';
    jumpBtn.setAttribute('aria-label', 'ページ内の該当箇所へ移動');
    jumpBtn.title = '場所へ移動';
    jumpBtn.appendChild(createJumpArrowSvg());
    jumpBtn.onclick = () => jumpToHighlight(item.uuid);

    footer.append(editBtn, jumpBtn);
    card.appendChild(footer);
    return card;
}

export function renderListContent(page) {
    const shadow = ensureShadowUi();
    const words = Array.isArray(page?.words) ? page.words : [];
    const notes = Array.isArray(page?.notes) ? page.notes : [];

    shadow.getElementById('sr-tab-words').textContent = `単語 (${words.length})`;
    shadow.getElementById('sr-tab-notes').textContent = `ノート (${notes.length})`;
    shadow.querySelectorAll('#sr-drawer-tabs button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === state.currentListTab);
    });

    const controlsEl = shadow.getElementById('sr-drawer-controls');
    controlsEl.hidden = state.currentListTab !== 'words';
    shadow.getElementById('sr-hide-memorized').checked = state.hideMemorized;

    const pendingWords = words.filter(w => w && w.status === 'pending');
    const pendingBanner = shadow.getElementById('sr-pending-banner');
    if (state.currentListTab === 'words' && pendingWords.length > 0) {
        shadow.getElementById('sr-pending-count').textContent = `仮マーカー: ${pendingWords.length}件`;
        pendingBanner.hidden = false;
    } else {
        pendingBanner.hidden = true;
    }

    const syncBar = shadow.getElementById('sr-sync-bar');
    syncBar.replaceChildren();
    const syncText = document.createElement('span');
    syncText.textContent = page && !page.synced && (words.length + notes.length > 0)
        ? `未同期（単語 ${words.length} / ノート ${notes.length}）`
        : 'Smart Reader と同期済み';
    const openLink = document.createElement('a');
    openLink.className = 'sr-sync-link';
    openLink.href = state.cachedAppUrl || DEFAULT_APP_URL;
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.textContent = 'Smart Reader を開く';
    syncBar.append(syncText, openLink);

    const listEl = shadow.getElementById('sr-drawer-list');
    listEl.replaceChildren();

    const visibleItems = state.currentListTab === 'notes'
        ? notes
        : (state.hideMemorized ? words.filter(w => !w?.memorized) : words);
    if (!visibleItems.length) {
        const empty = document.createElement('p');
        empty.style.cssText = 'color:#6e6257;font-size:13px;text-align:center;margin:20px 0;';
        empty.textContent = state.currentListTab === 'notes'
            ? '保存されたノートはありません'
            : (words.length > 0 && state.hideMemorized ? '未暗記の単語はありません' : '保存された単語はありません');
        listEl.appendChild(empty);
        return;
    }

    visibleItems.forEach(item => {
        listEl.appendChild(state.currentListTab === 'notes' ? renderNoteCard(item) : renderWordCard(item, page));
    });
}

export async function openListDrawer(tab = 'words') {
    state.currentListTab = tab === 'notes' ? 'notes' : 'words';
    state.cachedAppUrl = await readAppUrl();
    const pages = await readPages();
    const urlKey = normalizeUrl(location.href);
    const page = urlKey ? pages[urlKey] : null;
    renderListContent(page);
    syncViewportUi();
    ensureShadowUi().getElementById('sr-drawer-overlay').classList.add('show');
}

export async function refreshFloatingControls(page) {
    const shadow = ensureShadowUi();
    const count = (page?.words?.length || 0) + (page?.notes?.length || 0);
    state.itemCount = count;
    const barCount = shadow.getElementById('sr-bar-count');
    if (barCount) barCount.textContent = String(count);
    updateFabAppearance();
    syncViewportUi();
}

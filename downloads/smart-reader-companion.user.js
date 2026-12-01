// ==UserScript==
// @name         Smart Reader Companion
// @namespace    https://rai7776.github.io/test-mulch/
// @version      0.2.3
// @description  Webページ上で単語・ノート・仮マークの登録、一覧確認、ハイライト復元を行い、Smart Reader本体へ自動同期します
// @match        *://*/*
// @match        https://*/*
// @match        http://*/*
// @include      *
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM.getValue
// @grant        GM.setValue
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    if (globalThis.__smartReaderUserscriptLoaded) return;
    globalThis.__smartReaderUserscriptLoaded = true;

    const STORAGE_KEY = 'smart_reader_userscript_pages_v1';
    const APP_URL_KEY = 'smart_reader_userscript_app_url_v1';
    const DEFAULT_APP_URL = 'https://rai7776.github.io/test-mulch/';
    const HIGHLIGHT_STYLE_ID = 'smart-reader-us-highlight-style';
    const HOST_ID = 'smart-reader-us-shadow-host';

    let lastSelection = { text: '', context: '' };
    let currentModalMode = 'word';
    let editingTarget = null; // { type: 'word' | 'note', uuid: string }
    let currentListTab = 'words';
    let cachedAppUrl = DEFAULT_APP_URL;
    let viewportSyncRaf = 0;
    let viewportListenersBound = false;

    function syncViewportUi() {
        const host = document.getElementById(HOST_ID);
        const shadow = host?.shadowRoot;
        if (!shadow) return;

        const vv = window.visualViewport;
        const scale = Math.max(0.25, Math.min(4, Number(vv?.scale) || 1));
        const invScale = 1 / scale;
        const vpLeft = Number(vv?.offsetLeft) || 0;
        const vpTop = Number(vv?.offsetTop) || 0;
        const vpWidth = Number(vv?.width) || window.innerWidth || document.documentElement.clientWidth || 390;
        const vpHeight = Number(vv?.height) || window.innerHeight || document.documentElement.clientHeight || 667;
        const screenWidth = vpWidth * scale;
        const screenHeight = vpHeight * scale;
        const isDesktop = screenWidth >= 768;

        const bar = shadow.getElementById('sr-bar');
        if (bar) {
            bar.style.left = `${vpLeft + vpWidth / 2}px`;
            bar.style.top = `${vpTop + 10 * invScale}px`;
            bar.style.maxWidth = `${Math.max(240, Math.round(screenWidth - 16))}px`;
            bar.style.transform = `scale(${invScale}) translateX(-50%)`;
        }

        const fab = shadow.getElementById('sr-list-fab');
        if (fab) {
            fab.style.left = `${vpLeft + vpWidth - 14 * invScale}px`;
            fab.style.top = `${vpTop + vpHeight - 16 * invScale}px`;
            fab.style.transform = `scale(${invScale}) translate(-100%, -100%)`;
        }

        ['sr-overlay', 'sr-drawer-overlay'].forEach(id => {
            const el = shadow.getElementById(id);
            if (!el) return;
            el.style.left = `${vpLeft}px`;
            el.style.top = `${vpTop}px`;
            el.style.width = `${Math.round(screenWidth)}px`;
            el.style.height = `${Math.round(screenHeight)}px`;
            el.style.transform = `scale(${invScale})`;
            el.classList.toggle('sr-desktop', isDesktop);
        });
    }

    function scheduleViewportSync() {
        if (viewportSyncRaf) return;
        viewportSyncRaf = requestAnimationFrame(() => {
            viewportSyncRaf = 0;
            syncViewportUi();
        });
    }

    async function gmGet(key, fallbackValue) {
        try {
            if (typeof GM !== 'undefined' && typeof GM.getValue === 'function') {
                return await GM.getValue(key, fallbackValue);
            }
            if (typeof GM_getValue === 'function') {
                return GM_getValue(key, fallbackValue);
            }
        } catch (_) {}
        try {
            const raw = localStorage.getItem(key);
            return raw === null ? fallbackValue : raw;
        } catch (_) {
            return fallbackValue;
        }
    }

    async function gmSet(key, value) {
        try {
            if (typeof GM !== 'undefined' && typeof GM.setValue === 'function') {
                await GM.setValue(key, value);
                return;
            }
            if (typeof GM_setValue === 'function') {
                GM_setValue(key, value);
                return;
            }
        } catch (_) {}
        try {
            localStorage.setItem(key, String(value));
        } catch (_) {}
    }

    async function readPages() {
        try {
            const raw = await gmGet(STORAGE_KEY, '{}');
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_) {
            return {};
        }
    }

    async function writePages(pages) {
        await gmSet(STORAGE_KEY, JSON.stringify(pages || {}));
    }

    function normalizeUrl(rawUrl) {
        try {
            const parsed = new URL(String(rawUrl || ''));
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
            parsed.hash = '';
            return parsed.href.replace(/\/+$/, '');
        } catch (_) {
            return '';
        }
    }

    function generateUuid() {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return crypto.randomUUID();
        }
        return `us-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }

    function isSmartReaderAppPage() {
        return !!(document.getElementById('library-section') && document.getElementById('reader-wrapper'));
    }

    async function syncPendingToSmartReaderApp() {
        await gmSet(APP_URL_KEY, location.origin + location.pathname);
        const pages = await readPages();
        const unsynced = Object.values(pages).filter(p =>
            p && !p.synced && ((Array.isArray(p.words) && p.words.length > 0) || (Array.isArray(p.notes) && p.notes.length > 0))
        );
        if (!unsynced.length) return;

        const requestId = `us-sync-${Date.now()}`;
        const onAck = async (event) => {
            if (event.source !== window) return;
            const data = event.data;
            if (!data || data.source !== 'smart-reader-app' || data.type !== 'SMART_READER_EXTENSION_SYNC_ACK' || data.requestId !== requestId) {
                return;
            }
            window.removeEventListener('message', onAck);
            const latest = await readPages();
            unsynced.forEach(article => {
                const key = normalizeUrl(article.url);
                if (key && latest[key]) latest[key].synced = true;
            });
            await writePages(latest);
        };
        window.addEventListener('message', onAck);

        window.postMessage({
            source: 'smart-reader-extension',
            type: 'SMART_READER_EXTENSION_SYNC',
            requestId,
            articles: unsynced
        }, window.location.origin);
    }

    if (isSmartReaderAppPage()) {
        window.addEventListener('smartreader:workspace-ready', () => {
            void syncPendingToSmartReaderApp();
        });
        setTimeout(() => { void syncPendingToSmartReaderApp(); }, 1000);
        return;
    }

    function ensureHighlightStyle() {
        if (document.getElementById(HIGHLIGHT_STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = HIGHLIGHT_STYLE_ID;
        style.textContent = `
            mark.sr-ext-highlight {
                background: #b0e8f7;
                color: inherit;
                padding: 0 2px;
                border-radius: 2px;
                cursor: pointer;
            }
            mark.sr-ext-highlight[data-status="pending"] {
                background: #c8f0d8;
            }
            mark.sr-ext-highlight[data-type="note"] {
                background: rgba(243, 156, 18, 0.14);
                border-bottom: 2px solid #f39c12;
                border-radius: 2px;
            }
            mark.sr-ext-highlight.sr-ext-pulse {
                outline: 2px solid #e67e22;
                outline-offset: 1px;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function clearHighlightsFromDom() {
        document.querySelectorAll('mark.sr-ext-highlight').forEach(mark => {
            const parent = mark.parentNode;
            if (!parent) return;
            parent.replaceChild(document.createTextNode(mark.textContent || ''), mark);
            parent.normalize();
        });
    }

    function applyHighlightsToDom(words, notes) {
        if (!document.body) return;
        ensureHighlightStyle();
        const terms = [];
        (Array.isArray(notes) ? notes : []).forEach(n => {
            const text = String(n?.originalText || '').trim();
            if (text.length >= 2) {
                terms.push({ text, type: 'note', status: 'registered', uuid: n.uuid || '' });
            }
        });
        (Array.isArray(words) ? words : []).forEach(w => {
            const text = String(w?.surfaceText || w?.word || '').trim();
            if (text.length >= 2) {
                terms.push({
                    text,
                    type: 'word',
                    status: w.status === 'pending' ? 'pending' : 'registered',
                    uuid: w.uuid || ''
                });
            }
        });
        terms.sort((a, b) => b.text.length - a.text.length);
        if (!terms.length) return;

        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        while (walker.nextNode()) {
            const node = walker.currentNode;
            const parentTag = node.parentElement?.tagName;
            if (!node.nodeValue || !node.nodeValue.trim()) continue;
            if (!parentTag || ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'MARK'].includes(parentTag)) continue;
            if (node.parentElement.closest(`#${HOST_ID}`)) continue;
            textNodes.push(node);
        }

        textNodes.forEach(node => {
            const raw = node.nodeValue;
            const lower = raw.toLowerCase();
            for (const term of terms) {
                const idx = lower.indexOf(term.text.toLowerCase());
                if (idx < 0) continue;
                const before = document.createTextNode(raw.slice(0, idx));
                const mark = document.createElement('mark');
                mark.className = 'sr-ext-highlight';
                mark.dataset.type = term.type;
                mark.dataset.status = term.status;
                if (term.uuid) mark.dataset.uuid = term.uuid;
                mark.textContent = raw.slice(idx, idx + term.text.length);
                mark.addEventListener('click', ev => {
                    ev.stopPropagation();
                    void openListDrawer(term.type === 'note' ? 'notes' : 'words');
                });
                const after = document.createTextNode(raw.slice(idx + term.text.length));
                node.parentNode?.replaceChild(after, node);
                after.parentNode?.insertBefore(mark, after);
                after.parentNode?.insertBefore(before, mark);
                break;
            }
        });
    }

    function refreshDomHighlights(page) {
        clearHighlightsFromDom();
        if (page) applyHighlightsToDom(page.words, page.notes);
    }

    function extractReadableArticle() {
        const candidate = document.querySelector('article, main, [role="main"]') || document.body;
        const blocks = candidate
            ? Array.from(candidate.querySelectorAll('h1, h2, h3, p, li'))
                .map(el => String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim())
                .filter(text => text.length >= 20)
            : [];
        const content = blocks.length
            ? blocks.join('\n\n')
            : String(candidate?.innerText || '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 30000);
        return {
            title: String(document.title || location.hostname || 'Web Article').trim(),
            url: location.href,
            content
        };
    }

    async function ensureCurrentPageRecord(pages) {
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

    async function saveItemOnPage(type, payload) {
        const pages = await readPages();
        const { urlKey, page } = await ensureCurrentPageRecord(pages);
        if (!urlKey || !page) return null;
        const now = Date.now();

        if (editingTarget && editingTarget.type === type) {
            const list = type === 'note' ? page.notes : page.words;
            const target = list.find(item => item.uuid === editingTarget.uuid);
            if (target) {
                if (type === 'note') {
                    target.originalText = String(payload.originalText || '').trim();
                    target.translation = String(payload.translation || '').trim();
                    target.extra = String(payload.extra || '').trim();
                } else {
                    const meaning = String(payload.meaning || '').trim();
                    target.word = String(payload.word || '').trim();
                    target.surfaceText = String(payload.surfaceText || target.word).trim();
                    target.meaning = meaning;
                    target.partOfSpeech = String(payload.partOfSpeech || '');
                    target.memo = String(payload.memo || '');
                    target.context = String(payload.context || '');
                    target.status = meaning ? 'registered' : 'pending';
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
                surfaceText: wordText,
                meaning,
                partOfSpeech: String(payload.partOfSpeech || ''),
                tags: [],
                memo: String(payload.memo || ''),
                context: String(payload.context || ''),
                status: payload.status === 'pending' && !meaning ? 'pending' : (meaning ? 'registered' : 'pending'),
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

    async function deleteItemOnPage(type, uuid) {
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
    }

    function ensureShadowUi() {
        let host = document.getElementById(HOST_ID);
        if (host) return host.shadowRoot;
        host = document.createElement('div');
        host.id = HOST_ID;
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `
            <style>
                .sr-list-fab {
                    position: fixed;
                    left: 0;
                    top: 0;
                    right: auto;
                    bottom: auto;
                    transform-origin: 0 0;
                    z-index: 2147483646;
                    display: none;
                    align-items: center;
                    gap: 6px;
                    background: #8b572a;
                    color: #fff;
                    border: none;
                    border-radius: 999px;
                    padding: 9px 14px;
                    font-family: system-ui, -apple-system, sans-serif;
                    font-size: 13px;
                    font-weight: 600;
                    box-shadow: 0 4px 16px rgba(0,0,0,0.22);
                    cursor: pointer;
                    box-sizing: border-box;
                    touch-action: manipulation;
                }
                .sr-list-fab.show { display: inline-flex; }
                .sr-bar {
                    position: fixed;
                    left: 0;
                    top: 0;
                    transform-origin: 0 0;
                    z-index: 2147483647;
                    display: none;
                    align-items: center;
                    gap: 5px;
                    background: rgba(31, 41, 55, 0.96);
                    color: #fff;
                    padding: 6px 8px;
                    border-radius: 999px;
                    box-shadow: 0 6px 20px rgba(0,0,0,0.28);
                    font-family: system-ui, -apple-system, sans-serif;
                    box-sizing: border-box;
                    touch-action: manipulation;
                }
                .sr-bar.show { display: flex; }
                .sr-bar button {
                    border: none;
                    background: #8b572a;
                    color: #fff;
                    border-radius: 999px;
                    padding: 7px 11px;
                    cursor: pointer;
                    font-size: 13px;
                    font-weight: 600;
                    white-space: nowrap;
                    touch-action: manipulation;
                }
                .sr-bar button.note { background: #d97706; }
                .sr-bar button.pending { background: #52b788; color: #0f291e; }
                .sr-bar button.close { background: #4b5563; padding: 7px 10px; }
                .sr-overlay, .sr-drawer-overlay {
                    position: fixed;
                    left: 0;
                    top: 0;
                    right: auto;
                    bottom: auto;
                    transform-origin: 0 0;
                    box-sizing: border-box;
                    z-index: 2147483647;
                    background: rgba(15,23,42,0.5);
                    display: none;
                    align-items: flex-end;
                    justify-content: center;
                    font-family: system-ui, -apple-system, sans-serif;
                }
                .sr-overlay.show, .sr-drawer-overlay.show { display: flex; }
                .sr-overlay.sr-desktop { align-items: center; padding: 16px; }
                .sr-overlay.sr-desktop .sr-modal { border-radius: 12px; }
                .sr-drawer-overlay.sr-desktop { justify-content: flex-end; align-items: stretch; }
                .sr-drawer-overlay.sr-desktop .sr-drawer { width: 400px; max-height: 100%; border-radius: 0; }
                .sr-modal, .sr-drawer {
                    background: #fff;
                    color: #1f2937;
                    width: 100%;
                    max-width: 460px;
                    max-height: 86%;
                    overflow-y: auto;
                    overflow-x: hidden;
                    touch-action: pan-y;
                    overscroll-behavior: contain;
                    border-radius: 16px 16px 0 0;
                    padding: 16px 16px calc(16px + env(safe-area-inset-bottom, 0px));
                    box-shadow: 0 12px 32px rgba(0,0,0,0.25);
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                    box-sizing: border-box;
                }
                .sr-modal h3, .sr-drawer-header h3 { margin: 0; font-size: 16px; }
                .sr-mode-switch, .sr-drawer-tabs { display: flex; gap: 6px; margin: 4px 0; }
                .sr-mode-switch button, .sr-drawer-tabs button {
                    flex: 1; padding: 7px; border-radius: 8px; border: 1px solid #d1d5db;
                    background: #f9fafb; color: #374151; font-weight: 600; cursor: pointer; font-size: 13px;
                }
                .sr-mode-switch button.active, .sr-drawer-tabs button.active {
                    background: #8b572a; color: #fff; border-color: #8b572a;
                }
                .sr-modal label { font-size: 12px; font-weight: 600; color: #4b5563; }
                .sr-modal input, .sr-modal textarea, .sr-modal select {
                    width: 100%; box-sizing: border-box; padding: 8px 10px;
                    border: 1px solid #d1d5db; border-radius: 6px; font-size: 16px;
                }
                .sr-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
                .sr-actions button { padding: 8px 14px; border-radius: 6px; border: 1px solid #d1d5db; cursor: pointer; font-size: 14px; }
                .sr-actions .save { background: #8b572a; color: #fff; border-color: #8b572a; font-weight: 600; }
                .sr-drawer-header { display: flex; align-items: center; justify-content: space-between; }
                .sr-drawer-close { border: none; background: #f3f4f6; border-radius: 999px; width: 32px; height: 32px; cursor: pointer; font-size: 15px; }
                .sr-sync-bar {
                    display: flex; align-items: center; justify-content: space-between; gap: 8px;
                    padding: 8px 10px; border-radius: 8px; background: #f8f5ef; border: 1px solid #e5dfd5; font-size: 12px;
                }
                .sr-sync-link {
                    text-decoration: none; background: #8b572a; color: #fff; padding: 5px 10px;
                    border-radius: 6px; font-weight: 600; white-space: nowrap; font-size: 12px;
                }
                .sr-card {
                    border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px;
                    display: flex; flex-direction: column; gap: 4px; background: #fff; font-size: 13px;
                }
                .sr-card.pending { border-left: 4px solid #52b788; background: #f6fef9; }
                .sr-card.note { border-left: 4px solid #f39c12; background: #fffdf7; }
                .sr-card-head { display: flex; justify-content: space-between; gap: 8px; font-weight: 700; }
                .sr-badge { background: #dcfce7; color: #15803d; padding: 1px 6px; border-radius: 999px; font-size: 11px; }
                .sr-card-sub { color: #4b5563; white-space: pre-wrap; }
                .sr-card-actions { display: flex; gap: 6px; justify-content: flex-end; margin-top: 4px; }
                .sr-card-actions button {
                    padding: 4px 8px; font-size: 12px; border: 1px solid #d1d5db; background: #fff; border-radius: 5px; cursor: pointer;
                }
                .sr-card-actions button.del { color: #b91c1c; border-color: #fecaca; }
            </style>
            <button type="button" class="sr-list-fab" id="sr-list-fab"></button>
            <div class="sr-bar" id="sr-bar">
                <button type="button" id="sr-bar-add">単語登録</button>
                <button type="button" id="sr-bar-note" class="note">ノート</button>
                <button type="button" id="sr-bar-pending" class="pending">仮マーク</button>
                <button type="button" id="sr-bar-close" class="close">閉じる</button>
            </div>
            <div class="sr-overlay" id="sr-overlay">
                <form class="sr-modal" id="sr-form">
                    <h3 id="sr-modal-title">Smart Reader に追加</h3>
                    <div class="sr-mode-switch" id="sr-mode-switch">
                        <button type="button" data-mode="word" class="active">単語</button>
                        <button type="button" data-mode="note">ノート</button>
                    </div>
                    <div id="sr-word-fields">
                        <label>単語 / フレーズ</label>
                        <input type="text" id="sr-word">
                        <label>意味</label>
                        <input type="text" id="sr-meaning" placeholder="意味を入力...">
                        <label>品詞</label>
                        <select id="sr-pos">
                            <option value="">未設定</option>
                            <option value="noun">名詞</option>
                            <option value="verb">動詞</option>
                            <option value="adjective">形容詞</option>
                            <option value="adverb">副詞</option>
                            <option value="phrase">句・フレーズ</option>
                        </select>
                        <label>メモ (任意)</label>
                        <textarea id="sr-memo" rows="2"></textarea>
                        <label>例文 / Context</label>
                        <textarea id="sr-context" rows="2"></textarea>
                    </div>
                    <div id="sr-note-fields" hidden>
                        <label>対象の原文</label>
                        <textarea id="sr-note-orig" rows="3"></textarea>
                        <label>訳・意味</label>
                        <textarea id="sr-note-trans" rows="3"></textarea>
                        <label>解説・解釈 (任意)</label>
                        <textarea id="sr-note-extra" rows="2"></textarea>
                    </div>
                    <div class="sr-actions">
                        <button type="button" id="sr-cancel">中止</button>
                        <button type="submit" class="save">保存</button>
                    </div>
                </form>
            </div>
            <div class="sr-drawer-overlay" id="sr-drawer-overlay">
                <div class="sr-drawer">
                    <div class="sr-drawer-header">
                        <h3>このページの保存一覧</h3>
                        <button type="button" class="sr-drawer-close" id="sr-drawer-close">×</button>
                    </div>
                    <div class="sr-sync-bar" id="sr-sync-bar"></div>
                    <div class="sr-drawer-tabs" id="sr-drawer-tabs">
                        <button type="button" data-tab="words" class="active" id="sr-tab-words">単語</button>
                        <button type="button" data-tab="notes" id="sr-tab-notes">ノート</button>
                    </div>
                    <div id="sr-drawer-list" style="display:flex;flex-direction:column;gap:8px;"></div>
                </div>
            </div>
        `;
        (document.body || document.documentElement).appendChild(host);
        if (!viewportListenersBound) {
            viewportListenersBound = true;
            window.visualViewport?.addEventListener('resize', scheduleViewportSync);
            window.visualViewport?.addEventListener('scroll', scheduleViewportSync);
            window.addEventListener('resize', scheduleViewportSync, { passive: true });
            window.addEventListener('scroll', scheduleViewportSync, { passive: true });
        }
        syncViewportUi();

        const bar = shadow.getElementById('sr-bar');
        const preventBlur = e => e.preventDefault();
        bar.addEventListener('pointerdown', preventBlur);
        bar.addEventListener('mousedown', preventBlur);
        const overlay = shadow.getElementById('sr-overlay');
        const drawerOverlay = shadow.getElementById('sr-drawer-overlay');
        const form = shadow.getElementById('sr-form');

        shadow.getElementById('sr-list-fab').onclick = () => void openListDrawer(currentListTab);
        shadow.getElementById('sr-drawer-close').onclick = () => drawerOverlay.classList.remove('show');
        drawerOverlay.onclick = e => { if (e.target === drawerOverlay) drawerOverlay.classList.remove('show'); };
        shadow.querySelectorAll('#sr-drawer-tabs button').forEach(btn => {
            btn.onclick = async () => {
                currentListTab = btn.dataset.tab;
                const pages = await readPages();
                const urlKey = normalizeUrl(location.href);
                renderListContent(urlKey ? pages[urlKey] : null);
            };
        });

        shadow.querySelectorAll('#sr-mode-switch button').forEach(btn => {
            btn.onclick = () => switchModalMode(btn.dataset.mode);
        });

        shadow.getElementById('sr-bar-close').onclick = () => bar.classList.remove('show');
        shadow.getElementById('sr-bar-pending').onclick = async () => {
            bar.classList.remove('show');
            editingTarget = null;
            await saveItemOnPage('word', {
                word: lastSelection.text,
                meaning: '',
                context: lastSelection.context,
                status: 'pending'
            });
        };
        shadow.getElementById('sr-bar-add').onclick = () => {
            bar.classList.remove('show');
            openModal('word', null, { word: lastSelection.text, context: lastSelection.context });
        };
        shadow.getElementById('sr-bar-note').onclick = () => {
            bar.classList.remove('show');
            openModal('note', null, { originalText: lastSelection.text });
        };
        shadow.getElementById('sr-cancel').onclick = () => overlay.classList.remove('show');

        form.onsubmit = async (e) => {
            e.preventDefault();
            if (currentModalMode === 'note') {
                const originalText = shadow.getElementById('sr-note-orig').value.trim();
                if (!originalText) return;
                await saveItemOnPage('note', {
                    originalText,
                    translation: shadow.getElementById('sr-note-trans').value.trim(),
                    extra: shadow.getElementById('sr-note-extra').value.trim()
                });
            } else {
                const word = shadow.getElementById('sr-word').value.trim();
                if (!word) return;
                await saveItemOnPage('word', {
                    word,
                    meaning: shadow.getElementById('sr-meaning').value.trim(),
                    partOfSpeech: shadow.getElementById('sr-pos').value,
                    memo: shadow.getElementById('sr-memo').value,
                    context: shadow.getElementById('sr-context').value
                });
            }
            overlay.classList.remove('show');
            if (drawerOverlay.classList.contains('show')) {
                const pages = await readPages();
                const urlKey = normalizeUrl(location.href);
                renderListContent(urlKey ? pages[urlKey] : null);
            }
        };
        return shadow;
    }

    function switchModalMode(mode) {
        currentModalMode = mode === 'note' ? 'note' : 'word';
        const shadow = ensureShadowUi();
        shadow.getElementById('sr-word-fields').hidden = currentModalMode !== 'word';
        shadow.getElementById('sr-note-fields').hidden = currentModalMode !== 'note';
        shadow.querySelectorAll('#sr-mode-switch button').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === currentModalMode);
        });
    }

    function openModal(mode, editItem, seed = {}) {
        const shadow = ensureShadowUi();
        syncViewportUi();
        editingTarget = editItem ? { type: mode, uuid: editItem.uuid } : null;
        shadow.getElementById('sr-mode-switch').style.display = editItem ? 'none' : 'flex';
        shadow.getElementById('sr-modal-title').textContent = editItem ? '登録内容を編集' : 'Smart Reader に追加';
        switchModalMode(mode);

        if (mode === 'note') {
            shadow.getElementById('sr-note-orig').value = editItem ? (editItem.originalText || '') : (seed.originalText || '');
            shadow.getElementById('sr-note-trans').value = editItem ? (editItem.translation || '') : '';
            shadow.getElementById('sr-note-extra').value = editItem ? (editItem.extra || '') : '';
            shadow.getElementById('sr-overlay').classList.add('show');
            shadow.getElementById('sr-note-trans').focus();
        } else {
            shadow.getElementById('sr-word').value = editItem ? (editItem.word || '') : (seed.word || '');
            shadow.getElementById('sr-meaning').value = editItem ? (editItem.meaning || '') : '';
            shadow.getElementById('sr-pos').value = editItem ? (editItem.partOfSpeech || '') : '';
            shadow.getElementById('sr-memo').value = editItem ? (editItem.memo || '') : '';
            shadow.getElementById('sr-context').value = editItem ? (editItem.context || '') : (seed.context || '');
            shadow.getElementById('sr-overlay').classList.add('show');
            shadow.getElementById('sr-meaning').focus();
        }
    }

    function jumpToHighlight(uuid) {
        const mark = document.querySelector(`mark.sr-ext-highlight[data-uuid="${CSS.escape(uuid)}"]`);
        if (!mark) return;
        ensureShadowUi().getElementById('sr-drawer-overlay').classList.remove('show');
        mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
        mark.classList.add('sr-ext-pulse');
        setTimeout(() => mark.classList.remove('sr-ext-pulse'), 2200);
    }

    function renderListContent(page) {
        const shadow = ensureShadowUi();
        const words = Array.isArray(page?.words) ? page.words : [];
        const notes = Array.isArray(page?.notes) ? page.notes : [];

        shadow.getElementById('sr-tab-words').textContent = `単語 (${words.length})`;
        shadow.getElementById('sr-tab-notes').textContent = `ノート (${notes.length})`;
        shadow.querySelectorAll('#sr-drawer-tabs button').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === currentListTab);
        });

        const syncBar = shadow.getElementById('sr-sync-bar');
        syncBar.replaceChildren();
        const syncText = document.createElement('span');
        syncText.textContent = page && !page.synced && (words.length + notes.length > 0)
            ? `未同期（単語 ${words.length} / ノート ${notes.length}）`
            : 'Smart Reader と同期済み';
        const openLink = document.createElement('a');
        openLink.className = 'sr-sync-link';
        openLink.href = cachedAppUrl || DEFAULT_APP_URL;
        openLink.target = '_blank';
        openLink.rel = 'noopener noreferrer';
        openLink.textContent = 'Smart Reader を開く';
        syncBar.append(syncText, openLink);

        const listEl = shadow.getElementById('sr-drawer-list');
        listEl.replaceChildren();

        const items = currentListTab === 'notes' ? notes : words;
        if (!items.length) {
            const empty = document.createElement('p');
            empty.style.cssText = 'color:#6b7280;font-size:13px;text-align:center;margin:20px 0;';
            empty.textContent = currentListTab === 'notes' ? '保存されたノートはありません' : '保存された単語はありません';
            listEl.appendChild(empty);
            return;
        }

        items.forEach(item => {
            const card = document.createElement('div');
            const isNote = currentListTab === 'notes';
            const isPending = !isNote && item.status === 'pending';
            card.className = `sr-card ${isNote ? 'note' : ''} ${isPending ? 'pending' : ''}`.trim();

            const head = document.createElement('div');
            head.className = 'sr-card-head';
            const title = document.createElement('span');
            title.textContent = isNote ? (item.originalText || '') : (item.word || '');
            head.appendChild(title);
            if (isPending) {
                const badge = document.createElement('span');
                badge.className = 'sr-badge';
                badge.textContent = '仮';
                head.appendChild(badge);
            }
            card.appendChild(head);

            const subText = isNote ? (item.translation || item.extra || '') : (item.meaning || '未登録');
            const sub = document.createElement('div');
            sub.className = 'sr-card-sub';
            sub.textContent = subText;
            card.appendChild(sub);

            const actions = document.createElement('div');
            actions.className = 'sr-card-actions';
            const jumpBtn = document.createElement('button');
            jumpBtn.type = 'button';
            jumpBtn.textContent = '場所';
            jumpBtn.onclick = () => jumpToHighlight(item.uuid);

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.textContent = '編集';
            editBtn.onclick = () => openModal(isNote ? 'note' : 'word', item);

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'del';
            delBtn.textContent = '削除';
            delBtn.onclick = () => void deleteItemOnPage(isNote ? 'note' : 'word', item.uuid);

            actions.append(jumpBtn, editBtn, delBtn);
            card.appendChild(actions);
            listEl.appendChild(card);
        });
    }

    async function openListDrawer(tab = 'words') {
        currentListTab = tab === 'notes' ? 'notes' : 'words';
        cachedAppUrl = (await gmGet(APP_URL_KEY, DEFAULT_APP_URL)) || DEFAULT_APP_URL;
        const pages = await readPages();
        const urlKey = normalizeUrl(location.href);
        const page = urlKey ? pages[urlKey] : null;
        renderListContent(page);
        syncViewportUi();
        ensureShadowUi().getElementById('sr-drawer-overlay').classList.add('show');
    }

    async function refreshFloatingControls(page) {
        const shadow = ensureShadowUi();
        syncViewportUi();
        const fab = shadow.getElementById('sr-list-fab');
        const count = (page?.words?.length || 0) + (page?.notes?.length || 0);
        fab.textContent = `一覧 (${count})`;
        fab.classList.toggle('show', count > 0);
    }

    function updateSelectionBar() {
        const sel = window.getSelection?.();
        const text = sel ? sel.toString().trim() : '';
        const shadow = ensureShadowUi();
        const bar = shadow.getElementById('sr-bar');
        if (!text || text.length > 500 || !sel.rangeCount) {
            bar.classList.remove('show');
            return;
        }
        const range = sel.getRangeAt(0);
        const containerText = String(range.commonAncestorContainer?.textContent || text).trim();
        lastSelection = { text, context: containerText.slice(0, 300) };
        syncViewportUi();
        bar.classList.add('show');
    }

    let selTimer = null;
    const scheduleUpdate = () => {
        clearTimeout(selTimer);
        selTimer = setTimeout(updateSelectionBar, 120);
    };
    document.addEventListener('selectionchange', scheduleUpdate);
    document.addEventListener('mouseup', scheduleUpdate);
    document.addEventListener('touchend', scheduleUpdate);

    (async () => {
        cachedAppUrl = (await gmGet(APP_URL_KEY, DEFAULT_APP_URL)) || DEFAULT_APP_URL;
        const urlKey = normalizeUrl(location.href);
        if (!urlKey) return;
        const pages = await readPages();
        const page = pages[urlKey];
        if (page) {
            refreshDomHighlights(page);
            await refreshFloatingControls(page);
        }
    })();
})();

// ==UserScript==
// @name         Smart Reader Companion
// @namespace    https://rai7776.github.io/test-mulch/
// @version      0.3.3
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
    let hideMemorized = false;
    let pendingReviewActive = false;
    let cachedAppUrl = DEFAULT_APP_URL;
    let viewportSyncRaf = 0;
    let viewportListenersBound = false;

    function normalizeTags(raw) {
        const parts = Array.isArray(raw) ? raw : String(raw || '').split(/[,、]/);
        const seen = new Set();
        const out = [];
        parts.forEach(part => {
            const tag = String(part || '').trim();
            if (!tag || seen.has(tag)) return;
            seen.add(tag);
            out.push(tag);
        });
        return out;
    }

    function speakWord(text) {
        const spoken = String(text || '').trim();
        if (!spoken || typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
            return;
        }
        try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(spoken);
            const docLang = String(document.documentElement?.lang || '').trim();
            utterance.lang = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(docLang) ? docLang : 'en-US';
            window.speechSynthesis.speak(utterance);
        } catch (_) {}
    }

    function createSpeakerSvg() {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '15');
        svg.setAttribute('height', '15');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');

        const poly = document.createElementNS(ns, 'polygon');
        poly.setAttribute('points', '11 5 6 9 2 9 2 15 6 15 11 19 11 5');
        const path1 = document.createElementNS(ns, 'path');
        path1.setAttribute('d', 'M15.54 8.46a5 5 0 0 1 0 7.07');
        const path2 = document.createElementNS(ns, 'path');
        path2.setAttribute('d', 'M19.07 4.93a10 10 0 0 1 0 14.14');
        svg.append(poly, path1, path2);
        return svg;
    }

    function createJumpArrowSvg() {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '14');
        svg.setAttribute('height', '14');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');

        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', '7');
        line.setAttribute('y1', '17');
        line.setAttribute('x2', '17');
        line.setAttribute('y2', '7');
        const poly = document.createElementNS(ns, 'polyline');
        poly.setAttribute('points', '7 7 17 7 17 17');
        svg.append(line, poly);
        return svg;
    }

    function findNextPendingWord(words, currentUuid) {
        const list = Array.isArray(words) ? words : [];
        const currentIndex = currentUuid ? list.findIndex(w => w && w.uuid === currentUuid) : -1;
        const after = currentIndex >= 0
            ? list.slice(currentIndex + 1).find(w => w && w.status === 'pending' && w.uuid !== currentUuid)
            : null;
        if (after) return after;
        return list.find(w => w && w.status === 'pending' && w.uuid !== currentUuid) || null;
    }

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
            const matches = [];
            for (const term of terms) {
                const needle = term.text.toLowerCase();
                if (!needle) continue;
                let from = 0;
                while (from <= lower.length - needle.length) {
                    const idx = lower.indexOf(needle, from);
                    if (idx < 0) break;
                    const end = idx + needle.length;
                    const overlaps = matches.some(m => idx < m.end && m.start < end);
                    if (!overlaps) {
                        matches.push({ start: idx, end, term });
                    }
                    from = end;
                }
            }
            if (!matches.length) return;
            matches.sort((a, b) => a.start - b.start);

            const fragment = document.createDocumentFragment();
            let cursor = 0;
            for (const m of matches) {
                if (m.start > cursor) {
                    fragment.appendChild(document.createTextNode(raw.slice(cursor, m.start)));
                }
                const mark = document.createElement('mark');
                mark.className = 'sr-ext-highlight';
                mark.dataset.type = m.term.type;
                mark.dataset.status = m.term.status;
                if (m.term.uuid) mark.dataset.uuid = m.term.uuid;
                mark.textContent = raw.slice(m.start, m.end);
                mark.addEventListener('click', ev => {
                    ev.stopPropagation();
                    void openListDrawer(m.term.type === 'note' ? 'notes' : 'words');
                });
                fragment.appendChild(mark);
                cursor = m.end;
            }
            if (cursor < raw.length) {
                fragment.appendChild(document.createTextNode(raw.slice(cursor)));
            }
            node.parentNode?.replaceChild(fragment, node);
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

    async function toggleWordMemorized(uuid, memorized) {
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
        return page;
    }

    async function startPendingMarkerReview() {
        const pages = await readPages();
        const urlKey = normalizeUrl(location.href);
        const page = urlKey ? pages[urlKey] : null;
        const words = Array.isArray(page?.words) ? page.words : [];
        const firstPending = words.find(w => w && w.status === 'pending');
        if (!firstPending) return;
        pendingReviewActive = true;
        openModal('word', firstPending, { pendingReview: true, page });
    }

    function ensureShadowUi() {
        let host = document.getElementById(HOST_ID);
        if (host) return host.shadowRoot;
        host = document.createElement('div');
        host.id = HOST_ID;
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `
            <style>
                :host {
                    color-scheme: light;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Kaku Gothic ProN", sans-serif;
                }
                button, input, textarea, select {
                    font-family: inherit;
                }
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
                    background: #6f533c;
                    color: #fff;
                    border: none;
                    border-radius: 999px;
                    padding: 9px 15px;
                    font-size: 13px;
                    font-weight: 600;
                    box-shadow: 0 4px 16px rgba(47, 38, 31, 0.24);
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
                    background: rgba(47, 38, 31, 0.96);
                    color: #fff;
                    padding: 6px 8px;
                    border-radius: 999px;
                    box-shadow: 0 6px 20px rgba(31, 26, 22, 0.28);
                    box-sizing: border-box;
                    touch-action: manipulation;
                }
                .sr-bar.show { display: flex; }
                .sr-bar button {
                    border: none;
                    background: #6f533c;
                    color: #fff;
                    border-radius: 999px;
                    padding: 7px 11px;
                    cursor: pointer;
                    font-size: 13px;
                    font-weight: 600;
                    white-space: nowrap;
                    touch-action: manipulation;
                }
                .sr-bar button.note { background: #b86b24; color: #fff; }
                .sr-bar button.pending { background: #52b788; color: #0f291e; }
                .sr-bar button.close { background: #5c5046; color: #fff; padding: 7px 10px; }
                .sr-overlay, .sr-drawer-overlay {
                    position: fixed;
                    left: 0;
                    top: 0;
                    right: auto;
                    bottom: auto;
                    transform-origin: 0 0;
                    box-sizing: border-box;
                    z-index: 2147483647;
                    background: rgba(31, 26, 22, 0.48);
                    display: none;
                    align-items: flex-end;
                    justify-content: center;
                    color: #2f261f;
                }
                .sr-overlay.show, .sr-drawer-overlay.show { display: flex; }
                .sr-overlay.sr-desktop { align-items: center; padding: 16px; }
                .sr-overlay.sr-desktop .sr-modal { border-radius: 14px; }
                .sr-drawer-overlay.sr-desktop { justify-content: flex-end; align-items: stretch; }
                .sr-drawer-overlay.sr-desktop .sr-drawer { width: 410px; max-height: 100%; border-radius: 0; border-left: 1px solid #e4dcd2; }
                .sr-modal, .sr-drawer {
                    background: #faf7f2;
                    color: #2f261f;
                    border-top: 1px solid #e4dcd2;
                    width: 100%;
                    max-width: 460px;
                    max-height: 86%;
                    overflow-y: auto;
                    overflow-x: hidden;
                    touch-action: pan-y;
                    overscroll-behavior: contain;
                    border-radius: 16px 16px 0 0;
                    padding: 15px 14px calc(16px + env(safe-area-inset-bottom, 0px));
                    box-shadow: 0 12px 32px rgba(31, 26, 22, 0.25);
                    display: flex;
                    flex-direction: column;
                    gap: 9px;
                    box-sizing: border-box;
                }
                .sr-modal h3, .sr-drawer-header h3 { margin: 0; font-size: 16px; color: #2f261f; }
                .sr-mode-switch, .sr-drawer-tabs { display: flex; gap: 6px; margin: 2px 0; }
                .sr-mode-switch button, .sr-drawer-tabs button {
                    flex: 1; padding: 7px 10px; border-radius: 8px; border: 1px solid #e4dcd2;
                    background: #fff; color: #5c5046; font-weight: 600; cursor: pointer; font-size: 13px;
                }
                .sr-mode-switch button.active, .sr-drawer-tabs button.active {
                    background: #6f533c; color: #fff; border-color: #6f533c;
                }
                .sr-modal label {
                    display: block;
                    margin-top: 6px;
                    margin-bottom: 3px;
                    font-size: 12px;
                    font-weight: 600;
                    color: #5c5046;
                }
                .sr-modal input, .sr-modal textarea, .sr-modal select {
                    width: 100%; box-sizing: border-box; padding: 8px 10px;
                    border: 1px solid #ded5ca; border-radius: 8px; font-size: 16px;
                    background: #fff; color: #2f261f;
                }
                .sr-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
                .sr-actions button {
                    min-height: 36px; padding: 7px 14px; border-radius: 8px; border: 1px solid #ded5ca;
                    background: #fff; color: #2f261f; cursor: pointer; font-size: 14px; font-weight: 600;
                }
                .sr-actions .del { background: #b83b32; color: #fff; border-color: #b83b32; }
                .sr-actions .del:hover { background: #9f2f27; border-color: #9f2f27; }
                .sr-actions button[hidden] { display: none; }
                .sr-actions .save { background: #6f533c; color: #fff; border-color: #6f533c; }
                .sr-drawer-header { display: flex; align-items: center; justify-content: space-between; }
                .sr-drawer-close {
                    border: 1px solid #e4dcd2; background: #fff; color: #5c5046;
                    border-radius: 999px; width: 32px; height: 32px; cursor: pointer; font-size: 15px; font-weight: 600;
                    display: inline-flex; align-items: center; justify-content: center;
                }
                .sr-sync-bar {
                    display: flex; align-items: center; justify-content: space-between; gap: 8px;
                    padding: 8px 10px; border-radius: 10px; background: #f3ede4; border: 1px solid #e4dcd2;
                    font-size: 12px; color: #4f4339;
                }
                .sr-sync-link {
                    text-decoration: none; background: #6f533c; color: #fff; padding: 6px 11px;
                    border-radius: 8px; font-weight: 600; white-space: nowrap; font-size: 12px;
                }
                .sr-drawer-controls {
                    display: flex; align-items: center; justify-content: space-between; gap: 8px;
                    padding: 6px 10px; border-radius: 10px; background: #fff; border: 1px solid #e4dcd2;
                }
                .sr-drawer-controls[hidden] { display: none; }
                .sr-toggle-label {
                    display: inline-flex; align-items: center; gap: 6px;
                    font-size: 12.5px; font-weight: 600; color: #5c5046; cursor: pointer;
                }
                .sr-toggle-label input[type="checkbox"] {
                    width: 16px; height: 16px; margin: 0; accent-color: #6f533c; cursor: pointer;
                }
                .sr-pending-banner {
                    display: flex; align-items: center; justify-content: space-between; gap: 8px;
                    padding: 8px 10px; border-radius: 10px; background: #eff8f2; border: 1px solid #bfe3cb;
                    font-size: 12.5px; font-weight: 600; color: #24573c;
                }
                .sr-pending-banner[hidden] { display: none; }
                .sr-pending-banner button {
                    padding: 5px 10px; border-radius: 7px; border: 1px solid #8fd1a8;
                    background: #fff; color: #1f5136; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
                }
                .sr-card {
                    border: 1px solid #e4dcd2; border-radius: 10px; padding: 8px 9px;
                    background: #fff; font-size: 13px; color: #2f261f;
                    display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center;
                    column-gap: 6px; row-gap: 3px;
                }
                .sr-card.pending { border-left: 4px solid #52b788; background: #f6fef9; cursor: pointer; }
                .sr-card.memorized { opacity: 0.68; background: #f7f4ef; }
                .sr-card.memorized .sr-word-text { text-decoration: line-through; color: #7a7066; }
                .sr-word-row {
                    display: grid; grid-template-columns: minmax(0, 1.02fr) minmax(0, 0.98fr);
                    align-items: center; gap: 5px; min-width: 0;
                }
                .sr-word-left {
                    display: flex; align-items: center; gap: 3px; min-width: 0;
                }
                .sr-check {
                    width: 17px; height: 17px; flex: 0 0 17px; margin: 0;
                    accent-color: #6f533c; cursor: pointer;
                }
                .sr-audio-btn {
                    display: inline-flex; align-items: center; justify-content: center;
                    flex: 0 0 24px; width: 24px; height: 24px; padding: 0; border: none;
                    border-radius: 6px; background: transparent; color: #6e6257; cursor: pointer;
                    touch-action: manipulation;
                }
                .sr-audio-btn:hover { background: #f3ede4; color: #6f533c; }
                .sr-word-text {
                    font-weight: 700; font-size: 13.5px; line-height: 1.28; color: #2f261f;
                    min-width: 0; overflow-wrap: anywhere;
                }
                .sr-badge {
                    background: #dcfce7; color: #15803d; padding: 1px 6px; border-radius: 999px;
                    font-size: 10.5px; font-weight: 700; flex: 0 0 auto; white-space: nowrap;
                }
                .sr-meaning-right {
                    color: #6f533c; font-weight: 700; font-size: 12.5px; line-height: 1.28;
                    min-width: 0; overflow-wrap: anywhere;
                }
                .sr-memo-row {
                    grid-column: 1 / -1; font-size: 11.5px; color: #6e6257;
                    padding-left: 22px; white-space: pre-wrap; overflow-wrap: anywhere;
                }
                .sr-card-actions {
                    grid-column: 2; grid-row: 1; display: flex; gap: 3px; justify-content: flex-end; align-items: center;
                }
                .sr-card-actions button, .sr-note-footer button {
                    min-height: 30px; padding: 4px 6px; font-size: 11.5px; font-weight: 600;
                    border: 1px solid #e4dcd2; background: #fff; color: #5c5046;
                    border-radius: 6px; cursor: pointer; white-space: nowrap;
                    touch-action: manipulation;
                }
                .sr-card-actions button:hover, .sr-note-footer button:hover {
                    background: #f6f1ea; border-color: #d0c3b4;
                }
                .sr-card-actions button.del, .sr-note-footer button.del {
                    color: #b43b31; border-color: #e8c4c0; background: #fdf5f4;
                }
                .sr-card-actions button.sr-jump-btn, .sr-note-footer button.sr-jump-btn {
                    display: inline-flex; align-items: center; justify-content: center;
                    min-width: 28px; padding: 3px 5px;
                }
                .sr-card.note {
                    display: flex; flex-direction: column; align-items: stretch; gap: 6px;
                    border: 1px solid #e4dcd2; border-left: 4px solid #d9822b;
                    background: #fff; padding: 10px; border-radius: 10px;
                }
                .sr-note-orig { font-size: 13.5px; line-height: 1.45; color: #2f261f; white-space: pre-wrap; overflow-wrap: anywhere; }
                .sr-note-divider { border: none; border-top: 1px solid #ece5dc; margin: 0; }
                .sr-note-trans { font-size: 13px; color: #6f533c; font-weight: 600; white-space: pre-wrap; overflow-wrap: anywhere; }
                .sr-note-extra {
                    font-size: 12px; color: #5c5046; background: #f6f1ea; border: 1px solid #e8e0d5;
                    padding: 6px 8px; border-radius: 6px; white-space: pre-wrap; overflow-wrap: anywhere;
                }
                .sr-note-footer { display: flex; gap: 5px; justify-content: flex-end; }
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
                        <h3>このページの保存一覧</h3>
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
        shadow.getElementById('sr-hide-memorized').onchange = async (e) => {
            hideMemorized = Boolean(e.target.checked);
            const pages = await readPages();
            const urlKey = normalizeUrl(location.href);
            renderListContent(urlKey ? pages[urlKey] : null);
        };
        shadow.getElementById('sr-pending-start').onclick = () => void startPendingMarkerReview();

        shadow.querySelectorAll('#sr-mode-switch button').forEach(btn => {
            btn.onclick = () => switchModalMode(btn.dataset.mode);
        });

        shadow.getElementById('sr-bar-close').onclick = () => bar.classList.remove('show');
        shadow.getElementById('sr-bar-pending').onclick = async () => {
            bar.classList.remove('show');
            editingTarget = null;
            pendingReviewActive = false;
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
        shadow.getElementById('sr-cancel').onclick = () => {
            pendingReviewActive = false;
            overlay.classList.remove('show');
        };
        shadow.getElementById('sr-delete').onclick = async () => {
            if (!editingTarget) return;
            if (typeof confirm === 'function' && !confirm('消去しますか？')) return;
            const deletedType = editingTarget.type;
            const deletedUuid = editingTarget.uuid;
            const wasPendingReview = pendingReviewActive && deletedType === 'word';
            const updatedPage = await deleteItemOnPage(deletedType, deletedUuid);
            if (wasPendingReview) {
                const nextPending = findNextPendingWord(updatedPage?.words, deletedUuid);
                if (nextPending) {
                    pendingReviewActive = true;
                    openModal('word', nextPending, { pendingReview: true, page: updatedPage });
                    return;
                }
            }
            pendingReviewActive = false;
            overlay.classList.remove('show');
        };

        form.onsubmit = async (e) => {
            e.preventDefault();
            await submitModalForm(pendingReviewActive && currentModalMode === 'word');
        };
        return shadow;
    }

    async function submitModalForm(advanceToNextPending) {
        const shadow = ensureShadowUi();
        const overlay = shadow.getElementById('sr-overlay');
        const drawerOverlay = shadow.getElementById('sr-drawer-overlay');
        let updatedPage = null;
        let savedUuid = editingTarget?.uuid;

        if (currentModalMode === 'note') {
            const originalText = shadow.getElementById('sr-note-orig').value.trim();
            if (!originalText) return;
            updatedPage = await saveItemOnPage('note', {
                originalText,
                translation: shadow.getElementById('sr-note-trans').value.trim(),
                extra: shadow.getElementById('sr-note-extra').value.trim()
            });
            pendingReviewActive = false;
            overlay.classList.remove('show');
            if (drawerOverlay.classList.contains('show')) {
                renderListContent(updatedPage);
            }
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
                pendingReviewActive = true;
                openModal('word', nextPending, { pendingReview: true, page: updatedPage });
                return;
            }
        }
        pendingReviewActive = false;
        overlay.classList.remove('show');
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

        const delBtn = shadow.getElementById('sr-delete');
        delBtn.hidden = !editItem;
        if (mode === 'note') {
            pendingReviewActive = false;
            shadow.getElementById('sr-note-orig').value = editItem ? (editItem.originalText || '') : (seed.originalText || '');
            shadow.getElementById('sr-note-trans').value = editItem ? (editItem.translation || '') : '';
            shadow.getElementById('sr-note-extra').value = editItem ? (editItem.extra || '') : '';
            shadow.getElementById('sr-overlay').classList.add('show');
            shadow.getElementById('sr-note-trans').focus();
        } else {
            pendingReviewActive = Boolean(seed.pendingReview);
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

    function jumpToHighlight(uuid) {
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

    function renderListContent(page) {
        const shadow = ensureShadowUi();
        const words = Array.isArray(page?.words) ? page.words : [];
        const notes = Array.isArray(page?.notes) ? page.notes : [];

        shadow.getElementById('sr-tab-words').textContent = `単語 (${words.length})`;
        shadow.getElementById('sr-tab-notes').textContent = `ノート (${notes.length})`;
        shadow.querySelectorAll('#sr-drawer-tabs button').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === currentListTab);
        });

        const controlsEl = shadow.getElementById('sr-drawer-controls');
        controlsEl.hidden = currentListTab !== 'words';
        shadow.getElementById('sr-hide-memorized').checked = hideMemorized;

        const pendingWords = words.filter(w => w && w.status === 'pending');
        const pendingBanner = shadow.getElementById('sr-pending-banner');
        if (currentListTab === 'words' && pendingWords.length > 0) {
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
        openLink.href = cachedAppUrl || DEFAULT_APP_URL;
        openLink.target = '_blank';
        openLink.rel = 'noopener noreferrer';
        openLink.textContent = 'Smart Reader を開く';
        syncBar.append(syncText, openLink);

        const listEl = shadow.getElementById('sr-drawer-list');
        listEl.replaceChildren();

        const visibleItems = currentListTab === 'notes'
            ? notes
            : (hideMemorized ? words.filter(w => !w?.memorized) : words);
        if (!visibleItems.length) {
            const empty = document.createElement('p');
            empty.style.cssText = 'color:#6e6257;font-size:13px;text-align:center;margin:20px 0;';
            empty.textContent = currentListTab === 'notes'
                ? '保存されたノートはありません'
                : (words.length > 0 && hideMemorized ? '未暗記の単語はありません' : '保存された単語はありません');
            listEl.appendChild(empty);
            return;
        }

        visibleItems.forEach(item => {
            listEl.appendChild(currentListTab === 'notes' ? renderNoteCard(item) : renderWordCard(item, page));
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

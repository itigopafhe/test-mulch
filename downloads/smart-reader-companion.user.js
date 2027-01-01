// ==UserScript==
// @name         Smart Reader Companion
// @namespace    https://itigopafhe.github.io/test-mulch/
// @version      0.4.1
// @author       itigopafhe
// @description  Webページ上で単語・ノート・仮マークの登録、一覧確認、ハイライト復元を行い、Smart Reader本体へ自動同期します
// @icon         https://itigopafhe.github.io/test-mulch/apple-touch-icon.png
// @match        https://*/*
// @match        http://*/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM.getValue
// @grant        GM.setValue
// @homepageURL  https://itigopafhe.github.io/test-mulch/
// @updateURL    https://itigopafhe.github.io/test-mulch/downloads/smart-reader-companion.user.js
// @downloadURL  https://itigopafhe.github.io/test-mulch/downloads/smart-reader-companion.user.js
// @run-at       document-idle
// ==/UserScript==
(function () {
    'use strict';

    const __SR_COMPANION_VERSION__ = "0.4.1";
    const __SR_COMPANION_BUILD_TIME__ = "2027-01-02 02:34 JST";

    // --- companion/src/constants.js ---
    const STORAGE_KEY = 'smart_reader_userscript_pages_v1';
    const APP_URL_KEY = 'smart_reader_userscript_app_url_v1';
    const BAR_POS_KEY = 'smart_reader_userscript_bar_pos_v1';
    const FAB_TOP_KEY = 'smart_reader_userscript_fab_top_v1';
    const DEFAULT_APP_URL = 'https://itigopafhe.github.io/test-mulch/';
    const LEGACY_APP_HOST = 'rai7776.github.io';
    const HIGHLIGHT_STYLE_ID = 'smart-reader-us-highlight-style';
    const HOST_ID = 'smart-reader-us-shadow-host';
    const SELECTION_CACHE_TTL_MS = 8000;
    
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
    
    function createSvgIcon(type, size = 15) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', String(size));
        svg.setAttribute('height', String(size));
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
    
        const paths = {
            book: [
                'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'
            ],
            word: [
                'M12 5v14',
                'M5 12h14'
            ],
            note: [
                'M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z',
                'M15 3v4a2 2 0 0 0 2 2h4'
            ],
            marker: [
                'm9 11-6 6v3h9l3-3',
                'm22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4'
            ],
            list: [
                'M8 6h13',
                'M8 12h13',
                'M8 18h13',
                'M3 6h.01',
                'M3 12h.01',
                'M3 18h.01'
            ],
            close: [
                'M18 6 6 18',
                'M6 6 18 18'
            ],
            grip: [
                'M9 5h.01',
                'M9 12h.01',
                'M9 19h.01',
                'M15 5h.01',
                'M15 12h.01',
                'M15 19h.01'
            ]
        }[type] || [];
    
        paths.forEach(d => {
            const path = document.createElementNS(ns, 'path');
            path.setAttribute('d', d);
            svg.appendChild(path);
        });
        return svg;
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

    // --- companion/src/storage.js ---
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
    
    async function gmGetJson(key, fallbackValue) {
        try {
            const raw = await gmGet(key, null);
            if (raw === null || raw === undefined || raw === '') return fallbackValue;
            if (typeof raw === 'string') {
                const parsed = JSON.parse(raw);
                return parsed === null || parsed === undefined ? fallbackValue : parsed;
            }
            return raw;
        } catch (_) {
            return fallbackValue;
        }
    }
    
    async function gmSetJson(key, value) {
        if (value === null || value === undefined) {
            await gmSet(key, '');
            return;
        }
        await gmSet(key, JSON.stringify(value));
    }
    
    async function readAppUrl() {
        const stored = String((await gmGet(APP_URL_KEY, DEFAULT_APP_URL)) || '').trim();
        if (!stored) return DEFAULT_APP_URL;
        try {
            const parsed = new URL(stored);
            if (parsed.hostname === LEGACY_APP_HOST) {
                await gmSet(APP_URL_KEY, DEFAULT_APP_URL);
                return DEFAULT_APP_URL;
            }
            return parsed.href;
        } catch (_) {
            return DEFAULT_APP_URL;
        }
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

    // --- companion/src/highlights.js ---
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

    // --- companion/src/styles.js ---
    const COMPANION_STYLES = `
        :host {
            color-scheme: light;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Kaku Gothic ProN", sans-serif;
        }
        :where(div, span, button, input, textarea, select, svg, a, p, label) {
            box-sizing: border-box;
            font-family: inherit;
        }
        /* 常駐FAB（モノトーンすりガラス丸ボタン・上下ドラッグ退避対応） */
        .sr-list-fab {
            position: fixed;
            right: 14px;
            top: calc(46% + 56px);
            z-index: 2147483100;
            width: 44px;
            height: 44px;
            border-radius: 50%;
            border: 1px solid rgba(250, 247, 242, 0.28);
            background: rgba(63, 47, 36, 0.9);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            color: #f4f4f5;
            padding: 0;
            box-shadow: 0 6px 20px rgba(0, 0, 0, 0.24), 0 1px 4px rgba(0, 0, 0, 0.16);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            touch-action: none;
            user-select: none;
            -webkit-user-select: none;
            transition: background 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease;
        }
        .sr-list-fab:hover {
            background: rgba(24, 24, 27, 0.96);
            transform: translateY(-1px);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3), 0 2px 6px rgba(0, 0, 0, 0.18);
        }
        .sr-list-fab.open {
            background: rgba(39, 39, 42, 0.94);
        }
        .sr-fab-badge {
            position: absolute;
            top: -4px;
            right: -4px;
            min-width: 18px;
            height: 18px;
            padding: 0 5px;
            border-radius: 999px;
            background: #6f533c;
            border: 1.5px solid #faf7f2;
            color: #ffffff;
            font-size: 10px;
            font-weight: 700;
            line-height: 1;
            display: none;
            align-items: center;
            justify-content: center;
            pointer-events: none;
        }
        .sr-fab-badge.show {
            display: inline-flex;
        }
    
        /* 1行フローティング・ガラスドック（ドラッグ移動・位置保存対応） */
        .sr-bar {
            position: fixed;
            left: 50%;
            bottom: 16px;
            transform: translateX(-50%);
            z-index: 2147483100;
            display: none;
            flex-wrap: nowrap;
            align-items: center;
            gap: 4px;
            max-width: calc(100vw - 16px);
            overflow-x: auto;
            scrollbar-width: none;
            padding: 6px 10px;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            background: rgba(24, 24, 27, 0.86);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            color: #f4f4f5;
            box-shadow: 0 12px 32px rgba(0, 0, 0, 0.34), 0 2px 8px rgba(0, 0, 0, 0.2);
            touch-action: manipulation;
        }
        .sr-bar::-webkit-scrollbar {
            display: none;
        }
        .sr-bar.show {
            display: flex;
        }
        .sr-bar.dragging {
            box-shadow: 0 18px 40px rgba(0, 0, 0, 0.44), 0 4px 12px rgba(0, 0, 0, 0.24);
        }
        .sr-bar-grip {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 22px;
            height: 30px;
            padding: 0;
            margin-left: -2px;
            border: none;
            background: transparent;
            color: rgba(255, 255, 255, 0.44);
            border-radius: 999px;
            cursor: grab;
            touch-action: none;
            user-select: none;
            -webkit-user-select: none;
            flex-shrink: 0;
            transition: color 0.14s ease, background 0.14s ease;
        }
        .sr-bar-grip:hover {
            color: rgba(255, 255, 255, 0.88);
            background: rgba(255, 255, 255, 0.09);
        }
        .sr-bar-grip:active {
            cursor: grabbing;
            color: #ffffff;
        }
        .sr-bar-group {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }
        .sr-bar-sep {
            width: 1px;
            height: 20px;
            background: rgba(255, 255, 255, 0.15);
            margin: 0 2px;
            flex-shrink: 0;
        }
        .sr-bar-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 5px;
            height: 32px;
            border: 1px solid transparent;
            background: transparent;
            color: #e4e4e7;
            border-radius: 999px;
            padding: 0 10px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            user-select: none;
            -webkit-user-select: none;
            white-space: nowrap;
            flex-shrink: 0;
            touch-action: manipulation;
            transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
        }
        .sr-bar-btn:hover {
            background: rgba(255, 255, 255, 0.12);
            color: #ffffff;
        }
        .sr-bar-btn svg {
            flex-shrink: 0;
        }
        .sr-bar-btn.word {
            background: rgba(111, 83, 60, 0.88);
            border-color: rgba(255, 255, 255, 0.14);
            color: #ffffff;
        }
        .sr-bar-btn.word:hover {
            background: #846348;
        }
        .sr-bar-btn.note {
            color: #fdba74;
        }
        .sr-bar-btn.note:hover {
            background: rgba(249, 115, 22, 0.22);
            color: #ffedd5;
        }
        .sr-bar-btn.pending {
            color: #86efac;
        }
        .sr-bar-btn.pending:hover {
            background: rgba(34, 197, 94, 0.22);
            color: #dcfce7;
        }
        .sr-bar-count {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 18px;
            height: 18px;
            padding: 0 5px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.15);
            color: #fafafa;
            font-size: 11px;
            font-weight: 700;
            line-height: 1;
        }
        .sr-bar-close {
            width: 30px;
            height: 30px;
            padding: 0;
            color: #a1a1aa;
        }
        .sr-bar-close:hover {
            color: #ffffff;
        }
    
        /* PCマウス選択時の1行クイックポップオーバー */
        .sr-quick-popover {
            position: fixed;
            z-index: 2147483250;
            display: none;
            align-items: center;
            gap: 4px;
            max-width: calc(100vw - 16px);
            padding: 5px 7px;
            border-radius: 999px;
            background: rgba(24, 24, 27, 0.94);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            color: #f4f4f5;
            box-shadow: 0 10px 26px rgba(0, 0, 0, 0.34);
            border: 1px solid rgba(255, 255, 255, 0.14);
            flex-wrap: nowrap;
            overflow-x: auto;
            scrollbar-width: none;
        }
        .sr-quick-popover::-webkit-scrollbar {
            display: none;
        }
        .sr-quick-popover.show {
            display: inline-flex;
        }
        .sr-quick-popover button {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            height: 28px;
            padding: 0 10px;
            border: 1px solid transparent;
            border-radius: 999px;
            background: transparent;
            color: #f4f4f5;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            white-space: nowrap;
            transition: background 0.14s ease, color 0.14s ease;
        }
        .sr-quick-popover button:hover {
            background: rgba(255, 255, 255, 0.12);
        }
        .sr-quick-popover button.word {
            background: rgba(111, 83, 60, 0.92);
            color: #ffffff;
        }
        .sr-quick-popover button.word:hover {
            background: #846348;
        }
        .sr-quick-popover button.note {
            color: #fdba74;
        }
        .sr-quick-popover button.pending {
            color: #86efac;
        }
    
        /* バー連動トースト通知 */
        .sr-toast {
            position: fixed;
            left: 50%;
            bottom: 24px;
            transform: translateX(-50%);
            z-index: 2147483300;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            max-width: calc(100vw - 24px);
            padding: 8px 14px;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            background: rgba(24, 24, 27, 0.92);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            color: #f4f4f5;
            font-size: 12.5px;
            font-weight: 600;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.18s ease;
            white-space: nowrap;
        }
        .sr-toast.show {
            opacity: 1;
        }
    
        /* モーダル＆保存一覧ドロワー */
        .sr-overlay, .sr-drawer-overlay {
            position: fixed;
            inset: 0;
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
        }
        .sr-modal h3, .sr-drawer-header h3 { margin: 0; font-size: 16px; color: #2f261f; }
        .sr-drawer-title-wrap {
            display: inline-flex;
            align-items: baseline;
            gap: 6px;
            min-width: 0;
        }
        .sr-version-tag {
            font-size: 11px;
            font-weight: 600;
            color: #8b7d70;
        }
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
            width: 100%; padding: 8px 10px;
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
        .sr-drawer-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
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
    `;

    // --- companion/src/ui.js ---
    const state = {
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
    
    function isNodeInsideHost(node) {
        if (!node) return false;
        const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        return Boolean(el && el.closest && el.closest(`#${HOST_ID}`));
    }
    
    function isEventInsideHost(event) {
        const host = document.getElementById(HOST_ID);
        if (!host) return false;
        const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
        return path.includes(host);
    }
    
    function extractSelectionPayload(sel) {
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
    
    function resolveSelection() {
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
    
    function clearSelectionCache() {
        state.cachedSelection = { text: '', context: '', cachedAt: 0 };
    }
    
    function showToast(message) {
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
    
    function positionToast() {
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
    
    function applySavedBarPosition() {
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
    
    function applySavedFabPosition() {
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
    
    function updateFabAppearance() {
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
    
    function setBarOpen(open) {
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
    
    function closeQuickPopover() {
        const host = document.getElementById(HOST_ID);
        const shadow = host?.shadowRoot;
        if (!shadow) return;
        const pop = shadow.getElementById('sr-quick-popover');
        if (pop) pop.classList.remove('show');
        state.isQuickOpen = false;
    }
    
    function openQuickPopover(selectionPayload, anchorX, anchorY) {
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
    
    function syncViewportUi() {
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
    
    function scheduleViewportSync() {
        if (state.viewportSyncRaf) return;
        state.viewportSyncRaf = requestAnimationFrame(() => {
            state.viewportSyncRaf = 0;
            syncViewportUi();
        });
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
    
    function ensureShadowUi() {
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
    
    async function submitModalForm(advanceToNextPending) {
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
    
    function switchModalMode(mode) {
        state.currentModalMode = mode === 'note' ? 'note' : 'word';
        const shadow = ensureShadowUi();
        shadow.getElementById('sr-word-fields').hidden = state.currentModalMode !== 'word';
        shadow.getElementById('sr-note-fields').hidden = state.currentModalMode !== 'note';
        shadow.querySelectorAll('#sr-mode-switch button').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === state.currentModalMode);
        });
    }
    
    function openModal(mode, editItem, seed = {}) {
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
    
    async function openListDrawer(tab = 'words') {
        state.currentListTab = tab === 'notes' ? 'notes' : 'words';
        state.cachedAppUrl = await readAppUrl();
        const pages = await readPages();
        const urlKey = normalizeUrl(location.href);
        const page = urlKey ? pages[urlKey] : null;
        renderListContent(page);
        syncViewportUi();
        ensureShadowUi().getElementById('sr-drawer-overlay').classList.add('show');
    }
    
    async function refreshFloatingControls(page) {
        const shadow = ensureShadowUi();
        const count = (page?.words?.length || 0) + (page?.notes?.length || 0);
        state.itemCount = count;
        const barCount = shadow.getElementById('sr-bar-count');
        if (barCount) barCount.textContent = String(count);
        updateFabAppearance();
        syncViewportUi();
    }

    // --- companion/src/main.js ---
    function bootstrapCompanion() {
        if (globalThis.__smartReaderUserscriptLoaded) return;
        globalThis.__smartReaderUserscriptLoaded = true;
    
        if (isSmartReaderAppPage()) {
            window.addEventListener('smartreader:workspace-ready', () => {
                void syncPendingToSmartReaderApp();
            });
            setTimeout(() => { void syncPendingToSmartReaderApp(); }, 1000);
            return;
        }
    
        // iOS / iPad Safari の選択解除対策：有効な選択範囲を8秒キャッシュ（空選択は無視）
        document.addEventListener('selectionchange', () => {
            const picked = extractSelectionPayload(window.getSelection?.());
            if (!picked) return;
            state.cachedSelection = {
                text: picked.text,
                context: picked.context,
                cachedAt: Date.now()
            };
        });
    
        // PC マウス選択時のみ選択箇所の近くに1行クイックポップオーバーを表示（タッチ・ペン時はOSメニューと競合させない）
        document.addEventListener('pointerup', e => {
            if (e.pointerType !== 'mouse') return;
            if (isEventInsideHost(e)) return;
            if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) {
                return;
            }
            setTimeout(() => {
                const picked = extractSelectionPayload(window.getSelection?.());
                if (!picked) return;
                const rect = picked.range.getBoundingClientRect();
                if (!rect || (rect.width === 0 && rect.height === 0)) return;
                const anchorX = Math.round(rect.left + rect.width / 2);
                const anchorY = Math.round(rect.top);
                openQuickPopover(picked, anchorX, anchorY);
            }, 10);
        });
    
        // 本文クリックでクイックポップオーバーを閉じる
        document.addEventListener('pointerdown', e => {
            if (!state.isQuickOpen) return;
            if (isEventInsideHost(e)) return;
            closeQuickPopover();
        });
    
        // PC向け Esc ショートカット（クイックポップオーバー → モーダル → 一覧ドロワー）
        document.addEventListener('keydown', e => {
            if (e.isComposing || e.key !== 'Escape') return;
            if (state.isQuickOpen) {
                e.preventDefault();
                closeQuickPopover();
                return;
            }
            const shadow = ensureShadowUi();
            const overlay = shadow.getElementById('sr-overlay');
            if (overlay && overlay.classList.contains('show')) {
                e.preventDefault();
                state.pendingReviewActive = false;
                overlay.classList.remove('show');
                return;
            }
            const drawerOverlay = shadow.getElementById('sr-drawer-overlay');
            if (drawerOverlay && drawerOverlay.classList.contains('show')) {
                e.preventDefault();
                drawerOverlay.classList.remove('show');
            }
        });
    
        (async () => {
            state.cachedAppUrl = await readAppUrl();
            state.savedBarPos = await gmGetJson(BAR_POS_KEY, null);
            const savedFabTop = await gmGetJson(FAB_TOP_KEY, null);
            state.savedFabTopRatio = typeof savedFabTop === 'number' ? savedFabTop : null;
    
            ensureShadowUi();
            applySavedFabPosition();
    
            const urlKey = normalizeUrl(location.href);
            if (!urlKey) return;
            const pages = await readPages();
            const page = pages[urlKey];
            if (page) {
                refreshDomHighlights(page);
                await refreshFloatingControls(page);
            }
        })();
    }
    
    bootstrapCompanion();
})();

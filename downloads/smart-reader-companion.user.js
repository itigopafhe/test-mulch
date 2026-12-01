// ==UserScript==
// @name         Smart Reader Companion
// @namespace    https://rai7776.github.io/test-mulch/
// @version      0.1.0
// @description  Webページ上で単語登録・仮マーク・ハイライト復元を行い、Smart Reader本体へ自動同期します（iPhone / iPad Safari / PC対応）
// @match        https://*/*
// @match        http://*/*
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
    const HIGHLIGHT_STYLE_ID = 'smart-reader-us-highlight-style';
    const HOST_ID = 'smart-reader-us-shadow-host';
    let lastSelection = { text: '', context: '' };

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
        const pages = await readPages();
        const unsynced = Object.values(pages).filter(p => p && !p.synced && Array.isArray(p.words) && p.words.length > 0);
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
            }
            mark.sr-ext-highlight[data-status="pending"] {
                background: #c8f0d8;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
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

    function applyHighlightsToDom(words) {
        if (!Array.isArray(words) || !words.length || !document.body) return;
        ensureHighlightStyle();
        const terms = words
            .map(w => ({ text: String(w.surfaceText || w.word || '').trim(), status: w.status === 'pending' ? 'pending' : 'registered' }))
            .filter(t => t.text.length >= 2)
            .sort((a, b) => b.text.length - a.text.length);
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
                mark.dataset.status = term.status;
                mark.textContent = raw.slice(idx, idx + term.text.length);
                const after = document.createTextNode(raw.slice(idx + term.text.length));
                node.parentNode?.replaceChild(after, node);
                after.parentNode?.insertBefore(mark, after);
                after.parentNode?.insertBefore(before, mark);
                break;
            }
        });
    }

    async function saveWordFromPage(wordData) {
        const extracted = extractReadableArticle();
        const urlKey = normalizeUrl(extracted.url);
        if (!urlKey) return null;
        const pages = await readPages();
        const now = Date.now();
        const page = pages[urlKey] || {
            uuid: generateUuid(),
            url: extracted.url,
            title: extracted.title,
            content: extracted.content,
            words: [],
            synced: false,
            createdAt: now,
            updatedAt: now
        };
        if (!page.content && extracted.content) page.content = extracted.content;
        if (extracted.title) page.title = extracted.title;
        const word = {
            uuid: generateUuid(),
            word: String(wordData.word || '').trim(),
            surfaceText: String(wordData.word || '').trim(),
            meaning: String(wordData.meaning || '').trim(),
            partOfSpeech: String(wordData.partOfSpeech || ''),
            tags: Array.isArray(wordData.tags) ? wordData.tags : [],
            memo: String(wordData.memo || ''),
            context: String(wordData.context || ''),
            status: wordData.status === 'pending' ? 'pending' : 'registered',
            createdAt: now,
            updatedAt: now
        };
        page.words.push(word);
        page.synced = false;
        page.updatedAt = now;
        pages[urlKey] = page;
        await writePages(pages);
        applyHighlightsToDom([word]);
        return word;
    }

    function ensureShadowUi() {
        let host = document.getElementById(HOST_ID);
        if (host) return host.shadowRoot;
        host = document.createElement('div');
        host.id = HOST_ID;
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `
            <style>
                .sr-bar {
                    position: fixed;
                    left: 50%;
                    bottom: calc(14px + env(safe-area-inset-bottom, 0px));
                    transform: translateX(-50%);
                    z-index: 2147483647;
                    display: none;
                    align-items: center;
                    gap: 8px;
                    background: #1f2937;
                    color: #fff;
                    padding: 8px 12px;
                    border-radius: 999px;
                    box-shadow: 0 6px 20px rgba(0,0,0,0.28);
                    font-family: system-ui, -apple-system, sans-serif;
                    max-width: calc(100vw - 24px);
                }
                .sr-bar.show { display: flex; }
                .sr-bar-term {
                    font-size: 12px;
                    color: #e5e7eb;
                    max-width: 120px;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }
                .sr-bar button {
                    border: none;
                    background: #8b572a;
                    color: #fff;
                    border-radius: 999px;
                    padding: 6px 12px;
                    cursor: pointer;
                    font-size: 13px;
                    font-weight: 600;
                    white-space: nowrap;
                }
                .sr-bar button.pending { background: #52b788; color: #0f291e; }
                .sr-bar button.close { background: #4b5563; padding: 6px 10px; }
                .sr-overlay {
                    position: fixed;
                    inset: 0;
                    z-index: 2147483647;
                    background: rgba(15,23,42,0.5);
                    display: none;
                    align-items: flex-end;
                    justify-content: center;
                    padding: 0;
                    font-family: system-ui, -apple-system, sans-serif;
                }
                .sr-overlay.show { display: flex; }
                @media (min-width: 768px) {
                    .sr-overlay { align-items: center; padding: 16px; }
                    .sr-modal { border-radius: 12px !important; }
                }
                .sr-modal {
                    background: #fff;
                    color: #1f2937;
                    width: 100%;
                    max-width: 440px;
                    border-radius: 16px 16px 0 0;
                    padding: 18px 18px calc(18px + env(safe-area-inset-bottom, 0px));
                    box-shadow: 0 12px 32px rgba(0,0,0,0.25);
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                    box-sizing: border-box;
                }
                .sr-modal h3 { margin: 0 0 4px; font-size: 16px; text-align: center; }
                .sr-modal label { font-size: 12px; font-weight: 600; color: #4b5563; }
                .sr-modal input, .sr-modal textarea, .sr-modal select {
                    width: 100%;
                    box-sizing: border-box;
                    padding: 8px 10px;
                    border: 1px solid #d1d5db;
                    border-radius: 6px;
                    font-size: 16px;
                }
                .sr-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
                .sr-actions button { padding: 9px 15px; border-radius: 6px; border: 1px solid #d1d5db; cursor: pointer; font-size: 14px; }
                .sr-actions .save { background: #8b572a; color: #fff; border-color: #8b572a; font-weight: 600; }
            </style>
            <div class="sr-bar" id="sr-bar">
                <span class="sr-bar-term" id="sr-bar-term"></span>
                <button type="button" id="sr-bar-add">単語登録</button>
                <button type="button" id="sr-bar-pending" class="pending">仮マーク</button>
                <button type="button" id="sr-bar-close" class="close">閉じる</button>
            </div>
            <div class="sr-overlay" id="sr-overlay">
                <form class="sr-modal" id="sr-form">
                    <h3>Smart Reader に単語を追加</h3>
                    <label>単語 / フレーズ</label>
                    <input type="text" id="sr-word" required>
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
                    <div class="sr-actions">
                        <button type="button" id="sr-cancel">中止</button>
                        <button type="submit" class="save">保存</button>
                    </div>
                </form>
            </div>
        `;
        document.documentElement.appendChild(host);

        const bar = shadow.getElementById('sr-bar');
        const overlay = shadow.getElementById('sr-overlay');
        const form = shadow.getElementById('sr-form');

        shadow.getElementById('sr-bar-close').onclick = () => bar.classList.remove('show');
        shadow.getElementById('sr-bar-pending').onclick = async () => {
            bar.classList.remove('show');
            await saveWordFromPage({
                word: lastSelection.text,
                meaning: '',
                context: lastSelection.context,
                status: 'pending'
            });
        };
        shadow.getElementById('sr-bar-add').onclick = () => {
            bar.classList.remove('show');
            shadow.getElementById('sr-word').value = lastSelection.text;
            shadow.getElementById('sr-meaning').value = '';
            shadow.getElementById('sr-pos').value = '';
            shadow.getElementById('sr-memo').value = '';
            shadow.getElementById('sr-context').value = lastSelection.context;
            overlay.classList.add('show');
            shadow.getElementById('sr-meaning').focus();
        };
        shadow.getElementById('sr-cancel').onclick = () => overlay.classList.remove('show');
        form.onsubmit = async (e) => {
            e.preventDefault();
            const word = shadow.getElementById('sr-word').value.trim();
            const meaning = shadow.getElementById('sr-meaning').value.trim();
            if (!word) return;
            await saveWordFromPage({
                word,
                meaning,
                partOfSpeech: shadow.getElementById('sr-pos').value,
                memo: shadow.getElementById('sr-memo').value,
                context: shadow.getElementById('sr-context').value,
                status: meaning ? 'registered' : 'pending'
            });
            overlay.classList.remove('show');
        };
        return shadow;
    }

    function updateSelectionBar() {
        const sel = window.getSelection?.();
        const text = sel ? sel.toString().trim() : '';
        const shadow = ensureShadowUi();
        const bar = shadow.getElementById('sr-bar');
        if (!text || text.length > 120 || !sel.rangeCount) {
            bar.classList.remove('show');
            return;
        }
        const range = sel.getRangeAt(0);
        const containerText = String(range.commonAncestorContainer?.textContent || text).trim();
        lastSelection = { text, context: containerText.slice(0, 300) };
        shadow.getElementById('sr-bar-term').textContent = text;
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
        const urlKey = normalizeUrl(location.href);
        if (!urlKey) return;
        const pages = await readPages();
        const page = pages[urlKey];
        if (page?.words?.length) applyHighlightsToDom(page.words);
    })();
})();

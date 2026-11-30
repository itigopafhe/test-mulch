(function () {
    'use strict';

    if (globalThis.__smartReaderExtLoaded) return;
    globalThis.__smartReaderExtLoaded = true;

    const HIGHLIGHT_STYLE_ID = 'smart-reader-ext-highlight-style';
    const HOST_ID = 'smart-reader-ext-shadow-host';
    let lastSelection = { text: '', context: '', rect: null };

    function ensureHighlightStyle() {
        if (document.getElementById(HIGHLIGHT_STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = HIGHLIGHT_STYLE_ID;
        style.textContent = `
            mark.sr-ext-highlight {
                background: rgba(59, 130, 246, 0.22);
                border-bottom: 2px solid #2563eb;
                color: inherit;
                padding: 0 2px;
                border-radius: 3px;
            }
            mark.sr-ext-highlight[data-status="pending"] {
                background: rgba(82, 183, 136, 0.18);
                border-bottom: 2px dashed #52b788;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function extractReadableArticle() {
        const candidate = document.querySelector('article, main, [role="main"]') || document.body;
        const blocks = Array.from(candidate.querySelectorAll('h1, h2, h3, p, li'))
            .map(el => String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim())
            .filter(text => text.length >= 20);
        const content = blocks.length
            ? blocks.join('\n\n')
            : String(candidate.innerText || '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 30000);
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

    function ensureShadowUi() {
        let host = document.getElementById(HOST_ID);
        if (host) return host.shadowRoot;
        host = document.createElement('div');
        host.id = HOST_ID;
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `
            <style>
                .sr-pill {
                    position: fixed;
                    z-index: 2147483647;
                    display: none;
                    gap: 6px;
                    background: #1f2937;
                    color: #fff;
                    padding: 6px 8px;
                    border-radius: 999px;
                    box-shadow: 0 6px 20px rgba(0,0,0,0.25);
                    font-family: system-ui, -apple-system, sans-serif;
                    font-size: 13px;
                }
                .sr-pill.show { display: flex; }
                .sr-pill button {
                    border: none;
                    background: #8b572a;
                    color: #fff;
                    border-radius: 999px;
                    padding: 4px 10px;
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: 600;
                }
                .sr-pill button.pending { background: #52b788; }
                .sr-overlay {
                    position: fixed;
                    inset: 0;
                    z-index: 2147483647;
                    background: rgba(15,23,42,0.48);
                    display: none;
                    align-items: center;
                    justify-content: center;
                    padding: 16px;
                    font-family: system-ui, -apple-system, sans-serif;
                }
                .sr-overlay.show { display: flex; }
                .sr-modal {
                    background: #fff;
                    color: #1f2937;
                    width: 100%;
                    max-width: 420px;
                    border-radius: 12px;
                    padding: 18px;
                    box-shadow: 0 12px 32px rgba(0,0,0,0.25);
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .sr-modal h3 { margin: 0 0 6px; font-size: 16px; text-align: center; }
                .sr-modal label { font-size: 12px; font-weight: 600; color: #4b5563; }
                .sr-modal input, .sr-modal textarea, .sr-modal select {
                    width: 100%;
                    box-sizing: border-box;
                    padding: 7px 9px;
                    border: 1px solid #d1d5db;
                    border-radius: 6px;
                    font-size: 14px;
                }
                .sr-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
                .sr-actions button { padding: 8px 14px; border-radius: 6px; border: 1px solid #d1d5db; cursor: pointer; }
                .sr-actions .save { background: #8b572a; color: #fff; border-color: #8b572a; font-weight: 600; }
            </style>
            <div class="sr-pill" id="sr-pill">
                <button type="button" id="sr-pill-add">＋ 単語追加</button>
                <button type="button" id="sr-pill-pending" class="pending">🖍 仮マーク</button>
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

        const pill = shadow.getElementById('sr-pill');
        const overlay = shadow.getElementById('sr-overlay');
        const form = shadow.getElementById('sr-form');

        shadow.getElementById('sr-pill-pending').onclick = async () => {
            pill.classList.remove('show');
            await saveWordFromPage({
                word: lastSelection.text,
                meaning: '',
                context: lastSelection.context,
                status: 'pending'
            });
        };

        shadow.getElementById('sr-pill-add').onclick = () => {
            pill.classList.remove('show');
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

    async function saveWordFromPage(wordData) {
        const extracted = extractReadableArticle();
        const payload = {
            ...extracted,
            ...wordData,
            surfaceText: wordData.word
        };
        const res = await chrome.runtime.sendMessage({ type: 'SAVE_WORD', payload });
        if (res?.ok && res.word) {
            applyHighlightsToDom([res.word]);
        }
    }

    function updateSelectionPill() {
        const sel = window.getSelection?.();
        const text = sel ? sel.toString().trim() : '';
        const shadow = ensureShadowUi();
        const pill = shadow.getElementById('sr-pill');
        if (!text || text.length > 120 || !sel.rangeCount) {
            pill.classList.remove('show');
            return;
        }
        const range = sel.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        const containerText = String(range.commonAncestorContainer?.textContent || text).trim();
        lastSelection = { text, context: containerText.slice(0, 300), rect };
        pill.style.left = `${Math.max(8, Math.min(window.innerWidth - 200, rect.left))}px`;
        pill.style.top = `${Math.max(8, rect.top - 42)}px`;
        pill.classList.add('show');
    }

    document.addEventListener('mouseup', () => setTimeout(updateSelectionPill, 10));
    document.addEventListener('keyup', () => setTimeout(updateSelectionPill, 10));

    chrome.runtime.sendMessage({ type: 'GET_PAGE_DATA', url: location.href }, res => {
        if (res?.ok && res.page?.words?.length) {
            applyHighlightsToDom(res.page.words);
        }
    });
})();

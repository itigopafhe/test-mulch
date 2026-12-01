(function () {
    'use strict';

    if (globalThis.__smartReaderExtLoaded) return;
    globalThis.__smartReaderExtLoaded = true;

    const HIGHLIGHT_STYLE_ID = 'smart-reader-ext-highlight-style';
    const HOST_ID = 'smart-reader-ext-shadow-host';
    const DEFAULT_APP_URL = 'https://rai7776.github.io/test-mulch/';

    let lastSelection = { text: '', context: '', rect: null };
    let currentModalMode = 'word';
    let editingTarget = null;
    let currentListTab = 'words';
    let cachedAppUrl = DEFAULT_APP_URL;
    let cachedPage = null;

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
                    openListDrawer(term.type === 'note' ? 'notes' : 'words');
                });
                const after = document.createTextNode(raw.slice(idx + term.text.length));
                node.parentNode?.replaceChild(after, node);
                after.parentNode?.insertBefore(mark, after);
                after.parentNode?.insertBefore(before, mark);
                break;
            }
        });
    }

    function refreshPageUi(page) {
        cachedPage = page || null;
        clearHighlightsFromDom();
        if (cachedPage) applyHighlightsToDom(cachedPage.words, cachedPage.notes);
        const shadow = ensureShadowUi();
        const fab = shadow.getElementById('sr-list-fab');
        const count = (cachedPage?.words?.length || 0) + (cachedPage?.notes?.length || 0);
        fab.textContent = `一覧 (${count})`;
        fab.classList.toggle('show', count > 0);
        if (shadow.getElementById('sr-drawer-overlay').classList.contains('show')) {
            renderListContent(cachedPage);
        }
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
                    right: 16px;
                    bottom: 18px;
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
                }
                .sr-list-fab.show { display: inline-flex; }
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
                .sr-pill button.note { background: #d97706; }
                .sr-pill button.pending { background: #52b788; color: #0f291e; }
                .sr-overlay, .sr-drawer-overlay {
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
                .sr-overlay.show, .sr-drawer-overlay.show { display: flex; }
                .sr-drawer-overlay { justify-content: flex-end; align-items: stretch; padding: 0; }
                .sr-modal {
                    background: #fff;
                    color: #1f2937;
                    width: 100%;
                    max-width: 440px;
                    border-radius: 12px;
                    padding: 18px;
                    box-shadow: 0 12px 32px rgba(0,0,0,0.25);
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .sr-drawer {
                    background: #fff;
                    color: #1f2937;
                    width: 400px;
                    max-width: 100vw;
                    height: 100vh;
                    overflow-y: auto;
                    padding: 16px;
                    box-sizing: border-box;
                    box-shadow: -8px 0 24px rgba(0,0,0,0.2);
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                }
                .sr-modal h3, .sr-drawer-header h3 { margin: 0; font-size: 16px; }
                .sr-mode-switch, .sr-drawer-tabs { display: flex; gap: 6px; margin: 4px 0; }
                .sr-mode-switch button, .sr-drawer-tabs button {
                    flex: 1; padding: 6px; border-radius: 6px; border: 1px solid #d1d5db;
                    background: #f9fafb; color: #374151; font-weight: 600; cursor: pointer; font-size: 13px;
                }
                .sr-mode-switch button.active, .sr-drawer-tabs button.active {
                    background: #8b572a; color: #fff; border-color: #8b572a;
                }
                .sr-modal label { font-size: 12px; font-weight: 600; color: #4b5563; }
                .sr-modal input, .sr-modal textarea, .sr-modal select {
                    width: 100%; box-sizing: border-box; padding: 7px 9px;
                    border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px;
                }
                .sr-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
                .sr-actions button { padding: 8px 14px; border-radius: 6px; border: 1px solid #d1d5db; cursor: pointer; }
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
            <div class="sr-pill" id="sr-pill">
                <button type="button" id="sr-pill-add">単語登録</button>
                <button type="button" id="sr-pill-note" class="note">ノート</button>
                <button type="button" id="sr-pill-pending" class="pending">仮マーク</button>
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
        document.documentElement.appendChild(host);

        const pill = shadow.getElementById('sr-pill');
        const overlay = shadow.getElementById('sr-overlay');
        const drawerOverlay = shadow.getElementById('sr-drawer-overlay');
        const form = shadow.getElementById('sr-form');

        shadow.getElementById('sr-list-fab').onclick = () => openListDrawer(currentListTab);
        shadow.getElementById('sr-drawer-close').onclick = () => drawerOverlay.classList.remove('show');
        drawerOverlay.onclick = e => { if (e.target === drawerOverlay) drawerOverlay.classList.remove('show'); };
        shadow.querySelectorAll('#sr-drawer-tabs button').forEach(btn => {
            btn.onclick = () => {
                currentListTab = btn.dataset.tab;
                renderListContent(cachedPage);
            };
        });
        shadow.querySelectorAll('#sr-mode-switch button').forEach(btn => {
            btn.onclick = () => switchModalMode(btn.dataset.mode);
        });

        shadow.getElementById('sr-pill-pending').onclick = async () => {
            pill.classList.remove('show');
            editingTarget = null;
            await saveWordFromPage({
                word: lastSelection.text,
                meaning: '',
                context: lastSelection.context,
                status: 'pending'
            });
        };

        shadow.getElementById('sr-pill-add').onclick = () => {
            pill.classList.remove('show');
            openModal('word', null, { word: lastSelection.text, context: lastSelection.context });
        };

        shadow.getElementById('sr-pill-note').onclick = () => {
            pill.classList.remove('show');
            openModal('note', null, { originalText: lastSelection.text });
        };

        shadow.getElementById('sr-cancel').onclick = () => overlay.classList.remove('show');
        form.onsubmit = async (e) => {
            e.preventDefault();
            if (currentModalMode === 'note') {
                const originalText = shadow.getElementById('sr-note-orig').value.trim();
                if (!originalText) return;
                const payload = {
                    ...extractReadableArticle(),
                    uuid: editingTarget?.uuid,
                    originalText,
                    translation: shadow.getElementById('sr-note-trans').value.trim(),
                    extra: shadow.getElementById('sr-note-extra').value.trim()
                };
                const res = await chrome.runtime.sendMessage({
                    type: editingTarget ? 'UPDATE_NOTE' : 'SAVE_NOTE',
                    payload
                });
                if (res?.ok && res.page) refreshPageUi(res.page);
            } else {
                const word = shadow.getElementById('sr-word').value.trim();
                const meaning = shadow.getElementById('sr-meaning').value.trim();
                if (!word) return;
                const payload = {
                    ...extractReadableArticle(),
                    uuid: editingTarget?.uuid,
                    word,
                    meaning,
                    partOfSpeech: shadow.getElementById('sr-pos').value,
                    memo: shadow.getElementById('sr-memo').value,
                    context: shadow.getElementById('sr-context').value,
                    status: meaning ? 'registered' : 'pending'
                };
                const res = await chrome.runtime.sendMessage({
                    type: editingTarget ? 'UPDATE_WORD' : 'SAVE_WORD',
                    payload
                });
                if (res?.ok && res.page) refreshPageUi(res.page);
            }
            overlay.classList.remove('show');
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

            const sub = document.createElement('div');
            sub.className = 'sr-card-sub';
            sub.textContent = isNote ? (item.translation || item.extra || '') : (item.meaning || '未登録');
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
            delBtn.onclick = async () => {
                const res = await chrome.runtime.sendMessage({
                    type: isNote ? 'DELETE_NOTE' : 'DELETE_WORD',
                    url: location.href,
                    uuid: item.uuid
                });
                if (res?.ok && res.page) refreshPageUi(res.page);
            };

            actions.append(jumpBtn, editBtn, delBtn);
            card.appendChild(actions);
            listEl.appendChild(card);
        });
    }

    function openListDrawer(tab = 'words') {
        currentListTab = tab === 'notes' ? 'notes' : 'words';
        chrome.runtime.sendMessage({ type: 'GET_PAGE_DATA', url: location.href }, res => {
            if (res?.appUrl) cachedAppUrl = res.appUrl;
            if (res?.page) cachedPage = res.page;
            renderListContent(cachedPage);
            ensureShadowUi().getElementById('sr-drawer-overlay').classList.add('show');
        });
    }

    async function saveWordFromPage(wordData) {
        const extracted = extractReadableArticle();
        const payload = {
            ...extracted,
            ...wordData,
            surfaceText: wordData.word
        };
        const res = await chrome.runtime.sendMessage({ type: 'SAVE_WORD', payload });
        if (res?.ok && res.page) refreshPageUi(res.page);
    }

    function updateSelectionPill() {
        const sel = window.getSelection?.();
        const text = sel ? sel.toString().trim() : '';
        const shadow = ensureShadowUi();
        const pill = shadow.getElementById('sr-pill');
        if (!text || text.length > 500 || !sel.rangeCount) {
            pill.classList.remove('show');
            return;
        }
        const range = sel.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        const containerText = String(range.commonAncestorContainer?.textContent || text).trim();
        lastSelection = { text, context: containerText.slice(0, 300), rect };
        pill.style.left = `${Math.max(8, Math.min(window.innerWidth - 240, rect.left))}px`;
        pill.style.top = `${Math.max(8, rect.top - 42)}px`;
        pill.classList.add('show');
    }

    document.addEventListener('mouseup', () => setTimeout(updateSelectionPill, 10));
    document.addEventListener('keyup', () => setTimeout(updateSelectionPill, 10));

    chrome.runtime.sendMessage({ type: 'GET_PAGE_DATA', url: location.href }, res => {
        if (res?.appUrl) cachedAppUrl = res.appUrl;
        if (res?.ok && res.page) refreshPageUi(res.page);
    });
})();

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderBilingual = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const TRANSLATOR_API_SETTINGS_KEY = 'smart-reader-translator-api-v1';

    function splitSegments(text, unit = 'sentence', locale = 'en') {
        const raw = String(text ?? '').replace(/\r\n?/g, '\n').trim();
        if (!raw) return [];

        if (unit === 'paragraph') {
            return raw.split(/\n+/).map(s => s.trim()).filter(Boolean);
        }

        if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
            try {
                const segmenter = new Intl.Segmenter(locale || 'en', { granularity: 'sentence' });
                const segments = [];
                for (const part of segmenter.segment(raw)) {
                    const piece = String(part.segment || '').trim();
                    if (piece) segments.push(piece);
                }
                if (segments.length) return segments;
            } catch (_) {}
        }

        return raw
            .split(/(?<=[.!?。！？])\s+|\n+/)
            .map(s => s.trim())
            .filter(Boolean);
    }

    function alignTranslations(sourceText, translatedText, unit = 'sentence', locale = 'en') {
        const srcSegments = splitSegments(sourceText, unit, locale);
        const tgtSegments = splitSegments(translatedText, unit, 'ja');
        const count = Math.max(srcSegments.length, tgtSegments.length);
        const pairs = [];
        for (let i = 0; i < count; i += 1) {
            pairs.push({
                index: i,
                source: srcSegments[i] || '',
                target: tgtSegments[i] || ''
            });
        }
        return pairs;
    }

    function getChapterKey(chapterId) {
        return chapterId !== undefined && chapterId !== null && String(chapterId) !== ''
            ? String(chapterId)
            : 'main';
    }

    function getChapterTranslation(article, chapterId = null) {
        if (!article || !article.translations || typeof article.translations !== 'object') return null;
        return article.translations[getChapterKey(chapterId)] || null;
    }

    function setChapterTranslation(article, chapterId, data, now = Date.now()) {
        if (!article || typeof article !== 'object') return null;
        if (!article.translations || typeof article.translations !== 'object') {
            article.translations = {};
        }
        const key = getChapterKey(chapterId);
        const record = {
            unit: data?.unit === 'paragraph' ? 'paragraph' : 'sentence',
            pairs: Array.isArray(data?.pairs) ? data.pairs.map((p, idx) => ({
                index: Number.isInteger(p.index) ? p.index : idx,
                source: String(p.source || ''),
                target: String(p.target || '')
            })) : [],
            updatedAt: Number.isFinite(now) ? now : Date.now()
        };
        article.translations[key] = record;
        article.updatedAt = record.updatedAt;
        return record;
    }

    let isOpen = false;
    let tapRevealMode = false;

    function getCurrentArticleAndChapter() {
        const article = typeof currentArticle !== 'undefined' ? currentArticle : null;
        if (!article) return { article: null, chapterId: null, content: '' };
        const chapterId = typeof getActiveChapterIdForItem === 'function' ? getActiveChapterIdForItem() : null;
        const content = typeof getCurrentChapterContent === 'function'
            ? getCurrentChapterContent()
            : String(article.content || '');
        return { article, chapterId, content };
    }

    function getLocaleForArticle(article) {
        return globalThis.SmartReaderChinese?.language?.(article) || 'en';
    }

    function readTranslatorApiConfig(localStorageRef = typeof localStorage !== 'undefined' ? localStorage : null) {
        try {
            const raw = localStorageRef?.getItem(TRANSLATOR_API_SETTINGS_KEY);
            return raw ? JSON.parse(raw) : { endpoint: '', apiKey: '', model: 'gpt-4o-mini' };
        } catch (_) {
            return { endpoint: '', apiKey: '', model: 'gpt-4o-mini' };
        }
    }

    function saveTranslatorApiConfig(config, localStorageRef = typeof localStorage !== 'undefined' ? localStorage : null) {
        try {
            if (!localStorageRef) return;
            localStorageRef.setItem(TRANSLATOR_API_SETTINGS_KEY, JSON.stringify({
                endpoint: String(config?.endpoint || '').trim(),
                apiKey: String(config?.apiKey || '').trim(),
                model: String(config?.model || 'gpt-4o-mini').trim()
            }));
        } catch (_) {}
    }

    async function translateViaBuiltInApi(segments, sourceLocale, targetLocale = 'ja') {
        const TranslatorCtor = typeof self !== 'undefined' ? self.Translator : null;
        if (!TranslatorCtor || typeof TranslatorCtor.create !== 'function') {
            throw new Error('このブラウザは Chrome Built-in Translator API に対応していません。');
        }
        const translator = await TranslatorCtor.create({
            sourceLanguage: sourceLocale || 'en',
            targetLanguage: targetLocale
        });
        const results = [];
        for (const seg of segments) {
            results.push(await translator.translate(seg));
        }
        return results;
    }

    function ensurePairsForCurrentChapter(unit = null) {
        const { article, chapterId, content } = getCurrentArticleAndChapter();
        if (!article) return null;
        const existing = getChapterTranslation(article, chapterId);
        const activeUnit = unit || existing?.unit || 'sentence';
        if (existing && (!unit || existing.unit === activeUnit) && Array.isArray(existing.pairs) && existing.pairs.length) {
            return existing;
        }
        const pairs = alignTranslations(content, '', activeUnit, getLocaleForArticle(article));
        return setChapterTranslation(article, chapterId, { unit: activeUnit, pairs });
    }

    function syncToggleButtons(active) {
        if (typeof document === 'undefined') return;
        document.body.classList.toggle('bilingual-mode-active', !!active);
        const headerBtn = document.getElementById('bilingual-toggle-btn');
        if (headerBtn) {
            headerBtn.classList.toggle('is-active', !!active);
            headerBtn.textContent = active ? '← 通常表示' : '🌐 対訳';
        }
        const mobileBtn = document.getElementById('mobile-bilingual-toggle-btn');
        if (mobileBtn) {
            mobileBtn.classList.toggle('is-active', !!active);
            mobileBtn.textContent = active ? '← 通常' : '🌐 対訳';
        }
    }

    function render() {
        if (typeof document === 'undefined') return;
        const pane = document.getElementById('bilingual-reader-pane');
        const textDisplay = document.getElementById('text-display');
        if (!pane) return;

        const { article, chapterId, content } = getCurrentArticleAndChapter();
        const active = isOpen && !!article && article.renderMode !== 'pdf';
        syncToggleButtons(active);

        if (!active) {
            pane.hidden = true;
            if (textDisplay && article && article.renderMode !== 'pdf') textDisplay.style.display = '';
            return;
        }

        pane.hidden = false;
        if (textDisplay) textDisplay.style.display = 'none';

        const data = ensurePairsForCurrentChapter();
        pane.replaceChildren();

        // スリムな1行ツールバー
        const toolbar = document.createElement('div');
        toolbar.className = 'bilingual-toolbar';

        const leftGroup = document.createElement('div');
        leftGroup.className = 'bilingual-toolbar-left';

        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'bilingual-back-btn';
        backBtn.textContent = '← 戻る';
        backBtn.onclick = () => toggle(false);
        leftGroup.appendChild(backBtn);

        const rightGroup = document.createElement('div');
        rightGroup.className = 'bilingual-toolbar-right';

        const unitSelect = document.createElement('select');
        unitSelect.setAttribute('aria-label', '対訳分割単位');
        [['sentence', '一文'], ['paragraph', '段落']].forEach(([val, label]) => {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = label;
            if (data.unit === val) opt.selected = true;
            unitSelect.appendChild(opt);
        });
        unitSelect.onchange = async () => {
            const joinedTarget = data.pairs.map(p => p.target).filter(Boolean).join('\n');
            const pairs = alignTranslations(content, joinedTarget, unitSelect.value, getLocaleForArticle(article));
            setChapterTranslation(article, chapterId, { unit: unitSelect.value, pairs });
            if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
            render();
        };

        const pasteBtn = document.createElement('button');
        pasteBtn.type = 'button';
        pasteBtn.className = 'bilingual-action-btn';
        pasteBtn.textContent = '📋 訳文貼付';
        pasteBtn.onclick = () => openPasteAlignDialog();

        const tapBtn = document.createElement('button');
        tapBtn.type = 'button';
        tapBtn.className = `bilingual-action-btn ${tapRevealMode ? 'is-active' : ''}`.trim();
        tapBtn.textContent = tapRevealMode ? '👁 隠すON' : '👁 訳を隠す';
        tapBtn.onclick = () => {
            tapRevealMode = !tapRevealMode;
            render();
        };

        rightGroup.append(unitSelect, pasteBtn, tapBtn);

        // Chrome Built-in Translator API が利用可能な環境でのみ自動翻訳ボタンを表示
        if (typeof self !== 'undefined' && typeof self.Translator?.create === 'function') {
            const builtInBtn = document.createElement('button');
            builtInBtn.type = 'button';
            builtInBtn.className = 'bilingual-action-btn';
            builtInBtn.textContent = '✨ 自動訳';
            builtInBtn.onclick = async () => {
                try {
                    const translated = await translateViaBuiltInApi(data.pairs.map(p => p.source), getLocaleForArticle(article), 'ja');
                    data.pairs.forEach((p, idx) => { p.target = translated[idx] || p.target; });
                    setChapterTranslation(article, chapterId, data);
                    if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
                    render();
                } catch (err) {
                    alert(err?.message || 'ブラウザ翻訳を実行できませんでした');
                }
            };
            rightGroup.appendChild(builtInBtn);
        }

        toolbar.append(leftGroup, rightGroup);
        pane.appendChild(toolbar);

        // 2カラム見出し
        const header = document.createElement('div');
        header.className = 'bilingual-col-header';
        const srcHead = document.createElement('div');
        srcHead.textContent = '英文';
        const tgtHead = document.createElement('div');
        tgtHead.textContent = '訳（タップで編集）';
        header.append(srcHead, tgtHead);
        pane.appendChild(header);

        const rows = document.createElement('div');
        rows.className = `bilingual-rows ${tapRevealMode ? 'is-tap-reveal' : ''}`.trim();

        data.pairs.forEach((pair, idx) => {
            const row = document.createElement('div');
            row.className = 'bilingual-row';

            const srcDiv = document.createElement('div');
            srcDiv.className = 'bilingual-src';
            srcDiv.textContent = pair.source;
            srcDiv.addEventListener('mouseup', () => {
                const sel = globalThis.getSelection?.()?.toString?.().trim();
                if (sel) globalThis.selectedText = sel;
            });

            const tgtCell = document.createElement('div');
            const hasTarget = !!String(pair.target || '').trim();
            tgtCell.className = `bilingual-tgt-cell ${hasTarget ? '' : 'is-empty'}`.trim();
            tgtCell.textContent = hasTarget ? pair.target : 'タップして訳を入力…';

            const openEditor = () => {
                if (tgtCell.classList.contains('is-editing')) return;
                tgtCell.classList.add('is-editing', 'is-revealed');
                tgtCell.classList.remove('is-empty');
                const input = document.createElement('textarea');
                input.className = 'bilingual-tgt-input';
                input.value = data.pairs[idx].target || '';
                input.placeholder = '訳を入力...';
                const commit = async () => {
                    const nextVal = input.value.trim();
                    data.pairs[idx].target = nextVal;
                    setChapterTranslation(article, chapterId, data);
                    if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
                    tgtCell.classList.remove('is-editing');
                    tgtCell.classList.toggle('is-empty', !nextVal);
                    tgtCell.textContent = nextVal || 'タップして訳を入力…';
                };
                input.addEventListener('blur', () => { void commit(); });
                tgtCell.replaceChildren(input);
                input.focus();
            };

            tgtCell.addEventListener('click', () => {
                if (tapRevealMode && hasTarget && !tgtCell.classList.contains('is-revealed')) {
                    tgtCell.classList.add('is-revealed');
                    return;
                }
                openEditor();
            });

            row.append(srcDiv, tgtCell);
            rows.appendChild(row);
        });

        pane.appendChild(rows);
    }

    function openPasteAlignDialog() {
        if (typeof document === 'undefined') return;
        let dialog = document.getElementById('bilingual-paste-dialog');
        if (!dialog) {
            dialog = document.createElement('div');
            dialog.id = 'bilingual-paste-dialog';
            dialog.className = 'bilingual-paste-dialog';
            const card = document.createElement('div');
            card.className = 'bilingual-paste-card';
            const heading = document.createElement('h3');
            heading.textContent = '訳文をペーストして自動整列';
            const hint = document.createElement('p');
            hint.textContent = '翻訳文全体を貼り付けると、文（または段落）ごとに自動で原文と対応づけます。';
            const area = document.createElement('textarea');
            area.id = 'bilingual-paste-textarea';
            area.placeholder = '日本語訳を貼り付け...';
            const actions = document.createElement('div');
            actions.className = 'modal-actions';
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.textContent = 'キャンセル';
            cancelBtn.onclick = () => { dialog.hidden = true; };
            const applyBtn = document.createElement('button');
            applyBtn.type = 'button';
            applyBtn.className = 'btn-save';
            applyBtn.textContent = '整列して反映';
            applyBtn.onclick = async () => {
                const { article, chapterId, content } = getCurrentArticleAndChapter();
                if (!article) return;
                const current = getChapterTranslation(article, chapterId);
                const unit = current?.unit || 'sentence';
                const pairs = alignTranslations(content, area.value, unit, getLocaleForArticle(article));
                setChapterTranslation(article, chapterId, { unit, pairs });
                if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
                dialog.hidden = true;
                render();
            };
            actions.append(cancelBtn, applyBtn);
            card.append(heading, hint, area, actions);
            dialog.appendChild(card);
            document.body.appendChild(dialog);
        }
        const area = document.getElementById('bilingual-paste-textarea');
        if (area) area.value = '';
        dialog.hidden = false;
    }

    function toggle(force) {
        const { article } = getCurrentArticleAndChapter();
        if (!article || article.renderMode === 'pdf') {
            isOpen = false;
            render();
            return false;
        }
        isOpen = force !== undefined ? !!force : !isOpen;
        render();
        return isOpen;
    }

    function syncAfterReaderRender() {
        if (isOpen) render();
    }

    return Object.freeze({
        TRANSLATOR_API_SETTINGS_KEY,
        splitSegments,
        alignTranslations,
        getChapterKey,
        getChapterTranslation,
        setChapterTranslation,
        readTranslatorApiConfig,
        saveTranslatorApiConfig,
        toggle,
        render,
        syncAfterReaderRender,
        isOpen: () => isOpen
    });
});

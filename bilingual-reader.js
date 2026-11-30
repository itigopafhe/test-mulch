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

    async function translateViaCustomApi(segments, config) {
        const endpoint = String(config?.endpoint || '').trim();
        const apiKey = String(config?.apiKey || '').trim();
        if (!endpoint || !apiKey) {
            throw new Error('API設定（エンドポイントとAPIキー）を入力してください。');
        }
        const prompt = segments.map((s, i) => `[${i}] ${s}`).join('\n');
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: config.model || 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: 'Translate each numbered line into natural Japanese. Return one translated line per number without extra commentary.' },
                    { role: 'user', content: prompt }
                ]
            })
        });
        if (!response.ok) throw new Error(`API翻訳エラー (${response.status})`);
        const data = await response.json();
        const text = data?.choices?.[0]?.message?.content || '';
        return text.split('\n').map(line => line.replace(/^\[\d+\]\s*/, '').trim()).filter(Boolean);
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

    function render() {
        if (typeof document === 'undefined') return;
        const pane = document.getElementById('bilingual-reader-pane');
        const textDisplay = document.getElementById('text-display');
        if (!pane) return;

        const { article, chapterId, content } = getCurrentArticleAndChapter();
        if (!isOpen || !article || article.renderMode === 'pdf') {
            pane.hidden = true;
            if (textDisplay && article && article.renderMode !== 'pdf') textDisplay.style.display = '';
            return;
        }

        pane.hidden = false;
        if (textDisplay) textDisplay.style.display = 'none';

        const data = ensurePairsForCurrentChapter();
        pane.replaceChildren();

        const toolbar = document.createElement('div');
        toolbar.className = 'bilingual-toolbar';

        const unitSelect = document.createElement('select');
        unitSelect.setAttribute('aria-label', '対訳分割単位');
        [['sentence', '一文単位'], ['paragraph', '段落単位']].forEach(([val, label]) => {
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
        pasteBtn.textContent = '📋 訳文をペースト整列';
        pasteBtn.onclick = () => openPasteAlignDialog();

        const builtInBtn = document.createElement('button');
        builtInBtn.type = 'button';
        builtInBtn.textContent = '🌐 ブラウザ自動翻訳';
        const hasBuiltIn = typeof self !== 'undefined' && typeof self.Translator?.create === 'function';
        if (!hasBuiltIn) {
            builtInBtn.title = 'Chrome Built-in Translator API 対応ブラウザで利用できます';
        }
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

        const apiBtn = document.createElement('button');
        apiBtn.type = 'button';
        apiBtn.textContent = '🔑 API翻訳';
        apiBtn.onclick = async () => {
            let cfg = readTranslatorApiConfig();
            if (!cfg.endpoint || !cfg.apiKey) {
                const endpoint = prompt('OpenAI互換APIエンドポイントURL', cfg.endpoint || 'https://api.openai.com/v1/chat/completions');
                if (endpoint === null) return;
                const apiKey = prompt('APIキー（端末のlocalStorageのみに保存）', cfg.apiKey || '');
                if (apiKey === null) return;
                cfg = { endpoint, apiKey, model: cfg.model || 'gpt-4o-mini' };
                saveTranslatorApiConfig(cfg);
            }
            try {
                const translated = await translateViaCustomApi(data.pairs.map(p => p.source), cfg);
                data.pairs.forEach((p, idx) => { if (translated[idx]) p.target = translated[idx]; });
                setChapterTranslation(article, chapterId, data);
                if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
                render();
            } catch (err) {
                alert(err?.message || 'API翻訳に失敗しました');
            }
        };

        const tapLabel = document.createElement('label');
        tapLabel.className = 'bilingual-tap-toggle';
        const tapCheck = document.createElement('input');
        tapCheck.type = 'checkbox';
        tapCheck.checked = tapRevealMode;
        tapCheck.onchange = () => {
            tapRevealMode = tapCheck.checked;
            render();
        };
        tapLabel.append(tapCheck, document.createTextNode('タップで訳表示'));

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = '通常表示へ戻る';
        closeBtn.onclick = () => toggle(false);

        toolbar.append(unitSelect, pasteBtn, builtInBtn, apiBtn, tapLabel, closeBtn);
        pane.appendChild(toolbar);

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

            const tgtWrap = document.createElement('div');
            tgtWrap.className = 'bilingual-tgt-wrap';
            tgtWrap.onclick = () => tgtWrap.classList.add('is-revealed');

            const tgtInput = document.createElement('textarea');
            tgtInput.className = 'bilingual-tgt-input';
            tgtInput.placeholder = '訳を入力...';
            tgtInput.value = pair.target || '';
            tgtInput.onchange = async () => {
                data.pairs[idx].target = tgtInput.value;
                setChapterTranslation(article, chapterId, data);
                if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
            };

            tgtWrap.appendChild(tgtInput);
            row.append(srcDiv, tgtWrap);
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

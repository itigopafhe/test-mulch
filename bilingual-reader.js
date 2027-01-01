(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderBilingual = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const TRANSLATOR_API_SETTINGS_KEY = 'smart-reader-translator-api-v1';

    function splitSegmentsWithOffsets(text, unit = 'sentence', locale = 'en') {
        const raw = String(text ?? '').replace(/\r\n?/g, '\n');
        if (!raw.trim()) return [];

        if (unit === 'paragraph') {
            const segments = [];
            const re = /[^\n]+/g;
            let match;
            while ((match = re.exec(raw)) !== null) {
                const rawLine = match[0];
                const trimmed = rawLine.trim();
                if (!trimmed) continue;
                const leadOffset = rawLine.indexOf(trimmed);
                segments.push({
                    text: trimmed,
                    charOffset: match.index + Math.max(0, leadOffset)
                });
            }
            return segments;
        }

        if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
            try {
                const segmenter = new Intl.Segmenter(locale || 'en', { granularity: 'sentence' });
                const segments = [];
                for (const part of segmenter.segment(raw)) {
                    const rawSeg = String(part.segment || '');
                    const piece = rawSeg.trim();
                    if (!piece) continue;
                    const leadOffset = rawSeg.indexOf(piece);
                    segments.push({
                        text: piece,
                        charOffset: part.index + Math.max(0, leadOffset)
                    });
                }
                if (segments.length) return segments;
            } catch (_) {}
        }

        const fallbackParts = raw
            .split(/(?<=[.!?。！？])\s+|\n+/)
            .map(s => s.trim())
            .filter(Boolean);
        const segments = [];
        let cursor = 0;
        fallbackParts.forEach(piece => {
            const idx = raw.indexOf(piece, cursor);
            const charOffset = idx >= 0 ? idx : cursor;
            segments.push({ text: piece, charOffset });
            cursor = charOffset + piece.length;
        });
        return segments;
    }

    function splitSegments(text, unit = 'sentence', locale = 'en') {
        return splitSegmentsWithOffsets(text, unit, locale).map(item => item.text);
    }

    function computeSegmentCharOffsets(content, pairs) {
        const raw = String(content ?? '').replace(/\r\n?/g, '\n');
        const list = Array.isArray(pairs) ? pairs : [];
        const offsets = [];
        let cursor = 0;
        list.forEach(pair => {
            const src = String(pair?.source || '').trim();
            if (!src) {
                offsets.push(cursor);
                return;
            }
            let idx = raw.indexOf(src, cursor);
            if (idx >= 0) {
                offsets.push(idx);
                cursor = idx + src.length;
                return;
            }
            const prefix = src.slice(0, Math.min(24, src.length));
            idx = prefix ? raw.indexOf(prefix, cursor) : -1;
            if (idx >= 0) {
                offsets.push(idx);
                cursor = idx + prefix.length;
                return;
            }
            offsets.push(cursor);
        });
        return offsets;
    }

    function findClosestSegmentIndex(charOffsets, targetCharOffset) {
        if (!Array.isArray(charOffsets) || charOffsets.length === 0) return -1;
        const target = Number.isFinite(Number(targetCharOffset)) ? Number(targetCharOffset) : 0;
        let best = 0;
        for (let i = 0; i < charOffsets.length; i += 1) {
            if (charOffsets[i] <= target) {
                best = i;
            } else {
                break;
            }
        }
        return best;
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
    let lastSyncedAnchor = null;
    let scrollSyncToken = 0;
    const searchState = {
        query: '',
        target: 'both',
        wholeWord: false,
        caseSensitive: false,
        matches: [],
        currentIndex: -1
    };

    function getCurrentArticleAndChapter() {
        const article = typeof currentArticle !== 'undefined'
            ? currentArticle
            : (globalThis.currentArticle || null);
        if (!article) return { article: null, chapterId: null, content: '' };
        const chapterId = typeof getActiveChapterIdForItem === 'function'
            ? getActiveChapterIdForItem()
            : (typeof globalThis.getActiveChapterIdForItem === 'function' ? globalThis.getActiveChapterIdForItem() : null);
        const content = typeof getCurrentChapterContent === 'function'
            ? getCurrentChapterContent()
            : (typeof globalThis.getCurrentChapterContent === 'function'
                ? globalThis.getCurrentChapterContent()
                : String(article.content || ''));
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
        document.body?.classList?.toggle('bilingual-mode-active', !!active);
        const headerBtn = document.getElementById('bilingual-toggle-btn');
        if (headerBtn) {
            headerBtn.classList?.toggle('is-active', !!active);
            headerBtn.textContent = active ? '← 通常表示' : '対訳';
        }
        const mobileBtn = document.getElementById('mobile-bilingual-toggle-btn');
        if (mobileBtn) {
            mobileBtn.classList?.toggle('is-active', !!active);
            mobileBtn.textContent = active ? '← 通常' : '対訳';
        }
    }

    function syncSearchTargetUi() {
        if (typeof document === 'undefined') return;
        document.querySelectorAll('.bilingual-target-btn').forEach(btn => {
            const active = btn.dataset?.bilingualTarget === searchState.target;
            btn.classList?.toggle('is-active', active);
            btn.setAttribute?.('aria-pressed', active ? 'true' : 'false');
        });
    }

    function getElementOffsetInScrollContainer(element, container) {
        if (!element || !container) return { top: 0, height: 0 };
        if (typeof element.getBoundingClientRect === 'function' && typeof container.getBoundingClientRect === 'function') {
            const cRect = container.getBoundingClientRect();
            const eRect = element.getBoundingClientRect();
            if (cRect && eRect && (cRect.height > 0 || eRect.height > 0 || eRect.top !== 0 || cRect.top !== 0)) {
                return {
                    top: eRect.top - cRect.top + (Number(container.scrollTop) || 0),
                    height: Number(eRect.height) || Number(element.offsetHeight) || 0
                };
            }
        }
        return {
            top: Number(element.offsetTop) || 0,
            height: Number(element.offsetHeight) || 0
        };
    }

    function mapParagraphOffsets(paragraphs, content) {
        const raw = String(content ?? '').replace(/\r\n?/g, '\n');
        let cursor = 0;
        return paragraphs.map(p => {
            const text = String(p?.textContent || '').trim();
            if (!text) return { element: p, text: '', charOffset: cursor };
            let idx = raw.indexOf(text, cursor);
            if (idx < 0 && text.length > 24) {
                idx = raw.indexOf(text.slice(0, 24), cursor);
            }
            const charOffset = idx >= 0 ? idx : cursor;
            cursor = charOffset + text.length;
            return { element: p, text, charOffset };
        });
    }

    function captureTextDisplayAnchor(textDisplay, article, chapterId, content) {
        const chapterKey = getChapterKey(chapterId);
        const articleId = article?.id ?? null;
        if (!textDisplay) {
            return { articleId, chapterKey, charOffset: 0, segmentIndex: 0, scrollRatio: 0, textScrollTop: 0 };
        }
        const scrollTop = Number(textDisplay.scrollTop) || 0;
        if (lastSyncedAnchor
            && String(lastSyncedAnchor.articleId) === String(articleId)
            && lastSyncedAnchor.chapterKey === chapterKey
            && Number.isFinite(lastSyncedAnchor.textScrollTop)
            && Math.abs(scrollTop - lastSyncedAnchor.textScrollTop) <= 4) {
            return {
                ...lastSyncedAnchor,
                reuseSegmentIndex: Number.isInteger(lastSyncedAnchor.segmentIndex) ? lastSyncedAnchor.segmentIndex : undefined
            };
        }

        const maxScroll = Math.max(0, (Number(textDisplay.scrollHeight) || 0) - (Number(textDisplay.clientHeight) || 0));
        const scrollRatio = maxScroll > 0 ? Math.max(0, Math.min(1, scrollTop / maxScroll)) : 0;
        const paragraphs = Array.from(textDisplay.querySelectorAll?.('p') || []);
        if (!paragraphs.length) {
            const rawLen = String(content || '').length;
            return {
                articleId,
                chapterKey,
                charOffset: Math.round(rawLen * scrollRatio),
                scrollRatio,
                textScrollTop: scrollTop
            };
        }

        const mapped = mapParagraphOffsets(paragraphs, content);
        let activeIdx = 0;
        let activeMetrics = getElementOffsetInScrollContainer(mapped[0].element, textDisplay);
        for (let i = 0; i < mapped.length; i += 1) {
            const metrics = getElementOffsetInScrollContainer(mapped[i].element, textDisplay);
            if (metrics.top <= scrollTop + 8) {
                activeIdx = i;
                activeMetrics = metrics;
            } else {
                break;
            }
        }
        const entry = mapped[activeIdx];
        const intraRatio = activeMetrics.height > 0
            ? Math.max(0, Math.min(1, (scrollTop - activeMetrics.top) / activeMetrics.height))
            : 0;
        const charOffset = entry.charOffset + Math.round(entry.text.length * intraRatio);
        return {
            articleId,
            chapterKey,
            charOffset,
            scrollRatio,
            textScrollTop: scrollTop
        };
    }

    function captureBilingualAnchor(pane, article, chapterId) {
        const chapterKey = getChapterKey(chapterId);
        const articleId = article?.id ?? null;
        const rowsEl = pane?.querySelector?.('.bilingual-rows');
        if (!rowsEl) {
            return { articleId, chapterKey, charOffset: 0, segmentIndex: 0, scrollRatio: 0, bilingualScrollTop: 0 };
        }
        const scrollTop = Number(rowsEl.scrollTop) || 0;
        if (lastSyncedAnchor
            && String(lastSyncedAnchor.articleId) === String(articleId)
            && lastSyncedAnchor.chapterKey === chapterKey
            && Number.isFinite(lastSyncedAnchor.bilingualScrollTop)
            && Math.abs(scrollTop - lastSyncedAnchor.bilingualScrollTop) <= 4
            && Number.isFinite(lastSyncedAnchor.textScrollTop)) {
            return {
                ...lastSyncedAnchor,
                exactTextScrollTop: lastSyncedAnchor.textScrollTop
            };
        }

        const maxScroll = Math.max(0, (Number(rowsEl.scrollHeight) || 0) - (Number(rowsEl.clientHeight) || 0));
        const scrollRatio = maxScroll > 0 ? Math.max(0, Math.min(1, scrollTop / maxScroll)) : 0;
        const rows = Array.from(rowsEl.querySelectorAll?.('.bilingual-row') || []);
        if (!rows.length) {
            return { articleId, chapterKey, charOffset: 0, segmentIndex: 0, scrollRatio, bilingualScrollTop: scrollTop };
        }

        let activeRow = rows[0];
        let activeMetrics = getElementOffsetInScrollContainer(activeRow, rowsEl);
        for (let i = 0; i < rows.length; i += 1) {
            const metrics = getElementOffsetInScrollContainer(rows[i], rowsEl);
            if (metrics.top <= scrollTop + 8) {
                activeRow = rows[i];
                activeMetrics = metrics;
            } else {
                break;
            }
        }
        const segmentIndex = Number.parseInt(activeRow.dataset?.segmentIndex, 10) || 0;
        const baseOffset = Number.parseInt(activeRow.dataset?.charOffset, 10) || 0;
        const sourceText = String(activeRow.querySelector?.('.bilingual-src')?.textContent || '');
        const intraRatio = activeMetrics.height > 0
            ? Math.max(0, Math.min(1, (scrollTop - activeMetrics.top) / activeMetrics.height))
            : 0;
        const charOffset = baseOffset + Math.round(sourceText.length * intraRatio);
        return {
            articleId,
            chapterKey,
            segmentIndex,
            charOffset,
            sourceText,
            scrollRatio,
            bilingualScrollTop: scrollTop
        };
    }

    function scheduleScrollSync(callback) {
        const token = ++scrollSyncToken;
        const run = () => {
            if (token !== scrollSyncToken) return;
            callback();
        };
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(run);
        } else {
            setTimeout(run, 0);
        }
    }

    function applyBilingualScrollFromAnchor(anchor) {
        if (typeof document === 'undefined' || !anchor) return;
        const pane = document.getElementById('bilingual-reader-pane');
        const rowsEl = pane?.querySelector?.('.bilingual-rows');
        if (!rowsEl) return;
        const rows = Array.from(rowsEl.querySelectorAll?.('.bilingual-row') || []);
        if (!rows.length) return;

        let targetIdx = Number.isInteger(anchor.reuseSegmentIndex) && rows[anchor.reuseSegmentIndex]
            ? anchor.reuseSegmentIndex
            : findClosestSegmentIndex(
                rows.map(row => Number.parseInt(row.dataset?.charOffset, 10) || 0),
                anchor.charOffset
            );
        if (targetIdx < 0 || targetIdx >= rows.length) targetIdx = 0;
        const targetRow = rows[targetIdx];
        const maxScroll = Math.max(0, (Number(rowsEl.scrollHeight) || 0) - (Number(rowsEl.clientHeight) || 0));
        const metrics = getElementOffsetInScrollContainer(targetRow, rowsEl);

        if (maxScroll > 0) {
            rowsEl.scrollTop = Math.max(0, Math.min(maxScroll, metrics.top));
        } else if (typeof targetRow.scrollIntoView === 'function') {
            targetRow.scrollIntoView({ block: 'start' });
        }

        lastSyncedAnchor = {
            articleId: anchor.articleId ?? null,
            chapterKey: anchor.chapterKey || 'main',
            segmentIndex: targetIdx,
            charOffset: Number.parseInt(targetRow.dataset?.charOffset, 10) || anchor.charOffset || 0,
            textScrollTop: Number.isFinite(anchor.textScrollTop) ? anchor.textScrollTop : undefined,
            bilingualScrollTop: Number(rowsEl.scrollTop) || 0
        };
    }

    function applyTextDisplayScrollFromAnchor(anchor, content) {
        if (typeof document === 'undefined' || !anchor) return;
        const textDisplay = document.getElementById('text-display');
        if (!textDisplay) return;
        const maxScroll = Math.max(0, (Number(textDisplay.scrollHeight) || 0) - (Number(textDisplay.clientHeight) || 0));

        if (Number.isFinite(anchor.exactTextScrollTop)) {
            textDisplay.scrollTop = Math.max(0, Math.min(maxScroll, anchor.exactTextScrollTop));
        } else {
            const paragraphs = Array.from(textDisplay.querySelectorAll?.('p') || []);
            const mapped = mapParagraphOffsets(paragraphs, content);
            let targetEntry = null;
            if (mapped.length) {
                for (let i = 0; i < mapped.length; i += 1) {
                    if (mapped[i].charOffset <= anchor.charOffset) {
                        targetEntry = mapped[i];
                    } else {
                        break;
                    }
                }
                if (!targetEntry && anchor.sourceText) {
                    const prefix = anchor.sourceText.trim().slice(0, 24);
                    targetEntry = prefix ? mapped.find(entry => entry.text.includes(prefix)) : null;
                }
                if (!targetEntry) targetEntry = mapped[0];
            }

            if (targetEntry) {
                const metrics = getElementOffsetInScrollContainer(targetEntry.element, textDisplay);
                const intraChars = Math.max(0, anchor.charOffset - targetEntry.charOffset);
                const intraRatio = targetEntry.text.length > 0
                    ? Math.max(0, Math.min(1, intraChars / targetEntry.text.length))
                    : 0;
                const targetTop = metrics.top + Math.round(metrics.height * intraRatio);
                if (maxScroll > 0) {
                    textDisplay.scrollTop = Math.max(0, Math.min(maxScroll, targetTop));
                } else if (typeof targetEntry.element.scrollIntoView === 'function') {
                    targetEntry.element.scrollIntoView({ block: 'start' });
                }
            } else if (maxScroll > 0 && Number.isFinite(anchor.scrollRatio)) {
                textDisplay.scrollTop = Math.max(0, Math.min(maxScroll, maxScroll * Math.max(0, Math.min(1, anchor.scrollRatio))));
            }
        }

        if (typeof globalThis.updateProgress === 'function') {
            globalThis.updateProgress();
        }
        lastSyncedAnchor = {
            articleId: anchor.articleId ?? null,
            chapterKey: anchor.chapterKey || 'main',
            segmentIndex: anchor.segmentIndex,
            charOffset: anchor.charOffset || 0,
            textScrollTop: Number(textDisplay.scrollTop) || 0,
            bilingualScrollTop: Number.isFinite(anchor.bilingualScrollTop) ? anchor.bilingualScrollTop : undefined
        };
    }

    function isWordChar(ch) {
        return !!ch && /[\p{L}\p{M}\p{N}]/u.test(ch);
    }

    function checkWholeWord(text, index, length) {
        if (globalThis.SmartReaderLanguageProfile?.wholeWord) {
            return globalThis.SmartReaderLanguageProfile.wholeWord(text, index, length);
        }
        const before = index > 0 ? text[index - 1] : '';
        const after = index + length < text.length ? text[index + length] : '';
        return !isWordChar(before) && !isWordChar(after);
    }

    function findMatchesInText(text, query, wholeWord = false, caseSensitive = false) {
        const source = String(text ?? '');
        const needleRaw = String(query ?? '');
        if (!source || !needleRaw) return [];
        const haystack = caseSensitive ? source : source.toLocaleLowerCase();
        const needle = caseSensitive ? needleRaw : needleRaw.toLocaleLowerCase();
        const matches = [];
        let start = 0;
        while (start < haystack.length) {
            const index = haystack.indexOf(needle, start);
            if (index === -1) break;
            if (!wholeWord || checkWholeWord(source, index, needle.length)) {
                matches.push({ index, length: needle.length });
            }
            start = index + Math.max(needle.length, 1);
        }
        return matches;
    }

    function clearSearchHighlights(rootEl) {
        if (!rootEl) return;
        const marks = Array.from(rootEl.querySelectorAll?.('mark.search-highlight') || []);
        marks.forEach(mark => {
            const parent = mark.parentNode;
            if (!parent) return;
            const textNode = document.createTextNode(mark.textContent || '');
            parent.replaceChild(textNode, mark);
            if (typeof parent.normalize === 'function') parent.normalize();
        });
    }

    function updateSearchCountUi() {
        if (typeof document === 'undefined') return;
        const total = searchState.matches.length;
        const current = total > 0 && searchState.currentIndex >= 0 ? searchState.currentIndex + 1 : 0;
        const countEl = document.getElementById('search-count');
        if (countEl) {
            if ('innerText' in countEl) countEl.innerText = `${current} / ${total}`;
            countEl.textContent = `${current} / ${total}`;
        }
        const prevBtn = document.getElementById('search-prev-btn');
        const nextBtn = document.getElementById('search-next-btn');
        if (prevBtn) prevBtn.disabled = total === 0;
        if (nextBtn) nextBtn.disabled = total === 0;
    }

    function highlightCellTextNodes(cell, query, wholeWord, caseSensitive) {
        if (!cell) return [];
        const textContent = String(cell.textContent || '');
        const hits = findMatchesInText(textContent, query, wholeWord, caseSensitive);
        if (!hits.length) return [];

        const textNodes = [];
        const collectTextNodes = root => {
            const list = Array.from(root?.childNodes || []);
            list.forEach(child => {
                if (child.nodeType === 3) {
                    textNodes.push(child);
                } else if (child.childNodes && child.childNodes.length) {
                    collectTextNodes(child);
                }
            });
        };
        collectTextNodes(cell);

        const created = [];
        let offset = 0;
        textNodes.forEach(node => {
            const val = String(node.nodeValue || '');
            const start = offset;
            const end = start + val.length;
            offset = end;

            const relevant = hits.filter(hit => hit.index < end && hit.index + hit.length > start);
            if (!relevant.length) return;

            const fragment = document.createDocumentFragment();
            let cursor = 0;
            relevant.forEach(hit => {
                const from = Math.max(0, hit.index - start);
                const to = Math.min(val.length, hit.index + hit.length - start);
                if (from >= to) return;
                if (from > cursor) {
                    fragment.appendChild(document.createTextNode(val.slice(cursor, from)));
                }
                const mark = document.createElement('mark');
                mark.className = 'search-highlight';
                mark.textContent = val.slice(from, to);
                fragment.appendChild(mark);
                created.push(mark);
                cursor = to;
            });
            if (cursor < val.length) {
                fragment.appendChild(document.createTextNode(val.slice(cursor)));
            }
            if (typeof node.replaceWith === 'function') {
                node.replaceWith(fragment);
            } else if (node.parentNode) {
                node.parentNode.replaceChild(fragment, node);
            }
        });
        return created;
    }

    function getTargetCellSelector() {
        if (searchState.target === 'source') return '.bilingual-src';
        if (searchState.target === 'target') return '.bilingual-tgt-cell';
        return '.bilingual-src, .bilingual-tgt-cell';
    }

    function setActiveMatch(index, shouldScroll = true) {
        const matches = searchState.matches;
        if (!matches.length) {
            searchState.currentIndex = -1;
            updateSearchCountUi();
            return null;
        }
        matches.forEach(mark => mark.classList?.remove('is-current'));
        searchState.currentIndex = ((index % matches.length) + matches.length) % matches.length;
        const activeMark = matches[searchState.currentIndex];
        activeMark.classList?.add('is-current');
        const tgtCell = activeMark.closest?.('.bilingual-tgt-cell');
        if (tgtCell) tgtCell.classList?.add('is-revealed');
        if (shouldScroll) {
            const row = activeMark.closest?.('.bilingual-row');
            if (typeof activeMark.scrollIntoView === 'function') {
                activeMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } else if (row && typeof row.scrollIntoView === 'function') {
                row.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
        updateSearchCountUi();
        return activeMark;
    }

    function applySearchToRenderedPane({ preserveIndex = false, scrollToActive = false } = {}) {
        if (typeof document === 'undefined') return [];
        const pane = document.getElementById('bilingual-reader-pane');
        const rowsEl = pane?.querySelector?.('.bilingual-rows');
        if (!rowsEl) {
            searchState.matches = [];
            searchState.currentIndex = -1;
            updateSearchCountUi();
            return [];
        }
        clearSearchHighlights(rowsEl);
        const query = String(searchState.query || '').trim();
        if (!query) {
            searchState.matches = [];
            searchState.currentIndex = -1;
            updateSearchCountUi();
            return [];
        }

        const matches = [];
        const cells = Array.from(rowsEl.querySelectorAll?.(getTargetCellSelector()) || []);
        cells.forEach(cell => {
            if (cell.classList?.contains('is-editing') || cell.classList?.contains('is-empty')) return;
            const created = highlightCellTextNodes(cell, query, searchState.wholeWord, searchState.caseSensitive);
            created.forEach(mark => matches.push(mark));
        });

        searchState.matches = matches;
        if (!matches.length) {
            searchState.currentIndex = -1;
            updateSearchCountUi();
            return matches;
        }

        if (preserveIndex && searchState.currentIndex >= 0 && searchState.currentIndex < matches.length) {
            setActiveMatch(searchState.currentIndex, scrollToActive);
        } else {
            searchState.currentIndex = -1;
            updateSearchCountUi();
            if (scrollToActive) setActiveMatch(0, true);
        }
        return matches;
    }

    function search(query, options = {}) {
        searchState.query = String(query ?? '').trim();
        if (options.target && ['both', 'source', 'target'].includes(options.target)) {
            searchState.target = options.target;
            syncSearchTargetUi();
        }
        if (options.wholeWord !== undefined) searchState.wholeWord = !!options.wholeWord;
        if (options.caseSensitive !== undefined) searchState.caseSensitive = !!options.caseSensitive;
        searchState.currentIndex = -1;
        return applySearchToRenderedPane({ preserveIndex: false, scrollToActive: !!options.scrollToFirst });
    }

    function nextMatch() {
        if (!searchState.matches.length) return null;
        return setActiveMatch(searchState.currentIndex + 1, true);
    }

    function prevMatch() {
        if (!searchState.matches.length) return null;
        const targetIndex = searchState.currentIndex < 0
            ? searchState.matches.length - 1
            : searchState.currentIndex - 1;
        return setActiveMatch(targetIndex, true);
    }

    function clearSearch() {
        searchState.query = '';
        searchState.matches = [];
        searchState.currentIndex = -1;
        if (typeof document !== 'undefined') {
            const pane = document.getElementById('bilingual-reader-pane');
            clearSearchHighlights(pane);
        }
        updateSearchCountUi();
    }

    function setSearchTarget(target) {
        if (!['both', 'source', 'target'].includes(target)) return searchState.target;
        searchState.target = target;
        syncSearchTargetUi();
        if (isOpen && searchState.query) {
            applySearchToRenderedPane({ preserveIndex: false, scrollToActive: false });
        }
        return searchState.target;
    }

    function render(options = {}) {
        if (typeof document === 'undefined') return;
        const pane = document.getElementById('bilingual-reader-pane');
        const textDisplay = document.getElementById('text-display');
        if (!pane) return;

        const { article, chapterId, content } = getCurrentArticleAndChapter();
        const active = isOpen && !!article && article.renderMode !== 'pdf';
        syncToggleButtons(active);
        syncSearchTargetUi();

        if (!active) {
            clearSearchHighlights(pane);
            searchState.matches = [];
            searchState.currentIndex = -1;
            pane.hidden = true;
            if (textDisplay && article && article.renderMode !== 'pdf') textDisplay.style.display = '';
            return;
        }

        pane.hidden = false;
        if (textDisplay) textDisplay.style.display = 'none';

        const data = ensurePairsForCurrentChapter();
        const charOffsets = computeSegmentCharOffsets(content, data.pairs);
        const chapterKey = getChapterKey(chapterId);
        const articleKey = String(article?.id ?? '');
        const existingRowsEl = pane.querySelector?.('.bilingual-rows');
        const sameContext = pane.dataset?.bilingualArticleId === articleKey
            && pane.dataset?.bilingualChapterKey === chapterKey;
        const preserveScrollTop = options.preserveScrollTop !== undefined
            ? options.preserveScrollTop
            : (options.preserveScroll && sameContext && existingRowsEl ? Number(existingRowsEl.scrollTop) || 0 : null);
        if (pane.dataset) {
            pane.dataset.bilingualArticleId = articleKey;
            pane.dataset.bilingualChapterKey = chapterKey;
        }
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
            const anchor = captureBilingualAnchor(pane, article, chapterId);
            const joinedTarget = data.pairs.map(p => p.target).filter(Boolean).join('\n');
            const pairs = alignTranslations(content, joinedTarget, unitSelect.value, getLocaleForArticle(article));
            setChapterTranslation(article, chapterId, { unit: unitSelect.value, pairs });
            if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
            render({ syncBilingualAnchor: anchor });
        };

        const pasteBtn = document.createElement('button');
        pasteBtn.type = 'button';
        pasteBtn.className = 'bilingual-action-btn';
        pasteBtn.textContent = '訳文貼付';
        pasteBtn.onclick = () => openPasteAlignDialog();

        const tapBtn = document.createElement('button');
        tapBtn.type = 'button';
        tapBtn.className = `bilingual-action-btn ${tapRevealMode ? 'is-active' : ''}`.trim();
        tapBtn.textContent = tapRevealMode ? '隠す ON' : '訳を隠す';
        tapBtn.onclick = () => {
            const anchor = captureBilingualAnchor(pane, article, chapterId);
            tapRevealMode = !tapRevealMode;
            render({ syncBilingualAnchor: anchor });
        };

        rightGroup.append(unitSelect, pasteBtn, tapBtn);

        // Chrome Built-in Translator API が利用可能な環境でのみ自動翻訳ボタンを表示
        if (typeof self !== 'undefined' && typeof self.Translator?.create === 'function') {
            const builtInBtn = document.createElement('button');
            builtInBtn.type = 'button';
            builtInBtn.className = 'bilingual-action-btn';
            builtInBtn.textContent = '自動訳';
            builtInBtn.onclick = async () => {
                try {
                    const anchor = captureBilingualAnchor(pane, article, chapterId);
                    const translated = await translateViaBuiltInApi(data.pairs.map(p => p.source), getLocaleForArticle(article), 'ja');
                    data.pairs.forEach((p, idx) => { p.target = translated[idx] || p.target; });
                    setChapterTranslation(article, chapterId, data);
                    if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
                    render({ syncBilingualAnchor: anchor });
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

        const activeNotes = (Array.isArray(article?.notes) ? article.notes : [])
            .filter(n => {
                if (!n || typeof n.originalText !== 'string' || n.originalText.trim().length < 2) return false;
                if (n.chapterId !== undefined && n.chapterId !== null && n.chapterId !== ''
                    && String(n.chapterId) !== String(chapterId)) return false;
                return true;
            })
            .sort((a, b) => String(b.originalText || '').length - String(a.originalText || '').length);

        const applyNoteHighlightsToCell = (cell, sourceText) => {
            if (!activeNotes.length || !sourceText) {
                cell.textContent = sourceText;
                return;
            }
            const lower = sourceText.toLowerCase();
            const hits = [];
            activeNotes.forEach(note => {
                const needle = String(note.originalText).toLowerCase();
                if (!needle) return;
                let from = 0;
                while (from <= lower.length - needle.length) {
                    const idx = lower.indexOf(needle, from);
                    if (idx < 0) break;
                    const end = idx + needle.length;
                    if (!hits.some(h => idx < h.end && h.start < end)) {
                        hits.push({ start: idx, end, note });
                    }
                    from = end;
                }
            });
            if (!hits.length) {
                cell.textContent = sourceText;
                return;
            }
            hits.sort((a, b) => a.start - b.start);
            const frag = document.createDocumentFragment();
            let cursor = 0;
            hits.forEach(h => {
                if (h.start > cursor) frag.appendChild(document.createTextNode(sourceText.slice(cursor, h.start)));
                const span = document.createElement('span');
                span.className = 'note-highlight';
                if (h.note.id !== undefined && h.note.id !== null) span.dataset.jumpId = String(h.note.id);
                span.dataset.type = 'note';
                span.textContent = sourceText.slice(h.start, h.end);
                frag.appendChild(span);
                cursor = h.end;
            });
            if (cursor < sourceText.length) frag.appendChild(document.createTextNode(sourceText.slice(cursor)));
            cell.appendChild(frag);
        };

        data.pairs.forEach((pair, idx) => {
            const row = document.createElement('div');
            row.className = 'bilingual-row';
            row.dataset.segmentIndex = String(idx);
            row.dataset.charOffset = String(charOffsets[idx] ?? 0);

            const srcDiv = document.createElement('div');
            srcDiv.className = 'bilingual-src';
            applyNoteHighlightsToCell(srcDiv, String(pair.source || ''));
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
                    if (searchState.query) {
                        applySearchToRenderedPane({ preserveIndex: true, scrollToActive: false });
                    }
                };
                input.addEventListener('blur', () => { void commit(); });
                tgtCell.replaceChildren(input);
                input.focus();
            };

            tgtCell.addEventListener('click', () => {
                if (tapRevealMode && !tgtCell.classList.contains('is-empty') && !tgtCell.classList.contains('is-revealed')) {
                    tgtCell.classList.add('is-revealed');
                    return;
                }
                openEditor();
            });

            row.append(srcDiv, tgtCell);
            rows.appendChild(row);
        });

        pane.appendChild(rows);

        if (globalThis.SmartReaderVocabularyHighlights?.apply && Array.isArray(article?.words) && article.words.length) {
            globalThis.SmartReaderVocabularyHighlights.apply(rows, article.words, chapterId, {
                selector: '.bilingual-src',
                isChinese: !!globalThis.SmartReaderChinese?.isChinese?.(article),
                getSurfaceText: typeof globalThis.getVocabularyWordSurfaceText === 'function' ? globalThis.getVocabularyWordSurfaceText : undefined,
                hasWordId: typeof globalThis.hasGlobalWordId === 'function' ? globalThis.hasGlobalWordId : undefined
            });
        }
        if (typeof globalThis.syncReaderVocabHighlightModeUI === 'function') {
            globalThis.syncReaderVocabHighlightModeUI();
        }

        const activeQuery = String(document.getElementById('reader-search-input')?.value || searchState.query || '').trim();
        if (activeQuery && !options.skipSearch) {
            searchState.query = activeQuery;
            const wholeWordEl = document.getElementById('search-whole-word');
            const caseSensitiveEl = document.getElementById('search-case-sensitive');
            if (wholeWordEl) searchState.wholeWord = !!wholeWordEl.checked;
            if (caseSensitiveEl) searchState.caseSensitive = !!caseSensitiveEl.checked;
            applySearchToRenderedPane({ preserveIndex: true, scrollToActive: false });
        }

        if (Number.isFinite(preserveScrollTop)) {
            rows.scrollTop = preserveScrollTop;
            scheduleScrollSync(() => {
                const latestRows = pane.querySelector?.('.bilingual-rows');
                if (latestRows) latestRows.scrollTop = preserveScrollTop;
            });
        } else if (options.syncBilingualAnchor) {
            scheduleScrollSync(() => applyBilingualScrollFromAnchor(options.syncBilingualAnchor));
        }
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
        const { article, chapterId, content } = getCurrentArticleAndChapter();
        if (!article || article.renderMode === 'pdf') {
            isOpen = false;
            lastSyncedAnchor = null;
            render();
            return false;
        }
        const nextOpen = force !== undefined ? !!force : !isOpen;
        if (nextOpen === isOpen) return isOpen;

        const textDisplay = typeof document !== 'undefined' ? document.getElementById('text-display') : null;
        const pane = typeof document !== 'undefined' ? document.getElementById('bilingual-reader-pane') : null;

        if (nextOpen) {
            const anchor = captureTextDisplayAnchor(textDisplay, article, chapterId, content);
            isOpen = true;
            render({ syncBilingualAnchor: anchor });
        } else {
            const anchor = captureBilingualAnchor(pane, article, chapterId);
            isOpen = false;
            render();
            if (typeof globalThis.syncReaderSearchAfterBilingualExit === 'function') {
                globalThis.syncReaderSearchAfterBilingualExit();
            }
            scheduleScrollSync(() => applyTextDisplayScrollFromAnchor(anchor, content));
        }
        return isOpen;
    }

    function syncAfterReaderRender() {
        if (isOpen) render({ preserveScroll: true });
    }

    return Object.freeze({
        TRANSLATOR_API_SETTINGS_KEY,
        splitSegments,
        splitSegmentsWithOffsets,
        computeSegmentCharOffsets,
        findClosestSegmentIndex,
        findMatchesInText,
        alignTranslations,
        getChapterKey,
        getChapterTranslation,
        setChapterTranslation,
        readTranslatorApiConfig,
        saveTranslatorApiConfig,
        toggle,
        render,
        syncAfterReaderRender,
        search,
        nextMatch,
        prevMatch,
        clearSearch,
        setSearchTarget,
        getSearchState: () => ({
            query: searchState.query,
            target: searchState.target,
            wholeWord: searchState.wholeWord,
            caseSensitive: searchState.caseSensitive,
            total: searchState.matches.length,
            currentIndex: searchState.currentIndex
        }),
        getLastSyncedAnchor: () => (lastSyncedAnchor ? { ...lastSyncedAnchor } : null),
        isOpen: () => isOpen
    });
});

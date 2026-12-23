(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderPdfViewer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    function clamp01(value) {
        const num = Number(value);
        if (!Number.isFinite(num)) return 0;
        const clamped = Math.max(0, Math.min(1, num));
        return Math.round(clamped * 100000) / 100000;
    }

    function normalizeRect(clientRect, containerRect) {
        if (!clientRect || !containerRect || !containerRect.width || !containerRect.height) {
            return { x: 0, y: 0, w: 0, h: 0 };
        }
        const x = clamp01((clientRect.left - containerRect.left) / containerRect.width);
        const y = clamp01((clientRect.top - containerRect.top) / containerRect.height);
        const right = clamp01((clientRect.right - containerRect.left) / containerRect.width);
        const bottom = clamp01((clientRect.bottom - containerRect.top) / containerRect.height);
        return {
            x,
            y,
            w: clamp01(Math.max(0, right - x)),
            h: clamp01(Math.max(0, bottom - y))
        };
    }

    function denormalizeRect(normRect, width, height) {
        const r = normRect || {};
        const w = Number(width) || 0;
        const h = Number(height) || 0;
        return {
            left: clamp01(r.x) * w,
            top: clamp01(r.y) * h,
            width: clamp01(r.w) * w,
            height: clamp01(r.h) * h
        };
    }

    function createPdfAnchor(options = {}) {
        const kind = options.kind === 'pdf-text' ? 'pdf-text' : 'pdf-rect';
        const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
        const rects = (Array.isArray(options.rects) ? options.rects : [])
            .filter(r => r && Number.isFinite(Number(r.w)) && Number.isFinite(Number(r.h)))
            .map(r => ({
                x: clamp01(r.x),
                y: clamp01(r.y),
                w: clamp01(r.w),
                h: clamp01(r.h)
            }))
            .filter(r => r.w > 0 && r.h > 0);
        const anchor = {
            kind,
            page,
            rects,
            selectedText: String(options.selectedText || '').trim()
        };
        if (options.color) anchor.color = String(options.color);
        return anchor;
    }

    function isPdfAnchor(anchor) {
        return !!anchor && typeof anchor === 'object'
            && (anchor.kind === 'pdf-text' || anchor.kind === 'pdf-rect')
            && Number.isFinite(Number(anchor.page));
    }

    function resolvePdfPageAnnotations(article, pageNumber) {
        const page = Number.parseInt(pageNumber, 10);
        if (!article || !Number.isFinite(page)) return [];
        const items = [];

        const pushIfMatching = (collection, type) => {
            if (!Array.isArray(collection)) return;
            collection.forEach((entry, sourceIndex) => {
                if (!entry || !isPdfAnchor(entry.anchor)) return;
                if (Number(entry.anchor.page) !== page) return;
                const status = type === 'word' && entry.status === 'pending' ? 'pending' : 'registered';
                items.push({
                    id: entry.id ?? null,
                    sourceIndex,
                    type,
                    status,
                    color: entry.anchor.color || (status === 'pending' ? 'amber' : type === 'note' ? 'green' : type === 'question' ? 'purple' : 'blue'),
                    label: String(entry.word || entry.originalText || entry.question || entry.anchor.selectedText || '').trim(),
                    rects: Array.isArray(entry.anchor.rects) ? entry.anchor.rects : [],
                    item: entry
                });
            });
        };

        pushIfMatching(article.words, 'word');
        pushIfMatching(article.notes, 'note');
        pushIfMatching(article.questions, 'question');
        return items;
    }

    function classifyPointerInteraction(event, toolMode = 'select') {
        const pointerType = String(event?.pointerType || 'mouse').toLowerCase();
        const isDrawTool = toolMode === 'draw-modal' || toolMode === 'draw-pending';
        if (pointerType === 'pen') return 'draw';
        if (pointerType === 'touch') return isDrawTool ? 'draw' : 'scroll';
        return isDrawTool ? 'draw' : 'select';
    }

    function relinkPdfMetadata(article, newSha256, fileMeta = {}) {
        if (!article || typeof article !== 'object') throw new Error('Article is required');
        if (!newSha256 || typeof newSha256 !== 'string') throw new Error('SHA-256 is required');
        const prev = article.pdfMeta && typeof article.pdfMeta === 'object' ? article.pdfMeta : {};
        article.renderMode = 'pdf';
        article.pdfMeta = {
            ...prev,
            sha256: newSha256,
            fileName: String(fileMeta.fileName || prev.fileName || article.name || 'document.pdf'),
            fileSize: Number(fileMeta.fileSize ?? prev.fileSize ?? 0),
            pageCount: Number(fileMeta.pageCount ?? prev.pageCount ?? 0),
            hasTextLayer: fileMeta.hasTextLayer !== undefined ? !!fileMeta.hasTextLayer : !!prev.hasTextLayer,
            lastPage: Math.max(1, Number(prev.lastPage || 1))
        };
        article.updatedAt = Date.now();
        return article.pdfMeta;
    }

    // --- Runtime UI State & Rendering ---
    const state = {
        article: null,
        pdfDoc: null,
        currentPage: 1,
        numPages: 0,
        spreadMode: 1,
        zoom: 1,
        toolMode: 'select', // 'select' | 'draw-modal' | 'draw-pending'
        flashTarget: null,
        renderToken: 0,
        isFullscreen: false,
        pageTextCache: new Map(),
        searchState: {
            query: '',
            options: { wholeWord: false, caseSensitive: false },
            matches: [],
            currentIndex: -1
        }
    };

    function getContainer() {
        return typeof document !== 'undefined' ? document.getElementById('pdf-reader-container') : null;
    }

    function normalizePdfSelectedText(rawText) {
        let text = String(rawText || '');
        if (!text) return '';
        text = text.replace(/([A-Za-z\u00C0-\u024F])-\s*[\r\n]+\s*([A-Za-z\u00C0-\u024F])/g, '$1$2');
        text = text.replace(/([\u3000-\u303F\u3040-\u30FF\u4E00-\u9FFF\uFF00-\uFFEF])\s*[\r\n]+\s*([\u3000-\u303F\u3040-\u30FF\u4E00-\u9FFF\uFF00-\uFFEF])/g, '$1$2');
        text = text.replace(/\r?\n+/g, ' ');
        text = text.replace(/[ \t\f\v]+/g, ' ');
        return text.trim();
    }

    function isWordCharFallback(char) {
        return !!char && /[\p{L}\p{M}\p{N}]/u.test(char);
    }

    function matchesWholeWord(text, index, length) {
        if (typeof globalThis !== 'undefined' && typeof globalThis.SmartReaderLanguageProfile?.wholeWord === 'function') {
            return globalThis.SmartReaderLanguageProfile.wholeWord(text, index, length);
        }
        const before = index > 0 ? text[index - 1] : '';
        const after = index + length < text.length ? text[index + length] : '';
        return !isWordCharFallback(before) && !isWordCharFallback(after);
    }

    function findMatchesInText(text, query, options = {}) {
        const source = String(text || '');
        const rawNeedle = String(query || '').trim();
        if (!source || !rawNeedle) return [];
        const caseSensitive = !!options.caseSensitive;
        const wholeWord = !!options.wholeWord;
        const haystack = caseSensitive ? source : source.toLocaleLowerCase();
        const needle = caseSensitive ? rawNeedle : rawNeedle.toLocaleLowerCase();
        const matches = [];
        let start = 0;
        while (start < haystack.length) {
            const index = haystack.indexOf(needle, start);
            if (index === -1) break;
            if (!wholeWord || matchesWholeWord(source, index, needle.length)) {
                matches.push({
                    index,
                    length: needle.length,
                    text: source.slice(index, index + needle.length)
                });
            }
            start = index + Math.max(needle.length, 1);
        }
        return matches;
    }

    function buildPageTextIndex(items) {
        const list = Array.isArray(items) ? items : [];
        let fullText = '';
        const spans = [];
        let prevEndedWithSpace = true;
        list.forEach((item, itemIndex) => {
            const str = typeof item === 'string' ? item : String(item?.str || '');
            if (!str) return;
            const startsWithSpace = /^\s/.test(str);
            if (fullText.length > 0 && !prevEndedWithSpace && !startsWithSpace) {
                fullText += ' ';
            }
            const start = fullText.length;
            fullText += str;
            const end = fullText.length;
            spans.push({ start, end, str, itemIndex });
            prevEndedWithSpace = /\s$/.test(str) || !!item?.hasEOL;
            if (item?.hasEOL && !/\s$/.test(fullText)) {
                fullText += ' ';
                prevEndedWithSpace = true;
            }
        });
        return { fullText, spans };
    }

    function getAssetsStore() {
        return typeof globalThis !== 'undefined' ? globalThis.SmartReaderStorage?.getDefaultAssetsStore?.() : null;
    }

    function updateSelectionCaptureForPdf(pageNumber, text, rects) {
        const clean = normalizePdfSelectedText(text);
        const anchor = createPdfAnchor({
            kind: 'pdf-text',
            page: pageNumber,
            rects,
            selectedText: clean
        });
        if (typeof globalThis !== 'undefined') {
            globalThis.selectedText = clean;
            globalThis.selectedReaderCapture = {
                context: clean || `PDF p.${pageNumber}`,
                anchor
            };
            globalThis.readerSelectionSuppressUntil = Date.now() + 500;
        }
        return anchor;
    }

    function mergeTextRects(clientRects, containerRect) {
        const normalized = Array.from(clientRects || [])
            .map(r => normalizeRect(r, containerRect))
            .filter(r => r.w > 0.002 && r.h > 0.002);
        return normalized.slice(0, 40);
    }

    async function loadPdfDocumentFromArrayBuffer(arrayBuffer) {
        if (typeof pdfjsLib === 'undefined') {
            throw new Error('PDF.js が利用できません。');
        }
        return await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    }

    async function inspectPdfBuffer(arrayBuffer) {
        const pdfDoc = await loadPdfDocumentFromArrayBuffer(arrayBuffer);
        try {
            let hasTextLayer = false;
            const checkPages = Math.min(3, pdfDoc.numPages || 0);
            for (let p = 1; p <= checkPages; p += 1) {
                try {
                    const page = await pdfDoc.getPage(p);
                    const tc = await page.getTextContent();
                    if (tc && Array.isArray(tc.items) && tc.items.some(it => String(it.str || '').trim())) {
                        hasTextLayer = true;
                        break;
                    }
                } catch (_) {}
            }
            return { pageCount: pdfDoc.numPages || 0, hasTextLayer };
        } finally {
            try { await pdfDoc?.destroy?.(); } catch (_) {}
        }
    }

    function computeFitScale(stageWidth, stageHeight, pageWidth, pageHeight, spreadMode = 1) {
        const cols = spreadMode === 2 ? 2 : 1;
        const padX = cols === 2 ? 28 : 16;
        const padY = 16;
        const availW = Math.max(160, (Number(stageWidth) || 0) - padX);
        const availH = Math.max(160, (Number(stageHeight) || 0) - padY);
        const targetW = cols === 2 ? Math.floor(availW / 2) : availW;
        const widthScale = targetW / Math.max(1, Number(pageWidth) || 1);
        const heightScale = availH / Math.max(1, Number(pageHeight) || 1);
        return Math.min(2.0, widthScale, heightScale);
    }

    function clearToolbarAndStage(container) {
        if (!container) return;
        container.replaceChildren();
    }

    function buildToolbar(container) {
        const bar = document.createElement('div');
        bar.className = 'pdf-toolbar';

        const row1 = document.createElement('div');
        row1.className = 'pdf-toolbar-row pdf-toolbar-row--primary';

        const navGroup = document.createElement('div');
        navGroup.className = 'pdf-toolbar-group';
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.textContent = '‹';
        prevBtn.title = '前のページ';
        prevBtn.onclick = () => goToPage(state.currentPage - state.spreadMode);

        const pageInput = document.createElement('input');
        pageInput.type = 'number';
        pageInput.min = '1';
        pageInput.max = String(Math.max(1, state.numPages));
        pageInput.value = String(state.currentPage);
        pageInput.className = 'pdf-page-input';
        pageInput.setAttribute('aria-label', 'ページ番号');
        pageInput.onchange = () => goToPage(Number.parseInt(pageInput.value, 10) || 1);

        const totalSpan = document.createElement('span');
        totalSpan.className = 'pdf-page-total';
        totalSpan.textContent = `/ ${state.numPages || 1}`;

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.textContent = '›';
        nextBtn.title = '次のページ';
        nextBtn.onclick = () => goToPage(state.currentPage + state.spreadMode);
        navGroup.append(prevBtn, pageInput, totalSpan, nextBtn);

        const viewGroup = document.createElement('div');
        viewGroup.className = 'pdf-toolbar-group';
        const spreadBtn = document.createElement('button');
        spreadBtn.type = 'button';
        const spreadCount = document.createElement('span');
        spreadCount.className = 'pdf-spread-count';
        spreadCount.textContent = state.spreadMode === 2 ? '2枚' : '1枚';
        const spreadSuffix = document.createElement('span');
        spreadSuffix.className = 'pdf-spread-suffix';
        spreadSuffix.textContent = '表示';
        spreadBtn.append(spreadCount, spreadSuffix);
        spreadBtn.classList.toggle('is-active', state.spreadMode === 2);
        spreadBtn.onclick = () => setSpreadMode(state.spreadMode === 2 ? 1 : 2);

        const zoomOut = document.createElement('button');
        zoomOut.type = 'button';
        zoomOut.textContent = '−';
        zoomOut.onclick = () => setZoom(Math.max(0.6, Math.round((state.zoom - 0.15) * 100) / 100));

        const zoomLabel = document.createElement('span');
        zoomLabel.className = 'pdf-zoom-label';
        zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;

        const zoomIn = document.createElement('button');
        zoomIn.type = 'button';
        zoomIn.textContent = '＋';
        zoomIn.onclick = () => setZoom(Math.min(2.5, Math.round((state.zoom + 0.15) * 100) / 100));

        const fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.textContent = state.isFullscreen ? '縮小' : '全画面';
        fsBtn.classList.toggle('is-active', state.isFullscreen);
        fsBtn.onclick = () => toggleFullscreen();
        viewGroup.append(spreadBtn, zoomOut, zoomLabel, zoomIn, fsBtn);
        row1.append(navGroup, viewGroup);

        const row2 = document.createElement('div');
        row2.className = 'pdf-toolbar-row pdf-toolbar-row--tools';
        const toolGroup = document.createElement('div');
        toolGroup.className = 'pdf-toolbar-group';
        [
            ['select', '選択'],
            ['draw-modal', '単語登録'],
            ['draw-pending', '仮マーク']
        ].forEach(([mode, label]) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.dataset.pdfTool = mode;
            btn.textContent = label;
            btn.classList.toggle('is-active', state.toolMode === mode);
            btn.onclick = () => setToolMode(mode);
            toolGroup.appendChild(btn);
        });
        row2.appendChild(toolGroup);
        if (state.article?.pdfMeta?.hasTextLayer === false) {
            const imageBadge = document.createElement('span');
            imageBadge.className = 'pdf-image-badge';
            imageBadge.textContent = '画像PDF';
            imageBadge.title = 'テキスト層がない画像PDFのため、テキスト選択・検索は利用できません';
            row2.appendChild(imageBadge);
        }

        bar.append(row1, row2);
        container.appendChild(bar);
    }

    function renderAnnotationOverlay(overlayEl, pageNumber) {
        if (!overlayEl || !state.article) return;
        overlayEl.querySelectorAll('.pdf-annotation-rect').forEach(el => el.remove());
        const annotations = resolvePdfPageAnnotations(state.article, pageNumber);
        annotations.forEach(ann => {
            ann.rects.forEach(rect => {
                const box = document.createElement('div');
                box.className = `pdf-annotation-rect pdf-annotation-rect--${ann.type} pdf-annotation-rect--${ann.status}`;
                if (state.flashTarget && String(state.flashTarget.id) === String(ann.id) && state.flashTarget.type === ann.type) {
                    box.classList.add('is-flashing');
                }
                box.style.left = `${rect.x * 100}%`;
                box.style.top = `${rect.y * 100}%`;
                box.style.width = `${rect.w * 100}%`;
                box.style.height = `${rect.h * 100}%`;
                box.title = ann.label || '注釈';
                box.dataset.jumpId = ann.id !== null ? String(ann.id) : '';
                box.dataset.type = ann.type;
                box.addEventListener('click', ev => {
                    ev.stopPropagation();
                    if (typeof globalThis.jumpToResult === 'function') {
                        globalThis.jumpToResult(ann.id, ann.type, ann.sourceIndex);
                    }
                });
                overlayEl.appendChild(box);
            });
        });
    }

    function attachOverlayInteraction(pageSlot, overlayEl, pageNumber) {
        let drawing = null;
        let previewEl = null;

        pageSlot.addEventListener('pointerdown', event => {
            if (event.target?.closest?.('.pdf-annotation-rect')) return;
            const kind = classifyPointerInteraction(event, state.toolMode);
            if (kind !== 'draw') return;
            event.preventDefault();
            pageSlot.setPointerCapture?.(event.pointerId);
            const rect = overlayEl.getBoundingClientRect();
            drawing = {
                pointerId: event.pointerId,
                pointerType: event.pointerType,
                containerRect: rect,
                startX: event.clientX,
                startY: event.clientY
            };
            previewEl = document.createElement('div');
            previewEl.className = 'pdf-annotation-preview';
            overlayEl.appendChild(previewEl);
        });

        pageSlot.addEventListener('pointermove', event => {
            if (!drawing || drawing.pointerId !== event.pointerId || !previewEl) return;
            event.preventDefault();
            const r = normalizeRect({
                left: Math.min(drawing.startX, event.clientX),
                top: Math.min(drawing.startY, event.clientY),
                right: Math.max(drawing.startX, event.clientX),
                bottom: Math.max(drawing.startY, event.clientY)
            }, drawing.containerRect);
            previewEl.style.left = `${r.x * 100}%`;
            previewEl.style.top = `${r.y * 100}%`;
            previewEl.style.width = `${r.w * 100}%`;
            previewEl.style.height = `${r.h * 100}%`;
        });

        const finishDraw = async (event, cancelled) => {
            if (!drawing || drawing.pointerId !== event.pointerId) return;
            const currentDraw = drawing;
            drawing = null;
            previewEl?.remove();
            previewEl = null;
            if (cancelled) return;

            const norm = normalizeRect({
                left: Math.min(currentDraw.startX, event.clientX),
                top: Math.min(currentDraw.startY, event.clientY),
                right: Math.max(currentDraw.startX, event.clientX),
                bottom: Math.max(currentDraw.startY, event.clientY)
            }, currentDraw.containerRect);
            if (norm.w < 0.01 || norm.h < 0.01) return;

            const anchor = createPdfAnchor({
                kind: 'pdf-rect',
                page: pageNumber,
                rects: [norm],
                selectedText: `PDF p.${pageNumber}`,
                color: state.toolMode === 'draw-pending' ? 'amber' : 'yellow'
            });

            const instantPending = state.toolMode === 'draw-pending'
                || (currentDraw.pointerType === 'pen' && state.toolMode === 'select');
            if (instantPending && typeof globalThis.quickAddPendingMarker === 'function') {
                await globalThis.quickAddPendingMarker({
                    word: `PDF p.${pageNumber}`,
                    context: `PDF p.${pageNumber}`,
                    anchor
                });
                return;
            }
            if (typeof globalThis !== 'undefined') {
                globalThis.selectedText = '';
                globalThis.selectedReaderCapture = { context: `PDF p.${pageNumber}`, anchor };
            }
            if (typeof globalThis.openUnifiedModal === 'function') {
                globalThis.openUnifiedModal();
            }
        };

        pageSlot.addEventListener('pointerup', e => { void finishDraw(e, false); });
        pageSlot.addEventListener('pointercancel', e => { void finishDraw(e, true); });

        // Stabilized text layer selection capture across desktop & mobile
        pageSlot.addEventListener('mouseup', () => {
            captureTextLayerSelection(pageSlot);
        });
        pageSlot.addEventListener('touchend', () => {
            if (typeof setTimeout === 'function') {
                setTimeout(() => captureTextLayerSelection(pageSlot), 0);
            } else {
                captureTextLayerSelection(pageSlot);
            }
        }, { passive: true });
    }

    function captureTextLayerSelection(preferredPageSlot = null) {
        if (state.toolMode !== 'select') return null;
        const container = getContainer();
        if (!container || container.hidden) return null;
        const selection = globalThis.getSelection?.();
        if (!selection || !selection.rangeCount || selection.isCollapsed) return null;
        const range = selection.getRangeAt(0);
        const common = range.commonAncestorContainer;
        const commonEl = common?.nodeType === 1 ? common : common?.parentElement;
        const textLayer = commonEl?.closest?.('.pdf-text-layer');
        const pageSlot = preferredPageSlot || textLayer?.closest?.('.pdf-page-slot') || commonEl?.closest?.('.pdf-page-slot');
        if (!pageSlot || !container.contains(pageSlot)) return null;
        if (!pageSlot.contains(range.commonAncestorContainer)) return null;
        const text = normalizePdfSelectedText(selection.toString());
        if (!text) return null;
        const pageNumber = Number.parseInt(pageSlot.dataset?.pageNumber, 10) || state.currentPage;
        const clientRects = typeof range.getClientRects === 'function' ? range.getClientRects() : [];
        const slotRect = typeof pageSlot.getBoundingClientRect === 'function' ? pageSlot.getBoundingClientRect() : null;
        const rects = slotRect ? mergeTextRects(clientRects, slotRect) : [];
        return updateSelectionCaptureForPdf(pageNumber, text, rects);
    }

    let selectionChangeTimer = null;
    let selectionChangeBound = false;

    function handlePdfSelectionChange() {
        if (state.toolMode !== 'select' || !state.pdfDoc) return;
        if (typeof setTimeout !== 'function') return;
        clearTimeout(selectionChangeTimer);
        selectionChangeTimer = setTimeout(() => {
            selectionChangeTimer = null;
            captureTextLayerSelection();
        }, 120);
    }

    function bindSelectionCapture() {
        if (selectionChangeBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
        document.addEventListener('selectionchange', handlePdfSelectionChange);
        selectionChangeBound = true;
    }

    function unbindSelectionCapture() {
        clearTimeout(selectionChangeTimer);
        selectionChangeTimer = null;
        if (!selectionChangeBound || typeof document === 'undefined' || typeof document.removeEventListener !== 'function') return;
        document.removeEventListener('selectionchange', handlePdfSelectionChange);
        selectionChangeBound = false;
    }

    async function renderSinglePdfPage(stageEl, pageNumber, token) {
        const page = await state.pdfDoc.getPage(pageNumber);
        if (token !== state.renderToken) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const containerEl = getContainer();
        const rawW = stageEl.clientWidth || containerEl?.clientWidth || 360;
        const rawH = stageEl.clientHeight || Math.max(260, (containerEl?.clientHeight || 560) - 96);
        const fitScale = computeFitScale(rawW, rawH, baseViewport.width, baseViewport.height, state.spreadMode);
        const scale = fitScale * state.zoom;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(2, globalThis.devicePixelRatio || 1);

        const pageSlot = document.createElement('div');
        pageSlot.className = 'pdf-page-slot';
        pageSlot.dataset.pageNumber = String(pageNumber);
        pageSlot.dataset.toolMode = state.toolMode === 'select' ? 'select' : 'draw';
        pageSlot.style.width = `${Math.floor(viewport.width)}px`;
        pageSlot.style.height = `${Math.floor(viewport.height)}px`;

        const canvas = document.createElement('canvas');
        canvas.className = 'pdf-page-canvas';
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        const textLayer = document.createElement('div');
        textLayer.className = 'pdf-text-layer textLayer';
        textLayer.style.width = `${Math.floor(viewport.width)}px`;
        textLayer.style.height = `${Math.floor(viewport.height)}px`;

        const overlayLayer = document.createElement('div');
        overlayLayer.className = 'pdf-annotation-layer';
        if (state.toolMode !== 'select') overlayLayer.classList.add('is-draw-active');

        pageSlot.append(canvas, textLayer, overlayLayer);
        stageEl.appendChild(pageSlot);

        await page.render({ canvasContext: ctx, viewport }).promise;
        if (token !== state.renderToken) return;

        try {
            const textContent = await page.getTextContent();
            if (!state.pageTextCache.has(pageNumber)) {
                state.pageTextCache.set(pageNumber, buildPageTextIndex(textContent?.items));
            }
            if (typeof pdfjsLib.renderTextLayer === 'function') {
                const task = pdfjsLib.renderTextLayer({
                    textContentSource: textContent,
                    container: textLayer,
                    viewport,
                    textDivs: []
                });
                if (task?.promise) await task.promise;
            }
        } catch (_) {}

        renderAnnotationOverlay(overlayLayer, pageNumber);
        applySearchHighlightsToPage(pageSlot, pageNumber);
        attachOverlayInteraction(pageSlot, overlayLayer, pageNumber);
    }

    async function renderPages() {
        const container = getContainer();
        if (!container || !state.pdfDoc) return;
        const token = ++state.renderToken;
        clearToolbarAndStage(container);
        buildToolbar(container);

        const stage = document.createElement('div');
        stage.className = `pdf-stage ${state.spreadMode === 2 ? 'is-spread' : 'is-single'}${state.zoom > 1 ? ' is-zoomed' : ''}`;
        container.appendChild(stage);

        // Touch horizontal swipe for page navigation (disabled when drawing or zoomed/panning)
        let swipeStart = null;
        stage.addEventListener('touchstart', e => {
            if (state.toolMode !== 'select' || state.zoom > 1 || e.touches.length !== 1) return;
            swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }, { passive: true });
        stage.addEventListener('touchend', e => {
            if (!swipeStart || state.toolMode !== 'select' || state.zoom > 1 || !e.changedTouches.length) return;
            const dx = e.changedTouches[0].clientX - swipeStart.x;
            const dy = e.changedTouches[0].clientY - swipeStart.y;
            swipeStart = null;
            if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                goToPage(dx < 0 ? state.currentPage + state.spreadMode : state.currentPage - state.spreadMode);
            }
        }, { passive: true });

        const pages = [state.currentPage];
        if (state.spreadMode === 2 && state.currentPage + 1 <= state.numPages) {
            pages.push(state.currentPage + 1);
        }
        for (const p of pages) {
            await renderSinglePdfPage(stage, p, token);
        }

        if (state.article?.pdfMeta && Number(state.article.pdfMeta.lastPage || 1) !== state.currentPage) {
            state.article.pdfMeta.lastPage = state.currentPage;
            scheduleLastPageSave();
        }
    }

    let lastPageSaveTimer = null;

    function scheduleLastPageSave() {
        if (typeof setTimeout !== 'function') return;
        clearTimeout(lastPageSaveTimer);
        lastPageSaveTimer = setTimeout(() => {
            lastPageSaveTimer = null;
            if (typeof globalThis.saveToDB === 'function') {
                void globalThis.saveToDB();
            }
        }, 400);
    }

    async function extractPdfArrayBuffer(record) {
        const blob = record?.blob;
        if (blob instanceof ArrayBuffer) return blob.slice(0);
        if (ArrayBuffer.isView(blob)) {
            return blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength);
        }
        if (blob && typeof blob.arrayBuffer === 'function') {
            return await blob.arrayBuffer();
        }
        const bytes = record?.bytes;
        if (bytes instanceof ArrayBuffer) return bytes.slice(0);
        if (ArrayBuffer.isView(bytes)) {
            return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        }
        return null;
    }

    function renderMissingPdfPrompt(container, article) {
        clearToolbarAndStage(container);
        const box = document.createElement('div');
        box.className = 'pdf-relink-card';
        const title = document.createElement('h3');
        title.textContent = 'この端末にPDF本体がありません';
        const desc = document.createElement('p');
        const expectedName = article?.pdfMeta?.fileName || article?.name || 'PDF';
        desc.textContent = `「${expectedName}」のPDFファイルを選択すると、SHA-256ハッシュで単語・ハイライトを自動復元します。`;

        const status = document.createElement('p');
        status.className = 'pdf-relink-status';

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.pdf,application/pdf';
        fileInput.onchange = async () => {
            const file = fileInput.files?.[0];
            if (!file) return;
            const buffer = await file.arrayBuffer();
            const sha256 = await globalThis.SmartReaderStorage.computeSha256(buffer);
            const expectedSha = article?.pdfMeta?.sha256 || '';
            const store = getAssetsStore();

            const attachAndOpen = async (forceRelink) => {
                const info = await inspectPdfBuffer(buffer.slice(0));
                await store?.putPdfBlob?.(sha256, file, {
                    fileName: file.name,
                    fileSize: file.size,
                    pageCount: info.pageCount
                });
                if (forceRelink || !expectedSha) {
                    relinkPdfMetadata(article, sha256, {
                        fileName: file.name,
                        fileSize: file.size,
                        pageCount: info.pageCount,
                        hasTextLayer: info.hasTextLayer
                    });
                    if (typeof globalThis.saveToDB === 'function') await globalThis.saveToDB();
                }
                await open(article);
            };

            if (!expectedSha || sha256 === expectedSha) {
                status.textContent = 'SHA-256一致を確認しました。復元しています...';
                await attachAndOpen(false);
            } else {
                status.textContent = '別のPDF（ハッシュ不一致）です。注釈をこのPDFに再紐付けしますか？';
                const confirmBtn = document.createElement('button');
                confirmBtn.type = 'button';
                confirmBtn.className = 'start-btn';
                confirmBtn.textContent = 'このPDFに注釈を再紐付けして開く';
                confirmBtn.onclick = () => void attachAndOpen(true);
                box.appendChild(confirmBtn);
            }
        };

        box.append(title, desc, fileInput, status);
        container.appendChild(box);
    }

    let resizeTimer = null;
    let resizeBound = false;

    function handleViewportResize() {
        if (!state.pdfDoc) return;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            resizeTimer = null;
            if (state.pdfDoc) void renderPages();
        }, 180);
    }

    let searchToken = 0;

    function updateSearchCountUi() {
        if (typeof document === 'undefined') return;
        const total = state.searchState.matches.length;
        const current = total > 0 && state.searchState.currentIndex >= 0
            ? state.searchState.currentIndex + 1
            : 0;
        const countEl = document.getElementById('search-count');
        if (countEl) countEl.innerText = `${current} / ${total}`;
        const prevBtn = document.getElementById('search-prev-btn');
        const nextBtn = document.getElementById('search-next-btn');
        if (prevBtn) prevBtn.disabled = total === 0;
        if (nextBtn) nextBtn.disabled = total === 0;
    }

    function applySearchHighlightsToPage(pageSlot, pageNumber) {
        if (!pageSlot) return;
        const textLayer = pageSlot.querySelector('.pdf-text-layer');
        if (!textLayer) return;
        const spans = Array.from(textLayer.querySelectorAll('span'));
        spans.forEach(span => {
            span.classList.remove('pdf-search-highlight', 'is-current');
        });
        const { query, options, matches, currentIndex } = state.searchState;
        if (!query || !matches.length || !spans.length) return;

        const pageMatches = matches.filter(m => m.pageNumber === pageNumber);
        if (!pageMatches.length) return;

        const activeMatch = currentIndex >= 0 ? matches[currentIndex] : null;
        const renderedIndex = buildPageTextIndex(spans.map(s => ({ str: s.textContent || '' })));
        const renderedHits = findMatchesInText(renderedIndex.fullText, query, options);

        renderedHits.forEach((hit, idx) => {
            const hitStart = hit.index;
            const hitEnd = hit.index + hit.length;
            const logicalMatch = pageMatches[idx];
            const isCurrent = !!activeMatch
                && activeMatch.pageNumber === pageNumber
                && (logicalMatch
                    ? activeMatch.matchIndexInPage === logicalMatch.matchIndexInPage
                    : activeMatch.matchIndexInPage === idx);
            renderedIndex.spans.forEach(spanInfo => {
                if (spanInfo.end > hitStart && spanInfo.start < hitEnd) {
                    const spanEl = spans[spanInfo.itemIndex];
                    if (!spanEl) return;
                    spanEl.classList.add('pdf-search-highlight');
                    if (isCurrent) spanEl.classList.add('is-current');
                }
            });
        });
    }

    function applySearchHighlights() {
        const container = getContainer();
        if (!container) return;
        container.querySelectorAll('.pdf-page-slot').forEach(slot => {
            const pageNumber = Number.parseInt(slot.dataset?.pageNumber, 10);
            if (Number.isFinite(pageNumber)) applySearchHighlightsToPage(slot, pageNumber);
        });
    }

    async function ensurePageTextIndexed(pageNumber) {
        if (state.pageTextCache.has(pageNumber)) return state.pageTextCache.get(pageNumber);
        if (!state.pdfDoc || typeof state.pdfDoc.getPage !== 'function') return { fullText: '', spans: [] };
        try {
            const page = await state.pdfDoc.getPage(pageNumber);
            const tc = await page.getTextContent();
            const indexed = buildPageTextIndex(tc?.items);
            state.pageTextCache.set(pageNumber, indexed);
            return indexed;
        } catch (_) {
            const empty = { fullText: '', spans: [] };
            state.pageTextCache.set(pageNumber, empty);
            return empty;
        }
    }

    async function activateSearchMatch(index, shouldScroll = true) {
        const matches = state.searchState.matches;
        if (!matches.length) {
            state.searchState.currentIndex = -1;
            applySearchHighlights();
            updateSearchCountUi();
            return null;
        }
        const normalizedIndex = ((index % matches.length) + matches.length) % matches.length;
        state.searchState.currentIndex = normalizedIndex;
        const target = matches[normalizedIndex];
        if (target.pageNumber !== state.currentPage) {
            await goToPage(target.pageNumber);
        } else {
            applySearchHighlights();
        }
        updateSearchCountUi();
        if (shouldScroll) {
            const currentHighlight = getContainer()?.querySelector('.pdf-search-highlight.is-current');
            currentHighlight?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        }
        return target;
    }

    async function searchText(query, options = {}) {
        const token = ++searchToken;
        const cleanQuery = String(query || '').trim();
        const opts = {
            wholeWord: !!options.wholeWord,
            caseSensitive: !!options.caseSensitive
        };
        if (!cleanQuery || !state.pdfDoc || state.article?.pdfMeta?.hasTextLayer === false) {
            state.searchState = { query: cleanQuery, options: opts, matches: [], currentIndex: -1 };
            applySearchHighlights();
            updateSearchCountUi();
            return { query: cleanQuery, matches: [], currentIndex: -1, total: 0 };
        }

        const collected = [];
        const totalPages = Math.max(0, state.numPages || state.pdfDoc.numPages || 0);
        for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
            const pageIndex = await ensurePageTextIndexed(pageNumber);
            if (token !== searchToken) return null;
            const hits = findMatchesInText(pageIndex.fullText, cleanQuery, opts);
            hits.forEach((hit, matchIndexInPage) => {
                collected.push({
                    pageNumber,
                    matchIndexInPage,
                    text: hit.text,
                    start: hit.index,
                    end: hit.index + hit.length
                });
            });
        }
        if (token !== searchToken) return null;

        state.searchState = {
            query: cleanQuery,
            options: opts,
            matches: collected,
            currentIndex: collected.length ? 0 : -1
        };

        if (collected.length > 0) {
            await activateSearchMatch(0, true);
        } else {
            applySearchHighlights();
            updateSearchCountUi();
        }
        return {
            query: cleanQuery,
            matches: state.searchState.matches.slice(),
            currentIndex: state.searchState.currentIndex,
            total: state.searchState.matches.length
        };
    }

    async function nextMatch() {
        const total = state.searchState.matches.length;
        if (!total) return null;
        const nextIdx = state.searchState.currentIndex < 0
            ? 0
            : (state.searchState.currentIndex + 1) % total;
        return await activateSearchMatch(nextIdx, true);
    }

    async function prevMatch() {
        const total = state.searchState.matches.length;
        if (!total) return null;
        const prevIdx = state.searchState.currentIndex <= 0
            ? total - 1
            : state.searchState.currentIndex - 1;
        return await activateSearchMatch(prevIdx, true);
    }

    function clearSearch() {
        searchToken += 1;
        state.searchState = {
            query: '',
            options: { wholeWord: false, caseSensitive: false },
            matches: [],
            currentIndex: -1
        };
        applySearchHighlights();
        updateSearchCountUi();
    }

    async function open(article) {
        state.article = article;
        state.pageTextCache.clear();
        searchToken += 1;
        state.searchState = {
            query: '',
            options: { wholeWord: false, caseSensitive: false },
            matches: [],
            currentIndex: -1
        };
        const container = getContainer();
        if (!container) return;
        container.hidden = false;
        container.style.display = 'flex';
        bindSelectionCapture();
        if (!resizeBound && typeof globalThis.addEventListener === 'function') {
            globalThis.addEventListener('resize', handleViewportResize);
            resizeBound = true;
        }

        try {
            const sha256 = article?.pdfMeta?.sha256;
            const store = getAssetsStore();
            const record = sha256 && store ? await store.getPdfBlob(sha256) : null;
            const buffer = await extractPdfArrayBuffer(record);
            if (!buffer || buffer.byteLength === 0) {
                state.pdfDoc = null;
                renderMissingPdfPrompt(container, article);
                return;
            }
            state.pdfDoc = await loadPdfDocumentFromArrayBuffer(buffer);
            state.numPages = state.pdfDoc.numPages || 1;
            state.currentPage = Math.max(1, Math.min(state.numPages, Number(article?.pdfMeta?.lastPage || 1)));
            await renderPages();
        } catch (error) {
            console.error('PDF open failed:', error);
            state.pdfDoc = null;
            renderMissingPdfPrompt(container, article);
        }
    }

    function close() {
        clearTimeout(resizeTimer);
        resizeTimer = null;
        unbindSelectionCapture();
        searchToken += 1;
        state.pageTextCache.clear();
        state.searchState = {
            query: '',
            options: { wholeWord: false, caseSensitive: false },
            matches: [],
            currentIndex: -1
        };
        if (resizeBound && typeof globalThis.removeEventListener === 'function') {
            globalThis.removeEventListener('resize', handleViewportResize);
            resizeBound = false;
        }
        state.renderToken += 1;
        state.article = null;
        const prevDoc = state.pdfDoc;
        state.pdfDoc = null;
        if (prevDoc && typeof prevDoc.destroy === 'function') {
            Promise.resolve(prevDoc.destroy()).catch(() => undefined);
        }
        const container = getContainer();
        if (container) {
            container.hidden = true;
            container.style.display = 'none';
            clearToolbarAndStage(container);
        }
    }

    function refreshOverlays() {
        const container = getContainer();
        if (!container) return;
        container.querySelectorAll('.pdf-page-slot').forEach(slot => {
            const page = Number.parseInt(slot.dataset.pageNumber, 10);
            const overlay = slot.querySelector('.pdf-annotation-layer');
            if (overlay && Number.isFinite(page)) renderAnnotationOverlay(overlay, page);
        });
    }

    async function goToPage(page) {
        if (!state.pdfDoc) return;
        const clamped = Math.max(1, Math.min(state.numPages, Number(page) || 1));
        if (clamped === state.currentPage) return;
        state.currentPage = clamped;
        await renderPages();
    }

    async function setSpreadMode(mode) {
        state.spreadMode = mode === 2 ? 2 : 1;
        await renderPages();
    }

    async function setZoom(zoom) {
        state.zoom = Math.max(0.5, Math.min(3, Number(zoom) || 1));
        await renderPages();
    }

    function setToolMode(mode) {
        state.toolMode = ['draw-modal', 'draw-pending'].includes(mode) ? mode : 'select';
        const container = getContainer();
        if (!container) return;
        const slotMode = state.toolMode === 'select' ? 'select' : 'draw';
        container.querySelectorAll('.pdf-page-slot').forEach(slot => {
            slot.dataset.toolMode = slotMode;
        });
        container.querySelectorAll('.pdf-annotation-layer').forEach(layer => {
            layer.classList.toggle('is-draw-active', state.toolMode !== 'select');
        });
        container.querySelectorAll('.pdf-toolbar button[data-pdf-tool]').forEach(btn => {
            btn.classList.toggle('is-active', btn.dataset.pdfTool === state.toolMode);
        });
    }

    function toggleFullscreen() {
        const container = getContainer();
        if (!container) return;
        state.isFullscreen = !state.isFullscreen;
        container.classList.toggle('is-fullscreen', state.isFullscreen);
        if (state.isFullscreen && typeof container.requestFullscreen === 'function') {
            container.requestFullscreen().catch(() => undefined);
        } else if (!state.isFullscreen && typeof document !== 'undefined' && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
            document.exitFullscreen().catch(() => undefined);
        }
        void renderPages();
    }

    async function jumpToAnchor(page, itemId, type) {
        state.flashTarget = { id: itemId, type };
        if (state.pdfDoc) {
            state.currentPage = Math.max(1, Math.min(state.numPages, Number(page) || 1));
            await renderPages();
            const container = getContainer();
            const target = container?.querySelector('.pdf-annotation-rect.is-flashing');
            target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
            setTimeout(() => {
                state.flashTarget = null;
                refreshOverlays();
            }, 2500);
        }
    }

    return Object.freeze({
        clamp01,
        normalizeRect,
        denormalizeRect,
        createPdfAnchor,
        isPdfAnchor,
        resolvePdfPageAnnotations,
        classifyPointerInteraction,
        relinkPdfMetadata,
        computeFitScale,
        inspectPdfBuffer,
        open,
        close,
        refreshOverlays,
        goToPage,
        setSpreadMode,
        setZoom,
        setToolMode,
        toggleFullscreen,
        jumpToAnchor,
        normalizePdfSelectedText,
        buildPageTextIndex,
        findMatchesInText,
        updateSelectionCaptureForPdf,
        searchText,
        nextMatch,
        prevMatch,
        clearSearch,
        applySearchHighlights,
        getSearchState: () => ({
            ...state.searchState,
            matches: state.searchState.matches.slice()
        }),
        getState: () => ({ ...state })
    });
});

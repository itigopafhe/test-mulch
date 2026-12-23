const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const pdfViewer = require('../pdf-viewer.js');
const storage = require('../storage.js');

test('normalizeRect and denormalizeRect convert and clamp coordinates cleanly across viewport sizes', () => {
    const container = { left: 100, top: 200, width: 500, height: 800 };
    const norm = pdfViewer.normalizeRect({ left: 200, top: 400, right: 350, bottom: 480 }, container);
    assert.deepEqual(norm, { x: 0.2, y: 0.25, w: 0.3, h: 0.1 });

    // Clamps out-of-bounds selections safely
    const clamped = pdfViewer.normalizeRect({ left: 50, top: 100, right: 700, bottom: 1100 }, container);
    assert.deepEqual(clamped, { x: 0, y: 0, w: 1, h: 1 });

    // Restores to arbitrary zoomed/resized dimensions without drift
    const restored = pdfViewer.denormalizeRect(norm, 1000, 1600);
    assert.deepEqual(restored, { left: 200, top: 400, width: 300, height: 160 });
});

test('createPdfAnchor and resolvePdfPageAnnotations separate pages and pending/registered statuses', () => {
    const a1 = pdfViewer.createPdfAnchor({
        kind: 'pdf-rect',
        page: 3,
        rects: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.04 }],
        selectedText: 'ubiquitous'
    });
    const a2 = pdfViewer.createPdfAnchor({
        kind: 'pdf-text',
        page: 5,
        rects: [{ x: 0.4, y: 0.5, w: 0.2, h: 0.03 }],
        selectedText: 'mitigate'
    });

    const article = {
        id: 1,
        renderMode: 'pdf',
        words: [
            { id: 10, word: 'ubiquitous', status: 'pending', anchor: a1 },
            { id: 11, word: 'mitigate', status: 'registered', anchor: a2 }
        ],
        notes: [
            { id: 20, originalText: 'Key claim', anchor: pdfViewer.createPdfAnchor({ page: 3, rects: [{ x: 0.1, y: 0.6, w: 0.5, h: 0.08 }] }) }
        ],
        questions: []
    };

    const page3 = pdfViewer.resolvePdfPageAnnotations(article, 3);
    assert.equal(page3.length, 2);
    assert.equal(page3[0].type, 'word');
    assert.equal(page3[0].status, 'pending');
    assert.equal(page3[1].type, 'note');

    const page5 = pdfViewer.resolvePdfPageAnnotations(article, 5);
    assert.equal(page5.length, 1);
    assert.equal(page5[0].id, 11);
    assert.equal(page5[0].status, 'registered');
});

test('classifyPointerInteraction separates Apple Pencil pen drawing from touch scroll/swipe', () => {
    assert.equal(pdfViewer.classifyPointerInteraction({ pointerType: 'pen' }, 'select'), 'draw');
    assert.equal(pdfViewer.classifyPointerInteraction({ pointerType: 'touch' }, 'select'), 'scroll');
    assert.equal(pdfViewer.classifyPointerInteraction({ pointerType: 'touch' }, 'draw-pending'), 'draw');
    assert.equal(pdfViewer.classifyPointerInteraction({ pointerType: 'mouse' }, 'select'), 'select');
    assert.equal(pdfViewer.classifyPointerInteraction({ pointerType: 'mouse' }, 'draw-modal'), 'draw');
});

test('relinkPdfMetadata updates SHA-256 and file metadata without discarding annotations', () => {
    const article = {
        id: 5,
        name: 'Past Exam',
        renderMode: 'pdf',
        pdfMeta: { sha256: 'oldhash', fileName: 'old.pdf', pageCount: 10, lastPage: 4 },
        words: [{ id: 1, word: 'resilient', status: 'registered' }],
        notes: [{ id: 2, originalText: 'Note 1' }]
    };
    pdfViewer.relinkPdfMetadata(article, 'newhash123', { fileName: 're-scanned.pdf', fileSize: 999, pageCount: 10, hasTextLayer: false });
    assert.equal(article.pdfMeta.sha256, 'newhash123');
    assert.equal(article.pdfMeta.fileName, 're-scanned.pdf');
    assert.equal(article.pdfMeta.lastPage, 4);
    assert.equal(article.words.length, 1);
    assert.equal(article.notes.length, 1);
});

function createSaveArticleHarness(initialItems = []) {
    const appPath = path.join(__dirname, '..', 'app.js');
    const source = fs.readFileSync(appPath, 'utf8');
    const start = source.indexOf('async function saveNewArticle()');
    const end = source.indexOf('// --- 検索システム', start);
    assert.ok(start >= 0 && end > start, 'saveNewArticle block exists in app.js');

    const fields = {
        'text-title': { value: '' },
        'text-input': { value: '' },
        'text-url': { value: '' },
        'manual-chapter-mode': { checked: false }
    };
    const alerts = [];
    const opened = [];
    const savedSnapshots = [];
    const storedBlobs = [];
    const assetsStore = {
        async putPdfBlob(sha256, blob, meta) {
            storedBlobs.push({ sha256, blob, meta });
            return { sha256, blob, ...meta };
        }
    };
    const libraryItems = initialItems;
    const context = vm.createContext({
        libraryItems,
        currentFolderId: 42,
        editingId: null,
        pendingImportedDocument: null,
        pendingPdfImport: null,
        getImportedDocumentText: () => '',
        hasStoredChapters: art => Array.isArray(art?.chapters) && art.chapters.length > 0,
        convertArticleToChapterMode: () => false,
        openArticle: id => opened.push(id),
        saveToDB: async () => {
            savedSnapshots.push(JSON.parse(JSON.stringify(libraryItems)));
        },
        alert: msg => alerts.push(msg),
        Blob: globalThis.Blob,
        window: {
            SmartReaderStorage: {
                generateUuid: () => 'uuid-test-pdf-1',
                getDefaultAssetsStore: () => assetsStore
            }
        },
        document: {
            getElementById: id => fields[id] || null
        }
    });
    vm.runInContext(source.slice(start, end), context);
    return { context, fields, alerts, opened, savedSnapshots, storedBlobs, libraryItems };
}

test('saveNewArticle saves staged PDF viewer articles with empty text body and stores blob', async () => {
    const h = createSaveArticleHarness([]);
    h.fields['text-title'].value = '  Reading Sample PDF  ';
    h.fields['text-url'].value = 'https://example.com/paper.pdf';
    h.fields['text-input'].value = '';
    h.context.pendingPdfImport = {
        buffer: new Uint8Array([37, 80, 68, 70]).buffer,
        sha256: 'deadbeef1234',
        fileName: 'paper.pdf',
        fileSize: 4,
        pageCount: 12,
        hasTextLayer: true
    };

    await h.context.saveNewArticle();

    assert.deepEqual(h.alerts, []);
    assert.equal(h.storedBlobs.length, 1);
    assert.equal(h.storedBlobs[0].sha256, 'deadbeef1234');
    assert.equal(h.libraryItems.length, 1);
    assert.equal(h.libraryItems[0].name, 'Reading Sample PDF');
    assert.equal(h.libraryItems[0].parentId, 42);
    assert.equal(h.libraryItems[0].renderMode, 'pdf');
    assert.equal(h.libraryItems[0].sourceType, 'pdf');
    assert.equal(h.libraryItems[0].content, '');
    assert.equal(h.libraryItems[0].pdfMeta.pageCount, 12);
    assert.equal(h.opened.length, 1);
    assert.equal(h.opened[0], h.libraryItems[0].id);
    assert.equal(h.context.pendingPdfImport, null);
});

test('saveNewArticle edits existing PDF article title and URL without requiring text body', async () => {
    const existing = {
        id: 777,
        type: 'article',
        name: 'Old PDF Name',
        url: '',
        parentId: 10,
        renderMode: 'pdf',
        sourceType: 'pdf',
        content: '',
        pdfMeta: { sha256: 'abc999', fileName: 'orig.pdf', fileSize: 100, pageCount: 8, hasTextLayer: false, lastPage: 5 },
        words: [{ id: 1, word: 'resilient', meaning: '回復力のある' }],
        notes: [{ id: 2, originalText: 'Page 5 note' }],
        bookmarks: [],
        questions: [{ id: 3, question: 'Q1' }]
    };
    const h = createSaveArticleHarness([existing]);
    h.context.editingId = 777;
    h.fields['text-title'].value = 'Renamed PDF';
    h.fields['text-url'].value = 'https://example.com/updated';
    h.fields['text-input'].value = '';

    await h.context.saveNewArticle();

    assert.deepEqual(h.alerts, []);
    assert.equal(existing.name, 'Renamed PDF');
    assert.equal(existing.url, 'https://example.com/updated');
    assert.equal(existing.renderMode, 'pdf');
    assert.equal(existing.pdfMeta.lastPage, 5);
    assert.equal(existing.words.length, 1);
    assert.equal(existing.notes.length, 1);
    assert.equal(existing.questions.length, 1);
    assert.deepEqual(h.opened, [777]);
});

test('saveNewArticle still requires body text for non-PDF manual articles', async () => {
    const h = createSaveArticleHarness([]);
    h.fields['text-title'].value = 'Empty Text Article';
    h.fields['text-input'].value = '';

    await h.context.saveNewArticle();

    assert.deepEqual(h.alerts, ['本文を入力してください']);
    assert.equal(h.libraryItems.length, 0);
    assert.equal(h.opened.length, 0);
});

test('storage sha256Fallback matches RFC 6234 and localAssetsStore falls back to byte array if Blob put rejects', async () => {
    const abc = new TextEncoder().encode('abc');
    assert.equal(
        storage.sha256Fallback(abc),
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );

    const stored = new Map();
    class RejectBlobMockDexie {
        version() { return { stores() {} }; }
        open() { return Promise.resolve(this); }
        table() {
            return {
                get: async k => stored.get(k) || null,
                put: async rec => {
                    if (rec.blob !== null && typeof rec.blob?.arrayBuffer === 'function') {
                        throw new Error('DataCloneError: Blob not supported');
                    }
                    stored.set(rec.sha256, rec);
                },
                update: async (k, patch) => {
                    const prev = stored.get(k);
                    if (prev) stored.set(k, { ...prev, ...patch });
                },
                delete: async k => { stored.delete(k); },
                toArray: async () => Array.from(stored.values())
            };
        }
    }

    const store = storage.createLocalAssetsStore({ DexieCtor: RejectBlobMockDexie, dbName: 'FallbackTest' });
    const blob = new Blob([new Uint8Array([37, 80, 68, 70])], { type: 'application/pdf' });
    await store.putPdfBlob('hash_fallback', blob, { fileName: 'ios.pdf', pageCount: 2 });
    const loaded = await store.getPdfBlob('hash_fallback');
    assert.ok(loaded);
    assert.equal(loaded.fileName, 'ios.pdf');
    assert.ok(loaded.blob);
    const bytes = new Uint8Array(await loaded.blob.arrayBuffer());
    assert.deepEqual(Array.from(bytes), [37, 80, 68, 70]);
});

test('computeFitScale fits PDF page inside both stage width and height for 1-page and 2-page spread', () => {
    // Tall portrait PDF (600x900) inside wide/short stage (800x416 -> availW=784, availH=400):
    // heightScale = 400 / 900 = 0.4444..., widthScale = 784 / 600 = 1.306...
    const heightLimited = pdfViewer.computeFitScale(800, 416, 600, 900, 1);
    assert.ok(Math.abs(heightLimited - (400 / 900)) < 1e-6);

    // Wide page inside narrow mobile portrait stage (376x600 -> availW=360, availH=584):
    // widthScale = 360 / 600 = 0.6, heightScale = 584 / 400 = 1.46
    const widthLimited = pdfViewer.computeFitScale(376, 600, 600, 400, 1);
    assert.ok(Math.abs(widthLimited - 0.6) < 1e-6);

    // 2-page spread splits horizontal width across 2 pages (availW=828 -> targetW=400, pageWidth=500 -> 0.8)
    const spreadScale = pdfViewer.computeFitScale(828, 900, 500, 700, 2);
    assert.ok(Math.abs(spreadScale - 0.8) < 1e-6);
});

test('pdf-viewer toolbar uses two explicit rows, Japanese label 単語登録, and zero crayon emojis', () => {
    const js = fs.readFileSync(path.join(__dirname, '..', 'pdf-viewer.js'), 'utf8');
    assert.match(js, /pdf-toolbar-row--primary/);
    assert.match(js, /pdf-toolbar-row--tools/);
    assert.match(js, /\['draw-modal',\s*'単語登録'\]/);
    assert.match(js, /\['draw-pending',\s*'仮マーク'\]/);
    assert.doesNotMatch(js, /矩形登録/);
    assert.doesNotMatch(js, /🖍/);
});

function createImportLayoutHarness() {
    const appCode = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
    const start = appCode.indexOf('function getImportLayoutModeSpec(ext)');
    const end = appCode.indexOf('function renderDocumentImportModeBox(');
    assert.notEqual(start, -1, 'getImportLayoutModeSpec should exist in app.js');
    assert.notEqual(end, -1, 'renderDocumentImportModeBox should exist in app.js');
    const slice = appCode.slice(start, end);
    const context = { window: {} };
    vm.createContext(context);
    vm.runInContext(slice, context);
    return context.window.SmartReaderImportLayout;
}

test('import layout mode spec, sourceFormat inference, and render mode switching work for PDF, EPUB, and legacy articles', () => {
    const layout = createImportLayoutHarness();

    const pdfSpec = layout.getImportLayoutModeSpec('.PDF');
    assert.equal(pdfSpec.format, 'pdf');
    assert.equal(pdfSpec.supported, true);
    assert.equal(pdfSpec.defaultMode, 'viewer');
    assert.ok(pdfSpec.viewerLabel);
    assert.ok(pdfSpec.textLabel);

    const epubSpec = layout.getImportLayoutModeSpec('epub');
    assert.equal(epubSpec.format, 'epub');
    assert.equal(epubSpec.supported, false);
    assert.equal(epubSpec.defaultMode, 'text');
    assert.match(epubSpec.comingSoonNote, /EPUB/);

    const txtSpec = layout.getImportLayoutModeSpec('txt');
    assert.equal(txtSpec.supported, false);
    assert.equal(txtSpec.defaultMode, 'text');

    assert.equal(layout.inferArticleSourceFormat({ renderMode: 'pdf', pdfMeta: { sha256: 'abc' } }), 'pdf');
    assert.equal(layout.inferArticleSourceFormat({ sourceType: 'epub', sourceName: 'book.epub' }), 'epub');
    assert.equal(layout.inferArticleSourceFormat({ content: 'plain text' }), 'text');

    assert.equal(layout.canSwitchRenderMode({ renderMode: 'pdf', pdfMeta: { sha256: 'abc' }, content: '' }), false);
    assert.equal(layout.canSwitchRenderMode({ renderMode: 'pdf', pdfMeta: { sha256: 'abc' }, content: 'Extracted body' }), true);
    assert.equal(layout.canSwitchRenderMode({ sourceFormat: 'epub', content: 'Chapter text' }), false);
});

test('normalizePdfSelectedText joins line breaks cleanly and updateSelectionCaptureForPdf stores normalized capture', () => {
    assert.equal(pdfViewer.normalizePdfSelectedText('inter-\nnational   relations\n\nstudy'), 'international relations study');
    assert.equal(pdfViewer.normalizePdfSelectedText('日本語の\n文章を   結合\r\nする'), '日本語の文章を 結合する');

    const anchor = pdfViewer.updateSelectionCaptureForPdf(2, 'hyphen-\nated   phrase', [{ x: 0.1, y: 0.2, w: 0.3, h: 0.05 }]);
    assert.equal(anchor.kind, 'pdf-text');
    assert.equal(anchor.page, 2);
    assert.equal(anchor.selectedText, 'hyphenated phrase');
    assert.equal(globalThis.selectedText, 'hyphenated phrase');
    assert.equal(globalThis.selectedReaderCapture.context, 'hyphenated phrase');
});

function createMockPdfDomEnv(pagesItems, hasTextLayer = true) {
    class MockClassList {
        constructor(el) {
            this.el = el;
            this.set = new Set();
        }
        add(...tokens) { tokens.forEach(t => t && this.set.add(t)); }
        remove(...tokens) { tokens.forEach(t => this.set.delete(t)); }
        toggle(token, force) {
            if (force === undefined) {
                if (this.set.has(token)) { this.set.delete(token); return false; }
                this.set.add(token); return true;
            }
            if (force) { this.set.add(token); return true; }
            this.set.delete(token); return false;
        }
        contains(token) { return this.set.has(token); }
    }

    class MockElement {
        constructor(tagName) {
            this.tagName = String(tagName || 'div').toUpperCase();
            this.children = [];
            this.parentElement = null;
            this.dataset = {};
            this.style = {};
            this.classList = new MockClassList(this);
            this._className = '';
            this.textContent = '';
            this.innerText = '';
            this.innerHTML = '';
            this.listeners = new Map();
            this.clientWidth = 600;
            this.clientHeight = 800;
        }
        set className(val) {
            this._className = String(val || '');
            this.classList.set = new Set(this._className.split(/\s+/).filter(Boolean));
        }
        get className() {
            return Array.from(this.classList.set).join(' ');
        }
        append(...nodes) {
            nodes.forEach(n => {
                if (!n) return;
                n.parentElement = this;
                this.children.push(n);
            });
        }
        appendChild(n) {
            if (n) {
                n.parentElement = this;
                this.children.push(n);
            }
            return n;
        }
        replaceChildren(...nodes) {
            this.children.forEach(c => { if (c) c.parentElement = null; });
            this.children = [];
            this.append(...nodes);
        }
        setAttribute() {}
        remove() {
            if (!this.parentElement) return;
            this.parentElement.children = this.parentElement.children.filter(c => c !== this);
            this.parentElement = null;
        }
        contains(target) {
            if (target === this) return true;
            return this.children.some(c => typeof c.contains === 'function' && c.contains(target));
        }
        addEventListener(type, fn) {
            if (!this.listeners.has(type)) this.listeners.set(type, []);
            this.listeners.get(type).push(fn);
        }
        getContext() {
            return { scale() {} };
        }
        getBoundingClientRect() {
            return { left: 0, top: 0, width: 600, height: 800, right: 600, bottom: 800 };
        }
        scrollIntoView() {}
        matchesSelector(sel) {
            const parts = sel.split('.').filter(Boolean);
            return parts.every(cls => this.classList.contains(cls));
        }
        querySelectorAll(selector) {
            const results = [];
            const walk = node => {
                for (const child of node.children) {
                    const tokens = selector.trim().split(/\s+/);
                    const last = tokens[tokens.length - 1];
                    const matchLast = last.startsWith('.')
                        ? child.matchesSelector(last)
                        : child.tagName.toLowerCase() === last.toLowerCase();
                    if (matchLast) {
                        if (tokens.length === 1) results.push(child);
                        else {
                            // match simple 2-part ancestor selectors such as '.pdf-toolbar button[data-pdf-tool]'
                            const first = tokens[0];
                            let p = child.parentElement;
                            while (p) {
                                if (first.startsWith('.') && p.matchesSelector(first)) {
                                    results.push(child);
                                    break;
                                }
                                p = p.parentElement;
                            }
                        }
                    }
                    walk(child);
                }
            };
            walk(this);
            return results;
        }
        querySelector(selector) {
            return this.querySelectorAll(selector)[0] || null;
        }
    }

    const container = new MockElement('div');
    const searchCount = new MockElement('span');
    const prevBtn = new MockElement('button');
    const nextBtn = new MockElement('button');

    const prevDoc = globalThis.document;
    const prevPdfjs = globalThis.pdfjsLib;
    const prevStorage = globalThis.SmartReaderStorage;

    const getTextContentCounts = new Map();

    globalThis.document = {
        createElement: tag => new MockElement(tag),
        addEventListener() {},
        removeEventListener() {},
        getElementById(id) {
            if (id === 'pdf-reader-container') return container;
            if (id === 'search-count') return searchCount;
            if (id === 'search-prev-btn') return prevBtn;
            if (id === 'search-next-btn') return nextBtn;
            return null;
        }
    };

    globalThis.pdfjsLib = {
        getDocument: () => ({
            promise: Promise.resolve({
                numPages: pagesItems.length,
                getPage: async pageNum => ({
                    getViewport: ({ scale }) => ({ width: 500 * scale, height: 700 * scale }),
                    render: () => ({ promise: Promise.resolve() }),
                    getTextContent: async () => {
                        getTextContentCounts.set(pageNum, (getTextContentCounts.get(pageNum) || 0) + 1);
                        return { items: (pagesItems[pageNum - 1] || []).map(str => ({ str })) };
                    }
                }),
                destroy: async () => {}
            })
        }),
        renderTextLayer: ({ textContentSource, container: textLayer }) => {
            (textContentSource?.items || []).forEach(it => {
                const span = new MockElement('span');
                span.textContent = it.str;
                textLayer.appendChild(span);
            });
            return { promise: Promise.resolve() };
        }
    };

    globalThis.SmartReaderStorage = {
        getDefaultAssetsStore: () => ({
            getPdfBlob: async () => ({ bytes: new Uint8Array([37, 80, 68, 70]) })
        })
    };

    return {
        container,
        searchCount,
        prevBtn,
        nextBtn,
        getTextContentCounts,
        hasTextLayer,
        restore() {
            pdfViewer.close();
            if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
            if (prevPdfjs === undefined) delete globalThis.pdfjsLib; else globalThis.pdfjsLib = prevPdfjs;
            if (prevStorage === undefined) delete globalThis.SmartReaderStorage; else globalThis.SmartReaderStorage = prevStorage;
        }
    };
}

test('pdf-viewer cross-page search highlights spans, switches pages via next/prev, caches page text, and marks scanned PDFs', async () => {
    const env = createMockPdfDomEnv([
        ['', 'First page with', 'target phrase'],
        ['Second page also has', 'Target again']
    ]);
    try {
        await pdfViewer.open({
            id: 101,
            renderMode: 'pdf',
            pdfMeta: { sha256: 'abc123', hasTextLayer: true, lastPage: 1 }
        });

        assert.equal(pdfViewer.getState().currentPage, 1);
        assert.equal(env.container.querySelector('.pdf-image-badge'), null);

        const res = await pdfViewer.searchText('target');
        assert.equal(res.total, 2);
        assert.equal(res.currentIndex, 0);
        assert.equal(env.searchCount.innerText, '1 / 2');
        assert.equal(env.prevBtn.disabled, false);
        assert.equal(env.nextBtn.disabled, false);

        const p1Highlights = env.container.querySelectorAll('.pdf-search-highlight');
        assert.equal(p1Highlights.length, 1);
        assert.equal(p1Highlights[0].classList.contains('is-current'), true);
        assert.equal(p1Highlights[0].textContent, 'target phrase');

        // Moving to next match jumps from page 1 to page 2
        await pdfViewer.nextMatch();
        assert.equal(pdfViewer.getState().currentPage, 2);
        assert.equal(env.searchCount.innerText, '2 / 2');
        const p2Highlights = env.container.querySelectorAll('.pdf-search-highlight');
        assert.equal(p2Highlights.length, 1);
        assert.equal(p2Highlights[0].classList.contains('is-current'), true);

        // Previous match returns to page 1
        await pdfViewer.prevMatch();
        assert.equal(pdfViewer.getState().currentPage, 1);
        assert.equal(env.searchCount.innerText, '1 / 2');

        // Re-searching uses cached page text without calling getTextContent again for indexed pages
        const p1CallsBefore = env.getTextContentCounts.get(1);
        await pdfViewer.searchText('second');
        assert.equal(env.getTextContentCounts.get(1), p1CallsBefore);
        assert.equal(pdfViewer.getState().currentPage, 2);

        pdfViewer.clearSearch();
        assert.equal(env.container.querySelectorAll('.pdf-search-highlight').length, 0);
        assert.equal(env.searchCount.innerText, '0 / 0');

        // Scanned image PDF displays 画像PDF badge in toolbar
        await pdfViewer.open({
            id: 102,
            renderMode: 'pdf',
            pdfMeta: { sha256: 'scan123', hasTextLayer: false, lastPage: 1 }
        });
        const badge = env.container.querySelector('.pdf-image-badge');
        assert.ok(badge, 'scanned PDF should render 画像PDF badge');
        assert.equal(badge.textContent, '画像PDF');
    } finally {
        env.restore();
    }
});

test('Phase 4 progressive disclosure HTML, CSS pointer-events, and app.js search/switch wiring are intact', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, '..', 'pdf-viewer.css'), 'utf8');
    const appJs = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

    assert.match(html, /id="file-import-mode-hint"/);
    assert.match(html, /<div id="document-import-mode-box" class="pdf-import-mode-box" hidden>/);
    assert.match(html, /id="reader-render-mode-switch"/);

    assert.match(css, /\.pdf-page-slot\[data-tool-mode="select"\]\s+\.pdf-text-layer/);
    assert.match(css, /\.pdf-page-slot\[data-tool-mode="select"\]\s+\.pdf-annotation-layer\s*\{\s*pointer-events:\s*none;/);
    assert.match(css, /\.pdf-text-layer span\.pdf-search-highlight\.is-current/);
    assert.match(css, /\.pdf-image-badge/);

    assert.match(appJs, /currentArticle\?\.renderMode === 'pdf'[\s\S]*window\.SmartReaderPdfViewer\?\.searchText\?/);
    assert.match(appJs, /currentArticle\?\.renderMode === 'pdf'[\s\S]*window\.SmartReaderPdfViewer\?\.nextMatch\?/);
    assert.match(appJs, /currentArticle\?\.renderMode === 'pdf'[\s\S]*window\.SmartReaderPdfViewer\?\.prevMatch\?/);
    assert.match(appJs, /currentArticle\?\.renderMode === 'pdf'[\s\S]*window\.SmartReaderPdfViewer\?\.clearSearch\?/);
});

test('localAssetsStore persists Blob as Uint8Array bytes and does not call table.update on getPdfBlob (iOS Safari reopen fix)', async () => {
    const stored = new Map();
    let updateCalls = 0;
    class StrictMockDexie {
        version() { return { stores() {} }; }
        open() { return Promise.resolve(this); }
        table() {
            return {
                get: async k => stored.get(k) || null,
                put: async rec => { stored.set(rec.sha256, rec); },
                update: async (k, patch) => {
                    updateCalls += 1;
                    const prev = stored.get(k);
                    if (prev) stored.set(k, { ...prev, ...patch });
                },
                delete: async k => { stored.delete(k); },
                toArray: async () => Array.from(stored.values())
            };
        }
    }

    const assets = storage.createLocalAssetsStore({ DexieCtor: StrictMockDexie, dbName: 'Test_iOSReopen' });
    const samplePdf = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])], { type: 'application/pdf' });
    await assets.putPdfBlob('sha-ios-reopen', samplePdf, { fileName: 'question3.pdf', pageCount: 12 });

    const rawStored = stored.get('sha-ios-reopen');
    assert.equal(rawStored.blob, null);
    assert.ok(rawStored.bytes instanceof Uint8Array);
    assert.equal(rawStored.bytes.byteLength, 8);

    // 1st and 2nd opens both succeed without mutating IndexedDB via table.update
    const first = await assets.getPdfBlob('sha-ios-reopen');
    const second = await assets.getPdfBlob('sha-ios-reopen');
    assert.equal(updateCalls, 0);
    assert.equal((await first.blob.arrayBuffer()).byteLength, 8);
    assert.equal((await second.blob.arrayBuffer()).byteLength, 8);
});

test('pdf-viewer and app.js skip redundant saveToDB calls when PDF page is unchanged on open/close', () => {
    const pvSrc = fs.readFileSync(path.join(__dirname, '..', 'pdf-viewer.js'), 'utf8');
    const appSrc = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
    assert.match(pvSrc, /Number\(state\.article\.pdfMeta\.lastPage \|\| 1\) !== state\.currentPage/);
    assert.match(appSrc, /Number\(currentArticle\.pdfMeta\.lastPage \|\| 1\) !== page/);
    assert.match(appSrc, /viewedAt - prevOpenedAt >= 60000/);
});

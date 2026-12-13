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

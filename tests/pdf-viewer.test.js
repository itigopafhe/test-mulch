const test = require('node:test');
const assert = require('node:assert/strict');
const pdfViewer = require('../pdf-viewer.js');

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

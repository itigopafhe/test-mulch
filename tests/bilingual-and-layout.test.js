const test = require('node:test');
const assert = require('node:assert/strict');
const bilingual = require('../bilingual-reader.js');
const layout = require('../reader-layout.js');

test('splitSegments splits sentences and paragraphs cleanly', () => {
    const text = 'First sentence here. Second sentence follows!\nThird sentence?';
    const sentences = bilingual.splitSegments(text, 'sentence', 'en');
    assert.deepEqual(sentences, [
        'First sentence here.',
        'Second sentence follows!',
        'Third sentence?'
    ]);

    const paragraphs = bilingual.splitSegments('Para 1.\n\nPara 2.\nPara 3.', 'paragraph', 'en');
    assert.deepEqual(paragraphs, ['Para 1.', 'Para 2.', 'Para 3.']);
});

test('alignTranslations pairs English and Japanese segments non-destructively', () => {
    const src = 'Apples are red. Bananas are yellow.';
    const tgt = 'りんごは赤い。バナナは黄色い。';
    const pairs = bilingual.alignTranslations(src, tgt, 'sentence', 'en');
    assert.equal(pairs.length, 2);
    assert.equal(pairs[0].source, 'Apples are red.');
    assert.equal(pairs[0].target, 'りんごは赤い。');
    assert.equal(pairs[1].source, 'Bananas are yellow.');
    assert.equal(pairs[1].target, 'バナナは黄色い。');
});

test('setChapterTranslation stores translations per chapter without altering article content', () => {
    const article = {
        id: 1,
        content: 'Original untouched content.',
        chapters: [{ id: 'ch-1', title: 'Ch1', content: 'Hello world.' }]
    };
    bilingual.setChapterTranslation(article, 'ch-1', {
        unit: 'sentence',
        pairs: [{ index: 0, source: 'Hello world.', target: 'こんにちは世界。' }]
    }, 55555);

    assert.equal(article.content, 'Original untouched content.');
    const saved = bilingual.getChapterTranslation(article, 'ch-1');
    assert.equal(saved.unit, 'sentence');
    assert.equal(saved.updatedAt, 55555);
    assert.equal(saved.pairs[0].target, 'こんにちは世界。');
});

test('shouldIgnoreShortcut guards form fields and modifier keys while resolving reader shortcuts', () => {
    assert.equal(layout.shouldIgnoreShortcut({ key: 'm', target: { tagName: 'INPUT' } }), true);
    assert.equal(layout.shouldIgnoreShortcut({ key: 'm', target: { tagName: 'TEXTAREA' } }), true);
    assert.equal(layout.shouldIgnoreShortcut({ key: 'm', target: { isContentEditable: true } }), true);
    assert.equal(layout.shouldIgnoreShortcut({ key: 'm', ctrlKey: true, target: { tagName: 'DIV' } }), true);
    assert.equal(layout.shouldIgnoreShortcut({ key: 'm', target: { tagName: 'DIV' } }), false);

    assert.equal(layout.resolveShortcutAction({ key: 'm', target: { tagName: 'DIV' } }, { isReaderActive: true }), 'pending-mark');
    assert.equal(layout.resolveShortcutAction({ key: 'a', target: { tagName: 'DIV' } }, { isReaderActive: true }), 'open-modal');
    assert.equal(layout.resolveShortcutAction({ key: 'b', target: { tagName: 'DIV' } }, { isReaderActive: true }), 'toggle-bilingual');
    assert.equal(layout.resolveShortcutAction({ key: 'ArrowRight', target: { tagName: 'DIV' } }, { isReaderActive: true, isPdfActive: true }), 'pdf-next');
    assert.equal(layout.resolveShortcutAction({ key: 'ArrowRight', target: { tagName: 'DIV' } }, { isReaderActive: true, isPdfActive: false }), null);
    assert.equal(layout.resolveShortcutAction({ key: 'f', target: { tagName: 'DIV' } }, { isReaderActive: true, isPdfActive: false }), 'toggle-reader-fullscreen');
    assert.equal(layout.resolveShortcutAction({ key: 'f', target: { tagName: 'DIV' } }, { isReaderActive: true, isPdfActive: true }), 'pdf-fullscreen');
    assert.equal(layout.resolveShortcutAction({ key: '?', target: { tagName: 'DIV' } }, { isReaderActive: false }), 'toggle-shortcut-help');
});

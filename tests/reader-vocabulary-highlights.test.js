const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const start = source.indexOf('function isReaderVocabularyHighlightable(');
const end = source.indexOf('\nfunction renderArticleText()', start);
assert.ok(start > 0 && end > start, 'Reader highlight helpers must be defined');

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    }[char]));
}
function escapeRegExp(value) {
    return String(value).split('').map(char =>
        '\\.^$*+?()[]{}|'.includes(char) ? '\\' + char : char).join('');
}

function createReaderContext(chinese = true) {
    const display = { innerHTML: '' };
    const context = vm.createContext({
        window: {
            SmartReaderChinese: {
                isChinese: () => chinese,
                stopSentenceAudio() {},
                decorateReader() {},
                syncReaderControls() {},
                setSpeechRate() {}
            },
            SmartReaderReaderHeader: { render() {} }
        },
        document: { getElementById(id) { return id === 'text-display' ? display : null; } },
        display,
        escapeHtml,
        escapeRegExp,
        getVocabularyWordSurfaceText: word =>
            String(word?.surfaceText || word?.anchor?.selectedText || word?.word || '').trim(),
        hasGlobalWordId: id => id !== null && id !== undefined,
        hasGlobalProblemId: id => id !== null && id !== undefined,
        currentArticle: { id: 7, words: [], notes: [], questions: [] },
        libraryItems: [],
        goToFolder() {},
        ensureArticleCollections() {},
        getCurrentChapterContent: () => context.articleText,
        getCurrentChapterId() { return null; },
        getReaderParagraphs: content => String(content).split('\n').filter(Boolean),
        getQuestionMarkerEntries: () => new Map(),
        readerSettings: { annotationVisibility: {}, speechRate: 0.85 },
        updateProgress() {},
        articleText: ''
    });
    vm.runInContext(source.slice(start, end), context);
    // Use the real paragraph and whitespace helpers when exercising rendering.
    const paragraphStart = source.indexOf('function getReaderParagraphs(content) {');
    const paragraphEnd = source.indexOf('function getReaderParagraphElement(node) {', paragraphStart);
    assert.ok(paragraphStart > 0 && paragraphEnd > paragraphStart);
    vm.runInContext(source.slice(paragraphStart, paragraphEnd), context);
    const renderStart = source.indexOf('function renderArticleText()');
    const renderEnd = source.indexOf('\nfunction setChinesePinyinVisibility(', renderStart);
    assert.ok(renderStart > 0 && renderEnd > renderStart);
    vm.runInContext(source.slice(renderStart, renderEnd), context);
    return context;
}

test('Chinese one-character words highlight in text, including paragraph boundaries', () => {
    const context = createReaderContext();
    context.articleText = '烟在这里。下班后\n后';
    context.currentArticle.words = [
        { id: 1, word: '烟', meaning: 'タバコ' },
        { id: 2, word: '后', meaning: '後' }
    ];
    context.renderArticleText();
    assert.equal((context.display.innerHTML.match(/class="word-highlight"/g) || []).length, 3);
    assert.match(context.display.innerHTML, /<p data-paragraph-index="0"><span class="word-highlight"[^>]*>烟<\/span>/);
    assert.match(context.display.innerHTML, /下班<span class="word-highlight"[^>]*>后<\/span><\/p>/);
    assert.match(context.display.innerHTML, /<p data-paragraph-index="1"><span class="word-highlight"[^>]*>后<\/span><\/p>/);
});

test('manual Reader preserves empty lines and leading spaces without changing paragraph indices', () => {
    const context = createReaderContext(false);
    context.articleText = 'a\n\nb\nc\n d\n　e\n\tf';
    context.renderArticleText();
    const html = context.display.innerHTML;
    assert.match(html, /<p data-paragraph-index="0">a<\/p><div class="reader-blank-lines" aria-hidden="true" style="height:0\.25lh"><\/div><p data-paragraph-index="1">b<\/p>/);
    assert.match(html, /<p data-paragraph-index="1">b<\/p><p data-paragraph-index="2">c<\/p>/);
    assert.match(html, /<p data-paragraph-index="3"> d<\/p>/);
    assert.match(html, /<p data-paragraph-index="4">　e<\/p>/);
    assert.match(html, /<p data-paragraph-index="5">\tf<\/p>/);
    assert.equal((html.match(/data-paragraph-index=/g) || []).length, 6);
});

test('multiple blank lines scale their compact gap by source line count', () => {
    const context = createReaderContext(false);
    context.articleText = 'a\n\n\nb';
    context.renderArticleText();
    assert.match(context.display.innerHTML, /height:0\.5lh/);
    assert.equal((context.display.innerHTML.match(/data-paragraph-index=/g) || []).length, 2);
});

test('blank line helper preserves CRLF and multiple empty lines', () => {
    const context = createReaderContext(false);
    const spacing = context.getReaderBlankLineCounts('\nfirst\r\n\r\n\r\n  second\n');
    assert.deepEqual(Array.from(spacing.before), [1, 2]);
    assert.equal(spacing.trailing, 1);
});

test('EPUB keeps book paragraph formatting without raw text spacing elements', () => {
    const context = createReaderContext(false);
    context.currentArticle.sourceType = 'epub';
    context.articleText = 'First.\n\nSecond.';
    context.renderArticleText();
    assert.doesNotMatch(context.display.innerHTML, /reader-blank-lines/);
    assert.match(context.display.innerHTML, /<p data-paragraph-index="1">Second\.<\/p>/);
});

test('English single-character terms are unchanged, but multiple letters are highlighted', () => {
    const context = createReaderContext(false);
    context.articleText = 'I write.';
    context.currentArticle.words = [
        { id: 1, word: 'I', meaning: '私' },
        { id: 2, word: 'write', meaning: '書く' }
    ];
    context.renderArticleText();
    assert.equal((context.display.innerHTML.match(/class="word-highlight"/g) || []).length, 1);
    assert.match(context.display.innerHTML, /<p data-paragraph-index="0">I <span class="word-highlight"[^>]*>write<\/span>\.<\/p>/);
});

test('longest word wins and shorter registered Han words do not nest highlights', () => {
    const context = createReaderContext();
    const words = [
        { id: 11, word: '刻' },
        { id: 12, word: '刻板印象' },
        { id: 13, word: '印象' }
    ];
    const result = context.highlightReaderVocabularyHtml('<p>刻板印象。刻。</p>', words, null);
    assert.equal((result.match(/class="word-highlight"/g) || []).length, 2);
    assert.match(result, /data-word-index="1" data-type="word">刻板印象<\/span>/);
    assert.match(result, /data-word-index="0" data-type="word">刻<\/span>/);
    assert.doesNotMatch(result, /word-highlight[^>]*>刻<span/);
});

test('HTML attributes remain untouched while words inside note text are highlighted', () => {
    const context = createReaderContext();
    const original = '<p><span class="note-highlight" data-label="烟" data-jump-id="5">这个烟</span></p>';
    const result = context.highlightReaderVocabularyHtml(original, [{ id: 3, word: '烟' }], null);
    assert.match(result, /data-label="烟" data-jump-id="5"/);
    assert.match(result, /这个<span class="word-highlight"[^>]*>烟<\/span><\/span>/);
    assert.equal((result.match(/class="word-highlight"/g) || []).length, 1);
});

test('word highlights inside problem marker text include one-character Han', () => {
    const context = createReaderContext();
    context.currentArticle.words = [
        { id: 3, word: '烟' },
        { id: 5, word: '刻板印象' }
    ];
    const result = context.renderQuestionMarkerText('这个烟有刻板印象。', { id: 50 }, null, 0);
    assert.match(result, /data-word-index="0" data-type="word">烟<\/span>/);
    assert.match(result, /data-word-index="1" data-type="word">刻板印象<\/span>/);
    assert.match(result, /data-question-id="50"/);
});

test('only current chapter words are highlighted', () => {
    const context = createReaderContext();
    const words = [
        { id: 1, word: '烟', chapterId: 'chapter-2' },
        { id: 2, word: '后', chapterId: 'chapter-1' },
        { id: 3, word: '学', chapterId: null }
    ];
    const result = context.highlightReaderVocabularyHtml('<p>烟后学。</p>', words, 'chapter-1');
    assert.doesNotMatch(result, /data-word-index="0"/);
    assert.match(result, /data-word-index="1"/);
    assert.match(result, /data-word-index="2"/);
});

test('getMasteryTier classifies pending, low, mid, and high mastery words accurately', () => {
    const highlights = require('../reader-vocabulary-highlights.js');
    assert.equal(highlights.getMasteryTier({ word: 'alpha', status: 'pending' }), 'pending');
    assert.equal(highlights.getMasteryTier({ word: 'beta' }), 'low');
    assert.equal(highlights.getMasteryTier({ word: 'gamma', study: { level: 1 } }), 'low');
    assert.equal(highlights.getMasteryTier({ word: 'delta', study: { level: 2 } }), 'mid');
    assert.equal(highlights.getMasteryTier({ word: 'epsilon', study: { level: 3 } }), 'mid');
    assert.equal(highlights.getMasteryTier({ word: 'zeta', study: { level: 4 } }), 'high');
    assert.equal(highlights.getMasteryTier({ word: 'eta', study: { level: 6 } }), 'high');
    assert.equal(highlights.getMasteryTier({ word: 'theta', memorized: true }), 'high');
});

test('highlightReaderVocabularyHtml attaches data-mastery-tier for registered words only', () => {
    const context = createReaderContext();
    const words = [
        { id: 1, word: 'alpha', study: { level: 0 } },
        { id: 2, word: 'beta', study: { level: 2 } },
        { id: 3, word: 'gamma', memorized: true },
        { id: 4, word: 'delta', status: 'pending' }
    ];
    const result = context.highlightReaderVocabularyHtml('<p>alpha beta gamma delta</p>', words, null);
    assert.match(result, /class="word-highlight"[^>]*data-mastery-tier="low"[^>]*>alpha<\/span>/);
    assert.match(result, /class="word-highlight"[^>]*data-mastery-tier="mid"[^>]*>beta<\/span>/);
    assert.match(result, /class="word-highlight"[^>]*data-mastery-tier="high"[^>]*>gamma<\/span>/);
    assert.match(result, /class="word-highlight word-highlight--pending"[^>]*>delta<\/span>/);
    assert.doesNotMatch(result, /data-mastery-tier="[^"]*"[^>]*>delta<\/span>/);
});

test('reader highlight mode defaults to mastery, persists changes, and syncs menu UI', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const root = path.resolve(__dirname, '..');
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const styleCss = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
    const layoutCss = fs.readFileSync(path.join(root, 'reader-layout.css'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

    assert.match(indexHtml, /id="reader-mobile-more-menu"[\s\S]*data-reader-highlight-mode="mastery"[\s\S]*data-reader-highlight-mode="single"[\s\S]*data-reader-highlight-mode="unlearned"[\s\S]*data-reader-highlight-mode="off"/);
    assert.match(indexHtml, /id="reader-highlight-mode-select"/);
    assert.match(styleCss, /body\[data-vocab-highlight-mode="mastery"\] #text-display \.word-highlight:not\(\.word-highlight--pending\)\[data-mastery-tier="high"\]/);
    assert.match(styleCss, /body\[data-vocab-highlight-mode="unlearned"\] #text-display \.word-highlight:not\(\.word-highlight--pending\)\[data-mastery-tier="high"\]/);
    assert.match(styleCss, /body\[data-vocab-highlight-mode="off"\] #text-display \.word-highlight:not\(\.word-highlight--pending\)/);
    assert.match(layoutCss, /\.reader-highlight-mode-grid\s*\{/);

    const start = appJs.indexOf("const READER_VOCAB_HIGHLIGHT_MODE_STORAGE_KEY = 'smart_reader_vocab_highlight_mode_v1';");
    const end = appJs.indexOf('function toggleReaderMoreMenu(event)', start);
    assert.ok(start >= 0 && end > start);

    const store = new Map();
    const makeBtn = mode => ({
        dataset: { readerHighlightMode: mode },
        attrs: {},
        active: false,
        classList: { toggle(cls, flag) { if (cls === 'is-active') this._parent.active = !!flag; }, _parent: null },
        setAttribute(k, v) { this.attrs[k] = v; }
    });
    const buttons = ['mastery', 'single', 'unlearned', 'off'].map(mode => {
        const b = makeBtn(mode);
        b.classList._parent = b;
        return b;
    });
    const select = { value: 'mastery' };
    const ctx = {
        window: {},
        localStorage: {
            getItem: k => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => store.set(k, String(v))
        },
        document: {
            body: { dataset: {} },
            querySelectorAll: sel => (sel === '[data-reader-highlight-mode]' ? buttons : []),
            getElementById: id => (id === 'reader-highlight-mode-select' ? select : null)
        }
    };
    vm.runInNewContext(appJs.slice(start, end), ctx);

    assert.equal(ctx.document.body.dataset.vocabHighlightMode, 'mastery');
    assert.equal(ctx.window.getReaderVocabHighlightMode(), 'mastery');
    assert.equal(buttons[0].active, true);

    ctx.window.setReaderVocabHighlightMode('unlearned');
    assert.equal(ctx.document.body.dataset.vocabHighlightMode, 'unlearned');
    assert.equal(store.get('smart_reader_vocab_highlight_mode_v1'), 'unlearned');
    assert.equal(buttons[2].active, true);
    assert.equal(buttons[0].active, false);
    assert.equal(select.value, 'unlearned');

    ctx.window.setReaderVocabHighlightMode('invalid-value');
    assert.equal(ctx.document.body.dataset.vocabHighlightMode, 'mastery');
});

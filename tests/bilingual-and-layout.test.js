const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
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

test('splitSegmentsWithOffsets, computeSegmentCharOffsets, findClosestSegmentIndex, and findMatchesInText work accurately', () => {
    const text = 'Alpha one.\n\nBeta two! Gamma three?';
    const segs = bilingual.splitSegmentsWithOffsets(text, 'sentence', 'en');
    assert.equal(segs.length, 3);
    assert.equal(text.slice(segs[0].charOffset, segs[0].charOffset + segs[0].text.length), 'Alpha one.');
    assert.equal(text.slice(segs[1].charOffset, segs[1].charOffset + segs[1].text.length), 'Beta two!');
    assert.equal(text.slice(segs[2].charOffset, segs[2].charOffset + segs[2].text.length), 'Gamma three?');

    const pairs = [
        { index: 0, source: 'Alpha one.', target: 'A1' },
        { index: 1, source: 'Beta two!', target: 'B2' },
        { index: 2, source: 'Gamma three?', target: 'G3' }
    ];
    const offsets = bilingual.computeSegmentCharOffsets(text, pairs);
    assert.deepEqual(offsets, segs.map(s => s.charOffset));

    assert.equal(bilingual.findClosestSegmentIndex(offsets, 0), 0);
    assert.equal(bilingual.findClosestSegmentIndex(offsets, offsets[1] + 3), 1);
    assert.equal(bilingual.findClosestSegmentIndex(offsets, offsets[2] + 5), 2);

    assert.equal(bilingual.findMatchesInText('Cat and caterpillar', 'cat', true, false).length, 1);
    assert.equal(bilingual.findMatchesInText('Cat and caterpillar', 'cat', false, false).length, 2);
    assert.equal(bilingual.findMatchesInText('Cat and cat', 'Cat', false, true).length, 1);
});

function createMockDom() {
    class MockClassList {
        constructor(el) { this.el = el; this.set = new Set(); }
        add(...names) { names.forEach(n => n && this.set.add(n)); }
        remove(...names) { names.forEach(n => this.set.delete(n)); }
        toggle(name, force) {
            if (force === undefined) {
                if (this.set.has(name)) { this.set.delete(name); return false; }
                this.set.add(name); return true;
            }
            if (force) this.set.add(name);
            else this.set.delete(name);
            return !!force;
        }
        contains(name) { return this.set.has(name); }
    }

    class MockNode {
        constructor(nodeType, value = '') {
            this.nodeType = nodeType;
            this.nodeValue = value;
            this.parentNode = null;
            this.childNodes = [];
        }
        appendChild(child) {
            if (child && child.nodeType === 11) {
                const items = child.childNodes.slice();
                items.forEach(item => this.appendChild(item));
                return child;
            }
            if (child.parentNode) {
                const idx = child.parentNode.childNodes.indexOf(child);
                if (idx >= 0) child.parentNode.childNodes.splice(idx, 1);
            }
            child.parentNode = this;
            this.childNodes.push(child);
            return child;
        }
        append(...nodes) {
            nodes.forEach(n => this.appendChild(typeof n === 'string' ? new MockNode(3, n) : n));
        }
        replaceChild(newChild, oldChild) {
            const idx = this.childNodes.indexOf(oldChild);
            if (idx < 0) return oldChild;
            if (newChild && newChild.nodeType === 11) {
                const items = newChild.childNodes.slice();
                items.forEach(item => { item.parentNode = this; });
                this.childNodes.splice(idx, 1, ...items);
            } else {
                newChild.parentNode = this;
                this.childNodes.splice(idx, 1, newChild);
            }
            oldChild.parentNode = null;
            return oldChild;
        }
        replaceWith(newNode) {
            if (this.parentNode) this.parentNode.replaceChild(newNode, this);
        }
        replaceChildren(...nodes) {
            this.childNodes.forEach(c => { c.parentNode = null; });
            this.childNodes = [];
            nodes.forEach(n => this.appendChild(n));
        }
        normalize() {
            const next = [];
            this.childNodes.forEach(node => {
                const prev = next[next.length - 1];
                if (node.nodeType === 3 && prev && prev.nodeType === 3) {
                    prev.nodeValue += node.nodeValue;
                } else {
                    next.push(node);
                }
            });
            this.childNodes = next;
        }
    }

    class MockElement extends MockNode {
        constructor(tagName) {
            super(1);
            this.tagName = tagName.toUpperCase();
            this.dataset = {};
            this.style = {};
            this.attributes = {};
            this.listeners = {};
            this.hidden = false;
            this.disabled = false;
            this.scrollTop = 0;
            this.scrollHeight = 1000;
            this.clientHeight = 200;
            this.offsetTop = 0;
            this.offsetHeight = 100;
            this.classList = new MockClassList(this);
        }
        set className(val) {
            this.classList.set = new Set(String(val || '').split(/\s+/).filter(Boolean));
        }
        get className() {
            return Array.from(this.classList.set).join(' ');
        }
        set textContent(val) {
            const str = String(val ?? '');
            this.childNodes.forEach(c => { c.parentNode = null; });
            this.childNodes = str ? [Object.assign(new MockNode(3, str), { parentNode: this })] : [];
        }
        get textContent() {
            return this.childNodes.map(c => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
        }
        setAttribute(k, v) {
            this.attributes[k] = String(v);
            if (k === 'id') this.id = String(v);
            if (k.startsWith('data-')) {
                const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
                this.dataset[camel] = String(v);
            }
        }
        addEventListener(type, fn) {
            if (!this.listeners[type]) this.listeners[type] = [];
            this.listeners[type].push(fn);
        }
        matches(selector) {
            return selector.split(',').some(sel => {
                const s = sel.trim();
                if (!s) return false;
                if (s === 'p') return this.tagName === 'P';
                if (s.startsWith('.')) return this.classList.contains(s.slice(1));
                if (s === 'mark.search-highlight') return this.tagName === 'MARK' && this.classList.contains('search-highlight');
                return this.tagName === s.toUpperCase();
            });
        }
        querySelectorAll(selector) {
            const out = [];
            const walk = node => {
                node.childNodes.forEach(child => {
                    if (child.nodeType === 1) {
                        if (child.matches(selector)) out.push(child);
                        walk(child);
                    }
                });
            };
            walk(this);
            return out;
        }
        querySelector(selector) {
            return this.querySelectorAll(selector)[0] || null;
        }
        closest(selector) {
            let cur = this;
            while (cur && cur.nodeType === 1) {
                if (cur.matches(selector)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }
        scrollIntoView() { this.scrolledIntoView = true; }
    }

    const byId = new Map();
    const body = new MockElement('body');
    const doc = {
        body,
        createElement: tag => new MockElement(tag),
        createTextNode: text => new MockNode(3, text),
        createDocumentFragment: () => new MockNode(11),
        getElementById: id => byId.get(id) || null,
        querySelectorAll: sel => body.querySelectorAll(sel),
        register(id, el) {
            el.id = id;
            byId.set(id, el);
            body.appendChild(el);
            return el;
        }
    };
    return { doc, MockElement };
}

test('bilingual reader supports bidirectional scroll sync, search highlights, target filtering, and UI wiring', () => {
    const { doc, MockElement } = createMockDom();
    const articleContent = 'First sentence apple.\n\nSecond paragraph banana.\n\nThird paragraph cherry.';
    const article = { id: 42, content: articleContent };

    const textDisplay = doc.register('text-display', new MockElement('div'));
    textDisplay.scrollHeight = 900;
    textDisplay.clientHeight = 300;
    [
        { text: 'First sentence apple.', top: 0, height: 300 },
        { text: 'Second paragraph banana.', top: 300, height: 300 },
        { text: 'Third paragraph cherry.', top: 600, height: 300 }
    ].forEach(spec => {
        const p = new MockElement('p');
        p.textContent = spec.text;
        p.offsetTop = spec.top;
        p.offsetHeight = spec.height;
        textDisplay.appendChild(p);
    });

    const pane = doc.register('bilingual-reader-pane', new MockElement('div'));
    const searchInput = doc.register('reader-search-input', new MockElement('input'));
    searchInput.value = '';
    const searchCount = doc.register('search-count', new MockElement('span'));
    const prevBtn = doc.register('search-prev-btn', new MockElement('button'));
    const nextBtn = doc.register('search-next-btn', new MockElement('button'));

    const targetBtns = ['both', 'source', 'target'].map(t => {
        const b = new MockElement('button');
        b.className = `bilingual-target-btn ${t === 'both' ? 'is-active' : ''}`.trim();
        b.setAttribute('data-bilingual-target', t);
        doc.body.appendChild(b);
        return b;
    });

    const src = fs.readFileSync(path.join(__dirname, '..', 'bilingual-reader.js'), 'utf8');
    const ctx = vm.createContext({
        document: doc,
        requestAnimationFrame: fn => fn(),
        currentArticle: article,
        getCurrentChapterContent: () => articleContent,
        getActiveChapterIdForItem: () => null,
        saveToDB: async () => {},
        updateProgress: () => {}
    });
    ctx.globalThis = ctx;
    vm.runInContext(src, ctx);
    const mod = ctx.SmartReaderBilingual;

    mod.setChapterTranslation(article, null, {
        unit: 'sentence',
        pairs: [
            { index: 0, source: 'First sentence apple.', target: '最初のりんご。' },
            { index: 1, source: 'Second paragraph banana.', target: '二番目のバナナ。' },
            { index: 2, source: 'Third paragraph cherry.', target: '三番目のさくらんぼ。' }
        ]
    });

    // Body -> Bilingual scroll sync
    textDisplay.scrollTop = 320;
    assert.equal(mod.toggle(true), true);
    const rowsEl = pane.querySelector('.bilingual-rows');
    assert.ok(rowsEl);
    const rows = rowsEl.querySelectorAll('.bilingual-row');
    assert.equal(rows[1].dataset.segmentIndex, '1');
    assert.equal(rows[1].dataset.charOffset, String(articleContent.indexOf('Second paragraph banana.')));

    rowsEl.scrollHeight = 900;
    rowsEl.clientHeight = 300;
    rows.forEach((r, idx) => { r.offsetTop = idx * 300; r.offsetHeight = 300; });

    // Re-toggle with simulated bilingual scroll to row 2 -> syncs back to textDisplay paragraph 2
    rowsEl.scrollTop = 620;
    assert.equal(mod.toggle(false), false);
    assert.ok(textDisplay.scrollTop >= 600);

    // Toggle back to bilingual -> caches and restores row 2 cleanly
    assert.equal(mod.toggle(true), true);
    const rowsEl2 = pane.querySelector('.bilingual-rows');
    rowsEl2.scrollHeight = 900;
    rowsEl2.clientHeight = 300;
    rowsEl2.querySelectorAll('.bilingual-row').forEach((r, idx) => { r.offsetTop = idx * 300; r.offsetHeight = 300; });
    assert.equal(mod.getLastSyncedAnchor().segmentIndex, 2);

    // Search in bilingual mode across both / source / target
    mod.search('バナナ', { scrollToFirst: true });
    assert.equal(mod.getSearchState().total, 1);
    assert.equal(searchCount.textContent, '1 / 1');
    assert.equal(prevBtn.disabled, false);
    assert.equal(nextBtn.disabled, false);

    // Switching target to 'source' yields 0 matches for Japanese target text
    mod.setSearchTarget('source');
    assert.equal(mod.getSearchState().total, 0);
    assert.equal(searchCount.textContent, '0 / 0');
    assert.equal(prevBtn.disabled, true);
    assert.equal(targetBtns[1].classList.contains('is-active'), true);

    // Searching English text under 'source' and skipping .is-editing cell
    mod.search('apple');
    assert.equal(mod.getSearchState().total, 1);
    mod.nextMatch();
    assert.equal(searchCount.textContent, '1 / 1');
    mod.clearSearch();
    assert.equal(mod.getSearchState().total, 0);
    assert.equal(pane.querySelectorAll('mark.search-highlight').length, 0);

    // Structural checks in HTML/CSS/app.js
    const bilingualCss = fs.readFileSync(path.join(__dirname, '..', 'bilingual-reader.css'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
    assert.doesNotMatch(bilingualCss, /body\.bilingual-mode-active\s+#reader-search-bar,\s*[\r\n]+body\.bilingual-mode-active\s+#chinese-reader-options/);
    assert.match(indexHtml, /id="bilingual-search-target"/);
    assert.match(appJs, /window\.SmartReaderBilingual\?\.isOpen\?\.\(\)/);
});

test('bilingual reader preserves scroll position on syncAfterReaderRender for the same article and chapter', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'bilingual-reader.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

    assert.match(src, /function syncAfterReaderRender\(\)\s*\{\s*if \(isOpen\) render\(\{\s*preserveScroll:\s*true\s*\}\);\s*\}/);
    assert.match(src, /pane\.dataset\.bilingualArticleId = articleKey/);
    assert.match(src, /pane\.dataset\.bilingualChapterKey = chapterKey/);
    assert.match(src, /if \(Number\.isFinite\(preserveScrollTop\)\)/);
    assert.match(indexHtml, /bilingual-reader\.js\?v=7/);
});

test('bilingual reader applies vocabulary and note highlights, supports mastery modes, and wires click navigation', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const root = path.join(__dirname, '..');
    const bilingualSrc = fs.readFileSync(path.join(root, 'bilingual-reader.js'), 'utf8');
    const highlightsSrc = fs.readFileSync(path.join(root, 'reader-vocabulary-highlights.js'), 'utf8');
    const styleCss = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

    assert.match(highlightsSrc, /const selector = options\.selector \|\| 'p\[data-paragraph-index\]'/);
    assert.match(bilingualSrc, /SmartReaderVocabularyHighlights\.apply\(rows, article\.words, chapterId, \{[\s\S]*selector: '\.bilingual-src'/);
    assert.match(bilingualSrc, /span\.className = 'note-highlight'/);
    assert.match(bilingualSrc, /syncReaderVocabHighlightModeUI/);
    assert.match(indexHtml, /id="bilingual-reader-pane"[^>]*onclick="handleReaderClick\(event\)"/);
    assert.match(styleCss, /#bilingual-reader-pane \.word-highlight:not\(\.word-highlight--pending\)\[data-mastery-tier="high"\]/);
    assert.match(styleCss, /body\[data-vocab-highlight-mode="off"\] #bilingual-reader-pane \.word-highlight:not\(\.word-highlight--pending\)/);
});

test('bilingual reader search traverses nested highlight spans and jumpToItemInReader supports active bilingual pane', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const root = path.join(__dirname, '..');
    const bilingualSrc = fs.readFileSync(path.join(root, 'bilingual-reader.js'), 'utf8');
    const appSrc = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

    assert.match(bilingualSrc, /const collectTextNodes = root =>/);
    assert.match(bilingualSrc, /collectTextNodes\(cell\)/);
    assert.match(appSrc, /const bilingualPane = document\.getElementById\('bilingual-reader-pane'\);\s*if \(bilingualPane && !bilingualPane\.hidden\)/);
});

test('bilingual tap-reveal mode distinguishes filled vs empty translations while preserving alternating row stripes', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'bilingual-reader.css'), 'utf8');
    const js = fs.readFileSync(path.join(__dirname, '..', 'bilingual-reader.js'), 'utf8');
    assert.match(css, /\.bilingual-row:nth-child\(even\)\s*\{\s*background:\s*#fdfbf7;/);
    assert.match(css, /\.bilingual-rows\.is-tap-reveal \.bilingual-tgt-cell:not\(\.is-empty\):not\(\.is-revealed\):not\(\.is-editing\)::before/);
    assert.match(css, /content:\s*'タップで訳を表示'/);
    assert.match(css, /\.bilingual-rows\.is-tap-reveal \.bilingual-tgt-cell\.is-empty:not\(\.is-editing\)::before/);
    assert.match(css, /content:\s*'未入力'/);
    assert.match(js, /tapRevealMode && !tgtCell\.classList\.contains\('is-empty'\) && !tgtCell\.classList\.contains\('is-revealed'\)/);
});

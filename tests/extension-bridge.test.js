const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const storage = require('../storage.js');

test('extension manifest is valid MV3 and declares content, bridge, background, and popup', () => {
    const extDir = path.join(__dirname, '..', 'extension');
    const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.background.service_worker, 'background.js');
    assert.equal(manifest.action.default_popup, 'popup.html');
    assert.ok(manifest.permissions.includes('storage'));
    assert.ok(manifest.content_scripts.some(cs => cs.js.includes('content.js')));
    assert.ok(manifest.content_scripts.some(cs => cs.js.includes('bridge.js')));

    const contentJs = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
    assert.match(contentJs, /attachShadow\(\s*\{\s*mode:\s*'open'\s*\}\s*\)/);
});

test('mergeExternalArticlePayload creates new articles, merges words and notes, dedupes UUIDs, and preserves pending status', () => {
    const library = [];
    const first = storage.mergeExternalArticlePayload(library, {
        url: 'https://example.com/news/1',
        title: 'Example News',
        content: 'Sample paragraph content for reading.',
        words: [
            { uuid: 'w-uuid-1', word: 'resilient', meaning: '回復力のある', status: 'registered', updatedAt: 1000 },
            { uuid: 'w-uuid-2', word: 'ephemeral', meaning: '', status: 'pending', updatedAt: 1000 }
        ],
        notes: [
            { uuid: 'n-uuid-1', originalText: 'Sample paragraph', translation: 'サンプル段落', extra: '構文メモ', updatedAt: 1000 }
        ]
    }, 1000);

    assert.equal(first.addedArticles, 1);
    assert.equal(first.mergedWords, 2);
    assert.equal(first.mergedNotes, 1);
    assert.equal(library.length, 1);
    assert.equal(library[0].words[1].status, 'pending');
    assert.equal(library[0].notes[0].translation, 'サンプル段落');

    // Syncing again on the same URL merges new UUIDs and updates modified UUIDs
    const second = storage.mergeExternalArticlePayload(library, {
        url: 'https://example.com/news/1/',
        title: 'Example News',
        words: [
            { uuid: 'w-uuid-1', word: 'resilient', meaning: 'old timestamp ignored', status: 'registered', updatedAt: 1000 },
            { uuid: 'w-uuid-2', word: 'ephemeral', meaning: 'つかの間の', status: 'registered', updatedAt: 2000 },
            { uuid: 'w-uuid-3', word: 'ubiquitous', meaning: '遍在する', status: 'registered', updatedAt: 2000 }
        ],
        notes: [
            { uuid: 'n-uuid-1', originalText: 'Sample paragraph', translation: 'サンプル段落', extra: '構文メモ', updatedAt: 1000 },
            { uuid: 'n-uuid-2', originalText: 'Second sentence', translation: '2文目', updatedAt: 2000 }
        ]
    }, 2000);

    assert.equal(second.addedArticles, 0);
    assert.equal(second.mergedWords, 2);
    assert.equal(second.mergedNotes, 1);
    assert.equal(library.length, 1);
    assert.equal(library[0].words.length, 3);
    assert.equal(library[0].words[0].meaning, '回復力のある');
    assert.equal(library[0].words[1].status, 'registered');
    assert.equal(library[0].words[1].meaning, 'つかの間の');
    assert.equal(library[0].notes.length, 2);
});

test('mergeExternalArticlePayload rejects unsafe non-http(s) URLs cleanly', () => {
    const library = [];
    const res = storage.mergeExternalArticlePayload(library, {
        url: 'javascript:alert(1)',
        title: 'Bad',
        content: 'Bad content',
        words: [{ word: 'test', meaning: 'テスト' }]
    }, 3000);
    assert.equal(res.addedArticles, 1);
    assert.equal(library[0].url, '');
});

test('site offers Chrome extension ZIP download, setup guide in settings hub, and input-area link', () => {
    const root = path.join(__dirname, '..');
    const zipStat = fs.statSync(path.join(root, 'downloads', 'smart-reader-extension.zip'));
    assert.ok(zipStat.size > 1000, 'Extension ZIP archive should exist and be non-empty');

    const settingsHub = fs.readFileSync(path.join(root, 'settings-hub.js'), 'utf8');
    assert.equal(/\.innerHTML\s*=/.test(settingsHub), false);
    assert.match(settingsHub, /downloads\/smart-reader-extension\.zip/);
    assert.match(settingsHub, /downloads\/smart-reader-companion\.user\.js/);
    assert.match(settingsHub, /openExtensionGuide/);
    assert.match(settingsHub, /createExtensionSection/);
    assert.match(settingsHub, /Smart Reader 本体のページ上でも同様/);

    const userscript = fs.readFileSync(path.join(root, 'downloads', 'smart-reader-companion.user.js'), 'utf8');
    assert.match(userscript, /==UserScript==/);
    assert.match(userscript, /SMART_READER_EXTENSION_SYNC/);
    assert.match(userscript, /attachShadow\(\s*\{\s*mode:\s*'open'\s*\}\s*\)/);
    assert.match(userscript, /#c8f0d8/);
    assert.match(userscript, /sr-list-fab/);
    assert.match(userscript, /sr-note-orig/);
    assert.doesNotMatch(userscript, /dashed/);

    const extContent = fs.readFileSync(path.join(root, 'extension', 'content.js'), 'utf8');
    assert.match(extContent, /sr-list-fab/);
    assert.match(extContent, /sr-note-orig/);

    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    assert.match(indexHtml, /openExtensionGuide/);
});

test('mergeExternalArticlePayload preserves and updates memorized safely', () => {
    const library = [];
    storage.mergeExternalArticlePayload(library, {
        url: 'https://example.com/news/memorized',
        title: 'Memorized Sync',
        words: [
            { uuid: 'w-mem-1', word: 'candid', meaning: '率直な', memorized: true, updatedAt: 1000 },
            { uuid: 'w-mem-2', word: 'lucid', meaning: '明快な', updatedAt: 1000 }
        ]
    }, 1000);

    assert.equal(library[0].words[0].memorized, true);
    assert.equal(library[0].words[1].memorized, false);

    // Updating a word without memorized field preserves existing memorized: true
    storage.mergeExternalArticlePayload(library, {
        url: 'https://example.com/news/memorized',
        words: [
            { uuid: 'w-mem-1', word: 'candid', meaning: '素直な', updatedAt: 2000 },
            { uuid: 'w-mem-2', word: 'lucid', meaning: '明快な', memorized: true, updatedAt: 2000 }
        ]
    }, 2000);

    assert.equal(library[0].words[0].meaning, '素直な');
    assert.equal(library[0].words[0].memorized, true);
    assert.equal(library[0].words[1].memorized, true);
});

test('extension and companion userscript include compact card features and site includes 場所 button', () => {
    const root = path.join(__dirname, '..');
    const bgJs = fs.readFileSync(path.join(root, 'extension', 'background.js'), 'utf8');
    const extContent = fs.readFileSync(path.join(root, 'extension', 'content.js'), 'utf8');
    const userscript = fs.readFileSync(path.join(root, 'downloads', 'smart-reader-companion.user.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

    assert.match(bgJs, /TOGGLE_MEMORIZED/);

    [extContent, userscript].forEach(source => {
        assert.match(source, /speechSynthesis/);
        assert.match(source, /sr-hide-memorized/);
        assert.match(source, /sr-delete/);
        assert.match(source, /sr-surface/);
        assert.match(source, /sr-tags/);
        assert.match(source, /preposition/);
        assert.match(source, /conjunction/);
        assert.match(source, /other/);
        assert.match(source, /type = 'checkbox'|check\.type = 'checkbox'/);
        assert.match(source, /sr-jump-btn/);
    });

    assert.match(extContent, /TOGGLE_MEMORIZED/);
    assert.match(indexHtml, /modal-delete-btn/);
    assert.match(appJs, /function deleteCurrentModalItem/);
    assert.match(appJs, /function jumpToItemInReader/);
    assert.match(appJs, /jump-location-btn/);
    assert.match(appJs, /jumpToItemInReader\(\$\{itemIdArgument\}, 'word'/);
    assert.match(appJs, /jumpToItemInReader\(\$\{itemIdArgument\}, 'note'/);
});

test('applyHighlightsToDom highlights multiple saved words and repeated occurrences within the same text node', () => {
    const vm = require('node:vm');
    const root = path.join(__dirname, '..');

    function extractApplyHighlights(filePath) {
        const src = fs.readFileSync(path.join(root, filePath), 'utf8');
        const start = src.indexOf('function applyHighlightsToDom(words, notes)');
        const end = src.indexOf('function refreshPageUi(', start) >= 0
            ? src.indexOf('function refreshPageUi(', start)
            : src.indexOf('function refreshDomHighlights(', start);
        assert.ok(start >= 0 && end > start, `Could not extract applyHighlightsToDom from ${filePath}`);
        return src.slice(start, end);
    }

    function runHighlightInNode(fnSource, paragraphText, words) {
        const marks = [];
        const makeNode = (type, value = '') => ({
            nodeType: type,
            nodeValue: value,
            tagName: type === 1 ? 'P' : undefined,
            parentElement: { tagName: 'P', closest: () => null },
            parentNode: null,
            childNodes: [],
            dataset: {},
            addEventListener() {},
            appendChild(child) {
                if (child.nodeType === 11) {
                    child.childNodes.forEach(c => this.appendChild(c));
                    return child;
                }
                child.parentNode = this;
                this.childNodes.push(child);
                return child;
            },
            replaceChild(newNode, oldNode) {
                const idx = this.childNodes.indexOf(oldNode);
                assert.ok(idx >= 0);
                if (newNode.nodeType === 11) {
                    const inserted = newNode.childNodes.slice();
                    inserted.forEach(c => { c.parentNode = this; });
                    this.childNodes.splice(idx, 1, ...inserted);
                } else {
                    newNode.parentNode = this;
                    this.childNodes.splice(idx, 1, newNode);
                }
                return oldNode;
            }
        });

        const p = makeNode(1);
        const textNode = makeNode(3, paragraphText);
        textNode.parentNode = p;
        p.childNodes.push(textNode);

        let walked = false;
        const ctx = {
            HOST_ID: 'sr-test-host',
            ensureHighlightStyle() {},
            openListDrawer() {},
            NodeFilter: { SHOW_TEXT: 4 },
            document: {
                body: p,
                createTreeWalker: () => ({
                    currentNode: null,
                    nextNode() {
                        if (walked) return false;
                        walked = true;
                        this.currentNode = textNode;
                        return true;
                    }
                }),
                createDocumentFragment: () => makeNode(11),
                createTextNode: v => makeNode(3, v),
                createElement: tag => {
                    const el = makeNode(1);
                    el.tagName = tag.toUpperCase();
                    if (tag === 'mark') marks.push(el);
                    return el;
                }
            }
        };
        vm.runInNewContext(fnSource, ctx);
        ctx.applyHighlightsToDom(words, []);
        return { p, marks };
    }

    const words = [
        { uuid: 'w1', word: 'laboured', surfaceText: 'laboured' },
        { uuid: 'w2', word: 'vigilant', surfaceText: 'vigilant' },
        { uuid: 'w3', word: 'coax', surfaceText: 'coaxing' },
        { uuid: 'w4', word: 'mucus', surfaceText: 'mucus' }
    ];
    const p1 = 'only his laboured breathing. Either way, he stays vigilant even when laboured.';
    const p2 = 'After much coaxing, Aegon had downed the horrid mucus-like draught.';

    for (const relPath of ['extension/content.js', 'downloads/smart-reader-companion.user.js']) {
        const fnSrc = extractApplyHighlights(relPath);
        const res1 = runHighlightInNode(fnSrc, p1, words);
        assert.deepEqual(res1.marks.map(m => m.textContent), ['laboured', 'vigilant', 'laboured'],
            `${relPath} should highlight all occurrences in paragraph 1`);

        const res2 = runHighlightInNode(fnSrc, p2, words);
        assert.deepEqual(res2.marks.map(m => m.textContent), ['coaxing', 'mucus'],
            `${relPath} should highlight both coaxing and mucus in paragraph 2`);
    }
});

test('companion userscript includes Site Highlighter style toolbar UX, auto-update URLs, and modular build setup', () => {
    const root = path.join(__dirname, '..');
    const userscript = fs.readFileSync(path.join(root, 'downloads', 'smart-reader-companion.user.js'), 'utf8');
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const versionMeta = JSON.parse(fs.readFileSync(path.join(root, 'companion', 'version.json'), 'utf8'));

    assert.equal(pkg.scripts['build:companion'], 'node scripts/build-companion.mjs');
    assert.ok(fs.existsSync(path.join(root, 'scripts', 'build-companion.mjs')));
    assert.match(userscript, new RegExp(`@version\\s+${versionMeta.version.replace(/\./g, '\\.')}`));
    assert.match(userscript, /@namespace\s+https:\/\/itigopafhe\.github\.io\/test-mulch\//);
    assert.match(userscript, /@updateURL\s+https:\/\/itigopafhe\.github\.io\/test-mulch\/downloads\/smart-reader-companion\.user\.js/);
    assert.match(userscript, /@downloadURL\s+https:\/\/itigopafhe\.github\.io\/test-mulch\/downloads\/smart-reader-companion\.user\.js/);
    assert.match(userscript, /DEFAULT_APP_URL\s*=\s*'https:\/\/itigopafhe\.github\.io\/test-mulch\/'/);

    // Draggable toolbar, persistent FAB, selection cache, PC quick popover, and Esc shortcut
    assert.match(userscript, /sr-bar-grip/);
    assert.match(userscript, /BAR_POS_KEY/);
    assert.match(userscript, /FAB_TOP_KEY/);
    assert.match(userscript, /SELECTION_CACHE_TTL_MS\s*=\s*8000/);
    assert.match(userscript, /sr-quick-popover/);
    assert.match(userscript, /e\.pointerType !== 'mouse'/);
    assert.match(userscript, /e\.key !== 'Escape'/);
    assert.match(userscript, /sr-toast/);
});

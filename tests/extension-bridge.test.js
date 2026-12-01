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

test('mergeExternalArticlePayload creates new articles, merges into matching URL, dedupes UUIDs, and preserves pending status', () => {
    const library = [];
    const first = storage.mergeExternalArticlePayload(library, {
        url: 'https://example.com/news/1',
        title: 'Example News',
        content: 'Sample paragraph content for reading.',
        words: [
            { uuid: 'w-uuid-1', word: 'resilient', meaning: '回復力のある', status: 'registered' },
            { uuid: 'w-uuid-2', word: 'ephemeral', meaning: '', status: 'pending' }
        ]
    }, 1000);

    assert.equal(first.addedArticles, 1);
    assert.equal(first.mergedWords, 2);
    assert.equal(library.length, 1);
    assert.equal(library[0].words[1].status, 'pending');

    // Syncing again on the same URL (with trailing slash variation) merges only new UUIDs
    const second = storage.mergeExternalArticlePayload(library, {
        url: 'https://example.com/news/1/',
        title: 'Example News',
        words: [
            { uuid: 'w-uuid-1', word: 'resilient', meaning: 'duplicate', status: 'registered' },
            { uuid: 'w-uuid-3', word: 'ubiquitous', meaning: '遍在する', status: 'registered' }
        ]
    }, 2000);

    assert.equal(second.addedArticles, 0);
    assert.equal(second.mergedWords, 1);
    assert.equal(library.length, 1);
    assert.equal(library[0].words.length, 3);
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

    const userscript = fs.readFileSync(path.join(root, 'downloads', 'smart-reader-companion.user.js'), 'utf8');
    assert.match(userscript, /==UserScript==/);
    assert.match(userscript, /SMART_READER_EXTENSION_SYNC/);
    assert.match(userscript, /attachShadow\(\s*\{\s*mode:\s*'open'\s*\}\s*\)/);
    assert.match(userscript, /#c8f0d8/);
    assert.doesNotMatch(userscript, /dashed/);

    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    assert.match(indexHtml, /openExtensionGuide/);
});

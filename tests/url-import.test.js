const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ui = require('../learning-ui.js');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('normalizeImportUrlInput requires a valid http(s) URL', () => {
  assert.deepEqual(ui.normalizeImportUrlInput('https://example.com/a'), { ok: true, url: 'https://example.com/a' });
  assert.deepEqual(ui.normalizeImportUrlInput('example.com/a'), { ok: true, url: 'https://example.com/a' });
  assert.equal(ui.normalizeImportUrlInput('').ok, false);
  assert.equal(ui.normalizeImportUrlInput('   ').ok, false);
  assert.equal(ui.normalizeImportUrlInput('javascript:alert(1)').ok, false);
  assert.equal(ui.normalizeImportUrlInput('ftp://example.com/').ok, false);
});

test('ao3FullWorkUrl rewrites work and chapter URLs to the entire-work view', () => {
  assert.equal(
    ui.ao3FullWorkUrl('https://archiveofourown.org/works/12345'),
    'https://archiveofourown.org/works/12345?view_full_work=true'
  );
  assert.equal(
    ui.ao3FullWorkUrl('https://archiveofourown.org/works/12345/chapters/67890'),
    'https://archiveofourown.org/works/12345?view_full_work=true'
  );
  assert.equal(
    ui.ao3FullWorkUrl('https://archiveofourown.org/collections/abc'),
    'https://archiveofourown.org/collections/abc'
  );
  assert.equal(ui.ao3FullWorkUrl('https://example.com/works/12345'), 'https://example.com/works/12345');
});

test('buildReaderProxyUrl prefixes the reader proxy', () => {
  assert.equal(ui.buildReaderProxyUrl('https://example.com/a'), 'https://r.jina.ai/https://example.com/a');
});

test('parseReaderProxyText extracts title and cleans markdown body', () => {
  const sample = [
    'Title: Sample Story',
    '',
    'URL Source: https://example.com/story',
    '',
    'Markdown Content:',
    '# Chapter 1',
    '',
    'Read [the note](https://example.com/note) first.',
    '',
    '![cover](https://example.com/cover.png)',
    '',
    'It began quietly.'
  ].join('\n');
  const parsed = ui.parseReaderProxyText(sample);
  assert.equal(parsed.title, 'Sample Story');
  assert.equal(parsed.blocked, false);
  assert.match(parsed.body, /Chapter 1/);
  assert.match(parsed.body, /Read the note first\./);
  assert.match(parsed.body, /It began quietly\./);
  assert.doesNotMatch(parsed.body, /cover\.png|# Chapter|URL Source/);
});

test('parseReaderProxyText flags bot-check pages as blocked', () => {
  const parsed = ui.parseReaderProxyText('Title: Just a moment...\n\nMarkdown Content:\n## Shields are up!\nplease prove that you are not a robot');
  assert.equal(parsed.blocked, true);
  assert.equal(parsed.body, '');
});

test('add screen wires the fetch button to fetchArticleFromUrl', () => {
  assert.match(html, /id="url-fetch-btn"[^>]*onclick="fetchArticleFromUrl\(\)"|onclick="fetchArticleFromUrl\(\)"[^>]*id="url-fetch-btn"/);
  assert.match(app, /async function fetchArticleFromUrl\(\)/);
  assert.match(app, /buildReaderProxyUrl\(targetUrl\)/);
  assert.match(app, /ao3FullWorkUrl\(normalized\.url\)/);
});

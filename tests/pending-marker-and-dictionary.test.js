const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dictionary = require('../dictionary.js');
const storage = require('../storage.js');
const highlights = require('../reader-vocabulary-highlights.js');

test('English lemmatizer handles irregular verbs, plurals, -ing, -ed, -ies, and doubled consonants', () => {
    assert.ok(dictionary.lemmatizeEnglish('went').includes('go'));
    assert.ok(dictionary.lemmatizeEnglish('written').includes('write'));
    assert.ok(dictionary.lemmatizeEnglish('studies').includes('study'));
    assert.ok(dictionary.lemmatizeEnglish('studied').includes('study'));
    assert.ok(dictionary.lemmatizeEnglish('running').includes('run'));
    assert.ok(dictionary.lemmatizeEnglish('making').includes('make'));
    assert.ok(dictionary.lemmatizeEnglish('stopped').includes('stop'));
    assert.ok(dictionary.lemmatizeEnglish('lying').includes('lie'));
    assert.ok(dictionary.lemmatizeEnglish('happily').includes('happy'));
    assert.ok(dictionary.lemmatizeEnglish('children').includes('child'));
});

test('dictionary client loads split JSON chunks, resolves inflected words, and caches in Dexie store', async () => {
    const assetsStore = storage.createMemoryLocalAssetsStore();
    let fetchCalls = 0;
    const client = dictionary.createDictionaryClient({
        assetsStore,
        basePath: 'dict-data/ejdict',
        fetcher: async (url) => {
            fetchCalls += 1;
            const file = path.join(__dirname, '..', url);
            const content = fs.readFileSync(file, 'utf8');
            return { ok: true, json: async () => JSON.parse(content) };
        }
    });

    const res1 = await client.lookupWord('studying');
    assert.equal(res1.found, true);
    assert.equal(res1.headword, 'study');
    assert.match(res1.meaning, /勉強|研究|学ぶ/);
    assert.equal(fetchCalls, 1);

    // Second lookup in same bucket uses cache (zero extra fetches)
    const res2 = await client.lookupWord('survived');
    assert.equal(res2.found, true);
    assert.equal(res2.headword, 'survive');
    assert.equal(fetchCalls, 1);

    // Lookup irregular form via client1 (warms buckets w & g)
    const resGo = await client.lookupWord('went');
    assert.equal(resGo.found, true);
    assert.equal(resGo.headword, 'go');

    // New client sharing same Dexie assetsStore hits Dexie dict_chunks instead of fetching again
    const client2 = dictionary.createDictionaryClient({
        assetsStore,
        basePath: 'dict-data/ejdict',
        fetcher: async () => {
            throw new Error('Should not fetch when Dexie dict_chunks cache is warm');
        }
    });
    const res3 = await client2.lookupWord('went');
    assert.equal(res3.found, true);
    assert.equal(res3.headword, 'go');
    const res4 = await client2.lookupWord('studies');
    assert.equal(res4.found, true);
    assert.equal(res4.headword, 'study');
});

test('all 26 EJDict split JSON files and manifest exist and are valid JSON', () => {
    const dir = path.join(__dirname, '..', 'dict-data', 'ejdict');
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    assert.ok(manifest.totalEntries > 500);
    for (let code = 97; code <= 122; code += 1) {
        const ch = String.fromCharCode(code);
        const data = JSON.parse(fs.readFileSync(path.join(dir, `${ch}.json`), 'utf8'));
        assert.equal(typeof data, 'object');
        assert.ok(Object.keys(data).length >= 1, `Expected entries in ${ch}.json`);
    }
});

test('pending words receive pending highlight class and dataset attribute', () => {
    const spans = [];
    const textNode = {
        nodeType: 3,
        nodeValue: 'This paragraph contains resilient and ephemeral words.',
        parentElement: { closest: () => null }
    };
    const paragraph = {
        dataset: { paragraphIndex: '0' },
        ownerDocument: null
    };
    const doc = {
        createTreeWalker: () => {
            let done = false;
            return {
                currentNode: null,
                nextNode() {
                    if (done) return false;
                    done = true;
                    this.currentNode = textNode;
                    return true;
                }
            };
        },
        createRange: () => ({
            setStart() {},
            setEnd() {},
            extractContents() { return {}; },
            insertNode() {}
        }),
        createElement: () => {
            const el = { className: '', dataset: {}, appendChild() {} };
            spans.push(el);
            return el;
        }
    };
    const display = {
        ownerDocument: doc,
        querySelectorAll: () => [paragraph]
    };

    const count = highlights.apply(display, [
        { id: 1, word: 'resilient', status: 'pending' },
        { id: 2, word: 'ephemeral', status: 'registered' }
    ], null);

    assert.equal(count, 2);
    const pendingSpan = spans.find(s => s.dataset.wordStatus === 'pending');
    const regSpan = spans.find(s => s.dataset.wordStatus === 'registered');
    assert.ok(pendingSpan);
    assert.match(pendingSpan.className, /word-highlight--pending/);
    assert.ok(regSpan);
    assert.equal(regSpan.className, 'word-highlight');
});

test('flashcard-study.js and study-center.js exclude pending markers from Study pools', () => {
    const studyJs = fs.readFileSync(path.join(__dirname, '..', 'flashcard-study.js'), 'utf8');
    const centerJs = fs.readFileSync(path.join(__dirname, '..', 'study-center.js'), 'utf8');
    assert.match(studyJs, /status\s*!==\s*'pending'/);
    assert.match(centerJs, /status\s*===\s*'pending'/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const foundation = require('../smart-reader-foundation-core.js');
const workspace = require('../workspace-core.js');
const storage = require('../storage.js');

function createFakeLightDb(seed = {}) {
    const store = new Map(Object.entries(seed));
    return {
        store,
        async getItem(key) { return store.has(key) ? store.get(key) : null; },
        async setItem(key, value) { store.set(key, value); return value; },
        async removeItem(key) { store.delete(key); },
        async clear() { store.clear(); },
        async keys() { return [...store.keys()]; },
        async iterate(iterator) { for (const [key, value] of store) iterator(value, key); },
        async length() { return store.size; },
        async key(index) { return [...store.keys()][index] ?? null; }
    };
}

function createMockDexieClass() {
    const dbs = new Map();
    return class MockDexie {
        constructor(name) {
            this.name = name;
            if (!dbs.has(name)) dbs.set(name, new Map());
            this._tables = dbs.get(name);
        }
        version() {
            return {
                stores: (schema) => {
                    for (const tableName of Object.keys(schema)) {
                        if (!this._tables.has(tableName)) {
                            this._tables.set(tableName, new Map());
                        }
                    }
                }
            };
        }
        async open() { return this; }
        table(name) {
            const map = this._tables.get(name);
            const pk = name === 'pdf_blobs' ? 'sha256' : 'key';
            return {
                async get(key) { return map.has(key) ? map.get(key) : undefined; },
                async put(record) { map.set(record[pk], record); return record[pk]; },
                async update(key, patch) {
                    if (!map.has(key)) return 0;
                    map.set(key, { ...map.get(key), ...patch });
                    return 1;
                },
                async delete(key) { map.delete(key); },
                async toArray() { return Array.from(map.values()); },
                async clear() { map.clear(); }
            };
        }
    };
}

test('UUID generation and SHA-256 hashing produce valid deterministic formats', async () => {
    const uuid1 = storage.generateUuid();
    const uuid2 = storage.generateUuid();
    assert.match(uuid1, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.notEqual(uuid1, uuid2);

    const hashA = await storage.computeSha256(new Uint8Array([1, 2, 3, 4]));
    const hashB = await storage.computeSha256(new Uint8Array([1, 2, 3, 4]));
    const hashC = await storage.computeSha256(new Uint8Array([1, 2, 3, 5]));
    assert.equal(hashA.length, 64);
    assert.equal(hashA, hashB);
    assert.notEqual(hashA, hashC);
});

test('stampLibraryMetadata adds uuid and updatedAt non-destructively across nested items', () => {
    const library = [
        { id: 10, type: 'folder', name: 'English' },
        {
            id: 20,
            type: 'article',
            name: 'Sample',
            parentId: 10,
            content: 'Hello world',
            chapters: [{ id: 'ch-1', title: 'Ch1', content: 'Hello' }],
            words: [
                { id: 101, word: 'hello', meaning: 'こんにちは', createdAt: 5000 },
                { id: 102, uuid: 'keep-uuid', word: 'world', meaning: '世界', updatedAt: 9000, status: 'pending' }
            ],
            notes: [{ id: 201, originalText: 'Hello', translation: 'こんにちは' }],
            questions: [{ id: 301, question: 'Q?', answer: 'A' }],
            bookmarks: [{ id: 401, pIndex: 0, label: 'Start' }]
        }
    ];

    const changed = storage.stampLibraryMetadata(library, 123456);
    assert.equal(changed, true);
    assert.equal(library[0].id, 10);
    assert.ok(library[0].uuid);
    assert.equal(library[0].updatedAt, 123456);

    const article = library[1];
    assert.ok(article.uuid);
    assert.ok(article.chapters[0].uuid);
    assert.equal(article.words[0].updatedAt, 5000);
    assert.equal(article.words[1].uuid, 'keep-uuid');
    assert.equal(article.words[1].updatedAt, 9000);
    assert.equal(storage.isPendingWord(article.words[1]), true);
    assert.equal(storage.isRegisteredWord(article.words[0]), true);
    assert.ok(article.notes[0].uuid);
    assert.ok(article.questions[0].uuid);
    assert.ok(article.bookmarks[0].uuid);

    // Calling again should be a no-op
    assert.equal(storage.stampLibraryMetadata(library, 999999), false);
});

test('v2 to v3 migration stamps active and archived workspace libraries without losing data', async () => {
    const enWs = workspace.createDefaultWorkspace(100);
    const jaWs = workspace.createWorkspace({ id: 'ws-ja', name: '日本語', kind: 'language', contentLanguage: 'ja' }, 200);
    const db = createFakeLightDb({
        [foundation.SCHEMA_VERSION_KEY]: 2,
        [workspace.WORKSPACES_KEY]: [enWs, jaWs],
        [workspace.ACTIVE_WORKSPACE_KEY]: enWs.id,
        [workspace.GLOBAL_SETTINGS_KEY]: { explanationLanguage: 'ja' },
        library_items: [{ id: 1, type: 'article', name: 'EN', words: [{ id: 11, word: 'test', meaning: 'テスト' }] }],
        [jaWs.libraryKey]: [{ id: 2, type: 'article', name: 'JA', words: [{ id: 22, word: '本', meaning: 'book' }] }]
    });

    const installed = foundation.installStorageFoundation(db, {
        currentVersion: storage.SCHEMA_VERSION,
        migrations: {
            2: workspace.migrateToWorkspaceMetadata,
            3: storage.migrateWorkspaceLibrariesV3
        }
    });
    await installed.ensureSchema();

    assert.equal(await db.getItem(foundation.SCHEMA_VERSION_KEY), 3);
    const enItems = await db.getItem('library_items');
    const jaItems = await db.getItem(jaWs.libraryKey);
    assert.equal(enItems[0].words[0].word, 'test');
    assert.ok(enItems[0].words[0].uuid);
    assert.equal(jaItems[0].words[0].word, '本');
    assert.ok(jaItems[0].words[0].uuid);
});

test('Dexie local assets store isolates PDF blobs and dictionary chunks from light backup keys', async () => {
    const MockDexie = createMockDexieClass();
    const assets = storage.createLocalAssetsStore({ DexieCtor: MockDexie, dbName: 'Test_LocalAssets' });
    assert.equal(assets.kind, 'dexie');

    const fakeBlob = { size: 42, type: 'application/pdf' };
    await assets.putPdfBlob('abc123', fakeBlob, { fileName: 'exam.pdf', pageCount: 5 });
    assert.equal(await assets.hasPdfBlob('abc123'), true);

    const loaded = await assets.getPdfBlob('abc123');
    assert.equal(loaded.fileName, 'exam.pdf');
    assert.equal(loaded.pageCount, 5);
    assert.equal(loaded.blob, fakeBlob);

    const metas = await assets.listPdfBlobMetas();
    assert.equal(metas.length, 1);
    assert.equal(metas[0].blob, undefined);

    await assets.putDictChunk('ejdict:a', { apple: 'りんご' });
    const chunk = await assets.getDictChunk('ejdict:a');
    assert.equal(chunk.entries.apple, 'りんご');

    // Light DB stays completely clean of heavy binary assets
    const lightDb = createFakeLightDb({ library_items: [] });
    const adapter = storage.createAdapter({ lightDb, assetsStore: assets });
    await adapter.saveLibrary([{ id: 1, type: 'article', name: 'PDF', renderMode: 'pdf', pdfMeta: { sha256: 'abc123' } }]);
    assert.deepEqual(await lightDb.keys(), ['library_items']);
});

test('index.html pins Dexie 4 and loads storage.js before app.js', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    assert.match(html, /dexie@4\.0\.11\/dist\/dexie\.min\.js/);
    assert.match(html, /storage\.js/);
    assert.ok(html.indexOf('storage.js') < html.indexOf('app.js'));
});

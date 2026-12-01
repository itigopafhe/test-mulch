(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderStorage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const SCHEMA_VERSION = 3;
    const LOCAL_ASSETS_DB_NAME = 'SmartReader_LocalAssets_v1';
    const WORKSPACES_KEY = 'smart_reader_workspaces_v1';
    const ACTIVE_LIBRARY_KEY = 'library_items';
    const DISCOVER_PREFIX = 'discover_reader_items_v1:';
    const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:']);

    function generateUuid() {
        const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
        if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
            return cryptoObj.randomUUID();
        }
        const bytes = new Uint8Array(16);
        if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
            cryptoObj.getRandomValues(bytes);
        } else {
            for (let i = 0; i < 16; i += 1) {
                bytes[i] = Math.floor(Math.random() * 256);
            }
        }
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    async function toUint8Array(input) {
        if (input instanceof Uint8Array) return input;
        if (input instanceof ArrayBuffer) return new Uint8Array(input);
        if (typeof Blob !== 'undefined' && input instanceof Blob) {
            return new Uint8Array(await input.arrayBuffer());
        }
        if (input && typeof input.arrayBuffer === 'function') {
            return new Uint8Array(await input.arrayBuffer());
        }
        if (ArrayBuffer.isView(input)) {
            return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
        }
        const text = String(input ?? '');
        if (typeof TextEncoder !== 'undefined') {
            return new TextEncoder().encode(text);
        }
        return Uint8Array.from(Array.from(text, ch => ch.charCodeAt(0) & 0xff));
    }

    async function computeSha256(input) {
        const bytes = await toUint8Array(input);
        const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : null;
        if (subtle && typeof subtle.digest === 'function') {
            const digest = await subtle.digest('SHA-256', bytes);
            return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
        }
        if (typeof require === 'function') {
            try {
                const nodeCrypto = require('node:crypto');
                return nodeCrypto.createHash('sha256').update(bytes).digest('hex');
            } catch (_) {}
        }
        throw new Error('SHA-256 hashing is unavailable in this environment.');
    }

    function isValidTimestamp(value) {
        return typeof value === 'number' && Number.isFinite(value) && value > 0;
    }

    function ensureEntityMetadata(entity, now = Date.now()) {
        if (!entity || typeof entity !== 'object') return false;
        let changed = false;
        if (typeof entity.uuid !== 'string' || !entity.uuid.trim()) {
            entity.uuid = generateUuid();
            changed = true;
        }
        if (!isValidTimestamp(entity.updatedAt)) {
            const fallback = isValidTimestamp(entity.createdAt) ? entity.createdAt : now;
            entity.updatedAt = Number.isFinite(fallback) ? fallback : Date.now();
            changed = true;
        }
        return changed;
    }

    function stampArticleCollections(article, now = Date.now()) {
        let changed = false;
        if (Array.isArray(article.chapters)) {
            article.chapters.forEach(ch => {
                if (ensureEntityMetadata(ch, now)) changed = true;
            });
        }
        ['words', 'notes', 'questions', 'bookmarks'].forEach(key => {
            if (!Array.isArray(article[key])) return;
            article[key].forEach(entry => {
                if (ensureEntityMetadata(entry, now)) changed = true;
            });
        });
        return changed;
    }

    function stampLibraryMetadata(libraryItems, now = Date.now()) {
        if (!Array.isArray(libraryItems)) return false;
        let changed = false;
        libraryItems.forEach(item => {
            if (!item || typeof item !== 'object') return;
            if (ensureEntityMetadata(item, now)) changed = true;
            if (item.type === 'article' || Array.isArray(item.words) || Array.isArray(item.chapters)) {
                if (stampArticleCollections(item, now)) changed = true;
            }
        });
        return changed;
    }

    function isPendingWord(word) {
        return !!word && word.status === 'pending';
    }

    function isRegisteredWord(word) {
        return !!word && word.status !== 'pending';
    }

    async function collectWorkspaceLibraryKeys(rawDb) {
        const keys = new Set([ACTIVE_LIBRARY_KEY]);
        const workspaces = await rawDb.getItem(WORKSPACES_KEY);
        if (Array.isArray(workspaces)) {
            workspaces.forEach(ws => {
                if (ws && typeof ws.libraryKey === 'string' && ws.libraryKey.trim()) {
                    keys.add(ws.libraryKey);
                }
                if (ws && typeof ws.id === 'string' && ws.id.trim()) {
                    keys.add(`workspace:${ws.id}:library_items`);
                }
            });
        }
        if (typeof rawDb.keys === 'function') {
            try {
                const allKeys = await rawDb.keys();
                (Array.isArray(allKeys) ? allKeys : []).forEach(key => {
                    if (typeof key === 'string' && (key.endsWith(':library_items') || key.startsWith(DISCOVER_PREFIX))) {
                        keys.add(key);
                    }
                });
            } catch (_) {}
        }
        return Array.from(keys);
    }

    async function migrateWorkspaceLibrariesV3(rawDb, _fromVersion, _toVersion, now = Date.now()) {
        if (!rawDb || typeof rawDb.getItem !== 'function' || typeof rawDb.setItem !== 'function') {
            return { migratedKeys: [] };
        }
        const keys = await collectWorkspaceLibraryKeys(rawDb);
        const migratedKeys = [];
        for (const key of keys) {
            const value = await rawDb.getItem(key);
            if (!Array.isArray(value)) continue;
            const changed = stampLibraryMetadata(value, now);
            if (changed) {
                await rawDb.setItem(key, value);
                migratedKeys.push(key);
            }
        }
        return { migratedKeys };
    }

    function createMemoryLocalAssetsStore() {
        const pdfBlobs = new Map();
        const dictChunks = new Map();
        return {
            kind: 'memory',
            async putPdfBlob(sha256, blob, meta = {}) {
                if (!sha256) throw new Error('sha256 is required');
                const now = Date.now();
                const existing = pdfBlobs.get(sha256);
                const record = {
                    sha256,
                    blob,
                    fileName: String(meta.fileName || existing?.fileName || 'document.pdf'),
                    fileSize: Number(meta.fileSize ?? blob?.size ?? existing?.fileSize ?? 0),
                    pageCount: Number(meta.pageCount ?? existing?.pageCount ?? 0),
                    addedAt: existing?.addedAt || now,
                    lastOpenedAt: now
                };
                pdfBlobs.set(sha256, record);
                return record;
            },
            async getPdfBlob(sha256) {
                if (!sha256) return null;
                const record = pdfBlobs.get(sha256) || null;
                if (record) record.lastOpenedAt = Date.now();
                return record;
            },
            async hasPdfBlob(sha256) {
                return !!sha256 && pdfBlobs.has(sha256);
            },
            async deletePdfBlob(sha256) {
                if (!sha256) return;
                pdfBlobs.delete(sha256);
            },
            async listPdfBlobMetas() {
                return Array.from(pdfBlobs.values()).map(({ blob: _blob, ...meta }) => meta);
            },
            async putDictChunk(key, entries, version = 1) {
                if (!key) throw new Error('dict chunk key is required');
                const record = { key, entries: entries || {}, version, cachedAt: Date.now() };
                dictChunks.set(key, record);
                return record;
            },
            async getDictChunk(key) {
                return key ? (dictChunks.get(key) || null) : null;
            },
            async clearDictCache() {
                dictChunks.clear();
            }
        };
    }

    function createLocalAssetsStore(options = {}) {
        const DexieCtor = options.DexieCtor || (typeof globalThis !== 'undefined' ? globalThis.Dexie : null);
        const dbName = options.dbName || LOCAL_ASSETS_DB_NAME;
        if (typeof DexieCtor !== 'function') {
            return createMemoryLocalAssetsStore();
        }
        const dexieDb = new DexieCtor(dbName);
        dexieDb.version(1).stores({
            pdf_blobs: 'sha256, fileName, addedAt, lastOpenedAt',
            dict_chunks: 'key, version, cachedAt'
        });
        const openReady = typeof dexieDb.open === 'function'
            ? dexieDb.open().catch(error => {
                console.warn('Smart Reader Dexie open failed, falling back safely', error);
                return null;
            })
            : Promise.resolve(dexieDb);

        async function readyTable(name) {
            await openReady;
            return dexieDb.table ? dexieDb.table(name) : dexieDb[name];
        }

        return {
            kind: 'dexie',
            dbName,
            dexieDb,
            async putPdfBlob(sha256, blob, meta = {}) {
                if (!sha256) throw new Error('sha256 is required');
                const table = await readyTable('pdf_blobs');
                const existing = await table.get(sha256);
                const now = Date.now();
                const record = {
                    sha256,
                    blob,
                    fileName: String(meta.fileName || existing?.fileName || 'document.pdf'),
                    fileSize: Number(meta.fileSize ?? blob?.size ?? existing?.fileSize ?? 0),
                    pageCount: Number(meta.pageCount ?? existing?.pageCount ?? 0),
                    addedAt: existing?.addedAt || now,
                    lastOpenedAt: now
                };
                await table.put(record);
                return record;
            },
            async getPdfBlob(sha256) {
                if (!sha256) return null;
                const table = await readyTable('pdf_blobs');
                const record = await table.get(sha256);
                if (!record) return null;
                const now = Date.now();
                try {
                    if (typeof table.update === 'function') {
                        await table.update(sha256, { lastOpenedAt: now });
                    }
                } catch (_) {}
                return { ...record, lastOpenedAt: now };
            },
            async hasPdfBlob(sha256) {
                if (!sha256) return false;
                const table = await readyTable('pdf_blobs');
                return !!(await table.get(sha256));
            },
            async deletePdfBlob(sha256) {
                if (!sha256) return;
                const table = await readyTable('pdf_blobs');
                await table.delete(sha256);
            },
            async listPdfBlobMetas() {
                const table = await readyTable('pdf_blobs');
                const rows = await table.toArray();
                return (Array.isArray(rows) ? rows : []).map(({ blob: _blob, ...meta }) => meta);
            },
            async putDictChunk(key, entries, version = 1) {
                if (!key) throw new Error('dict chunk key is required');
                const table = await readyTable('dict_chunks');
                const record = { key, entries: entries || {}, version, cachedAt: Date.now() };
                await table.put(record);
                return record;
            },
            async getDictChunk(key) {
                if (!key) return null;
                const table = await readyTable('dict_chunks');
                return (await table.get(key)) || null;
            },
            async clearDictCache() {
                const table = await readyTable('dict_chunks');
                await table.clear();
            }
        };
    }

    let defaultAssetsStore = null;
    function getDefaultAssetsStore() {
        if (!defaultAssetsStore) {
            defaultAssetsStore = createLocalAssetsStore();
        }
        return defaultAssetsStore;
    }

    function sanitizeHttpUrl(value) {
        const raw = String(value ?? '').trim();
        if (!raw) return '';
        try {
            const parsed = new URL(raw);
            return ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol) ? parsed.href : '';
        } catch (_) {
            return '';
        }
    }

    function normalizeComparableUrl(value) {
        const safe = sanitizeHttpUrl(value);
        if (!safe) return '';
        try {
            const parsed = new URL(safe);
            parsed.hash = '';
            return parsed.href.replace(/\/+$/, '');
        } catch (_) {
            return safe;
        }
    }

    function mergeExternalArticlePayload(libraryItems, payload, now = Date.now()) {
        if (!Array.isArray(libraryItems) || !payload || typeof payload !== 'object') {
            return { addedArticles: 0, mergedWords: 0, mergedNotes: 0, article: null };
        }
        const safeUrl = sanitizeHttpUrl(payload.url);
        const comparableUrl = normalizeComparableUrl(safeUrl);
        const incomingWords = Array.isArray(payload.words) ? payload.words : [];
        const incomingNotes = Array.isArray(payload.notes) ? payload.notes : [];
        let targetArticle = comparableUrl
            ? libraryItems.find(item => item?.type === 'article' && normalizeComparableUrl(item.url) === comparableUrl)
            : null;
        let addedArticles = 0;

        if (!targetArticle) {
            const content = String(payload.content || '').trim();
            if (!content && incomingWords.length === 0 && incomingNotes.length === 0) {
                return { addedArticles: 0, mergedWords: 0, mergedNotes: 0, article: null };
            }
            targetArticle = {
                id: Number.isFinite(Number(payload.id)) ? Number(payload.id) : now,
                uuid: typeof payload.uuid === 'string' && payload.uuid.trim() ? payload.uuid.trim() : generateUuid(),
                type: 'article',
                name: String(payload.title || payload.name || safeUrl || 'Web Article').trim() || 'Web Article',
                parentId: payload.parentId ?? null,
                content,
                url: safeUrl,
                sourceType: 'extension',
                words: [],
                notes: [],
                bookmarks: [],
                questions: [],
                createdAt: now,
                updatedAt: now
            };
            libraryItems.push(targetArticle);
            addedArticles = 1;
        } else {
            if (!targetArticle.content && payload.content) {
                targetArticle.content = String(payload.content);
            }
            targetArticle.updatedAt = now;
        }

        if (!Array.isArray(targetArticle.words)) targetArticle.words = [];
        if (!Array.isArray(targetArticle.notes)) targetArticle.notes = [];
        const existingWordByUuid = new Map(
            targetArticle.words.filter(w => w?.uuid).map(w => [w.uuid, w])
        );
        let mergedWords = 0;

        incomingWords.forEach((rawWord, idx) => {
            if (!rawWord || typeof rawWord !== 'object') return;
            const wordText = String(rawWord.word || '').trim();
            if (!wordText) return;
            const wordUuid = typeof rawWord.uuid === 'string' && rawWord.uuid.trim()
                ? rawWord.uuid.trim()
                : generateUuid();
            const existingWord = existingWordByUuid.get(wordUuid);
            const incomingUpdatedAt = Number.isFinite(Number(rawWord.updatedAt)) ? Number(rawWord.updatedAt) : now;
            if (existingWord) {
                if (incomingUpdatedAt > (Number(existingWord.updatedAt) || 0)) {
                    existingWord.word = wordText;
                    existingWord.meaning = String(rawWord.meaning || '').trim();
                    existingWord.surfaceText = String(rawWord.surfaceText || wordText);
                    existingWord.partOfSpeech = String(rawWord.partOfSpeech || '');
                    existingWord.tags = Array.isArray(rawWord.tags) ? rawWord.tags.slice() : existingWord.tags;
                    existingWord.memo = String(rawWord.memo || '');
                    existingWord.context = String(rawWord.context || '');
                    existingWord.status = rawWord.status === 'pending' ? 'pending' : 'registered';
                    existingWord.updatedAt = incomingUpdatedAt;
                    mergedWords += 1;
                }
                return;
            }
            const status = rawWord.status === 'pending' ? 'pending' : 'registered';
            const meaning = String(rawWord.meaning || '').trim();
            const record = {
                id: Number.isFinite(Number(rawWord.id)) ? Number(rawWord.id) : now + idx + 1,
                uuid: wordUuid,
                word: wordText,
                meaning,
                surfaceText: String(rawWord.surfaceText || wordText),
                partOfSpeech: String(rawWord.partOfSpeech || ''),
                tags: Array.isArray(rawWord.tags) ? rawWord.tags.slice() : [],
                memo: String(rawWord.memo || ''),
                context: String(rawWord.context || ''),
                status,
                memorized: false,
                createdAt: Number.isFinite(Number(rawWord.createdAt)) ? Number(rawWord.createdAt) : now,
                updatedAt: incomingUpdatedAt
            };
            if (rawWord.anchor && typeof rawWord.anchor === 'object') {
                record.anchor = rawWord.anchor;
            }
            existingWordByUuid.set(wordUuid, record);
            targetArticle.words.push(record);
            mergedWords += 1;
        });

        const existingNoteByUuid = new Map(
            targetArticle.notes.filter(n => n?.uuid).map(n => [n.uuid, n])
        );
        let mergedNotes = 0;

        incomingNotes.forEach((rawNote, idx) => {
            if (!rawNote || typeof rawNote !== 'object') return;
            const originalText = String(rawNote.originalText || '').trim();
            if (!originalText) return;
            const noteUuid = typeof rawNote.uuid === 'string' && rawNote.uuid.trim()
                ? rawNote.uuid.trim()
                : generateUuid();
            const existingNote = existingNoteByUuid.get(noteUuid);
            const incomingUpdatedAt = Number.isFinite(Number(rawNote.updatedAt)) ? Number(rawNote.updatedAt) : now;
            if (existingNote) {
                if (incomingUpdatedAt > (Number(existingNote.updatedAt) || 0)) {
                    existingNote.originalText = originalText;
                    existingNote.translation = String(rawNote.translation || '').trim();
                    existingNote.extra = String(rawNote.extra || '').trim();
                    existingNote.updatedAt = incomingUpdatedAt;
                    mergedNotes += 1;
                }
                return;
            }
            const noteRecord = {
                id: Number.isFinite(Number(rawNote.id)) ? Number(rawNote.id) : now + 1000 + idx + 1,
                uuid: noteUuid,
                originalText,
                translation: String(rawNote.translation || '').trim(),
                extra: String(rawNote.extra || '').trim(),
                createdAt: Number.isFinite(Number(rawNote.createdAt)) ? Number(rawNote.createdAt) : now,
                updatedAt: incomingUpdatedAt
            };
            existingNoteByUuid.set(noteUuid, noteRecord);
            targetArticle.notes.push(noteRecord);
            mergedNotes += 1;
        });

        stampLibraryMetadata([targetArticle], now);
        return { addedArticles, mergedWords, mergedNotes, article: targetArticle };
    }

    async function requestStoragePersistence() {
        try {
            const storage = typeof navigator !== 'undefined' ? navigator.storage : null;
            if (!storage || typeof storage.persist !== 'function') return false;
            if (typeof storage.persisted === 'function' && await storage.persisted()) return true;
            return !!(await storage.persist());
        } catch (_) {
            return false;
        }
    }

    function createAdapter(options = {}) {
        const lightDb = options.lightDb || null;
        const assets = options.assetsStore || getDefaultAssetsStore();
        return Object.freeze({
            schemaVersion: SCHEMA_VERSION,
            lightDb,
            assets,
            async loadLibrary(key = ACTIVE_LIBRARY_KEY) {
                if (!lightDb) return [];
                const items = await lightDb.getItem(key);
                return Array.isArray(items) ? items : [];
            },
            async saveLibrary(items, key = ACTIVE_LIBRARY_KEY, now = Date.now()) {
                const list = Array.isArray(items) ? items : [];
                stampLibraryMetadata(list, now);
                if (lightDb) await lightDb.setItem(key, list);
                return list;
            },
            stampLibraryMetadata,
            ensureEntityMetadata,
            computeSha256,
            requestStoragePersistence
        });
    }

    return Object.freeze({
        SCHEMA_VERSION,
        LOCAL_ASSETS_DB_NAME,
        generateUuid,
        computeSha256,
        ensureEntityMetadata,
        stampLibraryMetadata,
        isPendingWord,
        isRegisteredWord,
        migrateWorkspaceLibrariesV3,
        createLocalAssetsStore,
        createMemoryLocalAssetsStore,
        getDefaultAssetsStore,
        mergeExternalArticlePayload,
        requestStoragePersistence,
        createAdapter
    });
});

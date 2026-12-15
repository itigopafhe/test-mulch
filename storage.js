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

    const SHA256_K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];

    function sha256Fallback(bytes) {
        const len = bytes.length;
        const bitLen = len * 8;
        const totalLen = Math.ceil((len + 9) / 64) * 64;
        const padded = new Uint8Array(totalLen);
        padded.set(bytes);
        padded[len] = 0x80;
        const view = new DataView(padded.buffer);
        view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
        view.setUint32(totalLen - 4, bitLen >>> 0, false);

        let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
        let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
        const w = new Uint32Array(64);
        const rotr = (x, n) => (x >>> n) | (x << (32 - n));

        for (let offset = 0; offset < totalLen; offset += 64) {
            for (let i = 0; i < 16; i += 1) {
                w[i] = view.getUint32(offset + i * 4, false);
            }
            for (let i = 16; i < 64; i += 1) {
                const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
                const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
            }
            let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
            for (let i = 0; i < 64; i += 1) {
                const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
                const ch = (e & f) ^ (~e & g);
                const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
                const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const temp2 = (S0 + maj) >>> 0;
                h = g; g = f; f = e; e = (d + temp1) >>> 0;
                d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
            }
            h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
            h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
        }
        return [h0, h1, h2, h3, h4, h5, h6, h7].map(v => v.toString(16).padStart(8, '0')).join('');
    }

    async function computeSha256(input) {
        const bytes = await toUint8Array(input);
        const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : null;
        if (subtle && typeof subtle.digest === 'function') {
            try {
                const digest = await subtle.digest('SHA-256', bytes);
                return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
            } catch (_) {}
        }
        if (typeof require === 'function') {
            try {
                const nodeCrypto = require('node:crypto');
                return nodeCrypto.createHash('sha256').update(bytes).digest('hex');
            } catch (_) {}
        }
        return sha256Fallback(bytes);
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
        let dexieFailed = false;
        const memoryFallback = createMemoryLocalAssetsStore();
        const openReady = typeof dexieDb.open === 'function'
            ? dexieDb.open().catch(error => {
                console.warn('Smart Reader Dexie open failed, falling back safely', error);
                dexieFailed = true;
                return null;
            })
            : Promise.resolve(dexieDb);

        async function readyTable(name) {
            await openReady;
            if (dexieFailed) return null;
            return dexieDb.table ? dexieDb.table(name) : dexieDb[name];
        }

        return {
            kind: 'dexie',
            dbName,
            dexieDb,
            async putPdfBlob(sha256, blob, meta = {}) {
                if (!sha256) throw new Error('sha256 is required');
                const isBinaryLike = blob instanceof Uint8Array
                    || blob instanceof ArrayBuffer
                    || ArrayBuffer.isView(blob)
                    || (typeof Blob !== 'undefined' && blob instanceof Blob)
                    || (blob && typeof blob.arrayBuffer === 'function');
                let bytes = null;
                let storedBlob = blob;
                if (isBinaryLike) {
                    bytes = await toUint8Array(blob);
                    storedBlob = typeof Blob !== 'undefined'
                        ? new Blob([bytes], { type: blob?.type || 'application/pdf' })
                        : bytes;
                }
                const table = await readyTable('pdf_blobs');
                if (!table) return memoryFallback.putPdfBlob(sha256, storedBlob, meta);
                const existing = await table.get(sha256).catch(() => null);
                const now = Date.now();
                const baseMeta = {
                    sha256,
                    fileName: String(meta.fileName || existing?.fileName || 'document.pdf'),
                    fileSize: Number(meta.fileSize ?? bytes?.byteLength ?? storedBlob?.size ?? existing?.fileSize ?? 0),
                    pageCount: Number(meta.pageCount ?? existing?.pageCount ?? 0),
                    addedAt: existing?.addedAt || now,
                    lastOpenedAt: now
                };
                // Store real PDF binaries as Uint8Array bytes (not IndexedDB Blob) to avoid
                // iOS Safari WebKit Blob corruption on subsequent opens.
                const record = bytes
                    ? { ...baseMeta, blob: null, bytes }
                    : { ...baseMeta, blob: storedBlob };
                try {
                    await table.put(record);
                    return bytes ? { ...record, blob: storedBlob } : record;
                } catch (_) {
                    try {
                        const fallbackBytes = bytes || await toUint8Array(storedBlob);
                        const byteRecord = { ...baseMeta, blob: null, bytes: fallbackBytes };
                        await table.put(byteRecord);
                        return { ...byteRecord, blob: storedBlob };
                    } catch (_fallbackErr) {
                        dexieFailed = true;
                        return memoryFallback.putPdfBlob(sha256, storedBlob, meta);
                    }
                }
            },
            async getPdfBlob(sha256) {
                if (!sha256) return null;
                const table = await readyTable('pdf_blobs');
                if (!table) return memoryFallback.getPdfBlob(sha256);
                let record = null;
                try {
                    record = await table.get(sha256);
                } catch (_) {
                    return memoryFallback.getPdfBlob(sha256);
                }
                if (!record) return memoryFallback.getPdfBlob(sha256);
                const now = Date.now();
                if (!record.blob && record.bytes) {
                    const reconstructed = typeof Blob !== 'undefined'
                        ? new Blob([record.bytes], { type: 'application/pdf' })
                        : record.bytes;
                    return { ...record, blob: reconstructed, lastOpenedAt: now };
                }
                return { ...record, lastOpenedAt: now };
            },
            async hasPdfBlob(sha256) {
                if (!sha256) return false;
                const table = await readyTable('pdf_blobs');
                if (!table) return memoryFallback.hasPdfBlob(sha256);
                return !!(await table.get(sha256)) || memoryFallback.hasPdfBlob(sha256);
            },
            async deletePdfBlob(sha256) {
                if (!sha256) return;
                await memoryFallback.deletePdfBlob(sha256);
                const table = await readyTable('pdf_blobs');
                if (table) await table.delete(sha256);
            },
            async listPdfBlobMetas() {
                const table = await readyTable('pdf_blobs');
                if (!table) return memoryFallback.listPdfBlobMetas();
                const rows = await table.toArray();
                return (Array.isArray(rows) ? rows : []).map(({ blob: _blob, bytes: _bytes, ...meta }) => meta);
            },
            async putDictChunk(key, entries, version = 1) {
                if (!key) throw new Error('dict chunk key is required');
                const table = await readyTable('dict_chunks');
                if (!table) return memoryFallback.putDictChunk(key, entries, version);
                const record = { key, entries: entries || {}, version, cachedAt: Date.now() };
                await table.put(record);
                return record;
            },
            async getDictChunk(key) {
                if (!key) return null;
                const table = await readyTable('dict_chunks');
                if (!table) return memoryFallback.getDictChunk(key);
                return (await table.get(key)) || null;
            },
            async clearDictCache() {
                await memoryFallback.clearDictCache();
                const table = await readyTable('dict_chunks');
                if (table) await table.clear();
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
                    if (typeof rawWord.memorized === 'boolean') {
                        existingWord.memorized = rawWord.memorized;
                    }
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
                memorized: Boolean(rawWord.memorized),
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
        sha256Fallback,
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

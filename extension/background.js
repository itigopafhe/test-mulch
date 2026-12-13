const PAGES_KEY = 'smart_reader_ext_pages_v1';
const APP_URL_KEY = 'smart_reader_ext_app_url';
const DEFAULT_APP_URL = 'https://rai7776.github.io/test-mulch/';

function normalizeUrl(rawUrl) {
    try {
        const parsed = new URL(String(rawUrl || ''));
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
        parsed.hash = '';
        return parsed.href.replace(/\/+$/, '');
    } catch (_) {
        return '';
    }
}

function generateUuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `ext-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeTags(raw) {
    const parts = Array.isArray(raw) ? raw : String(raw || '').split(/[,、]/);
    const seen = new Set();
    const out = [];
    parts.forEach(part => {
        const tag = String(part || '').trim();
        if (!tag || seen.has(tag)) return;
        seen.add(tag);
        out.push(tag);
    });
    return out;
}

async function readPages() {
    const res = await chrome.storage.local.get([PAGES_KEY]);
    return (res && res[PAGES_KEY] && typeof res[PAGES_KEY] === 'object') ? res[PAGES_KEY] : {};
}

async function writePages(pages) {
    await chrome.storage.local.set({ [PAGES_KEY]: pages });
}

function ensurePageRecord(pages, payload, now) {
    const urlKey = normalizeUrl(payload?.url);
    if (!urlKey) return { urlKey: '', page: null };
    const existing = pages[urlKey] || {
        uuid: generateUuid(),
        url: payload.url,
        title: String(payload.title || 'Web Article'),
        content: String(payload.content || ''),
        words: [],
        notes: [],
        synced: false,
        createdAt: now,
        updatedAt: now
    };
    if (!Array.isArray(existing.words)) existing.words = [];
    if (!Array.isArray(existing.notes)) existing.notes = [];
    if (!existing.content && payload?.content) existing.content = String(payload.content);
    if (payload?.title) existing.title = String(payload.title);
    pages[urlKey] = existing;
    return { urlKey, page: existing };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'SAVE_WORD') {
        (async () => {
            const payload = message.payload || {};
            const pages = await readPages();
            const now = Date.now();
            const { urlKey, page } = ensurePageRecord(pages, payload, now);
            if (!urlKey || !page) return { ok: false, error: 'Invalid URL' };
            const meaning = String(payload.meaning || '').trim();
            const wordText = String(payload.word || '').trim();
            const word = {
                uuid: generateUuid(),
                word: wordText,
                surfaceText: String(payload.surfaceText || wordText).trim(),
                meaning,
                partOfSpeech: String(payload.partOfSpeech || ''),
                tags: normalizeTags(payload.tags),
                memo: String(payload.memo || ''),
                context: String(payload.context || ''),
                status: payload.status === 'pending' && !meaning ? 'pending' : (meaning ? 'registered' : 'pending'),
                memorized: Boolean(payload.memorized),
                createdAt: now,
                updatedAt: now
            };
            page.words.push(word);
            page.synced = false;
            page.updatedAt = now;
            await writePages(pages);
            return { ok: true, word, page };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'UPDATE_WORD') {
        (async () => {
            const payload = message.payload || {};
            const urlKey = normalizeUrl(payload.url);
            const pages = await readPages();
            const page = urlKey ? pages[urlKey] : null;
            if (!page || !Array.isArray(page.words)) return { ok: false };
            const target = page.words.find(w => w.uuid === payload.uuid);
            if (!target) return { ok: false };
            const now = Date.now();
            const meaning = String(payload.meaning || '').trim();
            target.word = String(payload.word || target.word).trim();
            target.surfaceText = String(payload.surfaceText || target.surfaceText || target.word).trim();
            target.meaning = meaning;
            target.partOfSpeech = String(payload.partOfSpeech || '');
            target.tags = normalizeTags(payload.tags);
            target.memo = String(payload.memo || '');
            target.context = String(payload.context || '');
            target.status = meaning ? 'registered' : 'pending';
            if (typeof payload.memorized === 'boolean') {
                target.memorized = payload.memorized;
            }
            target.updatedAt = now;
            page.synced = false;
            page.updatedAt = now;
            await writePages(pages);
            return { ok: true, word: target, page };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'TOGGLE_MEMORIZED') {
        (async () => {
            const urlKey = normalizeUrl(message.url);
            const pages = await readPages();
            const page = urlKey ? pages[urlKey] : null;
            if (!page || !Array.isArray(page.words)) return { ok: false };
            const target = page.words.find(w => w.uuid === message.uuid);
            if (!target) return { ok: false };
            const now = Date.now();
            target.memorized = Boolean(message.memorized);
            target.updatedAt = now;
            page.synced = false;
            page.updatedAt = now;
            await writePages(pages);
            return { ok: true, word: target, page };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'DELETE_WORD') {
        (async () => {
            const urlKey = normalizeUrl(message.url);
            const pages = await readPages();
            const page = urlKey ? pages[urlKey] : null;
            if (!page) return { ok: false };
            page.words = (page.words || []).filter(w => w.uuid !== message.uuid);
            page.updatedAt = Date.now();
            await writePages(pages);
            return { ok: true, page };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'SAVE_NOTE') {
        (async () => {
            const payload = message.payload || {};
            const pages = await readPages();
            const now = Date.now();
            const { urlKey, page } = ensurePageRecord(pages, payload, now);
            if (!urlKey || !page) return { ok: false, error: 'Invalid URL' };
            const note = {
                uuid: generateUuid(),
                originalText: String(payload.originalText || '').trim(),
                translation: String(payload.translation || '').trim(),
                extra: String(payload.extra || '').trim(),
                createdAt: now,
                updatedAt: now
            };
            page.notes.push(note);
            page.synced = false;
            page.updatedAt = now;
            await writePages(pages);
            return { ok: true, note, page };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'UPDATE_NOTE') {
        (async () => {
            const payload = message.payload || {};
            const urlKey = normalizeUrl(payload.url);
            const pages = await readPages();
            const page = urlKey ? pages[urlKey] : null;
            if (!page || !Array.isArray(page.notes)) return { ok: false };
            const target = page.notes.find(n => n.uuid === payload.uuid);
            if (!target) return { ok: false };
            const now = Date.now();
            target.originalText = String(payload.originalText || target.originalText).trim();
            target.translation = String(payload.translation || '').trim();
            target.extra = String(payload.extra || '').trim();
            target.updatedAt = now;
            page.synced = false;
            page.updatedAt = now;
            await writePages(pages);
            return { ok: true, note: target, page };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'DELETE_NOTE') {
        (async () => {
            const urlKey = normalizeUrl(message.url);
            const pages = await readPages();
            const page = urlKey ? pages[urlKey] : null;
            if (!page) return { ok: false };
            page.notes = (page.notes || []).filter(n => n.uuid !== message.uuid);
            page.updatedAt = Date.now();
            await writePages(pages);
            return { ok: true, page };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'GET_PAGE_DATA') {
        (async () => {
            const urlKey = normalizeUrl(message.url);
            const pages = await readPages();
            const appRes = await chrome.storage.local.get([APP_URL_KEY]);
            return {
                ok: true,
                page: urlKey ? (pages[urlKey] || null) : null,
                appUrl: appRes?.[APP_URL_KEY] || DEFAULT_APP_URL
            };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'GET_PENDING_SYNC') {
        (async () => {
            const pages = await readPages();
            const articles = Object.values(pages).filter(p =>
                p && !p.synced && ((Array.isArray(p.words) && p.words.length > 0) || (Array.isArray(p.notes) && p.notes.length > 0))
            );
            return { ok: true, articles };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'MARK_SYNCED') {
        (async () => {
            const urls = Array.isArray(message.urls) ? message.urls.map(normalizeUrl).filter(Boolean) : [];
            const pages = await readPages();
            urls.forEach(key => {
                if (pages[key]) pages[key].synced = true;
            });
            await writePages(pages);
            return { ok: true };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'GET_STATUS') {
        (async () => {
            const pages = await readPages();
            const urlKey = normalizeUrl(message.url);
            const current = urlKey ? (pages[urlKey] || null) : null;
            const unsynced = Object.values(pages).filter(p =>
                p && !p.synced && ((p.words?.length || 0) > 0 || (p.notes?.length || 0) > 0)
            ).length;
            const totalWords = Object.values(pages).reduce((sum, p) => sum + (p?.words?.length || 0), 0);
            const totalNotes = Object.values(pages).reduce((sum, p) => sum + (p?.notes?.length || 0), 0);
            const appRes = await chrome.storage.local.get([APP_URL_KEY]);
            return {
                ok: true,
                pageWordCount: current?.words?.length || 0,
                pageNoteCount: current?.notes?.length || 0,
                unsyncedCount: unsynced,
                totalWords,
                totalNotes,
                appUrl: appRes?.[APP_URL_KEY] || DEFAULT_APP_URL,
                allPages: Object.values(pages)
            };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'SET_APP_URL') {
        (async () => {
            const safe = normalizeUrl(message.appUrl) || DEFAULT_APP_URL;
            await chrome.storage.local.set({ [APP_URL_KEY]: safe });
            return { ok: true, appUrl: safe };
        })().then(sendResponse);
        return true;
    }

    return false;
});

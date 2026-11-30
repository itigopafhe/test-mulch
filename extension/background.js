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

async function readPages() {
    const res = await chrome.storage.local.get([PAGES_KEY]);
    return (res && res[PAGES_KEY] && typeof res[PAGES_KEY] === 'object') ? res[PAGES_KEY] : {};
}

async function writePages(pages) {
    await chrome.storage.local.set({ [PAGES_KEY]: pages });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'SAVE_WORD') {
        (async () => {
            const payload = message.payload || {};
            const urlKey = normalizeUrl(payload.url);
            if (!urlKey) return { ok: false, error: 'Invalid URL' };
            const pages = await readPages();
            const now = Date.now();
            const existing = pages[urlKey] || {
                uuid: generateUuid(),
                url: payload.url,
                title: String(payload.title || 'Web Article'),
                content: String(payload.content || ''),
                words: [],
                synced: false,
                createdAt: now,
                updatedAt: now
            };
            if (!existing.content && payload.content) existing.content = String(payload.content);
            if (payload.title) existing.title = String(payload.title);
            const word = {
                uuid: generateUuid(),
                word: String(payload.word || '').trim(),
                surfaceText: String(payload.surfaceText || payload.word || '').trim(),
                meaning: String(payload.meaning || '').trim(),
                partOfSpeech: String(payload.partOfSpeech || ''),
                tags: Array.isArray(payload.tags) ? payload.tags : [],
                memo: String(payload.memo || ''),
                context: String(payload.context || ''),
                status: payload.status === 'pending' ? 'pending' : 'registered',
                createdAt: now,
                updatedAt: now
            };
            existing.words.push(word);
            existing.synced = false;
            existing.updatedAt = now;
            pages[urlKey] = existing;
            await writePages(pages);
            return { ok: true, word, page: existing };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'GET_PAGE_DATA') {
        (async () => {
            const urlKey = normalizeUrl(message.url);
            const pages = await readPages();
            return { ok: true, page: urlKey ? (pages[urlKey] || null) : null };
        })().then(sendResponse);
        return true;
    }

    if (message.type === 'GET_PENDING_SYNC') {
        (async () => {
            const pages = await readPages();
            const articles = Object.values(pages).filter(p => p && !p.synced && Array.isArray(p.words) && p.words.length > 0);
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
            const unsynced = Object.values(pages).filter(p => p && !p.synced && p.words?.length).length;
            const totalWords = Object.values(pages).reduce((sum, p) => sum + (p?.words?.length || 0), 0);
            const appRes = await chrome.storage.local.get([APP_URL_KEY]);
            return {
                ok: true,
                pageWordCount: current?.words?.length || 0,
                unsyncedCount: unsynced,
                totalWords,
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

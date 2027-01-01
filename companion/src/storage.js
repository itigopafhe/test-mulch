import {
    APP_URL_KEY,
    DEFAULT_APP_URL,
    LEGACY_APP_HOST,
    STORAGE_KEY,
    normalizeUrl
} from './constants.js';

export async function gmGet(key, fallbackValue) {
    try {
        if (typeof GM !== 'undefined' && typeof GM.getValue === 'function') {
            return await GM.getValue(key, fallbackValue);
        }
        if (typeof GM_getValue === 'function') {
            return GM_getValue(key, fallbackValue);
        }
    } catch (_) {}
    try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallbackValue : raw;
    } catch (_) {
        return fallbackValue;
    }
}

export async function gmSet(key, value) {
    try {
        if (typeof GM !== 'undefined' && typeof GM.setValue === 'function') {
            await GM.setValue(key, value);
            return;
        }
        if (typeof GM_setValue === 'function') {
            GM_setValue(key, value);
            return;
        }
    } catch (_) {}
    try {
        localStorage.setItem(key, String(value));
    } catch (_) {}
}

export async function gmGetJson(key, fallbackValue) {
    try {
        const raw = await gmGet(key, null);
        if (raw === null || raw === undefined || raw === '') return fallbackValue;
        if (typeof raw === 'string') {
            const parsed = JSON.parse(raw);
            return parsed === null || parsed === undefined ? fallbackValue : parsed;
        }
        return raw;
    } catch (_) {
        return fallbackValue;
    }
}

export async function gmSetJson(key, value) {
    if (value === null || value === undefined) {
        await gmSet(key, '');
        return;
    }
    await gmSet(key, JSON.stringify(value));
}

export async function readAppUrl() {
    const stored = String((await gmGet(APP_URL_KEY, DEFAULT_APP_URL)) || '').trim();
    if (!stored) return DEFAULT_APP_URL;
    try {
        const parsed = new URL(stored);
        if (parsed.hostname === LEGACY_APP_HOST) {
            await gmSet(APP_URL_KEY, DEFAULT_APP_URL);
            return DEFAULT_APP_URL;
        }
        return parsed.href;
    } catch (_) {
        return DEFAULT_APP_URL;
    }
}

export async function readPages() {
    try {
        const raw = await gmGet(STORAGE_KEY, '{}');
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
        return {};
    }
}

export async function writePages(pages) {
    await gmSet(STORAGE_KEY, JSON.stringify(pages || {}));
}

export function isSmartReaderAppPage() {
    return !!(document.getElementById('library-section') && document.getElementById('reader-wrapper'));
}

export async function syncPendingToSmartReaderApp() {
    await gmSet(APP_URL_KEY, location.origin + location.pathname);
    const pages = await readPages();
    const unsynced = Object.values(pages).filter(p =>
        p && !p.synced && ((Array.isArray(p.words) && p.words.length > 0) || (Array.isArray(p.notes) && p.notes.length > 0))
    );
    if (!unsynced.length) return;

    const requestId = `us-sync-${Date.now()}`;
    const onAck = async (event) => {
        if (event.source !== window) return;
        const data = event.data;
        if (!data || data.source !== 'smart-reader-app' || data.type !== 'SMART_READER_EXTENSION_SYNC_ACK' || data.requestId !== requestId) {
            return;
        }
        window.removeEventListener('message', onAck);
        const latest = await readPages();
        unsynced.forEach(article => {
            const key = normalizeUrl(article.url);
            if (key && latest[key]) latest[key].synced = true;
        });
        await writePages(latest);
    };
    window.addEventListener('message', onAck);

    window.postMessage({
        source: 'smart-reader-extension',
        type: 'SMART_READER_EXTENSION_SYNC',
        requestId,
        articles: unsynced
    }, window.location.origin);
}

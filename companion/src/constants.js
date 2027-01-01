export const STORAGE_KEY = 'smart_reader_userscript_pages_v1';
export const APP_URL_KEY = 'smart_reader_userscript_app_url_v1';
export const BAR_POS_KEY = 'smart_reader_userscript_bar_pos_v1';
export const FAB_TOP_KEY = 'smart_reader_userscript_fab_top_v1';
export const DEFAULT_APP_URL = 'https://itigopafhe.github.io/test-mulch/';
export const LEGACY_APP_HOST = 'rai7776.github.io';
export const HIGHLIGHT_STYLE_ID = 'smart-reader-us-highlight-style';
export const HOST_ID = 'smart-reader-us-shadow-host';
export const SELECTION_CACHE_TTL_MS = 8000;

export function normalizeTags(raw) {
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

export function normalizeUrl(rawUrl) {
    try {
        const parsed = new URL(String(rawUrl || ''));
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
        parsed.hash = '';
        return parsed.href.replace(/\/+$/, '');
    } catch (_) {
        return '';
    }
}

export function generateUuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `us-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function speakWord(text) {
    const spoken = String(text || '').trim();
    if (!spoken || typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        return;
    }
    try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(spoken);
        const docLang = String(document.documentElement?.lang || '').trim();
        utterance.lang = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(docLang) ? docLang : 'en-US';
        window.speechSynthesis.speak(utterance);
    } catch (_) {}
}

export function createSvgIcon(type, size = 15) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    const paths = {
        book: [
            'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'
        ],
        word: [
            'M12 5v14',
            'M5 12h14'
        ],
        note: [
            'M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z',
            'M15 3v4a2 2 0 0 0 2 2h4'
        ],
        marker: [
            'm9 11-6 6v3h9l3-3',
            'm22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4'
        ],
        list: [
            'M8 6h13',
            'M8 12h13',
            'M8 18h13',
            'M3 6h.01',
            'M3 12h.01',
            'M3 18h.01'
        ],
        close: [
            'M18 6 6 18',
            'M6 6 18 18'
        ],
        grip: [
            'M9 5h.01',
            'M9 12h.01',
            'M9 19h.01',
            'M15 5h.01',
            'M15 12h.01',
            'M15 19h.01'
        ]
    }[type] || [];

    paths.forEach(d => {
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', d);
        svg.appendChild(path);
    });
    return svg;
}

export function createSpeakerSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    const poly = document.createElementNS(ns, 'polygon');
    poly.setAttribute('points', '11 5 6 9 2 9 2 15 6 15 11 19 11 5');
    const path1 = document.createElementNS(ns, 'path');
    path1.setAttribute('d', 'M15.54 8.46a5 5 0 0 1 0 7.07');
    const path2 = document.createElementNS(ns, 'path');
    path2.setAttribute('d', 'M19.07 4.93a10 10 0 0 1 0 14.14');
    svg.append(poly, path1, path2);
    return svg;
}

export function createJumpArrowSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', '7');
    line.setAttribute('y1', '17');
    line.setAttribute('x2', '17');
    line.setAttribute('y2', '7');
    const poly = document.createElementNS(ns, 'polyline');
    poly.setAttribute('points', '7 7 17 7 17 17');
    svg.append(line, poly);
    return svg;
}

export function findNextPendingWord(words, currentUuid) {
    const list = Array.isArray(words) ? words : [];
    const currentIndex = currentUuid ? list.findIndex(w => w && w.uuid === currentUuid) : -1;
    const after = currentIndex >= 0
        ? list.slice(currentIndex + 1).find(w => w && w.status === 'pending' && w.uuid !== currentUuid)
        : null;
    if (after) return after;
    return list.find(w => w && w.status === 'pending' && w.uuid !== currentUuid) || null;
}

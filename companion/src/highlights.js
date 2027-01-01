import { HIGHLIGHT_STYLE_ID, HOST_ID } from './constants.js';

export function ensureHighlightStyle() {
    if (document.getElementById(HIGHLIGHT_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = HIGHLIGHT_STYLE_ID;
    style.textContent = `
        mark.sr-ext-highlight {
            background: #b0e8f7;
            color: inherit;
            padding: 0 2px;
            border-radius: 2px;
            cursor: pointer;
        }
        mark.sr-ext-highlight[data-status="pending"] {
            background: #c8f0d8;
        }
        mark.sr-ext-highlight[data-type="note"] {
            background: rgba(243, 156, 18, 0.14);
            border-bottom: 2px solid #f39c12;
            border-radius: 2px;
        }
        mark.sr-ext-highlight.sr-ext-pulse {
            outline: 2px solid #e67e22;
            outline-offset: 1px;
        }
    `;
    (document.head || document.documentElement).appendChild(style);
}

export function clearHighlightsFromDom() {
    document.querySelectorAll('mark.sr-ext-highlight').forEach(mark => {
        const parent = mark.parentNode;
        if (!parent) return;
        parent.replaceChild(document.createTextNode(mark.textContent || ''), mark);
        parent.normalize();
    });
}

export function applyHighlightsToDom(words, notes) {
    if (!document.body) return;
    ensureHighlightStyle();
    const terms = [];
    (Array.isArray(notes) ? notes : []).forEach(n => {
        const text = String(n?.originalText || '').trim();
        if (text.length >= 2) {
            terms.push({ text, type: 'note', status: 'registered', uuid: n.uuid || '' });
        }
    });
    (Array.isArray(words) ? words : []).forEach(w => {
        const text = String(w?.surfaceText || w?.word || '').trim();
        if (text.length >= 2) {
            terms.push({
                text,
                type: 'word',
                status: w.status === 'pending' ? 'pending' : 'registered',
                uuid: w.uuid || ''
            });
        }
    });
    terms.sort((a, b) => b.text.length - a.text.length);
    if (!terms.length) return;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const parentTag = node.parentElement?.tagName;
        if (!node.nodeValue || !node.nodeValue.trim()) continue;
        if (!parentTag || ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'MARK'].includes(parentTag)) continue;
        if (node.parentElement.closest(`#${HOST_ID}`)) continue;
        textNodes.push(node);
    }

    textNodes.forEach(node => {
        const raw = node.nodeValue;
        const lower = raw.toLowerCase();
        const matches = [];
        for (const term of terms) {
            const needle = term.text.toLowerCase();
            if (!needle) continue;
            let from = 0;
            while (from <= lower.length - needle.length) {
                const idx = lower.indexOf(needle, from);
                if (idx < 0) break;
                const end = idx + needle.length;
                const overlaps = matches.some(m => idx < m.end && m.start < end);
                if (!overlaps) {
                    matches.push({ start: idx, end, term });
                }
                from = end;
            }
        }
        if (!matches.length) return;
        matches.sort((a, b) => a.start - b.start);

        const fragment = document.createDocumentFragment();
        let cursor = 0;
        for (const m of matches) {
            if (m.start > cursor) {
                fragment.appendChild(document.createTextNode(raw.slice(cursor, m.start)));
            }
            const mark = document.createElement('mark');
            mark.className = 'sr-ext-highlight';
            mark.dataset.type = m.term.type;
            mark.dataset.status = m.term.status;
            if (m.term.uuid) mark.dataset.uuid = m.term.uuid;
            mark.textContent = raw.slice(m.start, m.end);
            mark.addEventListener('click', ev => {
                ev.stopPropagation();
                void openListDrawer(m.term.type === 'note' ? 'notes' : 'words');
            });
            fragment.appendChild(mark);
            cursor = m.end;
        }
        if (cursor < raw.length) {
            fragment.appendChild(document.createTextNode(raw.slice(cursor)));
        }
        node.parentNode?.replaceChild(fragment, node);
    });
}

export function refreshDomHighlights(page) {
    clearHighlightsFromDom();
    if (page) applyHighlightsToDom(page.words, page.notes);
}

export function extractReadableArticle() {
    const candidate = document.querySelector('article, main, [role="main"]') || document.body;
    const blocks = candidate
        ? Array.from(candidate.querySelectorAll('h1, h2, h3, p, li'))
            .map(el => String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim())
            .filter(text => text.length >= 20)
        : [];
    const content = blocks.length
        ? blocks.join('\n\n')
        : String(candidate?.innerText || '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 30000);
    return {
        title: String(document.title || location.hostname || 'Web Article').trim(),
        url: location.href,
        content
    };
}

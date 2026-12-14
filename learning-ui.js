(function(root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderLearningUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    'use strict';
    function recentKey(state) {
        const id = state?.activeWorkspaceId ?? state?.activeWorkspace?.id;
        return id === undefined || id === null ? null : 'smartreader_recent_article:' + String(id);
    }
    function remember(storage, state, article) {
        const key = recentKey(state);
        if (!key || article?.id === undefined || article?.id === null) return;
        try { storage.setItem(key, JSON.stringify({ articleId:article.id })); } catch (_) {}
    }
    function recent(storage, state, items) {
        const key = recentKey(state);
        if (!key) return null;
        try {
            const saved = JSON.parse(storage.getItem(key) || 'null');
            if (saved?.articleId === undefined || saved?.articleId === null) return null;
            return items.find(item => item?.type === 'article' && String(item.id) === String(saved?.articleId)) || null;
        } catch (_) { return null; }
    }
    function folderLinkUrl(item) {
        if (!item || item.type !== 'folder') return null;
        const raw = String(item.url || '').trim();
        if (!raw) return null;
        try {
            const url = new URL(raw);
            return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
        } catch (_) { return null; }
    }
    function normalizeFolderLinkInput(value) {
        const raw = String(value ?? '').trim();
        if (!raw) return { ok: true, url: null };
        const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
        try {
            const url = new URL(withScheme);
            if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, url: null };
            return { ok: true, url: url.href };
        } catch (_) { return { ok: false, url: null }; }
    }
    function normalizeImportUrlInput(value) {
        const result = normalizeFolderLinkInput(value);
        if (!result.ok || !result.url) return { ok: false, url: null };
        return { ok: true, url: result.url };
    }
    function ao3FullWorkUrl(value) {
        const raw = String(value || '');
        try {
            const url = new URL(raw);
            if (url.hostname !== 'archiveofourown.org' && url.hostname !== 'www.archiveofourown.org') return url.href;
            const match = url.pathname.match(/^\/works\/(\d+)/);
            if (!match) return url.href;
            return 'https://archiveofourown.org/works/' + match[1] + '?view_full_work=true';
        } catch (_) { return raw; }
    }
    function buildReaderProxyUrl(value) {
        return 'https://r.jina.ai/' + String(value || '');
    }
    function parseReaderProxyText(text) {
        const raw = String(text || '');
        if (/Shields are up|prove that you are not a robot|Just a moment\.\.\./.test(raw)) {
            return { title: '', body: '', blocked: true };
        }
        const titleMatch = raw.match(/^Title:[ \t]*(.+)$/m);
        const title = titleMatch ? titleMatch[1].trim() : '';
        const marker = raw.indexOf('Markdown Content:');
        let body = marker >= 0 ? raw.slice(marker + 'Markdown Content:'.length) : raw;
        body = body
            .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/^#{1,6}[ \t]+/gm, '')
            .replace(/^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/gm, '')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        return { title, body, blocked: false };
    }
    function renderLibrary(doc, items, folderId, navigate, open, storage, state) {
        const section = doc.getElementById('library-section');
        const folder = items.find(item => item.type === 'folder' && String(item.id) === String(folderId));
        if (section) section.classList.toggle('in-folder', !!folder);
        const nav = doc.getElementById('breadcrumbs');
        if (nav) {
            nav.replaceChildren();
            nav.style.display = '';
            const path = folder ? globalThis.SmartReaderReaderHeader.path(folder, items) : [{label:'本棚',current:true}];
            const list = doc.createElement('ol');
            path.forEach(crumb => {
                const li = doc.createElement('li');
                const label = doc.createElement(crumb.current ? 'span' : 'button');
                label.textContent = crumb.label;
                label.title = crumb.label;
                if (crumb.current) label.setAttribute('aria-current','page');
                else { label.type = 'button'; label.onclick = () => navigate(crumb.id); }
                li.appendChild(label); list.appendChild(li);
            });
            const linkUrl = folderLinkUrl(folder);
            if (linkUrl) {
                const linkButton = doc.createElement('button');
                linkButton.type = 'button';
                linkButton.className = 'breadcrumb-folder-link';
                linkButton.textContent = '↗';
                linkButton.title = `${folder.name || 'フォルダ'}のリンクを開く`;
                linkButton.setAttribute('aria-label', `${folder.name || 'フォルダ'}のリンクを開く`);
                linkButton.onclick = () => globalThis.open?.(linkUrl, '_blank', 'noopener,noreferrer');
                const lastItem = list.lastElementChild;
                if (lastItem) lastItem.appendChild(linkButton);
            }
            nav.appendChild(list);
        }
        const card = doc.getElementById('recent-article');
        if (!card) return;
        const article = recent(storage, state, items);
        card.hidden = !article || !!folder;
        card.replaceChildren();
        if (article) {
            const bar = doc.createElement('button');
            bar.type = 'button';
            bar.className = 'learning-resume-bar';
            bar.onclick = () => open(article.id);
            const ns = 'http://www.w3.org/2000/svg';
            const icon = doc.createElementNS(ns, 'svg');
            icon.setAttribute('aria-hidden', 'true');
            icon.setAttribute('viewBox', '0 0 24 24');
            icon.setAttribute('width', '14');
            icon.setAttribute('height', '14');
            icon.setAttribute('fill', 'none');
            icon.setAttribute('stroke', 'currentColor');
            icon.setAttribute('stroke-width', '2');
            icon.setAttribute('stroke-linecap', 'round');
            icon.setAttribute('stroke-linejoin', 'round');
            const p1 = doc.createElementNS(ns, 'path');
            p1.setAttribute('d', 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20');
            const p2 = doc.createElementNS(ns, 'path');
            p2.setAttribute('d', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z');
            icon.append(p1, p2);

            const hint = doc.createElement('small');
            hint.className = 'learning-resume-label';
            hint.textContent = '前回の続き';
            const title = doc.createElement('strong');
            title.className = 'learning-resume-title';
            title.textContent = article.name || '無題';
            const chevron = doc.createElement('span');
            chevron.className = 'learning-resume-chevron';
            chevron.setAttribute('aria-hidden', 'true');
            chevron.textContent = '›';

            bar.append(icon, hint, title, chevron);
            card.append(bar);
        }
    }
    return Object.freeze({ recentKey, remember, recent, renderLibrary, folderLinkUrl, normalizeFolderLinkInput, normalizeImportUrlInput, ao3FullWorkUrl, buildReaderProxyUrl, parseReaderProxyText });
});

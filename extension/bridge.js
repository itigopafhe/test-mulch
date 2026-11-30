(function () {
    'use strict';

    async function pushPendingToSmartReader() {
        const res = await chrome.runtime.sendMessage({ type: 'GET_PENDING_SYNC' });
        if (!res?.ok || !Array.isArray(res.articles) || res.articles.length === 0) return;
        const requestId = `sync-${Date.now()}`;

        const onAck = (event) => {
            if (event.source !== window) return;
            const data = event.data;
            if (!data || data.source !== 'smart-reader-app' || data.type !== 'SMART_READER_EXTENSION_SYNC_ACK' || data.requestId !== requestId) {
                return;
            }
            window.removeEventListener('message', onAck);
            chrome.runtime.sendMessage({
                type: 'MARK_SYNCED',
                urls: res.articles.map(a => a.url)
            });
        };
        window.addEventListener('message', onAck);

        window.postMessage({
            source: 'smart-reader-extension',
            type: 'SMART_READER_EXTENSION_SYNC',
            requestId,
            articles: res.articles
        }, window.location.origin);
    }

    window.addEventListener('smartreader:workspace-ready', () => {
        void pushPendingToSmartReader();
    });
    setTimeout(() => { void pushPendingToSmartReader(); }, 1200);
})();

document.addEventListener('DOMContentLoaded', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const status = await chrome.runtime.sendMessage({ type: 'GET_STATUS', url: tab?.url || '' });

    document.getElementById('page-words').textContent = String(status?.pageWordCount || 0);
    document.getElementById('page-notes').textContent = String(status?.pageNoteCount || 0);
    document.getElementById('unsynced-count').textContent = String(status?.unsyncedCount || 0);
    document.getElementById('total-words').textContent = String(status?.totalWords || 0);
    document.getElementById('total-notes').textContent = String(status?.totalNotes || 0);

    const urlInput = document.getElementById('app-url');
    urlInput.value = status?.appUrl || 'https://rai7776.github.io/test-mulch/';

    urlInput.addEventListener('change', async () => {
        await chrome.runtime.sendMessage({ type: 'SET_APP_URL', appUrl: urlInput.value });
    });

    document.getElementById('open-sync-btn').addEventListener('click', async () => {
        const res = await chrome.runtime.sendMessage({ type: 'SET_APP_URL', appUrl: urlInput.value });
        await chrome.tabs.create({ url: res?.appUrl || urlInput.value });
    });

    document.getElementById('export-json-btn').addEventListener('click', () => {
        const data = {
            format: 'smart-reader-extension-export',
            exportedAt: new Date().toISOString(),
            articles: status?.allPages || []
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `smart-reader-extension-${Date.now()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
});

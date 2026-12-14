(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderLayout = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const PC_PIN_SETTING_KEY = 'smart-reader-pc-pinned-panel-v1';

    function shouldIgnoreShortcut(event) {
        if (!event || event.ctrlKey || event.metaKey || event.altKey) return true;
        const target = event.target;
        if (!target) return false;
        const tag = String(target.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
        if (target.isContentEditable) return true;
        return false;
    }

    function resolveShortcutAction(event, context = {}) {
        if (shouldIgnoreShortcut(event)) return null;
        const key = String(event.key || '');
        if (key === '?') return 'toggle-shortcut-help';
        if (key === 'Escape') return 'escape';
        if (!context.isReaderActive) return null;

        const lower = key.toLowerCase();
        if (lower === 'm') return 'pending-mark';
        if (lower === 'a') return 'open-modal';
        if (lower === 's') return 'toggle-panel';
        if (lower === 'b') return 'toggle-bilingual';
        if (lower === 'f') return context.isPdfActive ? 'pdf-fullscreen' : 'toggle-reader-fullscreen';
        if (context.isPdfActive) {
            if (key === 'ArrowLeft') return 'pdf-prev';
            if (key === 'ArrowRight') return 'pdf-next';
        }
        return null;
    }

    function isReaderFullscreen() {
        return typeof document !== 'undefined' && document.body.classList.contains('reader-fullscreen-mode');
    }

    function toggleReaderFullscreen(force) {
        if (typeof document === 'undefined') return false;
        const next = force !== undefined ? !!force : !isReaderFullscreen();
        document.body.classList.toggle('reader-fullscreen-mode', next);
        const mobileBtn = document.getElementById('mobile-fullscreen-toggle-btn');
        if (mobileBtn) {
            mobileBtn.classList.toggle('is-active', next);
            mobileBtn.setAttribute('aria-pressed', String(next));
            const labelEl = mobileBtn.querySelector?.('.quickbar-label');
            if (labelEl) labelEl.textContent = next ? '解除' : '全画面';
            else mobileBtn.textContent = next ? '通常表示' : '全画面';
        }
        const desktopBtn = document.getElementById('reader-fullscreen-toggle-btn');
        if (desktopBtn) {
            desktopBtn.classList.toggle('is-active', next);
            desktopBtn.setAttribute('aria-pressed', String(next));
            desktopBtn.textContent = next ? '通常表示' : '全画面';
        }
        const exitBtn = document.getElementById('reader-fullscreen-exit-btn');
        if (exitBtn) exitBtn.hidden = !next;
        return next;
    }

    function isPcPinned(localStorageRef = typeof localStorage !== 'undefined' ? localStorage : null) {
        try {
            return localStorageRef?.getItem(PC_PIN_SETTING_KEY) === 'true';
        } catch (_) {
            return false;
        }
    }

    function applyPcPinState(pinned) {
        if (typeof document === 'undefined') return;
        document.body.classList.toggle('pc-panel-pinned', !!pinned);
        const btn = document.getElementById('pc-pin-panel-btn');
        if (btn) {
            btn.setAttribute('aria-pressed', String(!!pinned));
            btn.classList.toggle('is-active', !!pinned);
        }
        if (pinned && document.body.classList.contains('reader-mode-active')) {
            document.getElementById('side-panel')?.classList.add('is-open');
        }
    }

    function togglePcPin() {
        const next = !isPcPinned();
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(PC_PIN_SETTING_KEY, next ? 'true' : 'false');
            }
        } catch (_) {}
        applyPcPinState(next);
    }

    function toggleShortcutHelp(force) {
        if (typeof document === 'undefined') return;
        const overlay = document.getElementById('shortcut-help-overlay');
        if (!overlay) return;
        const show = force !== undefined ? !!force : overlay.hidden;
        overlay.hidden = !show;
    }

    function handleKeydown(event) {
        if (typeof document === 'undefined') return;
        const isReaderActive = document.body.classList.contains('reader-mode-active');
        const isPdfActive = typeof currentArticle !== 'undefined' && currentArticle?.renderMode === 'pdf';
        const action = resolveShortcutAction(event, { isReaderActive, isPdfActive });
        if (!action) return;

        if (action === 'toggle-shortcut-help') {
            event.preventDefault();
            toggleShortcutHelp();
        } else if (action === 'escape') {
            const help = document.getElementById('shortcut-help-overlay');
            if (help && !help.hidden) {
                toggleShortcutHelp(false);
                return;
            }
            const modal = document.getElementById('unified-modal-overlay');
            if (modal?.classList.contains('show') && typeof closeModal === 'function') {
                closeModal();
                return;
            }
            if (isReaderFullscreen()) {
                toggleReaderFullscreen(false);
            }
        } else if (action === 'pending-mark') {
            event.preventDefault();
            if (typeof quickAddPendingMarker === 'function') void quickAddPendingMarker();
        } else if (action === 'open-modal') {
            event.preventDefault();
            if (typeof openUnifiedModal === 'function') openUnifiedModal();
        } else if (action === 'toggle-panel') {
            event.preventDefault();
            if (typeof togglePanel === 'function') togglePanel();
        } else if (action === 'toggle-bilingual') {
            event.preventDefault();
            globalThis.SmartReaderBilingual?.toggle?.();
        } else if (action === 'toggle-reader-fullscreen') {
            event.preventDefault();
            toggleReaderFullscreen();
        } else if (action === 'pdf-fullscreen') {
            event.preventDefault();
            globalThis.SmartReaderPdfViewer?.toggleFullscreen?.();
        } else if (action === 'pdf-prev') {
            event.preventDefault();
            const pdf = globalThis.SmartReaderPdfViewer;
            if (pdf) void pdf.goToPage((pdf.getState().currentPage || 1) - (pdf.getState().spreadMode || 1));
        } else if (action === 'pdf-next') {
            event.preventDefault();
            const pdf = globalThis.SmartReaderPdfViewer;
            if (pdf) void pdf.goToPage((pdf.getState().currentPage || 1) + (pdf.getState().spreadMode || 1));
        }
    }

    function init() {
        if (typeof document === 'undefined') return;
        applyPcPinState(isPcPinned());
        document.addEventListener('keydown', handleKeydown);
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init, { once: true });
        } else {
            init();
        }
    }

    return Object.freeze({
        PC_PIN_SETTING_KEY,
        shouldIgnoreShortcut,
        resolveShortcutAction,
        isPcPinned,
        applyPcPinState,
        togglePcPin,
        isReaderFullscreen,
        toggleReaderFullscreen,
        toggleShortcutHelp
    });
});

import { BAR_POS_KEY, FAB_TOP_KEY, normalizeUrl } from './constants.js';
import { refreshDomHighlights } from './highlights.js';
import {
    gmGetJson,
    isSmartReaderAppPage,
    readAppUrl,
    readPages,
    syncPendingToSmartReaderApp
} from './storage.js';
import {
    applySavedFabPosition,
    closeQuickPopover,
    ensureShadowUi,
    extractSelectionPayload,
    isEventInsideHost,
    openQuickPopover,
    refreshFloatingControls,
    state
} from './ui.js';

function bootstrapCompanion() {
    if (globalThis.__smartReaderUserscriptLoaded) return;
    globalThis.__smartReaderUserscriptLoaded = true;

    if (isSmartReaderAppPage()) {
        window.addEventListener('smartreader:workspace-ready', () => {
            void syncPendingToSmartReaderApp();
        });
        setTimeout(() => { void syncPendingToSmartReaderApp(); }, 1000);
        return;
    }

    // iOS / iPad Safari の選択解除対策：有効な選択範囲を8秒キャッシュ（空選択は無視）
    document.addEventListener('selectionchange', () => {
        const picked = extractSelectionPayload(window.getSelection?.());
        if (!picked) return;
        state.cachedSelection = {
            text: picked.text,
            context: picked.context,
            cachedAt: Date.now()
        };
    });

    // PC マウス選択時のみ選択箇所の近くに1行クイックポップオーバーを表示（タッチ・ペン時はOSメニューと競合させない）
    document.addEventListener('pointerup', e => {
        if (e.pointerType !== 'mouse') return;
        if (isEventInsideHost(e)) return;
        if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) {
            return;
        }
        setTimeout(() => {
            const picked = extractSelectionPayload(window.getSelection?.());
            if (!picked) return;
            const rect = picked.range.getBoundingClientRect();
            if (!rect || (rect.width === 0 && rect.height === 0)) return;
            const anchorX = Math.round(rect.left + rect.width / 2);
            const anchorY = Math.round(rect.top);
            openQuickPopover(picked, anchorX, anchorY);
        }, 10);
    });

    // 本文クリックでクイックポップオーバーを閉じる
    document.addEventListener('pointerdown', e => {
        if (!state.isQuickOpen) return;
        if (isEventInsideHost(e)) return;
        closeQuickPopover();
    });

    // PC向け Esc ショートカット（クイックポップオーバー → モーダル → 一覧ドロワー）
    document.addEventListener('keydown', e => {
        if (e.isComposing || e.key !== 'Escape') return;
        if (state.isQuickOpen) {
            e.preventDefault();
            closeQuickPopover();
            return;
        }
        const shadow = ensureShadowUi();
        const overlay = shadow.getElementById('sr-overlay');
        if (overlay && overlay.classList.contains('show')) {
            e.preventDefault();
            state.pendingReviewActive = false;
            overlay.classList.remove('show');
            return;
        }
        const drawerOverlay = shadow.getElementById('sr-drawer-overlay');
        if (drawerOverlay && drawerOverlay.classList.contains('show')) {
            e.preventDefault();
            drawerOverlay.classList.remove('show');
        }
    });

    (async () => {
        state.cachedAppUrl = await readAppUrl();
        state.savedBarPos = await gmGetJson(BAR_POS_KEY, null);
        const savedFabTop = await gmGetJson(FAB_TOP_KEY, null);
        state.savedFabTopRatio = typeof savedFabTop === 'number' ? savedFabTop : null;

        ensureShadowUi();
        applySavedFabPosition();

        const urlKey = normalizeUrl(location.href);
        if (!urlKey) return;
        const pages = await readPages();
        const page = pages[urlKey];
        if (page) {
            refreshDomHighlights(page);
            await refreshFloatingControls(page);
        }
    })();
}

bootstrapCompanion();

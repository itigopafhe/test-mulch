export const COMPANION_STYLES = `
    :host {
        color-scheme: light;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Kaku Gothic ProN", sans-serif;
    }
    :where(div, span, button, input, textarea, select, svg, a, p, label) {
        box-sizing: border-box;
        font-family: inherit;
    }
    /* 常駐FAB（モノトーンすりガラス丸ボタン・上下ドラッグ退避対応） */
    .sr-list-fab {
        position: fixed;
        right: 14px;
        top: calc(46% + 56px);
        z-index: 2147483100;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        border: 1px solid rgba(250, 247, 242, 0.28);
        background: rgba(63, 47, 36, 0.9);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #f4f4f5;
        padding: 0;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.24), 0 1px 4px rgba(0, 0, 0, 0.16);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        transition: background 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease;
    }
    .sr-list-fab:hover {
        background: rgba(24, 24, 27, 0.96);
        transform: translateY(-1px);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3), 0 2px 6px rgba(0, 0, 0, 0.18);
    }
    .sr-list-fab.open {
        background: rgba(39, 39, 42, 0.94);
    }
    .sr-fab-badge {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: #6f533c;
        border: 1.5px solid #faf7f2;
        color: #ffffff;
        font-size: 10px;
        font-weight: 700;
        line-height: 1;
        display: none;
        align-items: center;
        justify-content: center;
        pointer-events: none;
    }
    .sr-fab-badge.show {
        display: inline-flex;
    }

    /* 1行フローティング・ガラスドック（ドラッグ移動・位置保存対応） */
    .sr-bar {
        position: fixed;
        left: 50%;
        bottom: 16px;
        transform: translateX(-50%);
        z-index: 2147483100;
        display: none;
        flex-wrap: nowrap;
        align-items: center;
        gap: 4px;
        max-width: calc(100vw - 16px);
        overflow-x: auto;
        scrollbar-width: none;
        padding: 6px 10px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(24, 24, 27, 0.86);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        color: #f4f4f5;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.34), 0 2px 8px rgba(0, 0, 0, 0.2);
        touch-action: manipulation;
    }
    .sr-bar::-webkit-scrollbar {
        display: none;
    }
    .sr-bar.show {
        display: flex;
    }
    .sr-bar.dragging {
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.44), 0 4px 12px rgba(0, 0, 0, 0.24);
    }
    .sr-bar-grip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 30px;
        padding: 0;
        margin-left: -2px;
        border: none;
        background: transparent;
        color: rgba(255, 255, 255, 0.44);
        border-radius: 999px;
        cursor: grab;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        flex-shrink: 0;
        transition: color 0.14s ease, background 0.14s ease;
    }
    .sr-bar-grip:hover {
        color: rgba(255, 255, 255, 0.88);
        background: rgba(255, 255, 255, 0.09);
    }
    .sr-bar-grip:active {
        cursor: grabbing;
        color: #ffffff;
    }
    .sr-bar-group {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
    }
    .sr-bar-sep {
        width: 1px;
        height: 20px;
        background: rgba(255, 255, 255, 0.15);
        margin: 0 2px;
        flex-shrink: 0;
    }
    .sr-bar-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        height: 32px;
        border: 1px solid transparent;
        background: transparent;
        color: #e4e4e7;
        border-radius: 999px;
        padding: 0 10px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        white-space: nowrap;
        flex-shrink: 0;
        touch-action: manipulation;
        transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
    }
    .sr-bar-btn:hover {
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
    }
    .sr-bar-btn svg {
        flex-shrink: 0;
    }
    .sr-bar-btn.word {
        background: rgba(111, 83, 60, 0.88);
        border-color: rgba(255, 255, 255, 0.14);
        color: #ffffff;
    }
    .sr-bar-btn.word:hover {
        background: #846348;
    }
    .sr-bar-btn.note {
        color: #fdba74;
    }
    .sr-bar-btn.note:hover {
        background: rgba(249, 115, 22, 0.22);
        color: #ffedd5;
    }
    .sr-bar-btn.pending {
        color: #86efac;
    }
    .sr-bar-btn.pending:hover {
        background: rgba(34, 197, 94, 0.22);
        color: #dcfce7;
    }
    .sr-bar-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.15);
        color: #fafafa;
        font-size: 11px;
        font-weight: 700;
        line-height: 1;
    }
    .sr-bar-close {
        width: 30px;
        height: 30px;
        padding: 0;
        color: #a1a1aa;
    }
    .sr-bar-close:hover {
        color: #ffffff;
    }

    /* PCマウス選択時の1行クイックポップオーバー */
    .sr-quick-popover {
        position: fixed;
        z-index: 2147483250;
        display: none;
        align-items: center;
        gap: 4px;
        max-width: calc(100vw - 16px);
        padding: 5px 7px;
        border-radius: 999px;
        background: rgba(24, 24, 27, 0.94);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        color: #f4f4f5;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.34);
        border: 1px solid rgba(255, 255, 255, 0.14);
        flex-wrap: nowrap;
        overflow-x: auto;
        scrollbar-width: none;
    }
    .sr-quick-popover::-webkit-scrollbar {
        display: none;
    }
    .sr-quick-popover.show {
        display: inline-flex;
    }
    .sr-quick-popover button {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 28px;
        padding: 0 10px;
        border: 1px solid transparent;
        border-radius: 999px;
        background: transparent;
        color: #f4f4f5;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.14s ease, color 0.14s ease;
    }
    .sr-quick-popover button:hover {
        background: rgba(255, 255, 255, 0.12);
    }
    .sr-quick-popover button.word {
        background: rgba(111, 83, 60, 0.92);
        color: #ffffff;
    }
    .sr-quick-popover button.word:hover {
        background: #846348;
    }
    .sr-quick-popover button.note {
        color: #fdba74;
    }
    .sr-quick-popover button.pending {
        color: #86efac;
    }

    /* バー連動トースト通知 */
    .sr-toast {
        position: fixed;
        left: 50%;
        bottom: 24px;
        transform: translateX(-50%);
        z-index: 2147483300;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        max-width: calc(100vw - 24px);
        padding: 8px 14px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(24, 24, 27, 0.92);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #f4f4f5;
        font-size: 12.5px;
        font-weight: 600;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.18s ease;
        white-space: nowrap;
    }
    .sr-toast.show {
        opacity: 1;
    }

    /* モーダル＆保存一覧ドロワー */
    .sr-overlay, .sr-drawer-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        background: rgba(31, 26, 22, 0.48);
        display: none;
        align-items: flex-end;
        justify-content: center;
        color: #2f261f;
    }
    .sr-overlay.show, .sr-drawer-overlay.show { display: flex; }
    .sr-overlay.sr-desktop { align-items: center; padding: 16px; }
    .sr-overlay.sr-desktop .sr-modal { border-radius: 14px; }
    .sr-drawer-overlay.sr-desktop { justify-content: flex-end; align-items: stretch; }
    .sr-drawer-overlay.sr-desktop .sr-drawer { width: 410px; max-height: 100%; border-radius: 0; border-left: 1px solid #e4dcd2; }
    .sr-modal, .sr-drawer {
        background: #faf7f2;
        color: #2f261f;
        border-top: 1px solid #e4dcd2;
        width: 100%;
        max-width: 460px;
        max-height: 86%;
        overflow-y: auto;
        overflow-x: hidden;
        touch-action: pan-y;
        overscroll-behavior: contain;
        border-radius: 16px 16px 0 0;
        padding: 15px 14px calc(16px + env(safe-area-inset-bottom, 0px));
        box-shadow: 0 12px 32px rgba(31, 26, 22, 0.25);
        display: flex;
        flex-direction: column;
        gap: 9px;
    }
    .sr-modal h3, .sr-drawer-header h3 { margin: 0; font-size: 16px; color: #2f261f; }
    .sr-drawer-title-wrap {
        display: inline-flex;
        align-items: baseline;
        gap: 6px;
        min-width: 0;
    }
    .sr-version-tag {
        font-size: 11px;
        font-weight: 600;
        color: #8b7d70;
    }
    .sr-mode-switch, .sr-drawer-tabs { display: flex; gap: 6px; margin: 2px 0; }
    .sr-mode-switch button, .sr-drawer-tabs button {
        flex: 1; padding: 7px 10px; border-radius: 8px; border: 1px solid #e4dcd2;
        background: #fff; color: #5c5046; font-weight: 600; cursor: pointer; font-size: 13px;
    }
    .sr-mode-switch button.active, .sr-drawer-tabs button.active {
        background: #6f533c; color: #fff; border-color: #6f533c;
    }
    .sr-modal label {
        display: block;
        margin-top: 6px;
        margin-bottom: 3px;
        font-size: 12px;
        font-weight: 600;
        color: #5c5046;
    }
    .sr-modal input, .sr-modal textarea, .sr-modal select {
        width: 100%; padding: 8px 10px;
        border: 1px solid #ded5ca; border-radius: 8px; font-size: 16px;
        background: #fff; color: #2f261f;
    }
    .sr-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
    .sr-actions button {
        min-height: 36px; padding: 7px 14px; border-radius: 8px; border: 1px solid #ded5ca;
        background: #fff; color: #2f261f; cursor: pointer; font-size: 14px; font-weight: 600;
    }
    .sr-actions .del { background: #b83b32; color: #fff; border-color: #b83b32; }
    .sr-actions .del:hover { background: #9f2f27; border-color: #9f2f27; }
    .sr-actions button[hidden] { display: none; }
    .sr-actions .save { background: #6f533c; color: #fff; border-color: #6f533c; }
    .sr-drawer-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .sr-drawer-close {
        border: 1px solid #e4dcd2; background: #fff; color: #5c5046;
        border-radius: 999px; width: 32px; height: 32px; cursor: pointer; font-size: 15px; font-weight: 600;
        display: inline-flex; align-items: center; justify-content: center;
    }
    .sr-sync-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 8px 10px; border-radius: 10px; background: #f3ede4; border: 1px solid #e4dcd2;
        font-size: 12px; color: #4f4339;
    }
    .sr-sync-link {
        text-decoration: none; background: #6f533c; color: #fff; padding: 6px 11px;
        border-radius: 8px; font-weight: 600; white-space: nowrap; font-size: 12px;
    }
    .sr-drawer-controls {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 6px 10px; border-radius: 10px; background: #fff; border: 1px solid #e4dcd2;
    }
    .sr-drawer-controls[hidden] { display: none; }
    .sr-toggle-label {
        display: inline-flex; align-items: center; gap: 6px;
        font-size: 12.5px; font-weight: 600; color: #5c5046; cursor: pointer;
    }
    .sr-toggle-label input[type="checkbox"] {
        width: 16px; height: 16px; margin: 0; accent-color: #6f533c; cursor: pointer;
    }
    .sr-pending-banner {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 8px 10px; border-radius: 10px; background: #eff8f2; border: 1px solid #bfe3cb;
        font-size: 12.5px; font-weight: 600; color: #24573c;
    }
    .sr-pending-banner[hidden] { display: none; }
    .sr-pending-banner button {
        padding: 5px 10px; border-radius: 7px; border: 1px solid #8fd1a8;
        background: #fff; color: #1f5136; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .sr-card {
        border: 1px solid #e4dcd2; border-radius: 10px; padding: 8px 9px;
        background: #fff; font-size: 13px; color: #2f261f;
        display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center;
        column-gap: 6px; row-gap: 3px;
    }
    .sr-card.pending { border-left: 4px solid #52b788; background: #f6fef9; cursor: pointer; }
    .sr-card.memorized { opacity: 0.68; background: #f7f4ef; }
    .sr-card.memorized .sr-word-text { text-decoration: line-through; color: #7a7066; }
    .sr-word-row {
        display: grid; grid-template-columns: minmax(0, 1.02fr) minmax(0, 0.98fr);
        align-items: center; gap: 5px; min-width: 0;
    }
    .sr-word-left {
        display: flex; align-items: center; gap: 3px; min-width: 0;
    }
    .sr-check {
        width: 17px; height: 17px; flex: 0 0 17px; margin: 0;
        accent-color: #6f533c; cursor: pointer;
    }
    .sr-audio-btn {
        display: inline-flex; align-items: center; justify-content: center;
        flex: 0 0 24px; width: 24px; height: 24px; padding: 0; border: none;
        border-radius: 6px; background: transparent; color: #6e6257; cursor: pointer;
        touch-action: manipulation;
    }
    .sr-audio-btn:hover { background: #f3ede4; color: #6f533c; }
    .sr-word-text {
        font-weight: 700; font-size: 13.5px; line-height: 1.28; color: #2f261f;
        min-width: 0; overflow-wrap: anywhere;
    }
    .sr-badge {
        background: #dcfce7; color: #15803d; padding: 1px 6px; border-radius: 999px;
        font-size: 10.5px; font-weight: 700; flex: 0 0 auto; white-space: nowrap;
    }
    .sr-meaning-right {
        color: #6f533c; font-weight: 700; font-size: 12.5px; line-height: 1.28;
        min-width: 0; overflow-wrap: anywhere;
    }
    .sr-memo-row {
        grid-column: 1 / -1; font-size: 11.5px; color: #6e6257;
        padding-left: 22px; white-space: pre-wrap; overflow-wrap: anywhere;
    }
    .sr-card-actions {
        grid-column: 2; grid-row: 1; display: flex; gap: 3px; justify-content: flex-end; align-items: center;
    }
    .sr-card-actions button, .sr-note-footer button {
        min-height: 30px; padding: 4px 6px; font-size: 11.5px; font-weight: 600;
        border: 1px solid #e4dcd2; background: #fff; color: #5c5046;
        border-radius: 6px; cursor: pointer; white-space: nowrap;
        touch-action: manipulation;
    }
    .sr-card-actions button:hover, .sr-note-footer button:hover {
        background: #f6f1ea; border-color: #d0c3b4;
    }
    .sr-card-actions button.del, .sr-note-footer button.del {
        color: #b43b31; border-color: #e8c4c0; background: #fdf5f4;
    }
    .sr-card-actions button.sr-jump-btn, .sr-note-footer button.sr-jump-btn {
        display: inline-flex; align-items: center; justify-content: center;
        min-width: 28px; padding: 3px 5px;
    }
    .sr-card.note {
        display: flex; flex-direction: column; align-items: stretch; gap: 6px;
        border: 1px solid #e4dcd2; border-left: 4px solid #d9822b;
        background: #fff; padding: 10px; border-radius: 10px;
    }
    .sr-note-orig { font-size: 13.5px; line-height: 1.45; color: #2f261f; white-space: pre-wrap; overflow-wrap: anywhere; }
    .sr-note-divider { border: none; border-top: 1px solid #ece5dc; margin: 0; }
    .sr-note-trans { font-size: 13px; color: #6f533c; font-weight: 600; white-space: pre-wrap; overflow-wrap: anywhere; }
    .sr-note-extra {
        font-size: 12px; color: #5c5046; background: #f6f1ea; border: 1px solid #e8e0d5;
        padding: 6px 8px; border-radius: 6px; white-space: pre-wrap; overflow-wrap: anywhere;
    }
    .sr-note-footer { display: flex; gap: 5px; justify-content: flex-end; }
`;

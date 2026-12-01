(function () {
    'use strict';

    function isTouchClipboardHost() {
        return /iPad|iPhone|iPod/.test(navigator.userAgent)
            || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
            || window.matchMedia?.('(pointer: coarse)').matches;
    }

    function setFriendlyStatus(message, isError = false) {
        const status = document.getElementById('bulk-import-status');
        if (!status) return;
        status.textContent = message || '';
        status.classList.toggle('is-error', !!isError);
    }

    function pasteArea() {
        return document.getElementById('bulk-import-input');
    }

    function focusPasteArea() {
        const area = pasteArea();
        if (!area) return;
        area.focus({ preventScroll: true });
        area.scrollIntoView({ behavior: 'smooth', block: 'center' });
        try {
            area.setSelectionRange(area.value.length, area.value.length);
        } catch (_) {}
    }

    function legacyCopy(text) {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', '');
        helper.setAttribute('aria-hidden', 'true');
        helper.style.position = 'fixed';
        helper.style.top = '0';
        helper.style.left = '-9999px';
        helper.style.width = '1px';
        helper.style.height = '1px';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.focus();
        helper.select();
        try { helper.setSelectionRange(0, helper.value.length); } catch (_) {}
        let copied = false;
        try { copied = document.execCommand('copy'); } catch (_) {}
        helper.remove();
        return copied;
    }

    function ensureManualPromptBox() {
        let details = document.getElementById('bulk-prompt-manual');
        if (details) return details;

        details = document.createElement('details');
        details.id = 'bulk-prompt-manual';
        details.className = 'bulk-prompt-manual';
        details.innerHTML = `
            <summary>コピーできない場合：プロンプトを表示</summary>
            <p>下の欄を長押しして「すべて選択」→「コピー」してください。</p>
            <textarea id="bulk-prompt-manual-text" readonly spellcheck="false"></textarea>
            <button type="button" id="bulk-prompt-select-all" class="btn-sub">全文を選択</button>`;

        const aiBody = document.querySelector('.bulk-import-ai-body');
        if (aiBody) aiBody.appendChild(details);
        else document.querySelector('.bulk-import-actions-top')?.insertAdjacentElement('afterend', details);

        details.querySelector('#bulk-prompt-select-all')?.addEventListener('click', () => {
            const area = details.querySelector('#bulk-prompt-manual-text');
            if (!area) return;
            area.focus();
            area.select();
            try { area.setSelectionRange(0, area.value.length); } catch (_) {}
            setFriendlyStatus('プロンプト全文を選択しました。コピーしてください。');
        });
        return details;
    }

    function showManualPrompt(prompt) {
        const details = ensureManualPromptBox();
        const area = details.querySelector('#bulk-prompt-manual-text');
        if (area) area.value = prompt;
        details.open = true;
        requestAnimationFrame(() => {
            if (!area) return;
            area.focus();
            area.select();
            try { area.setSelectionRange(0, area.value.length); } catch (_) {}
            details.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
    }

    function flashButton(button, text) {
        if (!button) return;
        const original = button.dataset.defaultLabel || button.textContent;
        button.dataset.defaultLabel = original;
        button.textContent = text;
        clearTimeout(button._bulkLabelTimer);
        button._bulkLabelTimer = setTimeout(() => {
            button.textContent = button.dataset.defaultLabel || original;
        }, 1800);
    }

    async function handlePromptCopy(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const button = event.currentTarget;

        if (typeof window.buildSmartReaderBulkAiPrompt !== 'function') {
            setFriendlyStatus('AI用プロンプトを作成できませんでした。ページを再読み込みしてください。', true);
            return;
        }

        const prompt = window.buildSmartReaderBulkAiPrompt();
        let copied = false;

        // iPhone / iPad Safariでは、ユーザー操作中にexecCommandを先に試す方が安定する。
        if (isTouchClipboardHost()) copied = legacyCopy(prompt);

        if (!copied && navigator.clipboard?.writeText) {
            try {
                await navigator.clipboard.writeText(prompt);
                copied = true;
            } catch (_) {}
        }

        if (!copied) copied = legacyCopy(prompt);

        if (copied) {
            flashButton(button, '✓ コピーしました');
            setFriendlyStatus('AI用プロンプトをコピーしました。ChatGPTなどへ貼り付けてください。');
            const manual = document.getElementById('bulk-prompt-manual');
            if (manual) manual.open = false;
            return;
        }

        showManualPrompt(prompt);
        flashButton(button, 'プロンプトを表示しました');
        setFriendlyStatus('自動コピーが使えないため、プロンプトを表示しました。長押しでコピーしてください。');
    }

    async function handlePasteButton(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const area = pasteArea();
        if (!area) return;

        if (navigator.clipboard?.readText) {
            try {
                const value = await navigator.clipboard.readText();
                if (value) {
                    area.value = value;
                    area.dispatchEvent(new Event('input', { bubbles: true }));
                    setFriendlyStatus('クリップボードから貼り付けました。「解析して確認」を押してください。');
                    return;
                }
            } catch (_) {}
        }

        focusPasteArea();
        setFriendlyStatus('');
    }

    function moveDuplicateSetting() {
        const parseRow = document.querySelector('.bulk-import-parse-row');
        const label = parseRow?.querySelector('label');
        if (!parseRow || !label || document.getElementById('bulk-import-duplicate-details')) return;

        const details = document.createElement('details');
        details.id = 'bulk-import-duplicate-details';
        details.className = 'bulk-import-duplicate-details';
        const summary = document.createElement('summary');
        summary.textContent = '重複データの扱い';
        details.appendChild(summary);
        details.appendChild(label);
        parseRow.insertAdjacentElement('afterend', details);
    }

    async function handleArticleCopy(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const button = event.currentTarget;
        const body = typeof window.getSmartReaderBulkArticleText === 'function'
            ? window.getSmartReaderBulkArticleText()
            : '';
        if (!body) {
            setFriendlyStatus('コピーできる本文がありません。', true);
            return;
        }
        let copied = false;
        if (isTouchClipboardHost()) copied = legacyCopy(body);
        if (!copied && navigator.clipboard?.writeText) {
            try {
                await navigator.clipboard.writeText(body);
                copied = true;
            } catch (_) {}
        }
        if (!copied) copied = legacyCopy(body);
        if (copied) {
            flashButton(button, '本文をコピーしました');
            setFriendlyStatus('現在の章の本文をコピーしました。');
        } else {
            setFriendlyStatus('本文のコピーに失敗しました。', true);
        }
    }

    function improveLabels() {
        moveDuplicateSetting();
    }

    function bindClipboardFixes() {
        const copy = document.getElementById('bulk-import-copy-prompt');
        const copyArticle = document.getElementById('bulk-import-copy-article');
        const paste = document.getElementById('bulk-import-paste');
        if (copy && !copy.dataset.mobileClipboardFixed) {
            copy.dataset.mobileClipboardFixed = '1';
            copy.addEventListener('click', handlePromptCopy, true);
        }
        if (copyArticle && !copyArticle.dataset.mobileClipboardFixed) {
            copyArticle.dataset.mobileClipboardFixed = '1';
            copyArticle.addEventListener('click', handleArticleCopy, true);
        }
        if (paste && !paste.dataset.mobileClipboardFixed) {
            paste.dataset.mobileClipboardFixed = '1';
            paste.addEventListener('click', handlePasteButton, true);
        }
    }

    function injectMobileStyles() {
        if (document.getElementById('bulk-import-mobile-fix-style')) return;
        const style = document.createElement('style');
        style.id = 'bulk-import-mobile-fix-style';
        style.textContent = `
            .bulk-prompt-manual {
                margin: 8px 0 4px;
                padding: 8px 10px;
                border: 1px solid #c6dce2;
                border-radius: 8px;
                background: #fff;
            }
            .bulk-prompt-manual summary { cursor: pointer; font-weight: 700; color: #244852; font-size: 12.5px; }
            .bulk-prompt-manual p { margin: 7px 0; color: #5c5349; font-size: 12px; }
            #bulk-prompt-manual-text { width: 100%; min-height: 130px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px !important; box-sizing: border-box; }
            #bulk-prompt-select-all { margin-top: 6px; padding: 5px 10px; font-size: 12px; border-radius: 7px; }

            @media (max-width: 700px) {
                #bulk-import-overlay.show {
                    align-items: flex-end;
                    padding: 0;
                }
                .bulk-import-modal {
                    width: 100vw !important;
                    max-width: none !important;
                    max-height: 92dvh !important;
                    margin: 0;
                    padding: 13px 14px 10px !important;
                    border-radius: 16px 16px 0 0 !important;
                    overflow-y: auto;
                    overflow-x: hidden !important;
                    touch-action: pan-y;
                    overscroll-behavior: contain;
                }
                .bulk-import-heading {
                    position: sticky;
                    top: -13px;
                    z-index: 4;
                    margin: 0 0 6px;
                    padding: 4px 0 8px;
                    background: rgba(255,255,255,.98);
                    border-bottom: 1px solid #eee;
                }
                .bulk-import-input {
                    font-family: -apple-system, BlinkMacSystemFont, sans-serif !important;
                    font-size: 16px !important;
                }
                .bulk-import-review {
                    max-height: none !important;
                    overflow: visible !important;
                }
            }`;
        document.head.appendChild(style);
    }

    function enhance() {
        improveLabels();
        bindClipboardFixes();
        injectMobileStyles();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(enhance));
    } else {
        requestAnimationFrame(enhance);
    }
})();

(function () {
    'use strict';

    const BUTTON_ID = 'smart-reader-settings-button';
    const OVERLAY_ID = 'smart-reader-settings-overlay';
    const LANGUAGE_OPTIONS = [
        ['ja', '日本語'], ['en', 'English'], ['zh', '中文'], ['es', 'Español'],
        ['ko', '한국어'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português'], ['it', 'Italiano']
    ];

    function database() {
        try { return typeof db !== 'undefined' ? db : null; } catch (_) { return null; }
    }

    function workspaceApi() { return window.SmartReaderWorkspace || null; }
    function workspaceState() { return window.SmartReaderWorkspaceState || null; }

    function selectOption(value, label) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        return option;
    }

    function button(text, className, handler) {
        const element = document.createElement('button');
        element.type = 'button';
        element.textContent = text;
        if (className) element.className = className;
        if (handler) element.addEventListener('click', handler);
        return element;
    }

    function section(title, description) {
        const element = document.createElement('section');
        element.className = 'settings-hub-section';
        const heading = document.createElement('h3');
        heading.textContent = title;
        element.appendChild(heading);
        if (description) {
            const paragraph = document.createElement('p');
            paragraph.className = 'settings-hub-section-description';
            paragraph.textContent = description;
            element.appendChild(paragraph);
        }
        return element;
    }

    function field(labelText, control, valueElement) {
        const row = document.createElement('label');
        row.className = 'settings-hub-field';
        const header = document.createElement('span');
        header.className = 'settings-hub-field-label';
        header.textContent = labelText;
        if (valueElement) header.appendChild(valueElement);
        row.append(header, control);
        return row;
    }

    function currentReaderSetting(name, fallback) {
        try {
            if (typeof readerSettings !== 'undefined' && readerSettings && readerSettings[name] !== undefined) {
                return Number(readerSettings[name]);
            }
        } catch (_) {}
        return fallback;
    }

    function applyReaderSetting(type, value) {
        try {
            if (typeof updateSetting === 'function') {
                updateSetting(type, value);
                return true;
            }
        } catch (error) {
            console.warn('Reader setting update failed', error);
        }
        return false;
    }

    // Dark mode is intentionally disabled until every Smart Reader surface has
    // complete dark-theme styling. Keep any previously saved preference intact
    // in workspace metadata so it can be restored when dark mode returns.
    function getConfiguredTheme() {
        return 'light';
    }

    function resolveTheme() {
        return 'light';
    }

    function applyTheme() {
        document.documentElement.dataset.smartReaderTheme = 'light';
        document.documentElement.dataset.smartReaderThemeMode = 'light-fixed';
        document.documentElement.style.colorScheme = 'light';
    }

    async function saveGlobalSettings(patch) {
        const api = workspaceApi();
        const dbRef = database();
        if (!api?.updateGlobalSettings || !dbRef) throw new Error('Global settings are unavailable.');
        const next = await api.updateGlobalSettings(dbRef, patch);
        if (window.SmartReaderWorkspaceState) {
            window.SmartReaderWorkspaceState = {
                ...window.SmartReaderWorkspaceState,
                globalSettings: next
            };
        }
        return next;
    }

    function createGearIconSvg() {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '18');
        svg.setAttribute('height', '18');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.9');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');

        const circle = document.createElementNS(ns, 'circle');
        circle.setAttribute('cx', '12');
        circle.setAttribute('cy', '12');
        circle.setAttribute('r', '3');

        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z');

        svg.append(circle, path);
        return svg;
    }

    function ensureButton() {
        if (document.getElementById(BUTTON_ID)) return;
        const container = document.querySelector('.app-header .header-right-actions') || document.querySelector('.app-header');
        if (!container) return;
        const element = button('', 'settings-hub-open-button', openSettings);
        element.id = BUTTON_ID;
        element.title = '設定';
        element.setAttribute('aria-label', 'Smart Readerの設定');
        element.appendChild(createGearIconSvg());
        container.appendChild(element);
    }

    function menuRow(label, valueText, handler) {
        const row = button('', 'settings-hub-menu-row', handler);
        const key = document.createElement('span');
        key.className = 'settings-hub-menu-label';
        key.textContent = label;
        const right = document.createElement('span');
        right.className = 'settings-hub-menu-right';
        if (valueText) {
            const val = document.createElement('span');
            val.className = 'settings-hub-menu-value';
            val.textContent = valueText;
            right.appendChild(val);
        }
        const chevron = document.createElement('span');
        chevron.className = 'settings-hub-about-chevron';
        chevron.textContent = '›';
        chevron.setAttribute('aria-hidden', 'true');
        right.appendChild(chevron);
        row.append(key, right);
        return row;
    }

    function menuGroup(title, rows) {
        const group = document.createElement('div');
        group.className = 'settings-hub-group';
        if (title) {
            const heading = document.createElement('h3');
            heading.className = 'settings-hub-group-title';
            heading.textContent = title;
            group.appendChild(heading);
        }
        const card = document.createElement('div');
        card.className = 'settings-hub-group-card';
        rows.forEach(r => card.appendChild(r));
        group.appendChild(card);
        return group;
    }

    function createAccountCard() {
        const card = button('', 'settings-hub-account-card', () => renderSubView('doc', '', createAccountSection()));
        const avatar = document.createElement('span');
        avatar.className = 'settings-hub-avatar';
        avatar.textContent = 'G';
        avatar.setAttribute('aria-hidden', 'true');

        const info = document.createElement('span');
        info.className = 'settings-hub-account-card-info';
        const title = document.createElement('strong');
        title.textContent = 'ゲスト（端末内保存）';
        const sub = document.createElement('span');
        sub.textContent = 'アカウント・クラウド同期（準備中）';
        info.append(title, sub);

        const right = document.createElement('span');
        right.className = 'settings-hub-menu-right';
        const badge = document.createElement('span');
        badge.className = 'settings-hub-plan-pill';
        badge.textContent = 'Free';
        const chevron = document.createElement('span');
        chevron.className = 'settings-hub-about-chevron';
        chevron.textContent = '›';
        chevron.setAttribute('aria-hidden', 'true');
        right.append(badge, chevron);

        card.append(avatar, info, right);
        return card;
    }

    function renderSubView(viewName, titleText, ...sections) {
        const overlay = ensureOverlay();
        const body = overlay.querySelector('[data-settings-hub-body]');
        if (!body) return;
        body.dataset.settingsHubView = viewName;
        const back = button('‹ 設定に戻る', 'settings-hub-doc-back', renderSettings);
        const nodes = [back];
        if (titleText) {
            const title = document.createElement('h3');
            title.className = 'settings-hub-subview-title';
            title.textContent = titleText;
            nodes.push(title);
        }
        nodes.push(...sections);
        body.replaceChildren(...nodes);
        body.scrollTop = 0;
        back.focus();
    }

    function createDisplaySection() {
        const block = section('画面設定', 'すべての学習スペースで共通です。');

        const fontValue = document.createElement('strong');
        const fontInput = document.createElement('input');
        fontInput.type = 'range';
        fontInput.min = '14';
        fontInput.max = '30';
        fontInput.step = '1';
        fontInput.value = String(currentReaderSetting('fontSize', 18));
        fontValue.textContent = ` ${fontInput.value}px`;
        fontInput.addEventListener('input', () => {
            fontValue.textContent = ` ${fontInput.value}px`;
            applyReaderSetting('font', fontInput.value);
        });
        block.appendChild(field('文字サイズ', fontInput, fontValue));

        const lineValue = document.createElement('strong');
        const lineInput = document.createElement('input');
        lineInput.type = 'range';
        lineInput.min = '1.2';
        lineInput.max = '2.5';
        lineInput.step = '0.1';
        lineInput.value = String(currentReaderSetting('lineHeight', 1.8));
        lineValue.textContent = ` ${lineInput.value}`;
        lineInput.addEventListener('input', () => {
            lineValue.textContent = ` ${lineInput.value}`;
            applyReaderSetting('line', lineInput.value);
        });
        block.appendChild(field('行間', lineInput, lineValue));

        const themeSelect = document.createElement('select');
        themeSelect.append(selectOption('light', 'ライト（現在固定）'));
        themeSelect.value = 'light';
        themeSelect.disabled = true;
        themeSelect.setAttribute('aria-label', '外観は現在ライトに固定されています');
        block.appendChild(field('外観', themeSelect));
        return block;
    }

    function createLanguageSection() {
        const block = section('言語', '単語の意味や解説を表示・生成するときの基本言語です。');
        const select = document.createElement('select');
        LANGUAGE_OPTIONS.forEach(([value, label]) => select.appendChild(selectOption(value, label)));
        select.value = String(workspaceState()?.globalSettings?.explanationLanguage || 'ja');
        select.addEventListener('change', async () => {
            const previous = String(workspaceState()?.globalSettings?.explanationLanguage || 'ja');
            try { await saveGlobalSettings({ explanationLanguage: select.value }); }
            catch (error) {
                console.error('Explanation language save failed', error);
                select.value = previous;
            }
        });
        block.appendChild(field('解説言語', select));
        return block;
    }

    function workspaceKindLabel(item) {
        if (item?.kind === 'general') return '一般学習・資格';
        const language = LANGUAGE_OPTIONS.find(([value]) => value === item?.contentLanguage)?.[1] || item?.contentLanguage || '語学';
        return `語学 · ${language}`;
    }

    async function switchWorkspaceFromSettings(item, action) {
        const api = workspaceApi();
        const dbRef = database();
        const state = workspaceState();
        if (!item?.id || item.id === state?.activeWorkspaceId) return;
        if (!api?.switchWorkspace || !dbRef) {
            alert('学習スペースの切り替え機能を読み込めませんでした。');
            return;
        }

        const previousLabel = action?.textContent || '切り替える';
        if (action) {
            action.disabled = true;
            action.textContent = '切り替え中…';
        }
        try {
            await api.switchWorkspace(dbRef, item.id, window.localStorage);
            window.location.reload();
        } catch (error) {
            console.error('Workspace switch from settings failed', error);
            if (action) {
                action.disabled = false;
                action.textContent = previousLabel;
            }
            alert('学習スペースの切り替えに失敗しました。データは元のスペースに戻されています。');
        }
    }

    function createWorkspaceSection() {
        const block = section('学習スペース', '教材・単語・Study履歴はスペースごとに分かれています。');
        const list = document.createElement('div');
        list.className = 'settings-hub-workspace-list';
        const state = workspaceState();
        (state?.workspaces || []).forEach(item => {
            const row = document.createElement('div');
            row.className = 'settings-hub-workspace-row';
            const text = document.createElement('div');
            const name = document.createElement('strong');
            name.textContent = item.name || 'スペース';
            const meta = document.createElement('span');
            meta.textContent = workspaceKindLabel(item);
            text.append(name, meta);
            row.appendChild(text);
            if (item.id === state?.activeWorkspaceId) {
                const badge = document.createElement('span');
                badge.className = 'settings-hub-active-badge';
                badge.textContent = '使用中';
                row.appendChild(badge);
            } else {
                const switchButton = button('切り替える', 'btn-sub', () => void switchWorkspaceFromSettings(item, switchButton));
                switchButton.setAttribute('aria-label', `「${item.name || 'スペース'}」に切り替える`);
                row.appendChild(switchButton);
            }
            list.appendChild(row);
        });
        block.appendChild(list);
        const createButton = button('＋ 新しい学習スペース', 'btn-sub', () => {
            closeSettings();
            if (typeof window.SmartReaderWorkspaceUI?.openCreateModal === 'function') {
                window.SmartReaderWorkspaceUI.openCreateModal();
            } else {
                document.querySelector('.workspace-add-button')?.click();
            }
        });
        block.appendChild(createButton);
        return block;
    }

    function createWorkspaceTopCard() {
        const block = document.createElement('section');
        block.id = 'settings-hub-workspace-top';
        block.className = 'settings-hub-section settings-hub-workspace-top';

        const header = document.createElement('div');
        header.className = 'settings-hub-workspace-top-header';
        const heading = document.createElement('h3');
        heading.textContent = '学習スペース';
        const newButton = button('＋ 新規作成', 'btn-sub settings-hub-workspace-new-btn', () => {
            closeSettings();
            if (typeof window.SmartReaderWorkspaceUI?.openCreateModal === 'function') {
                window.SmartReaderWorkspaceUI.openCreateModal();
            } else {
                document.querySelector('.workspace-add-button')?.click();
            }
        });
        header.append(heading, newButton);
        block.appendChild(header);

        const list = document.createElement('div');
        list.className = 'settings-hub-workspace-list';
        const state = workspaceState();
        const items = state?.workspaces || [];
        items.forEach(item => {
            const row = document.createElement('div');
            row.className = 'settings-hub-workspace-row';
            if (item.id === state?.activeWorkspaceId) row.classList.add('is-active');
            const text = document.createElement('div');
            const name = document.createElement('strong');
            name.textContent = item.name || 'スペース';
            const meta = document.createElement('span');
            meta.textContent = workspaceKindLabel(item);
            text.append(name, meta);
            row.appendChild(text);
            if (item.id === state?.activeWorkspaceId) {
                const badge = document.createElement('span');
                badge.className = 'settings-hub-active-badge';
                badge.textContent = '使用中';
                row.appendChild(badge);
            } else {
                const switchButton = button('切替', 'btn-sub settings-hub-workspace-switch-btn', () => void switchWorkspaceFromSettings(item, switchButton));
                switchButton.setAttribute('aria-label', `「${item.name || 'スペース'}」に切り替える`);
                row.appendChild(switchButton);
            }
            list.appendChild(row);
        });
        block.appendChild(list);
        return block;
    }

    function createBackupSection() {
        const block = section('全体のバックアップ', '全学習スペースの教材・単語・学習履歴を1つのファイルとして保存・復元します。');
        const actions = document.createElement('div');
        actions.className = 'settings-hub-actions settings-hub-extension-actions';
        actions.append(
            button('バックアップを保存', 'start-btn', () => {
                try { if (typeof exportSmartReaderBackup === 'function') void exportSmartReaderBackup(); }
                catch (error) { console.error('Backup export failed', error); }
            }),
            button('バックアップから復元', 'btn-sub', () => {
                closeSettings();
                try { if (typeof openSmartReaderRestore === 'function') openSmartReaderRestore(); }
                catch (error) { console.error('Backup restore open failed', error); }
            })
        );
        block.appendChild(actions);
        return block;
    }

    function createStorageSummarySection() {
        const block = section('ストレージ使用状況', '現在の端末内に保存されているデータ量を確認できます。');
        const list = document.createElement('div');
        list.className = 'settings-hub-about-list';
        let articleCount = 0;
        let wordCount = 0;
        try {
            const items = typeof libraryItems !== 'undefined' && Array.isArray(libraryItems) ? libraryItems : [];
            const articles = items.filter(item => item && item.type === 'article');
            articleCount = articles.length;
            wordCount = articles.reduce((sum, a) => sum + (Array.isArray(a.words) ? a.words.length : 0), 0);
        } catch (_) {}
        list.appendChild(aboutInfoRow('現在のスペースの登録数', `${articleCount}記事 · ${wordCount}語`));

        const quotaRow = aboutInfoRow('端末内の保存使用量', '確認中…');
        const quotaValue = quotaRow.querySelector('.settings-hub-about-value');
        list.appendChild(quotaRow);

        const pdfRow = aboutInfoRow('保存済みPDF本体', '確認中…');
        const pdfValue = pdfRow.querySelector('.settings-hub-about-value');
        list.appendChild(pdfRow);
        block.appendChild(list);

        const statusNote = document.createElement('p');
        statusNote.className = 'settings-hub-about-note';
        statusNote.hidden = true;

        function refreshQuota() {
            if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
                navigator.storage.estimate().then(est => {
                    if (!quotaValue || !quotaValue.isConnected) return;
                    const usedMb = ((est.usage || 0) / (1024 * 1024)).toFixed(2);
                    const quotaMb = est.quota ? `${Math.round(est.quota / (1024 * 1024))} MB` : '';
                    quotaValue.textContent = quotaMb ? `${usedMb} MB / ${quotaMb}` : `${usedMb} MB`;
                }).catch(() => {
                    if (quotaValue) quotaValue.textContent = '端末内保存（IndexedDB）';
                });
            } else if (quotaValue) {
                quotaValue.textContent = '端末内保存（IndexedDB）';
            }
        }

        async function collectReferencedPdfHashes() {
            const hashes = new Set();
            const collectFromItems = (items) => {
                if (!Array.isArray(items)) return;
                items.forEach(item => {
                    const hash = item?.pdfMeta?.sha256;
                    if (item?.type === 'article' && item.renderMode === 'pdf' && typeof hash === 'string' && hash) {
                        hashes.add(hash);
                    }
                });
            };
            try {
                if (typeof libraryItems !== 'undefined') collectFromItems(libraryItems);
            } catch (_) {}
            try {
                const dbRef = database();
                const wsApi = window.SmartReaderWorkspace;
                if (dbRef && wsApi?.readWorkspaceState) {
                    const state = await wsApi.readWorkspaceState(dbRef);
                    const workspaces = Array.isArray(state?.workspaces) ? state.workspaces : [];
                    for (const ws of workspaces) {
                        if (!ws || ws.id === state.activeWorkspaceId || !ws.libraryKey) continue;
                        const items = await dbRef.getItem(ws.libraryKey).catch(() => null);
                        collectFromItems(items);
                    }
                }
            } catch (_) {}
            return hashes;
        }

        async function refreshPdfSummary() {
            const store = window.SmartReaderStorage?.getDefaultAssetsStore?.();
            if (!store || typeof store.listPdfBlobMetas !== 'function') {
                if (pdfValue && pdfValue.isConnected) pdfValue.textContent = '0件（0 MB）';
                return [];
            }
            try {
                const listItems = await store.listPdfBlobMetas();
                const totalBytes = listItems.reduce((sum, item) => sum + (Number(item?.fileSize) || 0), 0);
                const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);
                if (pdfValue && pdfValue.isConnected) {
                    pdfValue.textContent = `${listItems.length}件（${totalMb} MB）`;
                }
                return listItems;
            } catch (_) {
                if (pdfValue && pdfValue.isConnected) pdfValue.textContent = '取得できませんでした';
                return [];
            }
        }

        const actions = document.createElement('div');
        actions.className = 'settings-hub-actions';
        actions.append(
            button('不要なPDFを整理', 'btn-sub', async () => {
                const store = window.SmartReaderStorage?.getDefaultAssetsStore?.();
                if (!store || typeof store.listPdfBlobMetas !== 'function') return;
                const allPdfs = await store.listPdfBlobMetas();
                const referenced = await collectReferencedPdfHashes();
                const orphans = allPdfs.filter(item => item?.sha256 && !referenced.has(item.sha256));
                if (orphans.length === 0) {
                    statusNote.textContent = '記事から参照されていない不要なPDFはありませんでした。';
                    statusNote.hidden = false;
                    return;
                }
                const orphanMb = (orphans.reduce((s, x) => s + (Number(x?.fileSize) || 0), 0) / (1024 * 1024)).toFixed(2);
                if (typeof window.confirm === 'function' && !window.confirm(`どの記事からも参照されていないPDF本体 ${orphans.length}件（${orphanMb} MB）を削除しますか？
記事・単語・学習履歴は残ります。`)) {
                    return;
                }
                for (const item of orphans) {
                    await store.deletePdfBlob(item.sha256);
                }
                await refreshPdfSummary();
                refreshQuota();
                statusNote.textContent = `不要なPDF本体を ${orphans.length}件（${orphanMb} MB）削除しました。使用量の反映にはブラウザの再起動が必要な場合があります。`;
                statusNote.hidden = false;
            }),
            button('PDF本体をすべて削除', 'btn-sub', async () => {
                const store = window.SmartReaderStorage?.getDefaultAssetsStore?.();
                if (!store || typeof store.listPdfBlobMetas !== 'function') return;
                const allPdfs = await store.listPdfBlobMetas();
                if (allPdfs.length === 0) {
                    statusNote.textContent = '保存されているPDF本体はありません。';
                    statusNote.hidden = false;
                    return;
                }
                const totalMb = (allPdfs.reduce((s, x) => s + (Number(x?.fileSize) || 0), 0) / (1024 * 1024)).toFixed(2);
                if (typeof window.confirm === 'function' && !window.confirm(`端末内に保存されているPDF本体 ${allPdfs.length}件（${totalMb} MB）をすべて削除しますか？
記事・単語・学習履歴はそのまま残ります。`)) {
                    return;
                }
                for (const item of allPdfs) {
                    if (item?.sha256) await store.deletePdfBlob(item.sha256);
                }
                await refreshPdfSummary();
                refreshQuota();
                statusNote.textContent = `PDF本体を ${allPdfs.length}件（${totalMb} MB）削除しました。使用量の反映にはブラウザの再起動が必要な場合があります。`;
                statusNote.hidden = false;
            })
        );
        block.append(actions, statusNote);

        refreshQuota();
        void refreshPdfSummary();
        return block;
    }

    function createAccountSection() {
        const block = section('アカウント', '現在はこの端末・ブラウザ内に保存されています。');
        const list = document.createElement('div');
        list.className = 'settings-hub-about-list';
        list.append(
            aboutInfoRow('利用モード', 'ゲスト（端末内保存）'),
            aboutInfoRow('現在のプラン', 'Free'),
            aboutInfoRow('クラウド同期', '今後追加予定')
        );
        block.appendChild(list);
        const note = document.createElement('p');
        note.className = 'settings-hub-about-note';
        note.textContent = 'アカウント機能と複数端末間のクラウド同期は今後のアップデートで提供予定です。端末を変更する際は「バックアップ」をご利用ください。';
        block.appendChild(note);
        return block;
    }

    // 「このアプリについて」: 文面はこのブロックだけで完結させてあり、
    // 修正・削除するときは ABOUT_DOCS と createAboutSection / renderAboutDoc を消せば戻せる。
    const APP_VERSION = '1.0';
    const EXTENSION_ZIP_URL = 'downloads/smart-reader-extension.zip';
    const USERSCRIPT_URL = 'downloads/smart-reader-companion.user.js';
    const EXTENSION_GUIDE = {
        title: 'ブラウザ拡張機能の導入手順',
        blocks: [
            ['できること', '1. 閲覧中の Web ページ上でテキストを選択し、その場で単語登録・ノート登録・仮マークができます。\n2. 登録した単語やノートは元の Web ページ上にハイライト表示され、画面右下の「一覧」ボタンから一覧確認・編集・削除・場所ジャンプができます。\n3. Smart Reader を開くだけで、保存した記事本文・URL・単語・ノートが本体へ自動同期されます。'],
            ['iPhone / iPad Safari での導入手順（Userscript利用）', '1. App Store から Safari 拡張アプリ「Userscripts」（無料）をインストールし、一度開いて保存先フォルダを設定します。\n2. iPhone / iPad の「設定」→「アプリ」→「Safari」→「機能拡張」で Userscripts をオンにし、Web サイトアクセスを「すべての Web サイト」→「許可」にします。\n3. 上の「iPhone / iPad Safari 用スクリプトを開く」をタップして .user.js ページを開き、アドレスバー左のアイコン →「Userscripts」を開くとインストール確認が出るのでそのまま追加します（もしファイル保存になった場合は「ファイル」アプリで Userscripts アプリのフォルダアイコンと同じ保存先へ入れてください）。\n4. Safari で英語記事などを開き、アドレスバー左のアイコン →「Userscripts」を開いて「Smart Reader Companion」が表示・オンになっていることを確認します（「No matched userscripts」と出る場合は、ポップアップ左上のフォルダアイコンから保存先フォルダに .user.js が入っているか確認してください）。\n5. 【重要：同期のための許可】Smart Reader 本体のページ上でも同様に、アドレスバー左のアイコン →「Userscripts」からアクセス許可をオンにしてください（「すべての Web サイトで常に許可」にしておくと確実です）。本体ページ側で許可されていないと、外部サイトで保存した内容が自動同期されません。\n6. 記事内で文字を選択すると画面上部に「単語登録」「ノート」「仮マーク」バーが出ます。保存後、Smart Reader を開くと本棚に記事と単語・ノートが自動で追加されます。'],
            ['PC 版 Chrome / Edge での導入手順', '1. 上の「PC (Chrome / Edge) 用をダウンロード」から smart-reader-extension.zip を保存し、ZIP ファイルを解凍します。\n2. PC 版 Chrome（または Edge）で chrome://extensions を開きます。\n3. 画面右上の「デベロッパーモード」をオンにします。\n4. 左上の「パッケージ化されていない拡張機能を読み込む」を押し、解凍したフォルダを選択します。'],
            ['PC での同期の使い方', '英語サイト等で単語・ノートを保存したあと、ブラウザ右上の拡張機能アイコンを押し、Smart Reader URL が現在のサイトになっていることを確認して「Smart Reader を開いて同期」を押すと自動取り込みされます（またはページ右下の「一覧」内のリンクからも開けます）。']
        ]
    };

    function createExtensionDownloadLink(className = 'btn-sub settings-hub-download-link') {
        const link = document.createElement('a');
        link.className = className;
        link.href = EXTENSION_ZIP_URL;
        link.setAttribute('download', 'smart-reader-extension.zip');
        link.textContent = 'PC (Chrome / Edge) 用をダウンロード';
        return link;
    }

    function createUserscriptDownloadLink(className = 'btn-sub settings-hub-download-link') {
        const link = document.createElement('a');
        link.className = className;
        link.href = USERSCRIPT_URL;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'iPhone / iPad Safari 用スクリプトを開く';
        return link;
    }

    function createExtensionSection() {
        const block = section('ブラウザ拡張機能', 'Web記事を読みながら単語・ノート・仮マークを保存し、Smart Reader へ自動同期できます。');
        const actions = document.createElement('div');
        actions.className = 'settings-hub-actions settings-hub-extension-actions';
        actions.append(
            createUserscriptDownloadLink(),
            createExtensionDownloadLink(),
            button('導入手順・使い方を見る', 'btn-sub', renderExtensionGuide)
        );
        block.append(actions);
        return block;
    }

    function renderExtensionGuide() {
        const overlay = ensureOverlay();
        const body = overlay.querySelector('[data-settings-hub-body]');
        if (!body) return;
        body.dataset.settingsHubView = 'doc';
        const children = [button('‹ 設定に戻る', 'settings-hub-doc-back', renderSettings)];
        const title = document.createElement('h3');
        title.className = 'settings-hub-doc-title';
        title.textContent = EXTENSION_GUIDE.title;
        children.push(title);

        const topActions = document.createElement('div');
        topActions.className = 'settings-hub-actions settings-hub-doc-actions';
        topActions.append(createUserscriptDownloadLink(), createExtensionDownloadLink());
        children.push(topActions);

        EXTENSION_GUIDE.blocks.forEach(([heading, text]) => {
            const headingElement = document.createElement('h4');
            headingElement.className = 'settings-hub-doc-heading';
            headingElement.textContent = heading;
            const paragraph = document.createElement('p');
            paragraph.className = 'settings-hub-doc-text';
            paragraph.textContent = text;
            children.push(headingElement, paragraph);
        });
        body.replaceChildren(...children);
        body.scrollTop = 0;
    }

    const ABOUT_DOCS = {
        privacy: {
            title: 'プライバシー',
            blocks: [
                ['保存されるデータ', 'Smart Reader が扱う学習データ（取り込んだ資料、保存した単語や解説、学習履歴、設定）は、すべてお使いの端末・ブラウザ内（IndexedDB）に保存されます。'],
                ['外部送信について', '学習データを外部のサーバーへ送信することはありません。アカウント登録も不要で、アクセス解析や広告のためのトラッキングも行いません。'],
                ['バックアップファイル', 'バックアップは、利用者自身の操作でファイルとして書き出されます。書き出したファイルの保管・管理は利用者自身で行ってください。'],
                ['データの削除', 'ブラウザのサイトデータを削除すると、学習データも一緒に消えます。大切なデータは、設定の「バックアップを保存」で定期的に書き出してください。']
            ],
            updated: '最終更新：2026年11月'
        },
        terms: {
            title: '利用規約',
            blocks: [
                ['このアプリについて', 'Smart Reader は、資料を読んで語・知識・解説を保存し、Study で復習するための学習アプリです。'],
                ['データの管理', '学習データは利用者の端末内にのみ保存されます。端末の故障やブラウザのデータ削除による消失に備え、バックアップ機能の利用を推奨します。データの消失について、開発者は責任を負いません。'],
                ['取り込む資料について', '資料を取り込む際の権利関係（著作権など）は、利用者自身で確認してください。'],
                ['規約の変更', '本規約は必要に応じて変更されることがあります。変更後の内容は本ページに掲載します。']
            ],
            updated: '最終更新：2026年11月'
        },
        help: {
            title: '使い方・ヘルプ',
            blocks: [
                ['3つのステップ', '1. 読む — Library に資料を取り込むか、Discover の記事を開きます。\n2. 保存する — 読んでいる途中で、気になる語・知識・解説を保存します。\n3. 復習する — Study で、保存した内容を繰り返し復習します。'],
                ['データはどこに保存されますか？', 'この端末・ブラウザ内のみです。別の端末とは自動では同期されません。'],
                ['機種変更のときは？', '設定の「バックアップを保存」でファイルに書き出し、新しい端末で「バックアップから復元」してください。']
            ]
        }
    };

    function aboutInfoRow(label, value) {
        const row = document.createElement('div');
        row.className = 'settings-hub-about-row';
        const key = document.createElement('span');
        key.textContent = label;
        const val = document.createElement('span');
        val.className = 'settings-hub-about-value';
        val.textContent = value;
        row.append(key, val);
        return row;
    }

    function createAboutSection() {
        const block = section('このアプリについて', 'バージョン情報と、データの扱い・規約など。');
        const list = document.createElement('div');
        list.className = 'settings-hub-about-list';
        list.appendChild(aboutInfoRow('バージョン', APP_VERSION));
        list.appendChild(aboutInfoRow('データの保存先', 'この端末内のみ'));
        Object.keys(ABOUT_DOCS).forEach(key => {
            const row = button(ABOUT_DOCS[key].title, 'settings-hub-about-row settings-hub-about-link', () => renderAboutDoc(key));
            const chevron = document.createElement('span');
            chevron.className = 'settings-hub-about-chevron';
            chevron.textContent = '›';
            chevron.setAttribute('aria-hidden', 'true');
            row.appendChild(chevron);
            list.appendChild(row);
        });
        block.appendChild(list);
        const note = document.createElement('p');
        note.className = 'settings-hub-about-note';
        note.textContent = '学習データ（資料・単語・学習履歴）は、この端末・ブラウザ内にのみ保存され、外部のサーバーへ送信されることはありません。';
        block.appendChild(note);
        return block;
    }

    function renderAboutDoc(key) {
        const doc = ABOUT_DOCS[key];
        const overlay = ensureOverlay();
        const body = overlay.querySelector('[data-settings-hub-body]');
        if (!doc || !body) return;
        body.dataset.settingsHubView = 'doc';
        const children = [button('‹ 設定に戻る', 'settings-hub-doc-back', renderSettings)];
        const title = document.createElement('h3');
        title.className = 'settings-hub-doc-title';
        title.textContent = doc.title;
        children.push(title);
        doc.blocks.forEach(([heading, text]) => {
            const headingElement = document.createElement('h4');
            headingElement.className = 'settings-hub-doc-heading';
            headingElement.textContent = heading;
            const paragraph = document.createElement('p');
            paragraph.className = 'settings-hub-doc-text';
            paragraph.textContent = text;
            children.push(headingElement, paragraph);
        });
        if (doc.updated) {
            const updated = document.createElement('p');
            updated.className = 'settings-hub-doc-updated';
            updated.textContent = doc.updated;
            children.push(updated);
        }
        body.replaceChildren(...children);
        body.scrollTop = 0;
    }

    function ensureOverlay() {
        let overlay = document.getElementById(OVERLAY_ID);
        if (overlay) return overlay;
        overlay = document.createElement('div');
        overlay.id = OVERLAY_ID;
        overlay.className = 'settings-hub-overlay';
        overlay.hidden = true;

        const panel = document.createElement('section');
        panel.className = 'settings-hub-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-labelledby', 'settings-hub-title');

        const header = document.createElement('header');
        header.className = 'settings-hub-header';
        const heading = document.createElement('h2');
        heading.id = 'settings-hub-title';
        heading.textContent = '設定';
        const close = button('×', 'settings-hub-close-button', closeSettings);
        close.setAttribute('aria-label', '設定を閉じる');
        header.append(heading, close);

        const body = document.createElement('div');
        body.className = 'settings-hub-body';
        body.dataset.settingsHubBody = '';
        panel.append(header, body);
        overlay.appendChild(panel);
        overlay.addEventListener('click', event => { if (event.target === overlay) closeSettings(); });
        document.body.appendChild(overlay);
        return overlay;
    }

    function renderSettings() {
        const overlay = ensureOverlay();
        const body = overlay.querySelector('[data-settings-hub-body]');
        if (!body) return;
        body.dataset.settingsHubView = 'main';
        const state = workspaceState();
        const activeWorkspace = (state?.workspaces || []).find(item => item.id === state?.activeWorkspaceId);
        const explanationCode = String(state?.globalSettings?.explanationLanguage || 'ja');
        const explanationLabel = LANGUAGE_OPTIONS.find(([code]) => code === explanationCode)?.[1] || explanationCode;
        const displayValue = `${currentReaderSetting('fontSize', 18)}px / 行間 ${currentReaderSetting('lineHeight', 1.8)}`;

        body.replaceChildren(
            createWorkspaceTopCard(),
            createAccountCard(),
            menuGroup('学習と表示', [
                menuRow('画面設定', displayValue, () => renderSubView('doc', '', createDisplaySection())),
                menuRow('言語', explanationLabel, () => renderSubView('doc', '', createLanguageSection())),
                menuRow('学習スペース管理', activeWorkspace?.name || '標準', () => renderSubView('workspaces', '学習スペース管理', createWorkspaceSection()))
            ]),
            menuGroup('データと連携', [
                menuRow('バックアップ', '保存・復元', () => renderSubView('backup', 'バックアップとデータ', createBackupSection(), createStorageSummarySection())),
                menuRow('ブラウザ拡張機能', 'PC / Safari', () => renderSubView('doc', '', createExtensionSection()))
            ]),
            menuGroup('サポート・アプリ情報', [
                menuRow('キーボードショートカット', '', () => {
                    closeSettings();
                    window.SmartReaderLayout?.toggleShortcutHelp?.(true);
                }),
                menuRow(ABOUT_DOCS.help.title, '', () => renderAboutDoc('help')),
                menuRow(ABOUT_DOCS.privacy.title, '', () => renderAboutDoc('privacy')),
                menuRow(ABOUT_DOCS.terms.title, '', () => renderAboutDoc('terms')),
                menuRow('このアプリについて', `v${APP_VERSION}`, () => renderSubView('doc', '', createAboutSection()))
            ])
        );
        body.scrollTop = 0;
    }

    function openSettings() {
        renderSettings();
        const overlay = ensureOverlay();
        overlay.hidden = false;
        document.body.classList.add('settings-hub-open');
        overlay.querySelector('.settings-hub-close-button')?.focus();
    }

    function openWorkspaces() {
        openSettings();
        const topCard = document.getElementById('settings-hub-workspace-top');
        if (topCard) {
            topCard.scrollIntoView?.({ block: 'start' });
            topCard.classList.add('is-highlighted');
            setTimeout(() => topCard.classList.remove('is-highlighted'), 900);
        }
    }

    function openExtensionGuide() {
        renderExtensionGuide();
        const overlay = ensureOverlay();
        overlay.hidden = false;
        document.body.classList.add('settings-hub-open');
        overlay.querySelector('.settings-hub-doc-back')?.focus();
    }

    function closeSettings() {
        const overlay = document.getElementById(OVERLAY_ID);
        if (overlay) overlay.hidden = true;
        document.body.classList.remove('settings-hub-open');
    }

    function refreshFromWorkspace(event) {
        if (event?.detail) window.SmartReaderWorkspaceState = event.detail;
        applyTheme();
        ensureButton();
        if (!document.getElementById(OVERLAY_ID)?.hidden) renderSettings();
    }

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !document.getElementById(OVERLAY_ID)?.hidden) closeSettings();
    });
    window.addEventListener('smartreader:workspace-ready', refreshFromWorkspace);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            ensureOverlay();
            ensureButton();
            applyTheme();
        }, { once: true });
    } else {
        ensureOverlay();
        ensureButton();
        applyTheme();
    }

    window.SmartReaderSettingsHub = Object.freeze({ open: openSettings, openWorkspaces, close: closeSettings, openExtensionGuide, applyTheme });
})();

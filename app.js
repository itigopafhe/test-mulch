/* --- サンプルデータの定義 --- */
const SAMPLE_DATA = [
    {
        id: 1001,
        type: 'folder',
        name: "📚 チュートリアル",
        parentId: null
    },
    {
        id: 1002,
        type: 'article',
        name: "Smart Readerの使い方",
        parentId: 1001, // 「チュートリアル」フォルダの中に入れる
        content: "Smart Readerへようこそ！\n\nこのアプリは、英文を読みながら気になった単語やフレーズを素早く保存できるツールです。\n\n右下の「📋」ボタンでサイドパネルを開き、単語やノートを確認できます。また、「＋」ボタンで新しい単語を追加できます。\n\nサンプル単語の「Collaborator」がこの文章の中にあります。クリックしてみてください。",
        url: "https://example.com",
        words: [
            { id: 2001, word: "Collaborator", meaning: "協力者、共同制作者", memo: "発音注意：kəlǽbəreitər", memorized: false }
        ],
        notes: [
            { id: 3001, originalText: "Welcome to Smart Reader!", translation: "Smart Readerへようこそ！", extra: "基本の挨拶フレーズです。" }
        ],
        bookmarks: []
    },
    {
        id: 1003,
        type: 'article',
        name: "🍅 The Pomodoro Technique",
        parentId: 1001, // 「チュートリアル」フォルダに入ります
        content: "The Pomodoro Technique is a time management method developed by Francesco Cirillo in the late 1980s.\n\nIt uses a timer to break work into intervals, traditionally 25 minutes in length, separated by short breaks. Each interval is known as a pomodoro, from the Italian word for 'tomato', after the tomato-shaped kitchen timer that Cirillo used as a university student.\n\nThe method is simple: choose a task, set the timer for 25 minutes, and work until the timer rings. Then, take a short break (about 5 minutes). After four pomodoros, take a longer break.",
        url: "https://en.wikipedia.org/wiki/Pomodoro_Technique",
        words: [
            { id: 2002, word: "interval", meaning: "間隔、合間", memo: "発音: íntervəl", memorized: false },
            { id: 2003, word: "traditionally", meaning: "伝統的に、慣例として", memo: "traditional (形容詞) の副詞形", memorized: false },
            { id: 2004, word: "separated", meaning: "分けられた、離れた", memo: "separate (動詞/形容詞) の過去分詞形", memorized: false }
        ],
        notes: [
            { 
                id: 3002, 
                originalText: "It uses a timer to break work into intervals, traditionally 25 minutes in length, separated by short breaks.", 
                translation: "この手法ではタイマーを使い、作業を短い休憩で区切られた（通常は25分間の）「間隔」へと分割します。", 
                extra: "「separated by short breaks」は前の「intervals」を詳しく説明する過去分詞の後置修飾です。" 
            },
            { 
                id: 3003, 
                originalText: "Each interval is known as a pomodoro, from the Italian word for 'tomato'", 
                translation: "各インターバルは「ポモドーロ」として知られており、これはイタリア語で「トマト」を意味します。", 
                extra: "「be known as ～」＝「～として知られている」という重要表現が含まれています。" 
            }
        ],
        bookmarks: []
    }
];


const db = localforage.createInstance({ name: "ProjectA_DB_v3" });
const storageAdapter = window.SmartReaderStorage?.createAdapter
    ? window.SmartReaderStorage.createAdapter({ lightDb: db })
    : null;
const DEFAULT_READER_SETTINGS = Object.freeze({ fontSize: 18, lineHeight: 1.8, sentenceAudioButtonsVisible: false, audioBarCollapsed: false });

let libraryItems = [], currentFolderId = null, currentArticle = null;
let discoverReaderItems = [];
let readerOrigin = 'library';
let resolveSmartReaderReady;
window.SmartReaderAppReady = new Promise(resolve => { resolveSmartReaderReady = resolve; });
const DISCOVER_READER_STORAGE_PREFIX = 'discover_reader_items_v1:';
function discoverReaderStorageKey() {
    return DISCOVER_READER_STORAGE_PREFIX + (window.SmartReaderWorkspaceState?.activeWorkspaceId || 'default');
}
function allReaderArticles() {
    return [...libraryItems.filter(item => item?.type === 'article'), ...discoverReaderItems.filter(item => item?.type === 'article')];
}
function findReaderArticle(id) {
    return allReaderArticles().find(article => String(article.id) === String(id));
}
window.SmartReaderReaderArticles = Object.freeze({ all: allReaderArticles, find: findReaderArticle });

let currentChapterId = null;
let readerWordCounts = { articleId: null, chapterId: null, chapter: 0, book: 0, chapterChars: 0, bookChars: 0 };
let pendingImportedDocument = null;
let pendingPdfImport = null;
let importReviewState = null;
let importReviewActiveIndex = 0;
let importReviewTempSequence = 0;
let importReviewFeedbackTimer = null;
let importReviewSearchState = {
    query: '',
    scope: 'current',
    caseSensitive: false,
    currentIndex: -1,
    matches: []
};
let currentTab = 'words', isAnkiMode = false, selectedText = "", editingId = null;
let selectedReaderCapture = null;
let readerSelectionSuppressUntil = 0;
let readerSettings = { ...DEFAULT_READER_SETTINGS };
let movingItemId = null;
let currentModalType = 'word';
let editingSourceIndex = null;
const questionCardRevealState = new Map();
let readingPositionSaveTimer = null;
let suppressReadingPositionSave = false;
let readingPositionRestoreToken = 0;
let pendingSmartReaderRestore = null;
let readerSearchState = {
    query: '',
    wholeWord: false,
    caseSensitive: false,
    scope: 'chapter',
    articleId: null,
    currentIndex: -1,
    matches: [],
    results: []
};
let globalSearchState = {
    query: '',
    wholeWord: false,
    prefixOnly: false,
    caseSensitive: false,
    scope: 'all',
    scopeMode: 'auto',
    scopeFolderId: null,
    scopeArticleId: null,
    targets: {
        title: true,
        content: true,
        words: true,
        notes: true
    }
};
let globalVocabularyEditRef = null;
let globalProblemEditRef = null;
let pendingMarkerReviewActive = false;
const QUESTION_TYPES = Object.freeze(['blank', 'choice', 'vocabulary', 'grammar', 'translation', 'reading', 'free', 'sorting', 'true/false', 'other']);
const QUESTION_RESULTS = Object.freeze(['correct', 'incorrect', 'partial', 'ungraded']);
let globalVocabularyState = {
    entries: [],
    query: '',
    exact: false,
    status: 'all',
    tag: 'all',
    partOfSpeech: 'all',
    sourceId: 'all',
    chapterId: 'all',
    sort: 'newest',
    grouped: false,
    ankiMode: false,
    ankiTarget: 'both',
    expandedKey: null,
    contextExpandedKeys: new Set(),
    contextCollapsedKeys: new Set(),
    contextRevealedMaskKeys: new Set(),
    ankiRevealedKeys: new Set()
};
let globalProblemsState = {
    entries: [],
    query: '',
    status: 'all',
    questionType: 'all',
    tag: 'all',
    sourceId: 'all',
    chapterId: 'all',
    difficulty: 'all',
    sort: 'newest',
    expandedKey: null,
    historyExpandedKeys: new Set(),
    answerExpandedKeys: new Set(),
    explanationExpandedKeys: new Set(),
    memoExpandedKeys: new Set()
};
let readerScrollLockState = null;

// --- 初期化関数 (1つに統合) ---
async function init() {
    let workspaceState = null;
    if (window.SmartReaderWorkspace?.readWorkspaceState) {
        try {
            workspaceState = await window.SmartReaderWorkspace.readWorkspaceState(db);
            window.SmartReaderWorkspaceState = workspaceState;
        } catch (error) {
            console.error('Workspace initialization failed; existing data was not modified.', error);
            return;
        }
    }
    // Always use the active Workspace library. Repair only Chinese sample data;
    // never seed the default English tutorial into a Chinese Workspace.
    libraryItems = await db.getItem('library_items') || [];
    discoverReaderItems = await db.getItem(discoverReaderStorageKey()) || [];
    if (!Array.isArray(discoverReaderItems)) discoverReaderItems = [];
    // Previously viewed Discover articles can later be saved to Library.
    // Remove their separate cache copy to avoid duplicate global vocabulary.
    const duplicateDiscoverRecords = discoverReaderItems.filter(item =>
        libraryItems.some(saved => saved?.type === 'article' && item?.discoverId != null && saved.discoverId != null && String(saved.discoverId) === String(item.discoverId)));
    if (duplicateDiscoverRecords.length) {
        discoverReaderItems = discoverReaderItems.filter(item => !duplicateDiscoverRecords.includes(item));
        try { await db.setItem(discoverReaderStorageKey(), discoverReaderItems); }
        catch (error) { console.warn('Unable to clean duplicate Discover cache', error); }
    }
    if (workspaceState?.activeWorkspace && window.SmartReaderWorkspaceSamples?.repairActiveChineseWorkspace) {
        try {
            const repaired = await window.SmartReaderWorkspaceSamples.repairActiveChineseWorkspace(
                db, workspaceState.activeWorkspace,
                [...SAMPLE_DATA, ...(window.SmartReaderSampleDataV2?.data || [])]
            );
            if (Array.isArray(repaired)) libraryItems = repaired;
        } catch (error) {
            // Preserve all existing articles if local storage is unavailable.
            console.error('Chinese Workspace sample repair failed without deleting user data.', error);
        }
    }

    libraryItems.filter(item => item?.type === 'article').forEach(article =>
        (article.words || []).forEach(word => window.SmartReaderChinese?.normalizeLearning(word,article)));
    // Keep the legacy sample fallback only for truly legacy installations
    // without the Workspace API, not for Workspace-managed user libraries.
    if (libraryItems.length === 0 && !window.SmartReaderWorkspace) {
        libraryItems = SAMPLE_DATA;
        await db.setItem('library_items', libraryItems);
    }

    const savedSet = await db.getItem('reader_settings');
    if (savedSet) { 
        readerSettings = { ...DEFAULT_READER_SETTINGS, ...savedSet }; 
        applySettings(); 
    }

    showLibrary(); 
    renderList('words');
    setupEventListeners(); // リスナー設定を呼び出す
    window.SmartReaderStorage?.requestStoragePersistence?.();
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' && /^https?:$/i.test(location.protocol)) {
        navigator.serviceWorker.register('sw.js').catch(() => undefined);
    }
    resolveSmartReaderReady();
    if (workspaceState) window.dispatchEvent(new CustomEvent('smartreader:workspace-ready', { detail: workspaceState }));
}

// --- イベントリスナー設定 ---
function setupEventListeners() {
    const bookmarkBtn = document.getElementById('bookmark-btn');
    if (bookmarkBtn) {
        // HTML側にも onclick="addBookmark()" がある場合は、二重登録にならないよう注意
        bookmarkBtn.onclick = addBookmark; 
    }
    
    // +ボタン (単語・ノート追加)
    const addBtn = document.getElementById('add-btn');
    if (addBtn) {
        addBtn.onclick = openUnifiedModal; 
    }
    
    const textDisplay = document.getElementById('text-display');
    if (textDisplay) {
        textDisplay.onscroll = () => {
            hideReaderSelectionPopover();
            updateProgress();
        };
    }

    document.addEventListener('click', event => {
        const navigation = document.getElementById('chapter-navigation');
        if (navigation && !navigation.contains(event.target)) closeChapterDropdown();
        if (!event.target?.closest?.('.reader-audio-settings-wrap')) closeReaderAudioSettings();
        if (!event.target?.closest?.('.reader-more-wrap')) closeReaderMoreMenu();
        if (!event.target?.closest?.('#mobile-bookmark-popover, #mobile-bookmark-toggle-btn')) closeMobileBookmarkPopover();
        if (!event.target?.closest?.('#reader-selection-popover') && !hasActiveReaderTextSelection()) {
            hideReaderSelectionPopover();
        }
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            closeReaderAudioSettings();
            closeReaderMoreMenu();
            closeMobileBookmarkPopover();
            hideReaderSelectionPopover();
        }
    });

    setupImportReviewControls();
}

// --- 新規追加: 暗記モードの切り替え ---
function toggleAnkiMode() {
    const check = document.getElementById('anki-mode-check');
    isAnkiMode = check ? check.checked : false;
    
    // 画面を更新してマスクを適用
    renderList(currentTab, document.getElementById('list-search').value);
}

// 選択テキスト保持
let readerSelectionPopoverTimer = null;
let pendingReaderSelectionTarget = { sentenceIndex: -1, offsetInSentence: 0, selectedText: '' };

document.addEventListener('selectionchange', () => {
    const selection = window.getSelection();
    const text = selection ? selection.toString().trim() : '';
    if (!text) {
        clearTimeout(readerSelectionPopoverTimer);
        hideReaderSelectionPopover();
        return;
    }
    selectedText = text;

    const display = document.getElementById('text-display');
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    if (display && range && display.contains(range.commonAncestorContainer)) {
        selectedReaderCapture = captureReaderSelection(range, text);
        // 長押し選択直後に発生する合成clickを、単語ジャンプとして扱わない。
        readerSelectionSuppressUntil = Date.now() + 700;
        clearTimeout(readerSelectionPopoverTimer);
        readerSelectionPopoverTimer = setTimeout(() => {
            updateReaderSelectionPopover();
        }, 140);
    } else {
        selectedReaderCapture = null;
        clearTimeout(readerSelectionPopoverTimer);
        hideReaderSelectionPopover();
    }
});

// --- ファイル読み込み関連 ---
function setFileImportStatus(message, isError = false) {
    const status = document.getElementById('file-import-message');
    if (!status) return;
    status.textContent = message || '';
    status.classList.toggle('is-error', !!isError);
}

function getImportedDocumentText(documentData) {
    if (!documentData) return '';
    if (!Array.isArray(documentData.chapters) || documentData.chapters.length === 0) {
        return typeof documentData.content === 'string' ? documentData.content : '';
    }
    return documentData.chapters
        .map(chapter => typeof chapter.content === 'string' ? chapter.content : '')
        .filter(Boolean)
        .join('\n\n');
}

function createImportReviewState(documentData) {
    const sourceName = documentData?.sourceName || 'document';
    const rawChapters = Array.isArray(documentData?.chapters) ? documentData.chapters : [];
    const chapters = rawChapters.length ? rawChapters : [{
        title: '本文',
        content: typeof documentData?.content === 'string' ? documentData.content : '',
        order: 0
    }];
    return {
        mode: 'import',
        articleId: null,
        title: String(documentData?.title || '').trim() || '無題',
        sourceType: documentData?.sourceType || 'text',
        sourceName,
        warnings: Array.isArray(documentData?.warnings) ? documentData.warnings.slice() : [],
        chapters: chapters.map((chapter, index) => ({
            ...chapter,
            id: chapter.id !== undefined && chapter.id !== null && String(chapter.id).trim()
                ? String(chapter.id)
                : 'review-temp-' + (++importReviewTempSequence),
            title: String(chapter.title || '').trim() || '本文',
            content: typeof chapter.content === 'string' ? chapter.content : '',
            order: index
        }))
    };
}

function createSavedBookEditorState(article) {
    const rawChapters = Array.isArray(article?.chapters) ? article.chapters : [];
    const chapters = rawChapters
        .filter(chapter => chapter && typeof chapter === 'object')
        .sort((a, b) => {
            const aOrder = Number.isFinite(Number(a.order)) ? Number(a.order) : 0;
            const bOrder = Number.isFinite(Number(b.order)) ? Number(b.order) : 0;
            return aOrder - bOrder;
        })
        .map((chapter, index) => ({
            ...chapter,
            id: chapter.id !== undefined && chapter.id !== null && String(chapter.id).trim()
                ? chapter.id
                : `chapter-${index + 1}`,
            title: String(chapter.title || '').trim() || `Chapter ${index + 1}`,
            content: typeof chapter.content === 'string' ? chapter.content : '',
            order: index
        }));

    return {
        mode: 'saved',
        articleId: article?.id,
        title: String(article?.name || '').trim() || '無題',
        sourceType: article?.sourceType || '',
        sourceName: article?.sourceName || '',
        warnings: [],
        readingPositionRedirects: {},
        chapters
    };
}

function isSavedBookEditor() {
    return !!(importReviewState && importReviewState.mode === 'saved');
}

function resetImportReviewSearch() {
    importReviewSearchState = {
        query: '',
        scope: 'current',
        caseSensitive: false,
        currentIndex: -1,
        matches: []
    };
    const input = document.getElementById('import-review-search-input');
    const scope = document.getElementById('import-review-search-scope');
    const caseSensitive = document.getElementById('import-review-search-case-sensitive');
    if (input) input.value = '';
    if (scope) scope.value = 'current';
    if (caseSensitive) caseSensitive.checked = false;
    updateImportReviewSearch(false);
}

function openImportReview(documentData) {
    importReviewState = createImportReviewState(documentData);
    importReviewActiveIndex = 0;
    pendingImportedDocument = documentData;
    resetImportReviewSearch();
    const titleInput = document.getElementById('text-title');
    const bodyInput = document.getElementById('text-input');
    if (titleInput) titleInput.value = importReviewState.title;
    if (bodyInput) {
        bodyInput.value = getImportedDocumentText(importReviewState);
        bodyInput.readOnly = true;
    }
    hideAllSections();
    document.body.classList.add('editor-mode-active');
    document.getElementById('add-btn').style.display = 'none';
    document.getElementById('fab-toggle').style.display = 'none';
    const review = document.getElementById('import-review-area');
    if (review) review.style.display = 'flex';
    renderImportReview();
    setImportReviewStatus(
        importReviewState.chapters.length + '章を保存前に確認・修正できます。'
        + (importReviewState.warnings.length ? ' ' + importReviewState.warnings.join(' ') : '')
    );
}

function openSavedBookEditor(article) {
    if (!article || !hasStoredChapters(article)) return;
    flushReadingPositionSave();
    editingId = null;
    pendingImportedDocument = null;
    importReviewState = createSavedBookEditorState(article);
    const currentIndex = importReviewState.chapters.findIndex(chapter =>
        String(chapter.id) === String(currentChapterId)
    );
    importReviewActiveIndex = currentIndex >= 0 ? currentIndex : 0;
    resetImportReviewSearch();
    hideAllSections();
    document.body.classList.add('editor-mode-active');
    document.getElementById('add-btn').style.display = 'none';
    document.getElementById('fab-toggle').style.display = 'none';
    const review = document.getElementById('import-review-area');
    if (review) review.style.display = 'flex';
    renderImportReview();
    setImportReviewStatus('保存済み書籍を編集しています。既存chapter IDと登録データは保護されます。');
}

function setImportReviewStatus(message, isError = false) {
    const status = document.getElementById('import-review-status');
    if (!status) return;
    status.textContent = message || '';
    status.classList.toggle('is-error', !!isError);
}

function finalizeImportReviewDocument() {
    if (!importReviewState) return null;
    const sourceType = importReviewState.sourceType || 'text';
    const sourceName = importReviewState.sourceName || 'document';
    const chapters = importReviewState.chapters.map((chapter, index) => {
        const title = String(chapter.title || '').trim() || '本文';
        const sourceKey = chapter.sourceKey || sourceName + '|review-' + index;
        const id = SmartReaderImporters.generateStableChapterId({
            sourceType,
            sourceKey,
            index,
            title
        });
        return {
            ...chapter,
            id,
            title,
            content: typeof chapter.content === 'string' ? chapter.content : '',
            order: index
        };
    });
    return {
        title: String(importReviewState.title || '').trim() || '無題',
        sourceType,
        sourceName,
        content: chapters.map(chapter => chapter.content).filter(Boolean).join('\n\n'),
        chapters,
        warnings: importReviewState.warnings.slice()
    };
}

function finalizeSavedBookEditorDocument() {
    if (!importReviewState || !isSavedBookEditor()) return null;
    syncImportReviewEditor();
    const chapters = importReviewState.chapters.map((chapter, index) => ({
        ...chapter,
        id: chapter.id,
        title: String(chapter.title || '').trim() || `Chapter ${index + 1}`,
        content: typeof chapter.content === 'string' ? chapter.content : '',
        order: index
    }));
    return {
        title: String(importReviewState.title || '').trim() || '無題',
        sourceType: importReviewState.sourceType,
        sourceName: importReviewState.sourceName,
        content: chapters.map(chapter => chapter.content).filter(Boolean).join('\n\n'),
        chapters
    };
}

async function saveImportReviewDocument() {
    if (!importReviewState) return;
    syncImportReviewEditor();
    const finalized = finalizeImportReviewDocument();
    if (!finalized) return;
    pendingImportedDocument = finalized;
    const titleInput = document.getElementById('text-title');
    const bodyInput = document.getElementById('text-input');
    if (titleInput) titleInput.value = finalized.title;
    if (bodyInput) bodyInput.value = finalized.content;
    importReviewState = null;
    resetImportReviewSearch();
    await saveNewArticle();
}

async function saveSavedBookEditor() {
    if (!importReviewState || !isSavedBookEditor()) return;
    const finalized = finalizeSavedBookEditorDocument();
    if (!finalized) return;
    const article = libraryItems.find(item => String(item.id) === String(importReviewState.articleId));
    if (!article) {
        setImportReviewStatus('保存対象の記事が見つかりません。', true);
        return;
    }

    applySavedReadingPositionResets(article, importReviewState.readingPositionRedirects);
    const now = Date.now();
    article.name = finalized.title;
    article.content = finalized.content;
    article.chapters = finalized.chapters;
    article.updatedAt = now;
    if (finalized.sourceType) article.sourceType = finalized.sourceType;
    if (finalized.sourceName) article.sourceName = finalized.sourceName;
    touchFolderAncestors(libraryItems, article.parentId, ['updatedAt'], now);

    await saveToDB();
    importReviewState = null;
    resetImportReviewSearch();
    openArticle(article.id);
}

async function saveChapterEditor() {
    if (isSavedBookEditor()) await saveSavedBookEditor();
    else await saveImportReviewDocument();
}

async function saveReviewedImport() {
    await saveChapterEditor();
}

function cancelChapterEditor() {
    const savedArticleId = isSavedBookEditor() ? importReviewState.articleId : null;
    importReviewState = null;
    pendingImportedDocument = null;
    resetImportReviewSearch();
    if (savedArticleId !== null && savedArticleId !== undefined) openArticle(savedArticleId);
    else showInputArea();
}

function cancelImportReview() {
    cancelChapterEditor();
}

function setupImportReviewControls() {
    const input = document.getElementById('import-review-search-input');
    const scope = document.getElementById('import-review-search-scope');
    const caseSensitive = document.getElementById('import-review-search-case-sensitive');
    const previous = document.getElementById('import-review-search-prev');
    const next = document.getElementById('import-review-search-next');

    if (input) {
        input.oninput = () => updateImportReviewSearch(true, false);
        input.onkeydown = handleImportReviewSearchKeydown;
    }
    if (scope) scope.onchange = () => updateImportReviewSearch(true, false);
    if (caseSensitive) caseSensitive.onchange = () => updateImportReviewSearch(true, false);
    if (previous) previous.onclick = () => navigateImportReviewSearch(-1);
    if (next) next.onclick = () => navigateImportReviewSearch(1);
}

function normalizeImportReviewOrders() {
    if (!importReviewState || !Array.isArray(importReviewState.chapters)) return;
    importReviewState.chapters.forEach((chapter, index) => { chapter.order = index; });
}

function getImportReviewChapter(index = importReviewActiveIndex) {
    if (!importReviewState || !Array.isArray(importReviewState.chapters)) return null;
    return importReviewState.chapters[index] || null;
}

function getSavedChapterReferenceCounts(article, chapterIds) {
    const ids = new Set((chapterIds || []).map(id => String(id)));
    const countItems = items => {
        if (!Array.isArray(items)) return { protected: 0, unscoped: 0 };
        let protectedCount = 0;
        let unscoped = 0;
        items.forEach(item => {
            if (!item) return;
            if (item.chapterId === undefined || item.chapterId === null || item.chapterId === '') {
                protectedCount += 1;
                unscoped += 1;
            } else if (ids.has(String(item.chapterId))) {
                protectedCount += 1;
            }
        });
        return { protected: protectedCount, unscoped };
    };
    const words = countItems(article?.words);
    const notes = countItems(article?.notes);
    const bookmarks = countItems(article?.bookmarks);
    const questions = countItems(article?.questions);
    let readingPositions = 0;
    if (article?.readingPosition?.chapterId !== undefined && ids.has(String(article.readingPosition.chapterId))) {
        readingPositions += 1;
    }
    if (article?.readingPositions && typeof article.readingPositions === 'object') {
        readingPositions += Object.keys(article.readingPositions)
            .filter(id => ids.has(String(id))).length;
    }
    return {
        words: words.protected,
        notes: notes.protected,
        bookmarks: bookmarks.protected,
        questions: questions.protected,
        unscoped: words.unscoped + notes.unscoped + bookmarks.unscoped + questions.unscoped,
        readingPositions
    };
}

function ensureSavedChapterStructureEditAllowed(chapterIndexes, operation) {
    if (!isSavedBookEditor()) return true;
    const article = libraryItems.find(item => String(item.id) === String(importReviewState.articleId));
    const chapters = (chapterIndexes || [])
        .map(index => importReviewState.chapters[index])
        .filter(Boolean);
    if (!article || chapters.length === 0) return false;

    const counts = getSavedChapterReferenceCounts(article, chapters.map(chapter => chapter.id));
    const protectedDataCount = counts.words + counts.notes + counts.bookmarks + counts.questions;
    if (protectedDataCount === 0) return true;

    const message = [
        'この章には登録済みデータがあります。',
        '',
        `単語: ${counts.words}`,
        `ノート: ${counts.notes}`,
        `しおり: ${counts.bookmarks}`,
        `読書位置: ${counts.readingPositions}`,
        ...(counts.unscoped > 0 ? [`章情報なしのlegacyデータ: ${counts.unscoped}`] : []),
        '',
        `データとの関連を保護するため、現在はこの章を${operation}できません。`,
        '本文や章タイトルの編集は可能です。'
    ].join('\n');
    setImportReviewStatus(message, true);
    alert(message);
    return false;
}

function queueSavedReadingPositionReset(chapterIds, replacementChapterId = null) {
    if (!isSavedBookEditor()) return false;
    const article = libraryItems.find(item => String(item.id) === String(importReviewState.articleId));
    if (!article) return false;
    const ids = new Set((chapterIds || []).map(id => String(id)));
    const redirects = importReviewState.readingPositionRedirects || {};
    let changed = false;

    if (article.readingPosition?.chapterId !== undefined && ids.has(String(article.readingPosition.chapterId))) {
        changed = true;
    }
    if (article.readingPositions && typeof article.readingPositions === 'object') {
        Object.keys(article.readingPositions).forEach(id => {
            if (ids.has(String(id))) changed = true;
        });
    }
    if (!changed) return false;

    const replacement = replacementChapterId === null || replacementChapterId === undefined
        ? null
        : String(replacementChapterId);
    ids.forEach(id => { redirects[id] = replacement; });
    importReviewState.readingPositionRedirects = redirects;
    return true;
}

function createResetReadingPosition(chapterId) {
    return {
        chapterId: String(chapterId),
        paragraphIndex: 0,
        paragraphOffset: 0,
        scrollRatio: 0,
        updatedAt: Date.now()
    };
}

function applySavedReadingPositionResets(article, redirects = {}) {
    if (!article || !redirects || typeof redirects !== 'object') return;
    const latest = article.readingPosition;
    if (latest?.chapterId !== undefined) {
        const target = redirects[String(latest.chapterId)];
        if (Object.prototype.hasOwnProperty.call(redirects, String(latest.chapterId))) {
            if (target === null || target === undefined) delete article.readingPosition;
            else article.readingPosition = createResetReadingPosition(target);
        }
    }

    if (!article.readingPositions || typeof article.readingPositions !== 'object') return;
    const replacements = new Set();
    Object.keys(article.readingPositions).forEach(id => {
        if (!Object.prototype.hasOwnProperty.call(redirects, String(id))) return;
        const target = redirects[String(id)];
        delete article.readingPositions[id];
        if (target !== null && target !== undefined) replacements.add(String(target));
    });
    replacements.forEach(id => {
        article.readingPositions[id] = createResetReadingPosition(id);
    });
}

function createChapterEditorNewId() {
    if (!isSavedBookEditor()) return 'review-temp-' + (++importReviewTempSequence);
    const articleId = importReviewState.articleId ?? 'book';
    const existing = new Set(importReviewState.chapters.map(chapter => String(chapter.id)));
    let candidate = '';
    do {
        candidate = `chapter-${articleId}-new-${Date.now()}-${++importReviewTempSequence}`;
    } while (existing.has(candidate));
    return candidate;
}

function syncImportReviewEditor() {
    const chapter = getImportReviewChapter();
    if (!chapter) return;
    const titleInput = document.getElementById('import-review-chapter-title');
    const contentInput = document.getElementById('import-review-chapter-content');
    if (titleInput) chapter.title = titleInput.value;
    if (contentInput) chapter.content = contentInput.value;
    normalizeImportReviewOrders();
}

function renderImportReviewChapterList() {
    const list = document.getElementById('import-review-chapter-list');
    if (!list || !importReviewState) return;
    list.textContent = '';

    importReviewState.chapters.forEach((chapter, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'import-review-chapter-option' +
            (index === importReviewActiveIndex ? ' is-current' : '');
        button.setAttribute('aria-current', index === importReviewActiveIndex ? 'true' : 'false');
        button.title = chapter.title || '本文';
        button.textContent = `${index + 1}. ${chapter.title || '本文'}`;
        button.onclick = () => selectImportReviewChapter(index);
        list.appendChild(button);
    });
    updateImportReviewMobileNavigation();
}

function showImportReviewActionFeedback(message) {
    const feedback = document.getElementById('import-review-action-feedback');
    if (!feedback) return;
    clearTimeout(importReviewFeedbackTimer);
    feedback.textContent = message || '';
    feedback.classList.add('is-visible');
    importReviewFeedbackTimer = setTimeout(() => feedback.classList.remove('is-visible'), 2200);
}

function updateImportReviewMobileNavigation() {
    const chaptersPanel = document.querySelector('.import-review-chapters');
    const current = document.getElementById('import-review-mobile-current');
    const toggle = document.getElementById('import-review-chapter-list-toggle');
    if (!chaptersPanel || !importReviewState) return;
    const total = importReviewState.chapters.length;
    const currentLabel = `Chapter ${importReviewActiveIndex + 1} / ${total}`;
    const collapsed = chaptersPanel.classList.contains('is-mobile-collapsed');
    if (current) current.textContent = currentLabel;
    if (toggle) {
        toggle.textContent = `章一覧（${total}章） ${collapsed ? '▼' : '▲'}`;
        toggle.setAttribute('aria-expanded', String(!collapsed));
    }
}

function toggleImportReviewChapterList() {
    const chaptersPanel = document.querySelector('.import-review-chapters');
    if (!chaptersPanel) return;
    chaptersPanel.classList.toggle('is-mobile-collapsed');
    updateImportReviewMobileNavigation();
}

function toggleImportReviewSearch() {
    const searchBar = document.querySelector('.import-review-search-bar');
    const toggle = document.getElementById('import-review-search-toggle');
    const input = document.getElementById('import-review-search-input');
    if (!searchBar) return;
    const isOpen = searchBar.classList.toggle('is-mobile-open');
    if (!isOpen) searchBar.classList.remove('is-mobile-options-open');
    if (toggle) {
        toggle.textContent = isOpen ? '×' : '🔍';
        toggle.setAttribute('aria-label', isOpen ? '本文検索を閉じる' : '本文検索を開く');
        toggle.setAttribute('aria-expanded', String(isOpen));
    }
    if (isOpen && input) setTimeout(() => input.focus(), 0);
}

function toggleImportReviewSearchOptions() {
    const searchBar = document.querySelector('.import-review-search-bar');
    if (searchBar) searchBar.classList.toggle('is-mobile-options-open');
}

function toggleImportReviewChapterActions() {
    const menu = document.getElementById('import-review-chapter-actions-menu');
    const toggle = document.getElementById('import-review-chapter-actions-toggle');
    if (!menu || !toggle) return;
    const isOpen = menu.hidden;
    hideImportReviewFormatActions();
    menu.hidden = !isOpen;
    toggle.setAttribute('aria-expanded', String(isOpen));
}

function hideImportReviewChapterActions() {
    const menu = document.getElementById('import-review-chapter-actions-menu');
    const toggle = document.getElementById('import-review-chapter-actions-toggle');
    if (menu) menu.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

function toggleImportReviewFormatActions() {
    const menu = document.getElementById('import-review-format-actions-menu');
    const toggle = document.getElementById('import-review-format-actions-toggle');
    if (!menu || !toggle) return;
    const isOpen = menu.hidden;
    hideImportReviewChapterActions();
    menu.hidden = !isOpen;
    toggle.setAttribute('aria-expanded', String(isOpen));
}

function hideImportReviewFormatActions() {
    const menu = document.getElementById('import-review-format-actions-menu');
    const toggle = document.getElementById('import-review-format-actions-toggle');
    if (menu) menu.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

function renderImportReviewEditor() {
    const chapter = getImportReviewChapter();
    if (!chapter) return;
    const label = document.getElementById('import-review-current-label');
    const titleInput = document.getElementById('import-review-chapter-title');
    const contentInput = document.getElementById('import-review-chapter-content');
    if (label) label.textContent = `Chapter ${importReviewActiveIndex + 1} / ${importReviewState.chapters.length}`;
    if (titleInput) {
        titleInput.value = chapter.title || '';
        titleInput.oninput = () => {
            chapter.title = titleInput.value;
            renderImportReviewChapterList();
        };
    }
    if (contentInput) {
        contentInput.value = chapter.content || '';
        contentInput.oninput = () => {
            chapter.content = contentInput.value;
            if (importReviewSearchState.query) updateImportReviewSearch(false, false);
        };
    }
}

function renderImportReview() {
    if (!importReviewState) return;
    normalizeImportReviewOrders();
    const heading = document.getElementById('chapter-editor-heading');
    const saveButton = document.getElementById('chapter-editor-save');
    const titleInput = document.getElementById('import-review-title');
    const source = document.getElementById('import-review-source');
    if (heading) heading.textContent = isSavedBookEditor() ? 'Book Editor' : 'Import Review';
    if (saveButton) saveButton.textContent = isSavedBookEditor() ? '変更を保存' : '保存して読む';
    if (titleInput) {
        titleInput.value = importReviewState.title || '';
        titleInput.oninput = () => { importReviewState.title = titleInput.value; };
    }
    if (source) source.textContent = isSavedBookEditor()
        ? '保存済み書籍'
        : `${importReviewState.sourceType || 'text'} · ${importReviewState.sourceName || 'document'}`;
    const language=document.getElementById('import-review-language');
    if (language) language.textContent='学習対象言語: '+window.SmartReaderLanguageProfile.active().label;
    renderImportReviewChapterList();
    renderImportReviewEditor();
    updateImportReviewSearch(false, false);
}

function selectImportReviewChapter(index) {
    if (!importReviewState || index < 0 || index >= importReviewState.chapters.length) return;
    syncImportReviewEditor();
    importReviewActiveIndex = index;
    renderImportReviewChapterList();
    renderImportReviewEditor();
    updateImportReviewSearch(true, false);
}

function getImportReviewSearchMatches() {
    if (!importReviewState || !importReviewSearchState.query) return [];
    const query = importReviewSearchState.caseSensitive
        ? importReviewSearchState.query
        : importReviewSearchState.query.toLocaleLowerCase();
    const chapters = importReviewSearchState.scope === 'all'
        ? importReviewState.chapters
        : [getImportReviewChapter()].filter(Boolean);
    const matches = [];

    chapters.forEach(chapter => {
        const chapterIndex = importReviewState.chapters.indexOf(chapter);
        const content = typeof chapter.content === 'string' ? chapter.content : '';
        const haystack = importReviewSearchState.caseSensitive ? content : content.toLocaleLowerCase();
        if (!query || !haystack) return;
        let from = 0;
        while (from <= haystack.length) {
            const start = haystack.indexOf(query, from);
            if (start < 0) break;
            matches.push({ chapterIndex, start, end: start + query.length });
            from = start + Math.max(query.length, 1);
        }
    });
    return matches;
}

function updateImportReviewSearch(resetIndex = true, shouldFocus = false) {
    const count = document.getElementById('import-review-search-count');
    const previous = document.getElementById('import-review-search-prev');
    const next = document.getElementById('import-review-search-next');
    if (!importReviewState) {
        importReviewSearchState.matches = [];
        importReviewSearchState.currentIndex = -1;
        if (count) count.textContent = '0 / 0';
        if (previous) previous.disabled = true;
        if (next) next.disabled = true;
        return;
    }

    const input = document.getElementById('import-review-search-input');
    const scope = document.getElementById('import-review-search-scope');
    const caseSensitive = document.getElementById('import-review-search-case-sensitive');
    if (input) importReviewSearchState.query = input.value.trim();
    if (scope) importReviewSearchState.scope = scope.value === 'all' ? 'all' : 'current';
    if (caseSensitive) importReviewSearchState.caseSensitive = !!caseSensitive.checked;

    const oldIndex = importReviewSearchState.currentIndex;
    importReviewSearchState.matches = getImportReviewSearchMatches();
    if (importReviewSearchState.matches.length === 0) {
        importReviewSearchState.currentIndex = -1;
    } else if (resetIndex) {
        importReviewSearchState.currentIndex = -1;
    } else {
        importReviewSearchState.currentIndex = oldIndex < 0
            ? -1
            : Math.min(oldIndex, importReviewSearchState.matches.length - 1);
    }

    const displayIndex = importReviewSearchState.currentIndex >= 0
        ? importReviewSearchState.currentIndex + 1
        : 0;
    if (count) count.textContent = `${displayIndex} / ${importReviewSearchState.matches.length}`;
    if (previous) previous.disabled = importReviewSearchState.matches.length === 0;
    if (next) next.disabled = importReviewSearchState.matches.length === 0;
    if (shouldFocus && importReviewSearchState.currentIndex >= 0) focusImportReviewSearchMatch();
}

function focusImportReviewSearchMatch() {
    const match = importReviewSearchState.matches[importReviewSearchState.currentIndex];
    if (!match || !importReviewState) return;

    if (match.chapterIndex !== importReviewActiveIndex) {
        syncImportReviewEditor();
        importReviewActiveIndex = match.chapterIndex;
        renderImportReviewChapterList();
        renderImportReviewEditor();
    }

    const textarea = document.getElementById('import-review-chapter-content');
    if (!textarea) return;
    const apply = () => {
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(match.start, match.end);
        scrollTextareaOffsetIntoView(textarea, match.start);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
    else setTimeout(apply, 0);
}

function scrollTextareaOffsetIntoView(textarea, offset) {
    if (!textarea || typeof document === 'undefined' || typeof getComputedStyle !== 'function') return;

    const computed = getComputedStyle(textarea);
    const paddingLeft = parseFloat(computed.paddingLeft) || 0;
    const paddingRight = parseFloat(computed.paddingRight) || 0;
    const mirror = document.createElement('div');
    const marker = document.createElement('span');
    const value = String(textarea.value || '');
    const safeOffset = Math.max(0, Math.min(Number(offset) || 0, value.length));

    Object.assign(mirror.style, {
        position: 'fixed',
        left: '-10000px',
        top: '0',
        visibility: 'hidden',
        pointerEvents: 'none',
        overflow: 'hidden',
        whiteSpace: 'pre-wrap',
        overflowWrap: computed.overflowWrap || 'break-word',
        wordBreak: computed.wordBreak,
        tabSize: computed.tabSize,
        boxSizing: 'content-box',
        width: `${Math.max(0, textarea.clientWidth - paddingLeft - paddingRight)}px`,
        padding: computed.padding,
        border: '0',
        fontFamily: computed.fontFamily,
        fontSize: computed.fontSize,
        fontStyle: computed.fontStyle,
        fontWeight: computed.fontWeight,
        lineHeight: computed.lineHeight,
        letterSpacing: computed.letterSpacing,
        textTransform: computed.textTransform,
        textIndent: computed.textIndent
    });

    mirror.appendChild(document.createTextNode(value.slice(0, safeOffset)));
    marker.textContent = '\u200b';
    mirror.appendChild(marker);
    mirror.appendChild(document.createTextNode(value.slice(safeOffset)));
    document.body.appendChild(mirror);

    const maxScroll = Math.max(0, textarea.scrollHeight - textarea.clientHeight);
    const targetScroll = marker.offsetTop - (textarea.clientHeight * 0.35);
    textarea.scrollTop = Math.max(0, Math.min(maxScroll, targetScroll));
    mirror.remove();
}

function navigateImportReviewSearch(direction) {
    if (!importReviewSearchState.matches.length) return;
    const length = importReviewSearchState.matches.length;
    if (importReviewSearchState.currentIndex < 0) {
        importReviewSearchState.currentIndex = direction < 0 ? length - 1 : 0;
    } else {
        importReviewSearchState.currentIndex = (importReviewSearchState.currentIndex + direction + length) % length;
    }
    const count = document.getElementById('import-review-search-count');
    if (count) count.textContent = `${importReviewSearchState.currentIndex + 1} / ${length}`;
    focusImportReviewSearchMatch();
}

function handleImportReviewSearchKeydown(event) {
    if (event?.isComposing || event?.keyCode === 229 || event?.key !== 'Enter') return;
    event.preventDefault();
    navigateImportReviewSearch(event.shiftKey ? -1 : 1);
}

function addImportReviewChapter() {
    if (!importReviewState) return;
    syncImportReviewEditor();
    const index = importReviewActiveIndex + 1;
    importReviewState.chapters.splice(index, 0, {
        id: createChapterEditorNewId(),
        title: '新しい章',
        content: '',
        order: index,
        ...(isSavedBookEditor() ? {} : { sourceKey: 'review-add-' + importReviewTempSequence })
    });
    importReviewActiveIndex = index;
    normalizeImportReviewOrders();
    renderImportReview();
    setImportReviewStatus('新しいchapterを追加しました。');
    const titleInput = document.getElementById('import-review-chapter-title');
    if (titleInput) { titleInput.focus(); titleInput.select(); }
}

function deleteImportReviewChapter() {
    if (!importReviewState) return;
    if (importReviewState.chapters.length <= 1) {
        alert('最後のchapterは削除できません。');
        return;
    }
    if (!ensureSavedChapterStructureEditAllowed([importReviewActiveIndex], '削除')) return;
    if (typeof window.confirm === 'function' && !window.confirm('このchapterを削除しますか？')) return;
    syncImportReviewEditor();
    const deletedChapterId = importReviewState.chapters[importReviewActiveIndex].id;
    const replacementChapterId = importReviewState.chapters[importReviewActiveIndex - 1]?.id
        ?? importReviewState.chapters[importReviewActiveIndex + 1]?.id
        ?? null;
    const readingPositionReset = queueSavedReadingPositionReset([deletedChapterId], replacementChapterId);
    importReviewState.chapters.splice(importReviewActiveIndex, 1);
    importReviewActiveIndex = Math.min(importReviewActiveIndex, importReviewState.chapters.length - 1);
    normalizeImportReviewOrders();
    renderImportReview();
    setImportReviewStatus(readingPositionReset
        ? 'chapterを削除しました。対象chapterの読書位置を安全な位置へリセットします。'
        : 'chapterを削除しました。');
}

function moveImportReviewChapter(direction) {
    if (!importReviewState) return;
    const target = importReviewActiveIndex + direction;
    if (target < 0 || target >= importReviewState.chapters.length) return;
    syncImportReviewEditor();
    const chapters = importReviewState.chapters;
    [chapters[importReviewActiveIndex], chapters[target]] = [chapters[target], chapters[importReviewActiveIndex]];
    importReviewActiveIndex = target;
    normalizeImportReviewOrders();
    renderImportReview();
}

function combineImportReviewContent(left, right) {
    const first = String(left || '').replace(/\s+$/u, '');
    const second = String(right || '').replace(/^\s+/u, '');
    if (!first) return second;
    if (!second) return first;
    return `${first}\n\n${second}`;
}

function mergeImportReviewChapter(direction) {
    if (!importReviewState) return;
    const target = importReviewActiveIndex + direction;
    if (target < 0 || target >= importReviewState.chapters.length) return;
    if (!ensureSavedChapterStructureEditAllowed([importReviewActiveIndex, target], '結合')) return;
    syncImportReviewEditor();
    const chapters = importReviewState.chapters;
    const retainedChapterId = direction < 0 ? chapters[target].id : chapters[importReviewActiveIndex].id;
    const removedChapterId = direction < 0 ? chapters[importReviewActiveIndex].id : chapters[target].id;
    const readingPositionReset = queueSavedReadingPositionReset(
        [retainedChapterId, removedChapterId],
        retainedChapterId
    );
    if (direction < 0) {
        chapters[target].content = combineImportReviewContent(chapters[target].content, chapters[importReviewActiveIndex].content);
        importReviewState.chapters.splice(importReviewActiveIndex, 1);
        importReviewActiveIndex = target;
    } else {
        chapters[importReviewActiveIndex].content = combineImportReviewContent(chapters[importReviewActiveIndex].content, chapters[target].content);
        importReviewState.chapters.splice(target, 1);
    }
    normalizeImportReviewOrders();
    renderImportReview();
    setImportReviewStatus(readingPositionReset
        ? 'chapterを結合しました。対象chapterの読書位置をリセットします。'
        : 'chapterを結合しました。');
}

function splitImportReviewChapter() {
    const chapter = getImportReviewChapter();
    const textarea = document.getElementById('import-review-chapter-content');
    if (!chapter || !textarea) return;
    if (!ensureSavedChapterStructureEditAllowed([importReviewActiveIndex], '分割')) return;
    const originalChapterId = chapter.id;
    syncImportReviewEditor();
    const position = Number.isInteger(textarea.selectionStart) ? textarea.selectionStart : 0;
    if (position <= 0 || position >= chapter.content.length) {
        alert('本文の途中にカーソルを置いてください。');
        return;
    }
    const left = chapter.content.slice(0, position).replace(/\s+$/u, '');
    const right = chapter.content.slice(position).replace(/^\s+/u, '');
    if (!left || !right) {
        alert('空のchapterにならない位置を指定してください。');
        return;
    }
    const newIndex = importReviewActiveIndex + 1;
    const newChapter = {
        id: createChapterEditorNewId(),
        title: `Chapter ${newIndex + 1}`,
        content: right,
        order: newIndex,
        ...(isSavedBookEditor()
            ? {}
            : { sourceKey: (chapter.sourceKey || chapter.id || 'chapter') + '|split-' + importReviewTempSequence })
    };
    chapter.content = left;
    importReviewState.chapters.splice(newIndex, 0, newChapter);
    importReviewActiveIndex = newIndex;
    const readingPositionReset = queueSavedReadingPositionReset([originalChapterId], originalChapterId);
    normalizeImportReviewOrders();
    renderImportReview();
    setImportReviewStatus(readingPositionReset
        ? 'chapterを分割しました。対象chapterの読書位置は先頭へリセットします。'
        : 'chapterを分割しました。タイトルを確認してください。');
    const titleInput = document.getElementById('import-review-chapter-title');
    if (titleInput) { titleInput.focus(); titleInput.select(); }
}

function joinImportReviewWrappedLines() {
    const chapter = getImportReviewChapter();
    if (!chapter) return;
    syncImportReviewEditor();
    const originalContent = String(chapter.content || '');
    const paragraphs = String(chapter.content || '')
        .replace(/\r\n?/gu, '\n')
        .split(/\n\s*\n/gu)
        .map(paragraph => paragraph.split('\n').map(line => line.trim()).filter(Boolean).join(' '))
        .filter(Boolean);
    chapter.content = paragraphs.join('\n\n');
    renderImportReview();
    const changed = chapter.content !== originalContent;
    const message = changed ? '折り返し改行を結合しました。' : '結合できる折り返し改行はありません。';
    setImportReviewStatus(message);
    showImportReviewActionFeedback(message);
}

function normalizeImportReviewParagraphSpacing() {
    const chapter = getImportReviewChapter();
    if (!chapter) return;
    syncImportReviewEditor();
    const originalContent = String(chapter.content || '');
    chapter.content = originalContent
        .replace(/\r\n?/gu, '\n')
        .split('\n')
        .map(line => line.replace(/[ \t]+/gu, ' ').replace(/\s+$/u, ''))
        .join('\n')
        .replace(/\n{3,}/gu, '\n\n')
        .trim();
    renderImportReview();
    const message = chapter.content !== originalContent ? '段落間隔を整理しました。' : '段落間隔はすでに整っています。';
    setImportReviewStatus(message);
    showImportReviewActionFeedback(message);
}

function setFileUploadLabelText(text) {
    const label = document.getElementById('file-label-text');
    if (!label) return;
    const textSpan = label.querySelector('span');
    if (textSpan) textSpan.textContent = text;
    else label.textContent = text;
}

let pendingSelectedImportFile = null;

function getImportLayoutModeSpec(ext) {
    const format = String(ext || '').trim().toLowerCase().replace(/^\./, '');
    if (format === 'pdf') {
        return {
            format: 'pdf',
            supported: true,
            defaultMode: 'viewer',
            title: 'PDFの表示形式を選択',
            viewerLabel: '元のレイアウトのまま読む',
            viewerDesc: '図表・段組みをそのまま表示（テキスト層があれば選択・検索可）',
            textLabel: '文字だけ取り出して記事にする',
            textDesc: '文字サイズ変更・対訳・音声読み上げが使えます',
            comingSoonNote: ''
        };
    }
    if (format === 'epub') {
        return {
            format: 'epub',
            supported: false,
            defaultMode: 'text',
            title: 'EPUBの表示形式',
            viewerLabel: '元のレイアウトのまま読む',
            viewerDesc: 'EPUBレイアウト表示（準備中）',
            textLabel: '文字だけ取り出して記事にする',
            textDesc: '文字サイズ変更・対訳・音声読み上げが使えます',
            comingSoonNote: '※ EPUBのレイアウト表示は今後対応予定です（現在はテキスト抽出で読み込みます）'
        };
    }
    return {
        format: format || 'text',
        supported: false,
        defaultMode: 'text',
        title: '表示形式を選択',
        viewerLabel: '元のレイアウトのまま読む',
        viewerDesc: '',
        textLabel: '文字だけ取り出して記事にする',
        textDesc: '',
        comingSoonNote: ''
    };
}

function inferArticleSourceFormat(article) {
    if (!article || typeof article !== 'object') return 'text';
    if (article.sourceFormat === 'pdf' || article.sourceFormat === 'epub' || article.sourceFormat === 'text') {
        return article.sourceFormat;
    }
    if (article.renderMode === 'epub-layout') return 'epub';
    if (article.renderMode === 'pdf' || article.sourceType === 'pdf' || article.pdfMeta) return 'pdf';
    if (article.sourceType === 'epub' || /\.epub$/i.test(String(article.sourceName || ''))) return 'epub';
    if (/\.pdf$/i.test(String(article.sourceName || ''))) return 'pdf';
    return 'text';
}

function hasExtractedArticleText(article) {
    if (!article || typeof article !== 'object') return false;
    if (typeof article.content === 'string' && article.content.trim()) return true;
    return Array.isArray(article.chapters) && article.chapters.some(ch => typeof ch?.content === 'string' && ch.content.trim());
}

function canSwitchRenderMode(article) {
    if (!article || typeof article !== 'object') return false;
    const format = inferArticleSourceFormat(article);
    if (format === 'pdf') {
        return !!(article.pdfMeta?.sha256) && hasExtractedArticleText(article);
    }
    if (format === 'epub') {
        return !!article.epubMeta && hasExtractedArticleText(article);
    }
    return false;
}

window.SmartReaderImportLayout = Object.freeze({
    getImportLayoutModeSpec,
    inferArticleSourceFormat,
    canSwitchRenderMode
});

function renderDocumentImportModeBox(formatOrExt = null, preferredMode = null) {
    const hint = document.getElementById('file-import-mode-hint');
    const box = document.getElementById('document-import-mode-box');
    const titleEl = document.getElementById('document-import-mode-title');
    const viewerLabelEl = document.getElementById('import-mode-viewer-label');
    const viewerDescEl = document.getElementById('import-mode-viewer-desc');
    const textLabelEl = document.getElementById('import-mode-text-label');
    const textDescEl = document.getElementById('import-mode-text-desc');
    const noteEl = document.getElementById('document-import-mode-note');
    const viewerRadio = document.querySelector('input[name="pdf-import-mode"][value="viewer"]');
    const textRadio = document.querySelector('input[name="pdf-import-mode"][value="text"]');

    const clean = String(formatOrExt || '').trim().toLowerCase().replace(/^\./, '');
    if (clean !== 'pdf' && clean !== 'epub') {
        if (box) box.hidden = true;
        if (hint) hint.hidden = false;
        if (noteEl) {
            noteEl.hidden = true;
            noteEl.textContent = '';
        }
        return;
    }

    const spec = getImportLayoutModeSpec(clean);
    if (hint) hint.hidden = true;
    if (box) box.hidden = false;
    if (titleEl) titleEl.textContent = spec.title;
    if (viewerLabelEl) viewerLabelEl.textContent = spec.viewerLabel;
    if (viewerDescEl) viewerDescEl.textContent = spec.viewerDesc;
    if (textLabelEl) textLabelEl.textContent = spec.textLabel;
    if (textDescEl) textDescEl.textContent = spec.textDesc;
    if (noteEl) {
        noteEl.hidden = !spec.comingSoonNote;
        noteEl.textContent = spec.comingSoonNote || '';
    }
    if (viewerRadio) {
        viewerRadio.disabled = !spec.supported;
    }
    const targetMode = spec.supported && (preferredMode || spec.defaultMode) === 'viewer' ? 'viewer' : 'text';
    if (viewerRadio) viewerRadio.checked = targetMode === 'viewer';
    if (textRadio) textRadio.checked = targetMode === 'text';
}

function syncRenderModeSwitchUi(article) {
    const sw = document.getElementById('reader-render-mode-switch');
    if (!sw) return;
    const enabled = canSwitchRenderMode(article);
    sw.hidden = !enabled;
    if (!enabled) return;
    const isViewerMode = article?.renderMode === 'pdf' || article?.renderMode === 'epub-layout';
    const activeOption = isViewerMode ? 'viewer' : 'text';
    sw.querySelectorAll('.reader-render-mode-btn').forEach(btn => {
        const active = btn.dataset.renderModeOption === activeOption;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
}

async function switchArticleRenderMode(targetOption) {
    if (!currentArticle || !canSwitchRenderMode(currentArticle)) return;
    const format = inferArticleSourceFormat(currentArticle);
    const nextRenderMode = targetOption === 'viewer'
        ? (format === 'epub' ? 'epub-layout' : 'pdf')
        : 'text';
    if (currentArticle.renderMode === nextRenderMode) return;
    currentArticle.sourceFormat = format;
    currentArticle.renderMode = nextRenderMode;
    currentArticle.updatedAt = Date.now();
    await saveToDB();
    openArticle(currentArticle.id);
}

function syncInputAreaPdfMode(existingArticle = null) {
    const pdfData = pendingPdfImport || (existingArticle?.renderMode === 'pdf' ? existingArticle.pdfMeta : null);
    const banner = document.getElementById('pdf-attachment-banner');
    const nameEl = document.getElementById('pdf-attachment-name');
    const metaEl = document.getElementById('pdf-attachment-meta');
    const clearBtn = document.getElementById('pdf-attachment-clear-btn');
    const bodySection = document.getElementById('text-body-section');
    const chapterModeLabel = document.querySelector('.chapter-mode-option');
    const urlFetchBtn = document.getElementById('url-fetch-btn');
    const convertBtn = document.getElementById('convert-to-chapter-btn');

    if (banner) banner.hidden = !pdfData;
    if (pdfData) {
        if (nameEl) nameEl.textContent = pdfData.fileName || existingArticle?.name || 'PDF';
        if (metaEl) {
            const pages = Number(pdfData.pageCount || 1);
            const modeText = pdfData.hasTextLayer === false ? 'スキャンPDF（見た目のまま表示）' : 'PDFの見た目のまま表示';
            metaEl.textContent = `${pages}ページ · ${modeText}`;
        }
        if (clearBtn) clearBtn.hidden = !pendingPdfImport;
        if (bodySection) bodySection.hidden = true;
        if (chapterModeLabel) chapterModeLabel.style.display = 'none';
        if (urlFetchBtn) urlFetchBtn.style.display = 'none';
        if (convertBtn) convertBtn.style.display = 'none';
        if (existingArticle?.renderMode === 'pdf' && !pendingPdfImport) {
            renderDocumentImportModeBox(null);
        }
    } else {
        if (clearBtn) clearBtn.hidden = true;
        if (bodySection) bodySection.hidden = false;
        if (chapterModeLabel) chapterModeLabel.style.display = '';
        if (urlFetchBtn) urlFetchBtn.style.display = '';
        if (convertBtn) {
            convertBtn.style.display = (existingArticle && !hasStoredChapters(existingArticle)) ? 'inline-block' : 'none';
        }
        if (!pendingSelectedImportFile) {
            renderDocumentImportModeBox(null);
        }
    }
}

function clearPendingPdfAttachment() {
    pendingPdfImport = null;
    pendingSelectedImportFile = null;
    const fileInput = document.getElementById('file-input');
    if (fileInput) fileInput.value = '';
    setFileImportStatus('');
    setFileUploadLabelText('EPUB / PDF / HTML / TXT ファイルを読み込む');
    renderDocumentImportModeBox(null);
    const existingArticle = editingId ? libraryItems.find(i => i.id === editingId) : null;
    syncInputAreaPdfMode(existingArticle || null);
}

async function stagePdfForViewer(file, fallbackMessage = '') {
    const buffer = await file.arrayBuffer();
    const storageApi = window.SmartReaderStorage;
    const pdfApi = window.SmartReaderPdfViewer;
    const sha256 = storageApi ? await storageApi.computeSha256(buffer) : '';
    const info = pdfApi?.inspectPdfBuffer
        ? await pdfApi.inspectPdfBuffer(buffer.slice(0))
        : { pageCount: 1, hasTextLayer: false };

    pendingImportedDocument = null;
    pendingPdfImport = {
        buffer,
        sha256,
        fileName: file.name,
        fileSize: file.size,
        pageCount: info.pageCount,
        hasTextLayer: info.hasTextLayer
    };

    const titleInput = document.getElementById('text-title');
    if (titleInput && !titleInput.value.trim()) {
        titleInput.value = file.name.replace(/\.[^/.]+$/, '') || 'PDF';
    }
    const existingArticle = editingId ? libraryItems.find(i => i.id === editingId) : null;
    syncInputAreaPdfMode(existingArticle || null);
    setFileImportStatus(fallbackMessage || `PDFを読み込みました（${info.pageCount}ページ）。タイトルを確認して「保存して読む」を押してください。`);
    return pendingPdfImport;
}

async function importPdfAsViewerArticle(file, titleValue = '', urlValue = '') {
    const buffer = await file.arrayBuffer();
    const storageApi = window.SmartReaderStorage;
    const pdfApi = window.SmartReaderPdfViewer;
    const sha256 = storageApi ? await storageApi.computeSha256(buffer) : '';
    const info = pdfApi?.inspectPdfBuffer
        ? await pdfApi.inspectPdfBuffer(buffer.slice(0))
        : { pageCount: 1, hasTextLayer: false };
    const assetsStore = storageApi?.getDefaultAssetsStore?.();
    if (assetsStore && sha256) {
        const pdfBlob = typeof Blob !== 'undefined'
            ? new Blob([buffer], { type: 'application/pdf' })
            : buffer;
        await assetsStore.putPdfBlob(sha256, pdfBlob, {
            fileName: file.name,
            fileSize: file.size,
            pageCount: info.pageCount
        });
    }

    const now = Date.now();
    const article = {
        id: now,
        uuid: storageApi?.generateUuid?.() || undefined,
        type: 'article',
        name: String(titleValue || '').trim() || file.name.replace(/\.[^/.]+$/, '') || 'PDF',
        parentId: currentFolderId,
        renderMode: 'pdf',
        sourceFormat: 'pdf',
        sourceType: 'pdf',
        sourceName: file.name,
        content: '',
        url: String(urlValue || '').trim(),
        pdfMeta: {
            sha256,
            fileName: file.name,
            fileSize: file.size,
            pageCount: info.pageCount,
            hasTextLayer: info.hasTextLayer,
            lastPage: 1
        },
        words: [],
        notes: [],
        bookmarks: [],
        questions: [],
        createdAt: now,
        updatedAt: now
    };
    libraryItems.push(article);
    touchFolderAncestors(libraryItems, currentFolderId, ['updatedAt'], now);
    await saveToDB();
    openArticle(article.id);
    return article;
}

async function processSelectedImportFile(file, chosenMode, inputEl = null) {
    if (!file) return;
    const titleInput = document.getElementById('text-title');
    const bodyInput = document.getElementById('text-input');
    const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
    const isPdf = ext === 'pdf' || file.type === 'application/pdf';
    const isEpub = ext === 'epub';
    const spec = getImportLayoutModeSpec(isPdf ? 'pdf' : (isEpub ? 'epub' : ext));
    const effectiveMode = spec.supported && chosenMode ? chosenMode : spec.defaultMode;

    if (isPdf) {
        renderDocumentImportModeBox('pdf', effectiveMode);
    } else if (isEpub) {
        renderDocumentImportModeBox('epub', 'text');
    } else {
        renderDocumentImportModeBox(null);
    }

    setFileUploadLabelText('読み込み中...');
    setFileImportStatus('');

    if (isPdf && effectiveMode === 'viewer' && window.SmartReaderPdfViewer) {
        try {
            pendingImportedDocument = null;
            if (bodyInput) {
                bodyInput.value = '';
                bodyInput.readOnly = false;
            }
            await stagePdfForViewer(file);
            setFileUploadLabelText('PDFを選択済み（別のファイルに変更可）');
            if (inputEl) inputEl.value = '';
            return;
        } catch (err) {
            console.error(err);
            const msg = err?.message || 'PDFの読み込みに失敗しました。';
            alert(msg);
            setFileUploadLabelText('EPUB / PDF / HTML / TXT ファイルを読み込む');
            setFileImportStatus(msg, true);
            return;
        }
    }

    try {
        pendingPdfImport = null;
        const documentData = await SmartReaderImporters.parseImportedFile(file);
        pendingImportedDocument = documentData;
        if (titleInput && !titleInput.value) titleInput.value = documentData.title || file.name.replace(/\.[^/.]+$/, "");
        if (bodyInput) {
            bodyInput.value = getImportedDocumentText(documentData);
            bodyInput.readOnly = true;
        }
        const existingArticle = editingId ? libraryItems.find(i => i.id === editingId) : null;
        syncInputAreaPdfMode(existingArticle || null);
        setFileUploadLabelText('読み込み完了');
        openImportReview(documentData);
    } catch (e) {
        if (isPdf && e?.code === 'PDF_NO_TEXT' && window.SmartReaderPdfViewer) {
            try {
                renderDocumentImportModeBox('pdf', 'viewer');
                await stagePdfForViewer(file, 'テキスト層のないPDFのため「元のレイアウトのまま読む」に切り替えました。「保存して読む」で保存できます。');
                setFileUploadLabelText('PDFを選択済み（別のファイルに変更可）');
                if (inputEl) inputEl.value = '';
                return;
            } catch (_) {}
        }
        console.error(e);
        pendingImportedDocument = null;
        const message = e?.message || 'ファイルの読み込みに失敗しました。';
        alert(message);
        if (bodyInput) bodyInput.readOnly = false;
        setFileUploadLabelText('EPUB / PDF / HTML / TXT ファイルを読み込む');
        setFileImportStatus(message, true);
    }
}

async function handleImportLayoutModeChange(mode) {
    if (!pendingSelectedImportFile) return;
    const ext = String(pendingSelectedImportFile.name || '').split('.').pop()?.toLowerCase() || '';
    if (ext !== 'pdf' && pendingSelectedImportFile.type !== 'application/pdf') return;
    await processSelectedImportFile(pendingSelectedImportFile, mode, null);
}

async function handleFileUpload(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    pendingSelectedImportFile = file;
    const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
    const isPdf = ext === 'pdf' || file.type === 'application/pdf';
    const spec = getImportLayoutModeSpec(isPdf ? 'pdf' : (ext === 'epub' ? 'epub' : ext));
    await processSelectedImportFile(file, spec.defaultMode, event.target);
}

function readText(file) { 
    return new Promise((r, j) => { 
        const rd = new FileReader(); 
        rd.onload = e => r(e.target.result); 
        rd.onerror = j; 
        rd.readAsText(file); 
    }); 
}

async function readPDF(file) {
    const documentData = await SmartReaderImporters.parsePdfImport(file);
    return getImportedDocumentText(documentData);
}


const LIBRARY_VIEW_STORAGE_KEY = 'smart_reader_library_view_v1';
const LIBRARY_SORT_LABELS = Object.freeze({
    viewed: '閲覧順',
    updated: '編集順',
    created: '作成順',
    name: '名前順'
});
const LIBRARY_GRID_ICON_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';
const LIBRARY_LIST_ICON_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>';
const libraryNameCollator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

function loadLibraryViewState() {
    const fallback = { sortBy: 'viewed', sortDir: 'desc', viewMode: 'grid', foldersFirst: true };
    try {
        const raw = window.localStorage?.getItem(LIBRARY_VIEW_STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return {
            sortBy: LIBRARY_SORT_LABELS[parsed?.sortBy] ? parsed.sortBy : 'viewed',
            sortDir: parsed?.sortDir === 'asc' ? 'asc' : 'desc',
            viewMode: parsed?.viewMode === 'list' ? 'list' : 'grid',
            foldersFirst: parsed?.foldersFirst !== false
        };
    } catch (_) {
        return fallback;
    }
}

let libraryViewState = loadLibraryViewState();

function persistLibraryViewState() {
    try {
        window.localStorage?.setItem(LIBRARY_VIEW_STORAGE_KEY, JSON.stringify(libraryViewState));
    } catch (_) {}
}

function getLibraryFallbackCreatedAt(item) {
    if (typeof item?.createdAt === 'number' && Number.isFinite(item.createdAt) && item.createdAt > 0) {
        return item.createdAt;
    }
    if (typeof item?.id === 'number' && Number.isFinite(item.id) && item.id >= 1000000000000) {
        return item.id;
    }
    return 0;
}

function getLibraryItemTimestamp(item, sortBy) {
    if (!item || typeof item !== 'object') return 0;
    if (sortBy === 'viewed') {
        const opened = Number(item.lastOpenedAt) || 0;
        if (opened > 0) return opened;
        return Number(item.readingPosition?.updatedAt) || 0;
    }
    if (sortBy === 'updated') {
        return Number(item.updatedAt) || getLibraryFallbackCreatedAt(item);
    }
    return getLibraryFallbackCreatedAt(item);
}

function sortLibraryItems(items, state = libraryViewState) {
    const list = Array.isArray(items) ? items.slice() : [];
    const sortBy = LIBRARY_SORT_LABELS[state?.sortBy] ? state.sortBy : 'viewed';
    const dir = state?.sortDir === 'asc' ? 1 : -1;

    return list.sort((a, b) => {
        const aFolder = a?.type === 'folder';
        const bFolder = b?.type === 'folder';
        const foldersFirst = state?.foldersFirst !== false;
        if (foldersFirst && aFolder !== bFolder) return aFolder ? -1 : 1;

        if (sortBy === 'name') {
            return libraryNameCollator.compare(String(a?.name || ''), String(b?.name || '')) * dir;
        }

        const ta = getLibraryItemTimestamp(a, sortBy);
        const tb = getLibraryItemTimestamp(b, sortBy);
        if (sortBy === 'viewed') {
            if ((ta > 0) !== (tb > 0)) return ta > 0 ? -1 : 1;
            if (ta !== tb) return (ta - tb) * dir;
        } else if (ta !== tb) {
            return (ta - tb) * dir;
        }

        const ca = getLibraryFallbackCreatedAt(a);
        const cb = getLibraryFallbackCreatedAt(b);
        if (ca !== cb) return cb - ca;
        return libraryNameCollator.compare(String(a?.name || ''), String(b?.name || ''));
    });
}

function touchFolderAncestors(items, startParentId, fields = ['lastOpenedAt'], now = Date.now()) {
    if (!Array.isArray(items) || startParentId === null || startParentId === undefined) return;
    const seen = new Set();
    let currentId = startParentId;
    while (currentId !== null && currentId !== undefined) {
        const key = String(currentId);
        if (seen.has(key)) break;
        seen.add(key);
        const folder = items.find(item => item?.type === 'folder' && String(item.id) === key);
        if (!folder) break;
        fields.forEach(field => {
            folder[field] = Math.max(Number(folder[field]) || 0, now);
        });
        currentId = folder.parentId ?? null;
    }
}

window.SmartReaderLibrarySort = Object.freeze({
    sortItems: sortLibraryItems,
    touchFolderAncestors,
    getItemTimestamp: getLibraryItemTimestamp
});

const RECENT_HISTORY_MAX_ITEMS = 10;

function getRecentViewedArticles(limit = RECENT_HISTORY_MAX_ITEMS, items = libraryItems) {
    const cap = Math.max(1, Number(limit) || RECENT_HISTORY_MAX_ITEMS);
    if (!Array.isArray(items)) return [];
    return items
        .filter(item => item && item.type !== 'folder' && getLibraryItemTimestamp(item, 'viewed') > 0)
        .slice()
        .sort((a, b) => {
            const ta = getLibraryItemTimestamp(a, 'viewed');
            const tb = getLibraryItemTimestamp(b, 'viewed');
            if (ta !== tb) return tb - ta;
            const ca = getLibraryFallbackCreatedAt(a);
            const cb = getLibraryFallbackCreatedAt(b);
            if (ca !== cb) return cb - ca;
            return libraryNameCollator.compare(String(a?.name || ''), String(b?.name || ''));
        })
        .slice(0, cap);
}

function getArticleFolderName(article, items = libraryItems) {
    if (!article || article.parentId === null || article.parentId === undefined || !Array.isArray(items)) return '';
    const folder = items.find(item => item?.type === 'folder' && String(item.id) === String(article.parentId));
    return folder?.name ? String(folder.name) : '';
}

function getArticleReadingProgressPercent(article) {
    if (!article || typeof article !== 'object') return null;
    if (article.renderMode === 'pdf' && Number(article.pdfMeta?.pageCount) > 0) {
        const total = Number(article.pdfMeta.pageCount);
        const current = Math.max(1, Number(article.pdfMeta.lastPage || 1));
        return Math.max(0, Math.min(100, Math.round((current / total) * 100)));
    }
    const ratio = article.readingPosition?.scrollRatio;
    if (typeof ratio === 'number' && Number.isFinite(ratio)) {
        return Math.max(0, Math.min(100, Math.round(Math.max(0, Math.min(1, ratio)) * 100)));
    }
    return null;
}

function formatRelativeViewedTime(timestamp, now = Date.now()) {
    const ts = Number(timestamp) || 0;
    if (ts <= 0) return '';
    const diffMs = Math.max(0, (Number(now) || Date.now()) - ts);
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'たった今';
    if (mins < 60) return `${mins}分前`;
    const hours = Math.floor(diffMs / 3600000);
    if (hours < 24) return `${hours}時間前`;
    const days = Math.floor(diffMs / 86400000);
    if (days < 7) return `${days}日前`;
    const date = new Date(ts);
    const nowDate = new Date(Number(now) || Date.now());
    if (date.getFullYear() === nowDate.getFullYear()) {
        return `${date.getMonth() + 1}/${date.getDate()}`;
    }
    return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

function buildRecentHistoryMetaText(article, items = libraryItems, now = Date.now()) {
    const parts = [];
    const folderName = getArticleFolderName(article, items);
    if (folderName) parts.push(folderName);
    const progress = getArticleReadingProgressPercent(article);
    if (progress !== null) parts.push(`${progress}%`);
    const viewedAt = getLibraryItemTimestamp(article, 'viewed');
    const timeLabel = formatRelativeViewedTime(viewedAt, now);
    if (timeLabel) parts.push(timeLabel);
    return parts.join(' ・ ');
}

window.SmartReaderRecentHistory = Object.freeze({
    MAX_ITEMS: RECENT_HISTORY_MAX_ITEMS,
    getRecentViewedArticles,
    getArticleFolderName,
    getArticleReadingProgressPercent,
    formatRelativeViewedTime,
    buildRecentHistoryMetaText
});

function renderRecentArticleBar() {
    const container = document.getElementById('recent-article');
    if (!container) return;
    const isInFolder = currentFolderId !== null && currentFolderId !== undefined;
    const history = getRecentViewedArticles(RECENT_HISTORY_MAX_ITEMS);
    if (isInFolder || history.length === 0) {
        container.hidden = true;
        return;
    }

    const latest = history[0];
    container.hidden = false;

    const titleEl = document.getElementById('recent-article-title');
    if (titleEl) titleEl.textContent = latest.name || '無題';

    const openBtn = document.getElementById('recent-article-open-btn');
    if (openBtn) {
        openBtn.onclick = () => openArticle(latest.id);
    }

    const listEl = document.getElementById('recent-history-list');
    if (listEl) {
        listEl.replaceChildren();
        const now = Date.now();
        history.forEach((article, index) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'recent-history-item';
            row.setAttribute('role', 'menuitem');
            row.addEventListener('click', () => {
                closeLibraryPopovers();
                openArticle(article.id);
            });

            const titleRow = document.createElement('div');
            titleRow.className = 'recent-history-item-title-row';

            const nameSpan = document.createElement('span');
            nameSpan.className = 'recent-history-item-title';
            nameSpan.textContent = article.name || '無題';
            titleRow.appendChild(nameSpan);

            if (index === 0) {
                const badge = document.createElement('span');
                badge.className = 'recent-history-badge';
                badge.textContent = '直近';
                titleRow.appendChild(badge);
            }
            row.appendChild(titleRow);

            const metaText = buildRecentHistoryMetaText(article, libraryItems, now);
            if (metaText) {
                const metaSpan = document.createElement('span');
                metaSpan.className = 'recent-history-meta';
                metaSpan.textContent = metaText;
                row.appendChild(metaSpan);
            }
            listEl.appendChild(row);
        });

        if (history.length === 1) {
            const hint = document.createElement('p');
            hint.className = 'recent-history-hint';
            hint.textContent = '他の記事を読むとここに履歴が増えます';
            listEl.appendChild(hint);
        }
    }
}

function toggleRecentHistoryPopover(event) {
    event?.stopPropagation?.();
    const popover = document.getElementById('recent-history-popover');
    const toggle = document.getElementById('recent-history-toggle');
    if (!popover) return;
    const willOpen = popover.hidden;
    closeLibraryPopovers();
    if (willOpen) {
        renderRecentArticleBar();
        popover.hidden = false;
        popover.scrollTop = 0;
        if (toggle) toggle.setAttribute('aria-expanded', 'true');
    }
}

function closeLibraryPopovers(exceptCard = null) {
    const recentHistoryPopover = document.getElementById('recent-history-popover');
    const recentHistoryToggle = document.getElementById('recent-history-toggle');
    const sortPopover = document.getElementById('library-sort-popover');
    const sortTrigger = document.getElementById('library-sort-trigger');
    const addMenu = document.getElementById('library-add-menu');
    const addFab = document.getElementById('library-add-fab');
    const pcAddMenu = document.getElementById('header-pc-add-menu');
    const pcAddBtn = document.getElementById('header-pc-add-btn');
    const searchOptions = document.getElementById('library-search-options');
    const searchToggle = document.getElementById('library-search-options-toggle');
    const pcSearchToggle = document.getElementById('header-pc-search-options-btn');
    if (recentHistoryPopover) recentHistoryPopover.hidden = true;
    if (recentHistoryToggle) recentHistoryToggle.setAttribute('aria-expanded', 'false');
    if (sortPopover) sortPopover.hidden = true;
    if (sortTrigger) sortTrigger.setAttribute('aria-expanded', 'false');
    if (addMenu) addMenu.hidden = true;
    if (addFab) addFab.setAttribute('aria-expanded', 'false');
    if (pcAddMenu) pcAddMenu.hidden = true;
    if (pcAddBtn) pcAddBtn.setAttribute('aria-expanded', 'false');
    if (searchOptions) searchOptions.classList.remove('is-open');
    if (searchToggle) searchToggle.setAttribute('aria-expanded', 'false');
    if (pcSearchToggle) pcSearchToggle.setAttribute('aria-expanded', 'false');
    document.querySelectorAll('#library-list .item-card.is-menu-open').forEach(card => {
        if (exceptCard && card === exceptCard) return;
        card.classList.remove('is-menu-open', 'is-menu-up');
        const btn = card.querySelector('.library-row-more-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
    });
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        const chipBar = document.getElementById('library-search-scope-chip-bar');
        const wrap = document.getElementById('library-search-wrap');
        if (wrap && (!chipBar || chipBar.hidden)) wrap.hidden = true;
    }
}

function attachLibraryRowMenu(card) {
    if (!card || card.querySelector('.library-row-more-btn')) return;
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'library-row-more-btn';
    moreBtn.setAttribute('aria-label', '操作メニュー');
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="5" cy="12" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="19" cy="12" r="1.75"/></svg>';
    moreBtn.addEventListener('click', event => {
        event.stopPropagation();
        const willOpen = !card.classList.contains('is-menu-open');
        closeLibraryPopovers(willOpen ? card : null);
        if (willOpen) {
            const rect = card.getBoundingClientRect?.();
            const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
            card.classList.toggle('is-menu-up', Boolean(rect && rect.bottom + 185 > viewportHeight));
            card.classList.add('is-menu-open');
            moreBtn.setAttribute('aria-expanded', 'true');
        } else {
            card.classList.remove('is-menu-open', 'is-menu-up');
            moreBtn.setAttribute('aria-expanded', 'false');
        }
    });
    const actions = card.querySelector('.card-actions');
    actions?.addEventListener('click', () => {
        closeLibraryPopovers();
    });
    if (actions) {
        card.insertBefore(moreBtn, actions);
    } else {
        card.appendChild(moreBtn);
    }
}

function syncLibraryViewBar() {
    const isList = libraryViewState.viewMode === 'list';
    const modeIcon = document.getElementById('library-view-mode-icon');
    if (modeIcon) {
        modeIcon.innerHTML = isList ? LIBRARY_LIST_ICON_SVG : LIBRARY_GRID_ICON_SVG;
    }

    const label = document.getElementById('library-sort-label');
    if (label) label.textContent = LIBRARY_SORT_LABELS[libraryViewState.sortBy] || '閲覧順';

    const dirBtn = document.getElementById('library-sort-dir-btn');
    if (dirBtn) {
        const isAsc = libraryViewState.sortDir === 'asc';
        dirBtn.classList.toggle('is-asc', isAsc);
        dirBtn.setAttribute('aria-label', isAsc ? '並び順：昇順（タップで降順）' : '並び順：降順（タップで昇順）');
    }

    document.querySelectorAll('[data-library-view]').forEach(btn => {
        const active = btn.dataset.libraryView === libraryViewState.viewMode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', String(active));
        const check = btn.querySelector('.library-popover-check');
        if (check) check.textContent = active ? '✓' : '';
    });

    document.querySelectorAll('[data-library-sort]').forEach(btn => {
        const active = btn.dataset.librarySort === libraryViewState.sortBy;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', String(active));
        const check = btn.querySelector('.library-popover-check');
        if (check) check.textContent = active ? '✓' : '';
        const dirEl = btn.querySelector('.library-popover-dir');
        if (dirEl) dirEl.textContent = active ? (libraryViewState.sortDir === 'asc' ? '⌃' : '⌄') : '';
    });

    const foldersFirstBtn = document.getElementById('library-folders-first-toggle');
    if (foldersFirstBtn) {
        const active = libraryViewState.foldersFirst !== false;
        foldersFirstBtn.classList.toggle('is-active', active);
        foldersFirstBtn.setAttribute('aria-checked', String(active));
        const check = foldersFirstBtn.querySelector('.library-popover-check');
        if (check) check.textContent = active ? '✓' : '';
    }

    const listEl = document.getElementById('library-list');
    if (listEl) listEl.classList.toggle('is-list-view', isList);
}

function toggleLibrarySortPopover(event) {
    event?.stopPropagation?.();
    const popover = document.getElementById('library-sort-popover');
    const trigger = document.getElementById('library-sort-trigger');
    if (!popover) return;
    const willOpen = popover.hidden;
    closeLibraryPopovers();
    if (willOpen) {
        syncLibraryViewBar();
        popover.hidden = false;
        if (trigger) trigger.setAttribute('aria-expanded', 'true');
    }
}

function toggleLibraryAddMenu(event) {
    event?.stopPropagation?.();
    const menu = document.getElementById('library-add-menu');
    const fab = document.getElementById('library-add-fab');
    if (!menu) return;
    const willOpen = menu.hidden;
    closeLibraryPopovers();
    if (willOpen) {
        menu.hidden = false;
        if (fab) fab.setAttribute('aria-expanded', 'true');
    }
}

function toggleLibrarySortDirection(event) {
    event?.stopPropagation?.();
    libraryViewState.sortDir = libraryViewState.sortDir === 'asc' ? 'desc' : 'asc';
    persistLibraryViewState();
    showLibrary();
}

function selectLibrarySort(sortBy) {
    if (!LIBRARY_SORT_LABELS[sortBy]) return;
    if (libraryViewState.sortBy === sortBy) {
        libraryViewState.sortDir = libraryViewState.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
        libraryViewState.sortBy = sortBy;
        libraryViewState.sortDir = sortBy === 'name' ? 'asc' : 'desc';
    }
    persistLibraryViewState();
    closeLibraryPopovers();
    showLibrary();
}

function setLibraryViewMode(mode) {
    libraryViewState.viewMode = mode === 'list' ? 'list' : 'grid';
    persistLibraryViewState();
    closeLibraryPopovers();
    syncLibraryViewBar();
}

function toggleLibraryFoldersFirst(event) {
    event?.stopPropagation?.();
    libraryViewState.foldersFirst = libraryViewState.foldersFirst === false;
    persistLibraryViewState();
    showLibrary();
}

if (typeof document !== 'undefined') {
    document.addEventListener('click', event => {
        if (!event.target?.closest?.('#recent-article, .library-sort-control, .library-search-anchor, #library-mobile-fab-wrap, .header-pc-add-wrap, .header-pc-search, .library-row-more-btn, #library-list.is-list-view .card-actions')) {
            closeLibraryPopovers();
        }
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeLibraryPopovers();
    });
}

// --- 本棚・ライブラリ管理 (参考サイトのカードデザイン再現) ---
function showLibrary() {
    closeLibraryPopovers();
    window.SmartReaderChinese?.stopSentenceAudio();
    flushReadingPositionSave();
    hideAllSections();
    window.SmartReaderMainNavigation?.setActiveTab?.('library');
    document.getElementById('side-panel')?.classList.remove('is-open');
    editingId = null; // 本棚に戻る際は編集IDをリセット
    pendingImportedDocument = null;
    pendingPdfImport = null;
    pendingSelectedImportFile = null;
    importReviewState = null;
    resetImportReviewSearch();
    document.getElementById('library-section').style.display = 'block';
    const list = document.getElementById('library-list');
    const bc = document.getElementById('breadcrumbs');
    list.innerHTML = '';

    syncLibraryViewBar();
    syncGlobalSearchUi();
    window.SmartReaderLearningUI?.renderLibrary(document, libraryItems, currentFolderId, goToFolder, openArticle, window.localStorage, window.SmartReaderWorkspaceState);
    renderRecentArticleBar();

    const sortedItems = sortLibraryItems(libraryItems.filter(i => i.parentId === currentFolderId), libraryViewState);
    const countEl = document.getElementById('library-item-count');
    if (countEl) countEl.textContent = `${sortedItems.length} 件`;

    sortedItems.forEach(item => {
        const card = document.createElement('div');
        card.className = `item-card ${item.type === 'folder' ? 'folder-icon' : 'article-icon'}`;
        card.dataset.libraryItemId = String(item.id);
        card.onclick = () => item.type === 'folder' ? goToFolder(item.id) : openArticle(item.id);
        card.innerHTML = `
            <h3>${escapeHtml(item.name || "無題")}</h3>
            <div class="card-actions">
                <button class="small-btn move" onclick="event.stopPropagation(); openMoveModal(${item.id})">移動</button>
                <button class="small-btn del" onclick="event.stopPropagation(); deleteLibraryItem(${item.id})">削除</button>
            </div>
        `;
        if (item.type === 'article') {
            const actions = card.querySelector('.card-actions');
            if (actions) {
                const vocabularyButton = document.createElement('button');
                vocabularyButton.type = 'button';
                vocabularyButton.className = 'small-btn';
                vocabularyButton.textContent = 'Vocabulary';
                vocabularyButton.addEventListener('click', event => {
                    event.stopPropagation();
                    showGlobalVocabularyForArticle(item.id);
                });
                actions.appendChild(vocabularyButton);
            }
        }
        if (item.type === 'folder') addFolderLinkControls(card, item);
        attachLibraryRowMenu(card);
        list.appendChild(card);
    });
}

function goToFolder(id) {
    currentFolderId = id;
    globalSearchState.scopeMode = 'auto';
    globalSearchState.scopeFolderId = id ?? null;
    globalSearchState.scopeArticleId = null;
    const searchInput = document.getElementById('global-search-input');
    if (searchInput) searchInput.value = '';
    const pcSearchInput = document.getElementById('header-pc-search-input');
    if (pcSearchInput) pcSearchInput.value = '';
    setLibraryMobileSearchOpen(false, { skipRefresh: true });
    if (id !== null && id !== undefined) {
        const now = Date.now();
        const folder = libraryItems.find(item => item?.type === 'folder' && String(item.id) === String(id));
        if (folder) {
            folder.lastOpenedAt = Math.max(Number(folder.lastOpenedAt) || 0, now);
            touchFolderAncestors(libraryItems, folder.parentId, ['lastOpenedAt'], now);
            void saveToDB();
        }
    }
    showLibrary();
}

function createManualChapterId(article) {
    const base = `chapter-${article?.id ?? 'article'}-main`;
    const existing = new Set(Array.isArray(article?.chapters) ? article.chapters.map(chapter => String(chapter?.id ?? '')) : []);
    if (!existing.has(base)) return base;
    let index = 2;
    while (existing.has(`${base}-${index}`)) index += 1;
    return `${base}-${index}`;
}

function convertArticleToChapterMode(article, content = article?.content || '') {
    if (!article || article.type !== 'article' || hasStoredChapters(article)) return false;
    const chapterId = createManualChapterId(article);
    const fullText = String(content ?? '');
    article.content = fullText;
    article.chapters = [{ id: chapterId, title: '本文', content: fullText, order: 0 }];
    ensureArticleCollections(article);
    ['words', 'notes', 'bookmarks', 'questions'].forEach(type => {
        if (!Array.isArray(article[type])) return;
        article[type] = article[type].map(item => {
            if (!item || (item.chapterId !== undefined && item.chapterId !== null && item.chapterId !== '')) return item;
            return { ...item, chapterId };
        });
    });
    if (article.readingPosition && (article.readingPosition.chapterId === undefined || article.readingPosition.chapterId === null || article.readingPosition.chapterId === 'legacy-main')) {
        article.readingPosition = { ...article.readingPosition, chapterId };
    }
    if (article.readingPositions && typeof article.readingPositions === 'object' && article.readingPositions['legacy-main']) {
        if (!article.readingPositions[chapterId]) article.readingPositions[chapterId] = { ...article.readingPositions['legacy-main'], chapterId };
        delete article.readingPositions['legacy-main'];
    }
    return chapterId;
}

async function convertCurrentArticleToChapterMode() {
    if (!currentArticle || hasStoredChapters(currentArticle)) return;
    if (typeof window.confirm === 'function' && !window.confirm('この記事を章モードに変換します。本文全体を最初の1章として作成し、既存の単語・ノート・しおり・問題は保持します。')) return;
    const chapterId = convertArticleToChapterMode(currentArticle, currentArticle.content);
    if (!chapterId) return;
    await saveToDB();
    openSavedBookEditor(currentArticle);
}

let inputDestinationFolderId = null;

function updateInputDestination(folderId) {
    inputDestinationFolderId = folderId ?? null;
    const label = document.getElementById('input-destination-label');
    const linkButton = document.getElementById('input-destination-link');
    if (!label) return;
    const folder = inputDestinationFolderId === null ? null
        : libraryItems.find(item => item.type === 'folder' && String(item.id) === String(inputDestinationFolderId));
    label.textContent = `保存先：${folder ? (folder.name || 'フォルダ') : '本棚'}`;
    const url = folder ? getFolderLinkUrl(folder) : null;
    if (linkButton) {
        linkButton.style.display = url ? '' : 'none';
        linkButton.onclick = url ? () => window.open(url, '_blank', 'noopener,noreferrer') : null;
    }
}

function updateBodyCharCount() {
    const count = document.getElementById('text-input-count');
    const body = document.getElementById('text-input');
    if (count && body) count.textContent = `${body.value.length.toLocaleString()}文字`;
}

function updateBodyEditorCount() {
    const count = document.getElementById('body-editor-count');
    const editor = document.getElementById('body-editor-text');
    if (count && editor) count.textContent = `${editor.value.length.toLocaleString()}文字`;
}

async function pasteIntoField(id) {
    const field = document.getElementById(id);
    if (!field) return;
    try {
        const text = await navigator.clipboard.readText();
        if (!text) return;
        field.value = id === 'text-input' && field.value ? field.value + text : text;
        if (id === 'text-input') updateBodyCharCount();
        field.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (_) {
        // Clipboard permission denied etc.: stay silent so manual paste still works.
    }
}

let urlImportInProgress = false;

async function fetchArticleFromUrl() {
    if (urlImportInProgress) return;
    const ui = window.SmartReaderLearningUI;
    const urlField = document.getElementById('text-url');
    const bodyField = document.getElementById('text-input');
    const titleField = document.getElementById('text-title');
    const fetchButton = document.getElementById('url-fetch-btn');
    if (!ui || !urlField || !bodyField) return;
    const normalized = ui.normalizeImportUrlInput(urlField.value);
    if (!normalized.ok) {
        setFileImportStatus('出典URLを入力してください（https://...）。', true);
        urlField.focus();
        return;
    }
    if (bodyField.value.trim() && !window.confirm('本文が入力されています。取得した本文で上書きしますか？')) return;
    const targetUrl = ui.ao3FullWorkUrl(normalized.url);
    urlImportInProgress = true;
    if (fetchButton) {
        fetchButton.disabled = true;
        fetchButton.textContent = '取得中…';
    }
    setFileImportStatus('本文を取得しています…');
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 60000);
        let response;
        try {
            response = await fetch(ui.buildReaderProxyUrl(targetUrl), { signal: controller.signal });
        } finally {
            clearTimeout(timer);
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const parsed = ui.parseReaderProxyText(await response.text());
        if (parsed.blocked) {
            setFileImportStatus('サイト側のロボット確認に引っかかり、取得できませんでした。ブックマークレットでコピーして貼り付けてください。', true);
            return;
        }
        if (!parsed.body) {
            setFileImportStatus('本文を取得できませんでした。URLを確認してください。', true);
            return;
        }
        bodyField.value = parsed.body;
        updateBodyCharCount();
        bodyField.dispatchEvent(new Event('input', { bubbles: true }));
        if (titleField && !titleField.value.trim() && parsed.title) titleField.value = parsed.title;
        setFileImportStatus(`本文を取得しました（${parsed.body.length.toLocaleString()}文字）。内容を確認して保存してください。`);
    } catch (error) {
        console.error('URL import failed', error);
        setFileImportStatus('取得に失敗しました。通信環境を確認するか、ブックマークレットでコピーして貼り付けてください。', true);
    } finally {
        urlImportInProgress = false;
        if (fetchButton) {
            fetchButton.disabled = false;
            fetchButton.textContent = '本文を取得';
        }
    }
}

function openBodyEditor() {
    const overlay = document.getElementById('body-editor-overlay');
    const editor = document.getElementById('body-editor-text');
    const body = document.getElementById('text-input');
    if (!overlay || !editor || !body) return;
    editor.value = body.value;
    updateBodyEditorCount();
    overlay.style.display = 'flex';
    editor.focus();
}

function closeBodyEditor(apply) {
    const overlay = document.getElementById('body-editor-overlay');
    const editor = document.getElementById('body-editor-text');
    const body = document.getElementById('text-input');
    if (!overlay) return;
    if (apply && editor && body) {
        body.value = editor.value;
        updateBodyCharCount();
    }
    overlay.style.display = 'none';
}

function showInputArea() {
    flushReadingPositionSave();
    hideAllSections();
    document.body.classList.add('editor-mode-active');
    editingId = null;
    pendingImportedDocument = null;
    pendingPdfImport = null;
    pendingSelectedImportFile = null;
    importReviewState = null;
    resetImportReviewSearch();
    closeBodyEditor(false);
    updateInputDestination(currentFolderId);
    document.getElementById('input-title-label').innerText = "記事を登録";
    document.getElementById('text-title').value = ""; 
    document.getElementById('text-url').value = ""; 
    document.getElementById('text-input').value = "";
    document.getElementById('text-input').readOnly = false;
    document.getElementById('manual-chapter-mode').checked = false;
    document.getElementById('convert-to-chapter-btn').style.display = 'none';
    document.getElementById('input-area').style.display = 'block';
    document.getElementById('file-input').value = ""; 
    setFileUploadLabelText('EPUB / PDF / HTML / TXT ファイルを読み込む');
    setFileImportStatus('');
    syncInputAreaPdfMode(null);
    updateBodyCharCount();
}

function editCurrentArticle() { 
    if(!currentArticle) return; 
    if (hasStoredChapters(currentArticle)) {
        openSavedBookEditor(currentArticle);
        return;
    }
    flushReadingPositionSave();
    editingId = currentArticle.id; 
    pendingImportedDocument = null;
    pendingPdfImport = null;
    pendingSelectedImportFile = null;
    hideAllSections();
    document.body.classList.add('editor-mode-active');
    updateInputDestination(currentArticle.parentId ?? null);
    document.getElementById('input-title-label').innerText = currentArticle.renderMode === 'pdf' ? "PDF記事を編集" : "記事を編集";
    document.getElementById('text-title').value = currentArticle.name; 
    document.getElementById('text-url').value = currentArticle.url || ""; 
    document.getElementById('text-input').value = typeof currentArticle.content === 'string' && currentArticle.content
        ? currentArticle.content
        : getArticleFullText(currentArticle);
    document.getElementById('text-input').readOnly = false;
    document.getElementById('manual-chapter-mode').checked = false;
    document.getElementById('convert-to-chapter-btn').style.display = currentArticle.renderMode === 'pdf' ? 'none' : 'inline-block';
    document.getElementById('input-area').style.display = 'block'; 
    setFileUploadLabelText('EPUB / PDF / HTML / TXT ファイルを読み込む');
    setFileImportStatus('');
    syncInputAreaPdfMode(currentArticle);
    updateBodyCharCount();
}

async function saveNewArticle() {
    const rawTitle = document.getElementById('text-title')?.value || '';
    const trimmedTitle = String(rawTitle).trim();
    const name = trimmedTitle || "無題";
    const content = document.getElementById('text-input')?.value || '';
    const url = document.getElementById('text-url')?.value || '';
    const imported = pendingImportedDocument;
    const chapterMode = !!document.getElementById('manual-chapter-mode')?.checked && !imported;
    const importedContent = getImportedDocumentText(imported);
    const editingArticle = editingId ? libraryItems.find(i => i.id === editingId) : null;
    const isPdfSave = !!pendingPdfImport || editingArticle?.renderMode === 'pdf';
    if (!isPdfSave && !imported && !content) return alert("本文を入力してください");

    if (isPdfSave) {
        const storageApi = window.SmartReaderStorage;
        if (pendingPdfImport) {
            const assetsStore = storageApi?.getDefaultAssetsStore?.();
            if (assetsStore && pendingPdfImport.sha256) {
                const pdfBlob = typeof Blob !== 'undefined'
                    ? new Blob([pendingPdfImport.buffer], { type: 'application/pdf' })
                    : pendingPdfImport.buffer;
                await assetsStore.putPdfBlob(pendingPdfImport.sha256, pdfBlob, {
                    fileName: pendingPdfImport.fileName,
                    fileSize: pendingPdfImport.fileSize,
                    pageCount: pendingPdfImport.pageCount
                });
            }
        }

        const now = Date.now();
        if (editingArticle) {
            editingArticle.name = name;
            editingArticle.url = url;
            editingArticle.renderMode = 'pdf';
            editingArticle.sourceFormat = 'pdf';
            editingArticle.sourceType = 'pdf';
            editingArticle.updatedAt = now;
            if (pendingPdfImport) {
                const sameHash = editingArticle.pdfMeta?.sha256 === pendingPdfImport.sha256;
                const preservedLastPage = sameHash ? Math.max(1, Number(editingArticle.pdfMeta?.lastPage || 1)) : 1;
                editingArticle.sourceName = pendingPdfImport.fileName;
                editingArticle.pdfMeta = {
                    sha256: pendingPdfImport.sha256,
                    fileName: pendingPdfImport.fileName,
                    fileSize: pendingPdfImport.fileSize,
                    pageCount: pendingPdfImport.pageCount,
                    hasTextLayer: pendingPdfImport.hasTextLayer,
                    lastPage: preservedLastPage
                };
            }
            if (typeof touchFolderAncestors === 'function') touchFolderAncestors(libraryItems, editingArticle.parentId, ['updatedAt'], now);
        } else {
            const pdfName = trimmedTitle || pendingPdfImport.fileName.replace(/\.[^/.]+$/, '') || 'PDF';
            const newArt = {
                id: now,
                uuid: storageApi?.generateUuid?.() || undefined,
                type: 'article',
                name: pdfName,
                parentId: currentFolderId,
                renderMode: 'pdf',
                sourceFormat: 'pdf',
                sourceType: 'pdf',
                sourceName: pendingPdfImport.fileName,
                content: '',
                url,
                pdfMeta: {
                    sha256: pendingPdfImport.sha256,
                    fileName: pendingPdfImport.fileName,
                    fileSize: pendingPdfImport.fileSize,
                    pageCount: pendingPdfImport.pageCount,
                    hasTextLayer: pendingPdfImport.hasTextLayer,
                    lastPage: 1
                },
                words: [],
                notes: [],
                bookmarks: [],
                questions: [],
                createdAt: now,
                updatedAt: now
            };
            libraryItems.push(newArt);
            editingId = newArt.id;
            if (typeof touchFolderAncestors === 'function') touchFolderAncestors(libraryItems, currentFolderId, ['updatedAt'], now);
        }
        pendingPdfImport = null;
        pendingImportedDocument = null;
        if (typeof pendingSelectedImportFile !== 'undefined') pendingSelectedImportFile = null;
        await saveToDB();
        openArticle(editingId);
        return;
    }

    const now = Date.now();
    if (editingId) {
        const art = libraryItems.find(i => i.id === editingId);
        if (art) {
            if (hasStoredChapters(art)) {
                alert("章構造の記事は本文を平坦化して編集できません。");
                return;
            }
            art.name = name;
            art.content = imported ? importedContent : content;
            art.url = url;
            art.updatedAt = now;
            if (chapterMode && !hasStoredChapters(art)) convertArticleToChapterMode(art, content);
            if (imported) {
                art.chapters = imported.chapters;
                art.sourceType = imported.sourceType;
                art.sourceName = imported.sourceName;
                art.sourceFormat = imported.sourceType === 'epub' ? 'epub' : (imported.sourceType === 'pdf' ? 'pdf' : 'text');
                art.renderMode = 'text';
            }
            if (typeof touchFolderAncestors === 'function') touchFolderAncestors(libraryItems, art.parentId, ['updatedAt'], now);
        }
    } else {
        const newArt = { 
            id: now,
            type: 'article',
            name: imported?.title && name === "無題" ? imported.title : name,
            parentId: currentFolderId,
            content: imported ? importedContent : content,
            url,
            createdAt: now,
            updatedAt: now,
            words: [], notes: [], bookmarks: [], questions: []
        };
        if (chapterMode) {
            const chapterId = `chapter-${newArt.id}-main`;
            newArt.chapters = [{ id: chapterId, title: '本文', content, order: 0 }];
        }
        if (imported) {
            newArt.chapters = imported.chapters;
            newArt.sourceType = imported.sourceType;
            newArt.sourceName = imported.sourceName;
            newArt.sourceFormat = imported.sourceType === 'epub' ? 'epub' : (imported.sourceType === 'pdf' ? 'pdf' : 'text');
            newArt.renderMode = 'text';
        } else {
            newArt.sourceFormat = 'text';
        }
        libraryItems.push(newArt);
        editingId = newArt.id;
        if (typeof touchFolderAncestors === 'function') touchFolderAncestors(libraryItems, currentFolderId, ['updatedAt'], now);
    }
    pendingImportedDocument = null;
    if (typeof pendingSelectedImportFile !== 'undefined') pendingSelectedImportFile = null;
    await saveToDB(); 
    openArticle(editingId);
}

// --- 検索システム (Library全体検索) ---
const SEARCH_SCOPE_FOLDER_ICON_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
const SEARCH_SCOPE_ARTICLE_ICON_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';

function normalizeGlobalSearchTargets(targets) {
    const raw = targets && typeof targets === 'object' ? targets : {};
    const normalized = {
        title: raw.title !== false,
        content: raw.content !== false,
        words: raw.words !== false,
        notes: raw.notes !== false
    };
    if (!normalized.title && !normalized.content && !normalized.words && !normalized.notes) {
        return { title: true, content: true, words: true, notes: true };
    }
    return normalized;
}

function collectDescendantIds(items, rootFolderId) {
    const ids = new Set();
    if (!Array.isArray(items) || rootFolderId === null || rootFolderId === undefined) return ids;
    const byParent = new Map();
    items.forEach(item => {
        if (!item || item.id === undefined || item.id === null) return;
        const parentKey = item.parentId === undefined || item.parentId === null ? '__root__' : String(item.parentId);
        if (!byParent.has(parentKey)) byParent.set(parentKey, []);
        byParent.get(parentKey).push(item);
    });

    const queue = [String(rootFolderId)];
    const visitedFolders = new Set(queue);
    while (queue.length > 0) {
        const folderKey = queue.shift();
        const children = byParent.get(folderKey) || [];
        children.forEach(child => {
            const childKey = String(child.id);
            ids.add(childKey);
            if (child.type === 'folder' && !visitedFolders.has(childKey)) {
                visitedFolders.add(childKey);
                queue.push(childKey);
            }
        });
    }
    return ids;
}

function filterLibraryItemsByScope(items, options = {}) {
    if (!Array.isArray(items)) return [];
    const scope = options?.scope || 'all';
    if (scope === 'folder' && options.scopeFolderId !== null && options.scopeFolderId !== undefined) {
        const descendantIds = collectDescendantIds(items, options.scopeFolderId);
        return items.filter(item => item && descendantIds.has(String(item.id)));
    }
    if (scope === 'article' && options.scopeArticleId !== null && options.scopeArticleId !== undefined && options.scopeArticleId !== '') {
        const targetId = String(options.scopeArticleId);
        return items.filter(item => item && item.type === 'article' && String(item.id) === targetId);
    }
    return items;
}

function hasCustomGlobalSearchFilters(state, activeFolderId = null) {
    if (!state || typeof state !== 'object') return false;
    if (state.wholeWord || state.prefixOnly || state.caseSensitive) return true;
    const targets = normalizeGlobalSearchTargets(state.targets);
    if (!targets.title || !targets.content || !targets.words || !targets.notes) return true;
    const hasActiveFolder = activeFolderId !== null && activeFolderId !== undefined;
    const expectedScope = hasActiveFolder ? 'folder' : 'all';
    const currentScope = state.scope || expectedScope;
    if (currentScope !== expectedScope) return true;
    if (currentScope === 'folder' && String(state.scopeFolderId ?? '') !== String(activeFolderId)) return true;
    return false;
}

function resolveGlobalSearchScope(state = globalSearchState) {
    const hasCurrentFolder = currentFolderId !== null && currentFolderId !== undefined
        && libraryItems.some(item => item?.type === 'folder' && String(item.id) === String(currentFolderId));

    let scopeMode = state?.scopeMode === 'manual' ? 'manual' : 'auto';
    let scope = state?.scope || (hasCurrentFolder ? 'folder' : 'all');
    let scopeFolderId = state?.scopeFolderId ?? null;
    let scopeArticleId = state?.scopeArticleId ?? null;

    if (scopeMode === 'auto') {
        if (hasCurrentFolder) {
            scope = 'folder';
            scopeFolderId = currentFolderId;
            scopeArticleId = null;
        } else {
            scope = 'all';
            scopeFolderId = null;
            scopeArticleId = null;
        }
    } else if (scope === 'folder') {
        if (hasCurrentFolder) {
            scopeFolderId = currentFolderId;
            scopeArticleId = null;
        } else {
            scope = 'all';
            scopeFolderId = null;
        }
    } else if (scope === 'article') {
        const articles = libraryItems.filter(item => item?.type === 'article');
        const matchedArticle = articles.find(a => String(a.id) === String(scopeArticleId));
        if (matchedArticle) {
            scopeArticleId = matchedArticle.id;
            scopeFolderId = null;
        } else if (articles.length > 0) {
            scopeArticleId = articles[0].id;
            scopeFolderId = null;
        } else {
            scope = 'all';
            scopeArticleId = null;
            scopeFolderId = null;
        }
    } else {
        scope = 'all';
        scopeFolderId = null;
        scopeArticleId = null;
    }

    return { scope, scopeMode, scopeFolderId, scopeArticleId };
}

function syncGlobalSearchArticleSelect(selectedArticleId = null) {
    const select = document.getElementById('global-search-article-select');
    if (!select) return;
    const articles = libraryItems
        .filter(item => item?.type === 'article')
        .slice()
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ja', { numeric: true, sensitivity: 'base' }));

    select.innerHTML = '';
    if (!articles.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '記事がありません';
        opt.disabled = true;
        select.appendChild(opt);
        return;
    }

    articles.forEach(article => {
        const opt = document.createElement('option');
        opt.value = String(article.id);
        opt.textContent = article.name || '無題';
        if (selectedArticleId !== null && selectedArticleId !== undefined && String(article.id) === String(selectedArticleId)) {
            opt.selected = true;
        }
        select.appendChild(opt);
    });
}

function syncGlobalSearchUi() {
    const resolved = resolveGlobalSearchScope(globalSearchState);
    globalSearchState.scope = resolved.scope;
    globalSearchState.scopeMode = resolved.scopeMode;
    globalSearchState.scopeFolderId = resolved.scopeFolderId;
    globalSearchState.scopeArticleId = resolved.scopeArticleId;

    const currentFolder = resolved.scopeFolderId !== null && resolved.scopeFolderId !== undefined
        ? libraryItems.find(item => item?.type === 'folder' && String(item.id) === String(resolved.scopeFolderId))
        : (currentFolderId !== null && currentFolderId !== undefined
            ? libraryItems.find(item => item?.type === 'folder' && String(item.id) === String(currentFolderId))
            : null);

    const allRadio = document.getElementById('global-search-scope-all');
    const folderRadio = document.getElementById('global-search-scope-folder');
    const folderText = document.getElementById('global-search-scope-folder-text');
    const articleRadio = document.getElementById('global-search-scope-article');
    const articleSelect = document.getElementById('global-search-article-select');

    if (folderRadio) folderRadio.disabled = !currentFolder;
    if (folderText) folderText.textContent = currentFolder ? `現在のフォルダ（${currentFolder.name || 'フォルダ'}）` : '現在のフォルダ';
    if (allRadio) allRadio.checked = resolved.scope === 'all';
    if (folderRadio) folderRadio.checked = resolved.scope === 'folder';
    if (articleRadio) articleRadio.checked = resolved.scope === 'article';

    syncGlobalSearchArticleSelect(resolved.scopeArticleId);
    if (articleSelect) articleSelect.hidden = resolved.scope !== 'article';

    const chipBar = document.getElementById('library-search-scope-chip-bar');
    const chipIcon = document.getElementById('library-search-scope-chip-icon');
    const chipLabel = document.getElementById('library-search-scope-chip-label');
    const input = document.getElementById('global-search-input');

    const selectedArticle = resolved.scope === 'article' && resolved.scopeArticleId !== null
        ? libraryItems.find(item => item?.type === 'article' && String(item.id) === String(resolved.scopeArticleId))
        : null;

    if (resolved.scope === 'folder' && currentFolder) {
        if (chipBar) chipBar.hidden = false;
        if (chipIcon) chipIcon.innerHTML = SEARCH_SCOPE_FOLDER_ICON_SVG;
        if (chipLabel) chipLabel.textContent = `${currentFolder.name || 'フォルダ'}（サブフォルダ含む）`;
        if (input) input.placeholder = `「${currentFolder.name || 'フォルダ'}」内を検索...`;
    } else if (resolved.scope === 'article' && selectedArticle) {
        if (chipBar) chipBar.hidden = false;
        if (chipIcon) chipIcon.innerHTML = SEARCH_SCOPE_ARTICLE_ICON_SVG;
        if (chipLabel) chipLabel.textContent = selectedArticle.name || '無題';
        if (input) input.placeholder = `「${selectedArticle.name || '無題'}」内を検索...`;
    } else {
        if (chipBar) chipBar.hidden = true;
        if (chipIcon) chipIcon.innerHTML = '';
        if (chipLabel) chipLabel.textContent = '';
        if (input) input.placeholder = '全データから検索...';
    }

    const targets = readGlobalSearchTargetsFromDom();
    globalSearchState.targets = targets;
    const isCustom = hasCustomGlobalSearchFilters({
        ...globalSearchState,
        wholeWord: !!document.getElementById('global-search-whole-word')?.checked,
        prefixOnly: !!document.getElementById('global-search-prefix')?.checked,
        caseSensitive: !!document.getElementById('global-search-case-sensitive')?.checked
    }, currentFolderId);

    const activeDot = document.getElementById('library-search-active-dot');
    const pcActiveDot = document.getElementById('header-pc-search-active-dot');
    const toggleBtn = document.getElementById('library-search-options-toggle');
    const pcToggleBtn = document.getElementById('header-pc-search-options-btn');
    if (activeDot) activeDot.hidden = !isCustom;
    if (pcActiveDot) pcActiveDot.hidden = !isCustom;
    if (toggleBtn) toggleBtn.classList.toggle('has-active-filters', isCustom);
    if (pcToggleBtn) pcToggleBtn.classList.toggle('has-active-filters', isCustom);

    const queryText = String(input?.value || '');
    const hasQuery = queryText.length > 0;
    const mobileClearBtn = document.getElementById('global-search-clear-btn');
    const pcClearBtn = document.getElementById('header-pc-search-clear');
    const pcInput = document.getElementById('header-pc-search-input');
    if (mobileClearBtn) mobileClearBtn.hidden = !hasQuery;
    if (pcClearBtn) pcClearBtn.hidden = !hasQuery;
    if (pcInput) {
        if (pcInput.value !== queryText) pcInput.value = queryText;
        if (input?.placeholder) pcInput.placeholder = input.placeholder;
    }

    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        const wrap = document.getElementById('library-search-wrap');
        const optionsEl = document.getElementById('library-search-options');
        const shouldShowWrap = (chipBar && !chipBar.hidden) || !!optionsEl?.classList.contains('is-open');
        if (wrap) wrap.hidden = !shouldShowWrap;
    }
}

function readGlobalSearchTargetsFromDom() {
    const titleEl = document.getElementById('global-search-target-title');
    const contentEl = document.getElementById('global-search-target-content');
    const wordsEl = document.getElementById('global-search-target-words');
    const notesEl = document.getElementById('global-search-target-notes');
    return normalizeGlobalSearchTargets({
        title: titleEl ? !!titleEl.checked : globalSearchState.targets?.title !== false,
        content: contentEl ? !!contentEl.checked : globalSearchState.targets?.content !== false,
        words: wordsEl ? !!wordsEl.checked : globalSearchState.targets?.words !== false,
        notes: notesEl ? !!notesEl.checked : globalSearchState.targets?.notes !== false
    });
}

function readGlobalSearchState() {
    const input = document.getElementById('global-search-input');
    const wholeWord = document.getElementById('global-search-whole-word');
    const prefixOnly = document.getElementById('global-search-prefix');
    const caseSensitive = document.getElementById('global-search-case-sensitive');
    const resolved = resolveGlobalSearchScope(globalSearchState);
    const targets = readGlobalSearchTargetsFromDom();
    globalSearchState = {
        query: String(input?.value || '').trim(),
        wholeWord: !!wholeWord?.checked,
        prefixOnly: !!prefixOnly?.checked,
        caseSensitive: !!caseSensitive?.checked,
        scope: resolved.scope,
        scopeMode: resolved.scopeMode,
        scopeFolderId: resolved.scopeFolderId,
        scopeArticleId: resolved.scopeArticleId,
        targets
    };
    return { ...globalSearchState, targets: { ...targets } };
}

function handleGlobalSearchScopeChange(scopeValue) {
    const next = scopeValue === 'folder' || scopeValue === 'article' ? scopeValue : 'all';
    globalSearchState.scopeMode = 'manual';
    globalSearchState.scope = next;
    if (next === 'folder') {
        globalSearchState.scopeFolderId = currentFolderId ?? null;
        globalSearchState.scopeArticleId = null;
    } else if (next === 'article') {
        const select = document.getElementById('global-search-article-select');
        const firstArticle = libraryItems.find(item => item?.type === 'article');
        globalSearchState.scopeArticleId = select?.value || globalSearchState.scopeArticleId || firstArticle?.id || null;
        globalSearchState.scopeFolderId = null;
    } else {
        globalSearchState.scopeFolderId = null;
        globalSearchState.scopeArticleId = null;
    }
    syncGlobalSearchUi();
    if (String(document.getElementById('global-search-input')?.value || '').trim()) {
        performGlobalSearch();
    }
}

function handleGlobalSearchArticleSelect(articleId) {
    globalSearchState.scopeMode = 'manual';
    globalSearchState.scope = 'article';
    globalSearchState.scopeArticleId = articleId || null;
    globalSearchState.scopeFolderId = null;
    syncGlobalSearchUi();
    if (String(document.getElementById('global-search-input')?.value || '').trim()) {
        performGlobalSearch();
    }
}

function clearGlobalSearchScope() {
    globalSearchState.scopeMode = 'manual';
    globalSearchState.scope = 'all';
    globalSearchState.scopeFolderId = null;
    globalSearchState.scopeArticleId = null;
    syncGlobalSearchUi();
    if (String(document.getElementById('global-search-input')?.value || '').trim()) {
        performGlobalSearch();
    }
}

function handleGlobalSearchTargetChange(checkbox) {
    const checkboxes = [
        document.getElementById('global-search-target-title'),
        document.getElementById('global-search-target-content'),
        document.getElementById('global-search-target-words'),
        document.getElementById('global-search-target-notes')
    ].filter(Boolean);
    if (checkbox && checkboxes.length > 0 && checkboxes.every(el => !el.checked)) {
        checkbox.checked = true;
    }
    readGlobalSearchState();
    syncGlobalSearchUi();
    if (String(document.getElementById('global-search-input')?.value || '').trim()) {
        performGlobalSearch();
    }
}

function getGlobalSearchMatches(value, options) {
    return findTextMatches(value, String(options?.query || ''), {
        wholeWord: !!options?.wholeWord,
        prefixOnly: !!options?.prefixOnly,
        caseSensitive: !!options?.caseSensitive
    });
}

function highlightSearchHtml(value, options, className = 'search-highlight') {
    const text = String(value ?? '');
    const matches = getGlobalSearchMatches(text, options);
    if (!matches.length) return escapeHtml(text);

    let html = '';
    let cursor = 0;
    matches.forEach(match => {
        html += escapeHtml(text.slice(cursor, match.index));
        html += `<span class="${className}">${escapeHtml(text.slice(match.index, match.index + match.length))}</span>`;
        cursor = match.index + match.length;
    });
    return html + escapeHtml(text.slice(cursor));
}

function getGlobalSearchMatchInfo(item, options) {
    if (!item) return null;
    const targets = normalizeGlobalSearchTargets(options?.targets);
    const titleMatches = targets.title ? getGlobalSearchMatches(item.name, options) : [];
    if (item.type === 'folder') {
        return {
            titleMatches,
            contentMatches: [],
            wordMatches: [],
            noteMatches: [],
            searchableContent: ''
        };
    }

    const searchableContent = targets.content ? getArticleSearchableText(item) : '';
    const contentMatches = targets.content ? getGlobalSearchMatches(searchableContent, options) : [];
    const wordMatches = targets.words
        ? (Array.isArray(item.words) ? item.words : []).filter(word => [
            word?.word,
            word?.meaning,
            word?.memo
        ].some(value => getGlobalSearchMatches(value, options).length > 0))
        : [];
    const noteMatches = targets.notes
        ? (Array.isArray(item.notes) ? item.notes : []).filter(note => [
            note?.originalText,
            note?.translation,
            note?.extra
        ].some(value => getGlobalSearchMatches(value, options).length > 0))
        : [];
    return { titleMatches, contentMatches, wordMatches, noteMatches, searchableContent };
}

function setLibraryMobileSearchOpen(open, { focus = false, skipRefresh = false } = {}) {
    const wrap = document.getElementById('library-search-wrap');
    const toggle = document.getElementById('library-mobile-search-toggle');
    const shouldOpen = !!open;
    if (shouldOpen) {
        const librarySection = document.getElementById('library-section');
        if (librarySection && librarySection.style.display === 'none') {
            showLibrary();
        }
        if (wrap) wrap.hidden = false;
        if (toggle) {
            toggle.setAttribute('aria-expanded', 'true');
            toggle.classList.add('is-active');
        }
        syncGlobalSearchUi();
        if (focus) {
            requestAnimationFrame(() => document.getElementById('global-search-input')?.focus());
        }
        return;
    }
    if (wrap) wrap.hidden = true;
    if (toggle) {
        toggle.setAttribute('aria-expanded', 'false');
        toggle.classList.remove('is-active');
    }
    const options = document.getElementById('library-search-options');
    const optionsToggle = document.getElementById('library-search-options-toggle');
    if (options) options.classList.remove('is-open');
    if (optionsToggle) optionsToggle.setAttribute('aria-expanded', 'false');
    if (!skipRefresh) {
        const input = document.getElementById('global-search-input');
        const pcInput = document.getElementById('header-pc-search-input');
        const hadValue = Boolean(input?.value || pcInput?.value);
        if (input) input.value = '';
        if (pcInput) pcInput.value = '';
        syncGlobalSearchUi();
        if (hadValue) showLibrary();
    }
}

function toggleLibraryMobileSearch() {
    const wrap = document.getElementById('library-search-wrap');
    const isClosed = !wrap || wrap.hidden || document.getElementById('library-section')?.style.display === 'none';
    setLibraryMobileSearchOpen(isClosed, { focus: isClosed });
}

function handleHeaderPcSearchInput(value) {
    const nextValue = String(value ?? '');
    const input = document.getElementById('global-search-input');
    if (input) input.value = nextValue;
    const librarySection = document.getElementById('library-section');
    if (librarySection && librarySection.style.display === 'none' && nextValue.trim()) {
        showLibrary();
    }
    performGlobalSearch();
}

function openHeaderPcSearchOptions(event) {
    event?.stopPropagation?.();
    const librarySection = document.getElementById('library-section');
    if (librarySection && librarySection.style.display === 'none') {
        showLibrary();
    }
    const wrap = document.getElementById('library-search-wrap');
    if (wrap) wrap.hidden = false;
    toggleLibrarySearchOptions();
    const pcToggle = document.getElementById('header-pc-search-options-btn');
    const options = document.getElementById('library-search-options');
    if (pcToggle && options) {
        pcToggle.setAttribute('aria-expanded', options.classList.contains('is-open') ? 'true' : 'false');
    }
}

function toggleHeaderPcAddMenu(event) {
    event?.stopPropagation?.();
    const menu = document.getElementById('header-pc-add-menu');
    const btn = document.getElementById('header-pc-add-btn');
    if (!menu) return;
    const willOpen = menu.hidden;
    closeLibraryPopovers();
    if (willOpen) {
        menu.hidden = false;
        if (btn) btn.setAttribute('aria-expanded', 'true');
    }
}

function toggleLibrarySearchOptions() {
    const options = document.getElementById('library-search-options');
    const toggle = document.getElementById('library-search-options-toggle');
    const pcToggle = document.getElementById('header-pc-search-options-btn');
    if (!options) return;
    const willOpen = !options.classList.contains('is-open');
    closeLibraryPopovers();
    if (willOpen) {
        const wrap = document.getElementById('library-search-wrap');
        if (wrap) wrap.hidden = false;
        options.classList.add('is-open');
        syncGlobalSearchUi();
    }
    const isOpen = options.classList.contains('is-open');
    if (toggle) toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    if (pcToggle) pcToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
}

function clearGlobalSearch() {
    const input = document.getElementById('global-search-input');
    const pcInput = document.getElementById('header-pc-search-input');
    if (input) input.value = '';
    if (pcInput) pcInput.value = '';
    performGlobalSearch();
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        pcInput?.focus();
    } else {
        input?.focus();
    }
}

function performGlobalSearch() {
    syncGlobalSearchUi();
    const options = readGlobalSearchState();
    const list = document.getElementById('library-list');
    if (!list) return;
    list.innerHTML = '';

    if (!options.query) {
        showLibrary();
        return;
    }

    const scopedItems = filterLibraryItemsByScope(libraryItems, options);
    const results = scopedItems.filter(item => {
        const info = getGlobalSearchMatchInfo(item, options);
        return !!info && (
            info.titleMatches.length > 0 ||
            info.contentMatches?.length > 0 ||
            info.wordMatches?.length > 0 ||
            info.noteMatches?.length > 0
        );
    });

    const countEl = document.getElementById('library-item-count');
    if (countEl) countEl.textContent = `${results.length} 件`;

    if (results.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'library-search-empty';
        empty.textContent = '該当する結果が見つかりませんでした。条件や範囲を変更して再検索できます。';
        list.appendChild(empty);
        return;
    }

    results.forEach(item => {
        const info = getGlobalSearchMatchInfo(item, options);
        const card = document.createElement('div');
        card.className = `item-card ${item.type === 'folder' ? 'folder-icon' : 'article-icon'}`;
        card.dataset.libraryItemId = String(item.id);
        card.onclick = () => item.type === 'folder'
            ? goToFolder(item.id)
            : openArticleFromGlobalSearch(item.id, options);

        const title = document.createElement('h3');
        title.textContent = item.name || '無題';
        card.appendChild(title);

        if (item.type === 'article') {
            const snippets = document.createElement('div');
            snippets.className = 'search-snippets';

            const addMatchRow = (tag, tagClass, text, handler) => {
                const row = document.createElement('div');
                row.className = 'match-row';
                row.addEventListener('click', event => {
                    event.stopPropagation();
                    handler();
                });
                const tagElement = document.createElement('span');
                tagElement.className = `match-tag ${tagClass}`;
                tagElement.textContent = tag;
                const textElement = document.createElement('div');
                textElement.className = 'match-text';
                textElement.innerHTML = highlightSearchHtml(text, options);
                row.append(tagElement, textElement);
                snippets.appendChild(row);
            };

            if (info.titleMatches.length > 0) {
                addMatchRow('タイトル', 'title-tag', item.name, () => openArticleFromGlobalSearch(item.id, options));
            }

            if (info.contentMatches.length > 0) {
                const firstMatch = info.contentMatches[0];
                const start = Math.max(0, firstMatch.index - 15);
                const rawText = info.searchableContent.slice(start, firstMatch.index + firstMatch.length + 20);
                addMatchRow('本文', 'content-tag', `${start > 0 ? '…' : ''}${rawText}…`, () => openArticleAndSearch(item.id, options.query, options));
            }

            info.wordMatches.forEach(word => {
                addMatchRow('単語', 'word-tag', `${word?.word || ''}: ${word?.meaning || ''}`, () => openArticleAndJump(item.id, word?.id, 'word'));
            });

            info.noteMatches.forEach(note => {
                addMatchRow('ノート', 'note-tag', note?.originalText || note?.translation || '', () => openArticleAndJump(item.id, note?.id, 'note'));
            });
            card.appendChild(snippets);
        }

        const actions = document.createElement('div');
        actions.className = 'card-actions';
        const moveButton = document.createElement('button');
        moveButton.className = 'small-btn move';
        moveButton.textContent = '移動';
        moveButton.addEventListener('click', event => {
            event.stopPropagation();
            openMoveModal(item.id);
        });
        const deleteButton = document.createElement('button');
        deleteButton.className = 'small-btn del';
        deleteButton.textContent = '削除';
        deleteButton.addEventListener('click', event => {
            event.stopPropagation();
            deleteLibraryItem(item.id);
        });
        actions.append(moveButton, deleteButton);
        card.appendChild(actions);
        if (item.type === 'folder') addFolderLinkControls(card, item);
        attachLibraryRowMenu(card);
        list.appendChild(card);
    });
}

function applyLibrarySearchToReader(options, shouldJump = true) {
    const searchInput = document.getElementById('reader-search-input');
    if (!searchInput) return;

    const query = String(options?.query || '').trim();
    const wholeWord = !!options?.wholeWord;
    const caseSensitive = !!options?.caseSensitive;
    const scope = document.getElementById('reader-search-scope');
    const useBookScope = hasStoredChapters(currentArticle) && getCurrentChapters().length > 1;
    readerSearchState.scope = useBookScope ? 'book' : 'chapter';
    if (scope) scope.value = readerSearchState.scope;
    searchInput.value = query;
    const wholeWordInput = document.getElementById('search-whole-word');
    const caseSensitiveInput = document.getElementById('search-case-sensitive');
    if (wholeWordInput) wholeWordInput.checked = wholeWord;
    if (caseSensitiveInput) caseSensitiveInput.checked = caseSensitive;

    searchInText();
    const total = isBookWideSearchActive() ? readerSearchState.results.length : readerSearchState.matches.length;
    if (shouldJump && total > 0) setActiveSearchResult(0, true);
}

function openArticleFromGlobalSearch(articleId, options = globalSearchState) {
    openArticle(articleId);
    setTimeout(() => applyLibrarySearchToReader(options, true), 100);
}

function openArticleAndSearch(articleId, query, options = {}) {
    openArticle(articleId);
    setTimeout(() => applyLibrarySearchToReader({
        query,
        wholeWord: !!options.wholeWord,
        caseSensitive: !!options.caseSensitive
    }, true), 100);
}

// 検索結果から単語・ノートへ直接ジャンプする関数
function openArticleAndJump(articleId, itemId, type) {
    openArticle(articleId);
    setTimeout(() => {
        jumpToResult(itemId, type);
    }, 100);
}


// --- リーダー機能 ---
// --- 章データ互換レイヤー ---
// 既存記事はarticle.contentを仮想的な1章として扱い、LocalForageの保存形式は変更しない。
function getArticleChapters(article) {
    if (!article) return [];

    if (Array.isArray(article.chapters) && article.chapters.length > 0) {
        const chapters = article.chapters
            .filter(chapter => chapter && typeof chapter === 'object')
            .map((chapter, index) => ({
                id: chapter.id !== undefined && chapter.id !== null && String(chapter.id).trim()
                    ? String(chapter.id)
                    : `chapter-${index + 1}`,
                title: typeof chapter.title === 'string' && chapter.title.trim()
                    ? chapter.title
                    : `Chapter ${index + 1}`,
                content: typeof chapter.content === 'string' ? chapter.content : '',
                order: Number.isFinite(Number(chapter.order)) ? Number(chapter.order) : index
            }));
        if (chapters.length > 0) return chapters.sort((a, b) => a.order - b.order);
    }

    return [{
        id: 'legacy-main',
        title: '本文',
        content: typeof article.content === 'string' ? article.content : '',
        order: 0,
        isVirtual: true
    }];
}

function hasStoredChapters(article = currentArticle) {
    return !!(article && Array.isArray(article.chapters) && article.chapters.length > 0 && getArticleChapters(article).length > 0);
}

function getCurrentChapters() { return getArticleChapters(currentArticle); }

function getCurrentChapter() {
    const chapters = getCurrentChapters();
    return chapters.find(chapter => String(chapter.id) === String(currentChapterId)) || chapters[0] || null;
}

function getCurrentChapterContent() {
    const chapter = getCurrentChapter();
    return chapter ? chapter.content : '';
}

function getCurrentChapterId() {
    const chapter = getCurrentChapter();
    return chapter ? String(chapter.id) : 'legacy-main';
}

function getInitialChapterId(article) {
    const chapters = getArticleChapters(article);
    const savedId = article?.readingPosition?.chapterId;
    const savedChapter = chapters.find(chapter => savedId !== undefined && String(chapter.id) === String(savedId));
    return savedChapter ? savedChapter.id : (chapters[0] ? chapters[0].id : null);
}

function getSavedPositionForChapter(article, chapterId) {
    if (!article) return null;
    const key = String(chapterId);
    const positions = article.readingPositions;
    if (positions && typeof positions === 'object' && positions[key]) return positions[key];

    const latest = article.readingPosition;
    if (!latest) return null;
    if (latest.chapterId === undefined || latest.chapterId === null) {
        return key === 'legacy-main' ? latest : null;
    }
    return String(latest.chapterId) === key ? latest : null;
}

function closeChapterDropdown() {
    const dropdown = document.getElementById('chapter-dropdown');
    const titleButton = document.getElementById('chapter-title-btn');
    if (dropdown) dropdown.classList.remove('is-open');
    if (titleButton) titleButton.setAttribute('aria-expanded', 'false');
}

function toggleChapterDropdown(event) {
    if (event) event.stopPropagation();
    const dropdown = document.getElementById('chapter-dropdown');
    const titleButton = document.getElementById('chapter-title-btn');
    if (!dropdown || !titleButton || getCurrentChapters().length <= 1) return;
    const isOpen = dropdown.classList.toggle('is-open');
    titleButton.setAttribute('aria-expanded', String(isOpen));
}

function renderChapterNavigation() {
    const navigation = document.getElementById('chapter-navigation');
    const title = document.getElementById('chapter-title');
    const previous = document.getElementById('chapter-prev-btn');
    const next = document.getElementById('chapter-next-btn');
    const dropdown = document.getElementById('chapter-dropdown');
    if (!navigation || !title || !previous || !next || !dropdown) return;

    const chapters = getCurrentChapters();
    const currentIndex = chapters.findIndex(chapter => String(chapter.id) === String(getCurrentChapterId()));
    const currentChapter = chapters[currentIndex >= 0 ? currentIndex : 0];
    const showNavigation = chapters.length > 1;
    navigation.style.display = showNavigation ? 'flex' : 'none';
    closeChapterDropdown();
    if (!currentChapter) return;

    title.textContent = currentChapter.title;
    previous.disabled = !showNavigation || currentIndex <= 0;
    next.disabled = !showNavigation || currentIndex >= chapters.length - 1;
    dropdown.innerHTML = '';

    if (!showNavigation) return;
    chapters.forEach(chapter => {
        const option = document.createElement('button');
        const isCurrent = String(chapter.id) === String(currentChapter.id);
        option.type = 'button';
        option.className = `chapter-option${isCurrent ? ' is-current' : ''}`;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(isCurrent));
        const label = document.createElement('span');
        label.textContent = chapter.title;
        option.appendChild(label);
        if (isCurrent) {
            const check = document.createElement('span');
            check.className = 'chapter-option-check';
            check.textContent = '✓';
            check.setAttribute('aria-hidden', 'true');
            option.appendChild(check);
        }
        option.onclick = () => {
            closeChapterDropdown();
            void switchToChapter(chapter.id);
        };
        dropdown.appendChild(option);
    });
}

async function switchToChapter(chapterId, options = {}) {
    if (!currentArticle) return;
    const target = getCurrentChapters().find(chapter => String(chapter.id) === String(chapterId));
    if (!target) return;
    const targetId = String(target.id);
    if (targetId === String(getCurrentChapterId())) {
        closeChapterDropdown();
        return;
    }

    // 章移動前に、移動元の章と書籍全体の最新位置を保存する。
    rememberReadingPosition();
    await saveToDB();

    currentChapterId = target.id;
    renderChapterNavigation();
    renderArticleText();
    reapplyReaderSearchForCurrentContent();
    renderList(currentTab, document.getElementById('list-search')?.value || '');
    renderBookmarks();

    const savedPosition = getSavedPositionForChapter(currentArticle, targetId);
    const targetPosition = savedPosition
        ? { ...savedPosition, chapterId: targetId, updatedAt: Date.now() }
        : { chapterId: targetId, paragraphIndex: 0, paragraphOffset: 0, scrollRatio: 0, updatedAt: Date.now() };
    currentArticle.readingPosition = targetPosition;
    if (hasStoredChapters(currentArticle)) {
        if (!currentArticle.readingPositions || typeof currentArticle.readingPositions !== 'object') currentArticle.readingPositions = {};
        currentArticle.readingPositions[targetId] = targetPosition;
    }
    await saveToDB();
    if (!options.skipPositionRestore) restoreReadingPosition(savedPosition);
}

function goToPreviousChapter() {
    const chapters = getCurrentChapters();
    const index = chapters.findIndex(chapter => String(chapter.id) === String(getCurrentChapterId()));
    if (index > 0) void switchToChapter(chapters[index - 1].id);
}

function goToNextChapter() {
    const chapters = getCurrentChapters();
    const index = chapters.findIndex(chapter => String(chapter.id) === String(getCurrentChapterId()));
    if (index >= 0 && index < chapters.length - 1) void switchToChapter(chapters[index + 1].id);
}

function readerBack() {
    if (readerOrigin === 'discover') window.showDiscover?.();
    else showLibrary();
}

function discoverSourceUrl(article) {
    const url = String(article?.sourceUrl || article?.url || '').trim();
    return /^https?:\/\/[^\s/]+/i.test(url) ? url : '';
}

// Discover catalog study entries are templates. Copy them into the workspace only
// once per version, so answering, editing or removing a seeded item is persistent.
// Increment studyDataVersion in the catalog when intentionally adding new entries.
function mergeDiscoverCatalogStudyData(article, catalogArticle) {
    const collections = ['words', 'notes', 'questions'];
    if (!collections.some(key => Array.isArray(catalogArticle?.[key]) && catalogArticle[key].length)) return false;
    const version = Number(catalogArticle.studyDataVersion);
    const studyVersion = Number.isSafeInteger(version) && version > 0 ? version : 1;
    if (Number(article.discoverStudyVersion || 0) >= studyVersion) return false;

    // Keep track of all IDs previously supplied by the catalog, including
    // items the reader has since deleted. A later version must not restore them.
    const previous = article.discoverSeededStudyIds && typeof article.discoverSeededStudyIds === 'object'
        ? article.discoverSeededStudyIds : {};
    const seededIds = {};
    collections.forEach(key => {
        if (!Array.isArray(article[key])) article[key] = [];
        const existingIds = new Set(article[key]
            .filter(entry => entry && entry.id !== undefined && entry.id !== null)
            .map(entry => String(entry.id)));
        const suppliedIds = new Set(Array.isArray(previous[key]) ? previous[key].map(String) : []);
        (Array.isArray(catalogArticle[key]) ? catalogArticle[key] : []).forEach(entry => {
            if (!entry || typeof entry !== 'object' || entry.id === undefined || entry.id === null || entry.id === '') return;
            const id = String(entry.id);
            if (!suppliedIds.has(id) && !existingIds.has(id)) {
                article[key].push(JSON.parse(JSON.stringify(entry)));
                existingIds.add(id);
            }
            suppliedIds.add(id);
        });
        seededIds[key] = [...suppliedIds];
    });
    article.discoverSeededStudyIds = seededIds;
    article.discoverStudyVersion = studyVersion;
    return true;
}

async function openDiscoverReader(catalogArticle) {
    if (!catalogArticle?.id || typeof catalogArticle.content !== 'string') return;
    await window.SmartReaderAppReady;
    const existingSaved = libraryItems.find(item => item.type === 'article' && String(item.discoverId) === String(catalogArticle.id));
    if (existingSaved) {
        if (mergeDiscoverCatalogStudyData(existingSaved, catalogArticle)) {
            try { await db.setItem('library_items', libraryItems); }
            catch (error) { console.error('Discover Library study data save failed', error); }
        }
        openArticle(existingSaved.id, 'discover');
        return;
    }
    const readerId = 'discover:' + String(catalogArticle.id);
    let article = discoverReaderItems.find(item => item.id === readerId);
    if (!article) {
        article = {
            id: readerId, type: 'article', isDiscoverArticle: true,
            discoverId: String(catalogArticle.id), parentId: null,
            name: String(catalogArticle.title || '無題'),
            content: catalogArticle.content, url: discoverSourceUrl(catalogArticle),
            sourceName: catalogArticle.sourceName || '', language: catalogArticle.language || 'en',
            words: [], notes: [], bookmarks: [], questions: []
        };
        discoverReaderItems.push(article);
    } else {
        article.name = String(catalogArticle.title || article.name);
        article.content = catalogArticle.content;
        article.url = discoverSourceUrl(catalogArticle) || article.url || '';
        article.sourceName = catalogArticle.sourceName || article.sourceName || '';
        article.language = catalogArticle.language || article.language || 'en';
    }
    mergeDiscoverCatalogStudyData(article, catalogArticle);
    try {
        await db.setItem(discoverReaderStorageKey(), discoverReaderItems);
    } catch (error) {
        console.error('Discover reader cache save failed', error);
        alert('この記事の学習データを保存できない可能性があります。端末の保存設定をご確認ください。');
    }
    openArticle(readerId, 'discover');
}
window.openDiscoverReader = openDiscoverReader;

async function saveCurrentDiscoverToLibrary() {
    const source = currentArticle;
    if (!source?.isDiscoverArticle) return;
    await flushReadingPositionSave();
    const existing = libraryItems.find(item => item.type === 'article' && String(item.discoverId) === String(source.discoverId));
    if (existing) { openArticle(existing.id, 'discover'); return; }
    const article = JSON.parse(JSON.stringify(source));
    article.id = Date.now();
    while (libraryItems.some(item => String(item.id) === String(article.id))) article.id += 1;
    article.parentId = null;
    delete article.isDiscoverArticle;
    libraryItems.push(article);
    try {
        await db.setItem('library_items', libraryItems);
    } catch (error) {
        libraryItems = libraryItems.filter(item => item !== article);
        console.error('Discover Library save failed', error);
        alert('Libraryに保存できませんでした。');
        return;
    }
    discoverReaderItems = discoverReaderItems.filter(item => item.id !== source.id);
    try { await db.setItem(discoverReaderStorageKey(), discoverReaderItems); }
    catch (error) { console.warn('Discover cache cleanup will retry on next startup', error); }
    openArticle(article.id, 'discover');
}

async function shareCurrentDiscoverReader() {
    const id = currentArticle?.discoverId;
    if (!id) return;
    const url = new URL(location.href);
    url.hash = 'discover/' + encodeURIComponent(id);
    try {
        if (navigator.share) await navigator.share({title: currentArticle.name, url: String(url)});
        else {
            await navigator.clipboard.writeText(String(url));
            alert('記事のURLをコピーしました');
        }
    } catch (error) {
        if (error.name !== 'AbortError') alert('共有できませんでした。');
    }
}

function openArticle(id, origin = null) {
    const nextArticle = findReaderArticle(id);
    if (!nextArticle) return;

    // 記事を切り替える前に、現在の記事の自動読書位置を確定する。
    if (currentArticle && currentArticle.id !== nextArticle.id) flushReadingPositionSave();

    if (!nextArticle.isDiscoverArticle) {
        const viewedAt = Date.now();
        const prevOpenedAt = Number(nextArticle.lastOpenedAt) || 0;
        nextArticle.lastOpenedAt = Math.max(prevOpenedAt, viewedAt);
        touchFolderAncestors(libraryItems, nextArticle.parentId, ['lastOpenedAt'], viewedAt);
        if (viewedAt - prevOpenedAt >= 60000) {
            void saveToDB();
        }
    }

    currentArticle = nextArticle;
    readerOrigin = origin || (nextArticle.isDiscoverArticle ? 'discover' : 'library');
    const back = document.getElementById('back-to-library');
    if (back) {
        back.textContent = readerOrigin === 'discover' ? '‹ Discover' : '📖 本棚';
        back.onclick = readerBack;
    }
    const editButton = document.getElementById('reader-edit-article');
    if (editButton) editButton.style.display = nextArticle.isDiscoverArticle ? 'none' : '';
    const saveButton = document.getElementById('reader-save-discover');
    if (saveButton) saveButton.style.display = nextArticle.isDiscoverArticle ? '' : 'none';
    const shareButton = document.getElementById('reader-share-discover');
    if (shareButton) shareButton.style.display = readerOrigin === 'discover' ? '' : 'none';
    if (!currentArticle.isDiscoverArticle) window.SmartReaderLearningUI?.remember(window.localStorage, window.SmartReaderWorkspaceState, currentArticle);
    ensureArticleCollections(currentArticle);
    if (!currentArticle) return;
    currentChapterId = getInitialChapterId(currentArticle);
    hideAllSections();
    document.body.classList.add('reader-mode-active');
    document.getElementById('add-btn').style.display = '';
    document.getElementById('fab-toggle').style.display = '';
    document.getElementById('reader-wrapper').style.display = 'flex';
    document.getElementById('back-to-library').style.display = 'inline-block';
    document.getElementById('article-meta').style.display = 'flex';
    document.getElementById('display-url').href = currentArticle.url || '#';
    document.getElementById('display-url').title = currentArticle.sourceName || '元記事';
    document.getElementById('display-url').style.display = currentArticle.url ? 'inline-flex' : 'none';

    const isPdfArticle = currentArticle.renderMode === 'pdf';
    document.body.classList.toggle('pdf-reader-active', isPdfArticle);
    syncRenderModeSwitchUi(currentArticle);
    if (typeof syncReaderMobileHeader === 'function') syncReaderMobileHeader(currentArticle);
    const bilingualBtn = document.getElementById('bilingual-toggle-btn');
    if (bilingualBtn) bilingualBtn.style.display = isPdfArticle ? 'none' : '';
    window.SmartReaderBilingual?.toggle?.(false);
    window.SmartReaderLayout?.applyPcPinState?.(window.SmartReaderLayout.isPcPinned());
    const textDisplayEl = document.getElementById('text-display');
    const searchBarEl = document.getElementById('reader-search-bar');
    const statusBarEl = document.getElementById('reading-status-bar');
    if (isPdfArticle) {
        if (textDisplayEl) textDisplayEl.style.display = 'none';
        const hasPdfTextLayer = currentArticle?.pdfMeta?.hasTextLayer !== false;
        if (searchBarEl) searchBarEl.style.display = hasPdfTextLayer ? '' : 'none';
        const searchInputEl = document.getElementById('reader-search-input');
        if (searchInputEl && readerSearchState.articleId !== currentArticle.id) {
            searchInputEl.value = '';
            readerSearchState.query = '';
        }
        readerSearchState.articleId = currentArticle.id;
        readerSearchState.matches = [];
        readerSearchState.results = [];
        readerSearchState.currentIndex = -1;
        updateSearchCount();
        if (statusBarEl) statusBarEl.style.display = 'none';
        const chNav = document.getElementById('chapter-navigation');
        if (chNav) chNav.style.display = 'none';
        const chineseOpts = document.getElementById('chinese-reader-options');
        if (chineseOpts) chineseOpts.hidden = true;
        window.SmartReaderReaderHeader?.render(document,
            readerOrigin === 'discover' ? { ...currentArticle, readerSource: 'discover' } : currentArticle,
            libraryItems, readerOrigin === 'discover' ? () => window.showDiscover?.() : goToFolder);
        void window.SmartReaderPdfViewer?.open?.(currentArticle);
        renderList('words');
        return;
    }

    window.SmartReaderPdfViewer?.close?.();
    if (textDisplayEl) textDisplayEl.style.display = '';
    if (searchBarEl) searchBarEl.style.display = '';
    if (statusBarEl) statusBarEl.style.display = '';

    renderChapterNavigation();
    renderArticleText();
    reapplyReaderSearchForCurrentContent();
    renderList('words');
    renderBookmarks();
    restoreReadingPosition(getSavedPositionForChapter(currentArticle, currentChapterId));
}

function isQuestionInChapter(question, chapterId) {
    if (!question) return false;
    if (question.chapterId !== undefined && question.chapterId !== null && question.chapterId !== '' && String(question.chapterId) !== String(chapterId)) return false;
    if (hasStoredChapters(currentArticle) && (question.chapterId === undefined || question.chapterId === null || question.chapterId === '') && String(chapterId) !== String(getArticleChapters(currentArticle)[0]?.id)) return false;
    return true;
}

function getQuestionMarkerEntries(paragraphs, chapterId) {
    const questions = Array.isArray(currentArticle?.questions) ? currentArticle.questions : [];
    const byParagraph = new Map();
    questions.forEach((question, questionIndex) => {
        if (!question) return;
        if (!isQuestionInChapter(question, chapterId)) return;
        const selected = String(question.selectedText || question.anchor?.selectedText || '');
        if (!selected) return;
        const anchor = question.anchor || {};
        const paragraphIndex = Number.isInteger(anchor.paragraphIndex) ? anchor.paragraphIndex : -1;
        const paragraph = paragraphIndex >= 0 ? paragraphs[paragraphIndex] : null;
        let start = paragraph ? Number(anchor.textOffset) : -1;
        if (!paragraph || start < 0 || paragraph.slice(start, start + selected.length) !== selected) {
            const normalizedSelected = selected.toLocaleLowerCase();
            const fallbackIndex = paragraphs.findIndex(value => value.toLocaleLowerCase().includes(normalizedSelected));
            if (fallbackIndex < 0) return;
            start = paragraphs[fallbackIndex].toLocaleLowerCase().indexOf(normalizedSelected);
            const matchedSelected = paragraphs[fallbackIndex].slice(start, start + selected.length);
            byParagraph.set(fallbackIndex, [...(byParagraph.get(fallbackIndex) || []), { question, questionIndex, start, selected: matchedSelected }]);
            return;
        }
        byParagraph.set(paragraphIndex, [...(byParagraph.get(paragraphIndex) || []), { question, questionIndex, start, selected }]);
    });
    return byParagraph;
}

// Build word highlights only inside escaped text segments, never HTML tags.
// This also supports one-character Han words and paragraph-edge matches.
function isReaderVocabularyHighlightable(surfaceText) {
    const text = String(surfaceText || '').trim();
    return !!text && (Array.from(text).length >= 2
        || (window.SmartReaderChinese?.isChinese() && /^\p{Script=Han}$/u.test(text)));
}

function highlightReaderVocabularyHtml(html, words, chapterId) {
    const entries = (Array.isArray(words) ? words : [])
        .map((word, wordIndex) => ({ word, wordIndex, surfaceText: getVocabularyWordSurfaceText(word) }))
        .filter(({ word, surfaceText }) => word
            && (word.chapterId === undefined || word.chapterId === null || String(word.chapterId) === String(chapterId))
            && isReaderVocabularyHighlightable(surfaceText))
        .sort((left, right) => right.surfaceText.length - left.surfaceText.length);

    if (!entries.length) return html;
    return String(html).split(/(<[^>]*>)/g).map(segment => {
        if (!segment || segment.startsWith('<')) return segment;
        const matches = [];
        entries.forEach(({ word, wordIndex, surfaceText }) => {
            const regex = new RegExp(escapeRegExp(escapeHtml(surfaceText)), 'gi');
            for (const match of segment.matchAll(regex)) {
                const start = match.index;
                const end = start + match[0].length;
                if (matches.some(existing => start < existing.end && existing.start < end)) continue;
                matches.push({ start, end, word, wordIndex });
            }
        });
        if (!matches.length) return segment;
        matches.sort((left, right) => left.start - right.start);
        let result = '';
        let cursor = 0;
        matches.forEach(({ start, end, word, wordIndex }) => {
            result += segment.slice(cursor, start);
            const wordId = hasGlobalWordId(word.id) ? ` data-jump-id="${escapeHtml(String(word.id))}"` : '';
            const isPending = word?.status === 'pending';
            const cls = isPending ? 'word-highlight word-highlight--pending' : 'word-highlight';
            const statusAttr = ` data-word-status="${isPending ? 'pending' : 'registered'}"`;
            const tier = !isPending
                ? (window.SmartReaderVocabularyHighlights?.getMasteryTier?.(word) || (word?.memorized || Number(word?.study?.level) >= 4 ? 'high' : (Number(word?.study?.level) >= 2 ? 'mid' : 'low')))
                : '';
            const tierAttr = tier ? ` data-mastery-tier="${tier}"` : '';
            result += `<span class="${cls}"${wordId}${statusAttr}${tierAttr} data-word-index="${wordIndex}" data-type="word">${segment.slice(start, end)}</span>`;
            cursor = end;
        });
        return result + segment.slice(cursor);
    }).join('');
}

function renderQuestionMarkerText(selected, question, chapterId, questionIndex = null) {
    const text = String(selected || '');
    const content = window.SmartReaderVocabularyHighlights?.apply
        ? escapeHtml(text)
        : highlightReaderVocabularyHtml(escapeHtml(text), currentArticle?.words, chapterId);
    const questionId = hasGlobalProblemId(question.id) ? escapeHtml(String(question.id)) : '';
    const sourceIndex = Number.isInteger(questionIndex) ? ` data-question-index="${questionIndex}"` : '';
    return `<span class="question-marker problem-highlight" data-question-id="${questionId}"${sourceIndex} data-type="question"><button type="button" class="problem-marker-badge" aria-label="問題を開く" data-question-id="${questionId}"${sourceIndex} data-type="question">Q</button><span class="problem-marker-text">${content}</span></span>`;
}

function renderArticleText() {
    window.SmartReaderChinese?.stopSentenceAudio();
    if(!currentArticle) return;
    const readingFromDiscover = typeof readerOrigin !== 'undefined' && readerOrigin === 'discover';
    window.SmartReaderReaderHeader?.render(document,
        readingFromDiscover ? { ...currentArticle, readerSource: 'discover' } : currentArticle,
        libraryItems, readingFromDiscover ? () => window.showDiscover?.() : goToFolder);
    const readerHeader = document.querySelector?.('.app-header');
    readerHeader?.classList?.toggle?.('is-discover-reader', readingFromDiscover);
    readerHeader?.classList?.toggle?.('has-discover-actions', readingFromDiscover && !!currentArticle.isDiscoverArticle);
    readerHeader?.classList?.toggle?.('has-source-url', !!currentArticle.url);
    ensureArticleCollections(currentArticle);
    const display = document.getElementById('text-display');
    const sourceType = String(currentArticle.sourceType || '').toLowerCase();
    // XHTML books keep book-style paragraph formatting; manually entered and
    // TXT text must preserve literal line breaks and leading whitespace.
    const isEpub = sourceType === 'epub';
    const isLiteralText = !['epub', 'html', 'pdf'].includes(sourceType);
    display.classList?.toggle?.('epub-reader', isEpub);
    display.classList?.toggle?.('literal-line-reader', isLiteralText);
    const content = getCurrentChapterContent();
    const currentChapterIdForHighlight = getCurrentChapterId();
    const paragraphs = getReaderParagraphs(content);
    // Metadata only: indices and actual paragraph strings stay unchanged so
    // existing selection anchors, vocabulary, problems and search keep working.
    const blankLines = isLiteralText ? getReaderBlankLineCounts(content) : null;
    const questionMarkers = getQuestionMarkerEntries(paragraphs, currentChapterIdForHighlight);
    const questionTokens = [];
    let html = paragraphs.map((paragraph, index) => {
        let source = paragraph;
        const entries = (questionMarkers.get(index) || []).sort((left, right) => right.start - left.start);
        entries.forEach(entry => {
            const token = `\uE000${questionTokens.length}\uE001`;
            questionTokens.push({ token, question: entry.question, selected: entry.selected, questionIndex: entry.questionIndex });
            source = source.slice(0, entry.start) + token + source.slice(entry.start + entry.selected.length);
        });
        const blankBefore = blankLines?.before[index] || 0;
        return renderReaderBlankLines(blankBefore)
            + `<p data-paragraph-index="${index}">${escapeHtml(source)}</p>`;
    }).join('');
    if (blankLines?.trailing) html += renderReaderBlankLines(blankLines.trailing);

    // ハイライト置換 (ノート > 単語 の順で処理)
    const sn = [...currentArticle.notes].sort((a,b) => String(b.originalText || '').length - String(a.originalText || '').length);
    sn.forEach(n => {
        if (n.chapterId !== undefined && n.chapterId !== null && String(n.chapterId) !== currentChapterIdForHighlight) return;
        if (typeof n.originalText !== 'string' || n.originalText.length < 2) return;
        const escaped = escapeRegExp(escapeHtml(n.originalText));
        html = html.replace(new RegExp(`(${escaped})`, 'gi'), `<span class="note-highlight" data-jump-id="${n.id}" data-type="note">$1</span>`);
    });

    // The text-offset decorator can match across note spans, problem markers and
    // stale surfaceText values. Retain the legacy HTML fallback if it is unavailable.
    if (!window.SmartReaderVocabularyHighlights?.apply) {
        html = highlightReaderVocabularyHtml(html, currentArticle.words, currentChapterIdForHighlight);
    }

    questionTokens.forEach(({ token, question, selected, questionIndex }) => {
        const marker = renderQuestionMarkerText(selected, question, currentChapterIdForHighlight, questionIndex);
        html = html.split(token).join(marker);
    });

    display.innerHTML = html;
    window.SmartReaderVocabularyHighlights?.apply(display, currentArticle.words, currentChapterIdForHighlight, {
        isChinese: !!window.SmartReaderChinese?.isChinese(currentArticle),
        getSurfaceText: getVocabularyWordSurfaceText,
        hasWordId: hasGlobalWordId
    });
    if (typeof syncReaderVocabHighlightModeUI === 'function') syncReaderVocabHighlightModeUI();
    const showPinyin = readerSettings.annotationVisibility?.pinyin !== false;
    window.SmartReaderChinese?.decorateReader(display, currentArticle, showPinyin);
    window.SmartReaderChinese?.syncReaderControls(currentArticle, showPinyin);
    syncReaderSentenceAudioVisibility();
    if (typeof syncReaderAudioBarCollapsed === 'function') syncReaderAudioBarCollapsed();
    window.SmartReaderChinese?.setSpeechRate(readerSettings.speechRate || 0.85);
    const rate=document.getElementById('chinese-speech-rate');
    if (rate) rate.value=String(readerSettings.speechRate || 0.85);
    updateProgress(null, true);
    window.SmartReaderBilingual?.syncAfterReaderRender?.();
}

function syncReaderSentenceAudioVisibility() {
    const visible = !!readerSettings.sentenceAudioButtonsVisible;
    const display = document.getElementById('text-display');
    const toggle = document.getElementById('reader-sentence-audio-visible');
    display?.classList?.toggle?.('sentence-audio-visible', visible);
    if (toggle) toggle.checked = visible;
    globalThis.SmartReaderSentenceOverlay?.refresh?.(display);
}

function setReaderSentenceAudioVisibility(visible) {
    readerSettings.sentenceAudioButtonsVisible = !!visible;
    syncReaderSentenceAudioVisibility();
    void db.setItem('reader_settings', readerSettings);
}

function setChinesePinyinVisibility(visible) {
    if (!readerSettings.annotationVisibility || typeof readerSettings.annotationVisibility !== 'object') {
        readerSettings.annotationVisibility = {};
    }
    const position=captureReadingPosition();
    readerSettings.annotationVisibility.pinyin = !!visible;
    void db.setItem('reader_settings', readerSettings);
    window.SmartReaderChinese?.decorateReader(document.getElementById('text-display'), currentArticle, visible);
    globalThis.SmartReaderSentenceOverlay?.refresh?.(document.getElementById('text-display'));
    restoreReadingPosition(position);
}
async function setChineseSpeechRate(value) {
    readerSettings.speechRate=window.SmartReaderChinese.setSpeechRate(value);
    await db.setItem('reader_settings',readerSettings);
}

function closeReaderAudioSettings() {
    const popover = document.getElementById('reader-audio-settings-popover');
    const toggle = document.getElementById('reader-audio-settings-toggle');
    if (popover) popover.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

function toggleReaderAudioSettings(event) {
    event?.stopPropagation?.();
    const popover = document.getElementById('reader-audio-settings-popover');
    const toggle = document.getElementById('reader-audio-settings-toggle');
    if (!popover) return;
    const willOpen = !!popover.hidden;
    popover.hidden = !willOpen;
    if (toggle) toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
}

function syncReaderAudioBarCollapsed() {
    const bar = document.getElementById('chinese-reader-options');
    const btn = document.getElementById('reader-audio-collapse-btn');
    const collapsed = !!readerSettings?.audioBarCollapsed;
    if (bar) bar.classList.toggle('is-collapsed', collapsed);
    if (btn) {
        btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        btn.setAttribute('aria-label', collapsed ? '音声バーを展開' : '音声バーを折り畳む');
        btn.title = collapsed ? '展開' : '折り畳む';
    }
    if (collapsed) closeReaderAudioSettings();
}

function toggleReaderAudioBarCollapsed() {
    readerSettings.audioBarCollapsed = !readerSettings?.audioBarCollapsed;
    syncReaderAudioBarCollapsed();
    void db.setItem('reader_settings', readerSettings);
}

function toggleReaderSearchBar(force) {
    const body = document.body;
    if (!body?.classList) return false;
    const next = force !== undefined ? !!force : !body.classList.contains('reader-search-open');
    body.classList.toggle('reader-search-open', next);
    const btn = document.getElementById('reader-mobile-search-toggle');
    if (btn) {
        btn.classList.toggle('is-active', next);
        btn.setAttribute('aria-expanded', next ? 'true' : 'false');
    }
    closeReaderMoreMenu();
    if (next) {
        document.getElementById('reader-search-input')?.focus?.({ preventScroll: true });
    } else if (typeof clearReaderSearch === 'function') {
        clearReaderSearch({ blur: true });
    }
    return next;
}

function toggleReaderAudioPanel(force) {
    const body = document.body;
    if (!body?.classList) return false;
    const next = force !== undefined ? !!force : !body.classList.contains('reader-audio-open');
    body.classList.toggle('reader-audio-open', next);
    const btn = document.getElementById('reader-mobile-audio-toggle');
    if (btn) {
        const active = next || body.classList.contains('reader-audio-playing');
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-expanded', active ? 'true' : 'false');
    }
    closeReaderMoreMenu();
    if (!next) closeReaderAudioSettings();
    return next;
}

function closeReaderMoreMenu() {
    const menu = document.getElementById('reader-mobile-more-menu');
    const btn = document.getElementById('reader-mobile-more-btn');
    if (menu) menu.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
}

const READER_VOCAB_HIGHLIGHT_MODE_STORAGE_KEY = 'smart_reader_vocab_highlight_mode_v1';
const READER_VOCAB_HIGHLIGHT_MODES = ['mastery', 'single', 'unlearned', 'off'];

function normalizeReaderVocabHighlightMode(value) {
    const mode = String(value || '').trim().toLowerCase();
    return READER_VOCAB_HIGHLIGHT_MODES.includes(mode) ? mode : 'mastery';
}

function loadReaderVocabHighlightMode() {
    try {
        return normalizeReaderVocabHighlightMode(localStorage.getItem(READER_VOCAB_HIGHLIGHT_MODE_STORAGE_KEY));
    } catch {
        return 'mastery';
    }
}

function syncReaderVocabHighlightModeUI(mode) {
    const activeMode = normalizeReaderVocabHighlightMode(mode || loadReaderVocabHighlightMode());
    if (document.body?.dataset) {
        document.body.dataset.vocabHighlightMode = activeMode;
    }
    document.querySelectorAll?.('[data-reader-highlight-mode]')?.forEach?.(btn => {
        const isActive = btn.dataset.readerHighlightMode === activeMode;
        btn.classList?.toggle?.('is-active', isActive);
        btn.setAttribute?.('aria-pressed', isActive ? 'true' : 'false');
    });
    const select = document.getElementById?.('reader-highlight-mode-select');
    if (select && select.value !== activeMode) {
        select.value = activeMode;
    }
    return activeMode;
}

function setReaderVocabHighlightMode(mode) {
    const normalized = normalizeReaderVocabHighlightMode(mode);
    try {
        localStorage.setItem(READER_VOCAB_HIGHLIGHT_MODE_STORAGE_KEY, normalized);
    } catch {
        // Ignore storage errors in restricted contexts.
    }
    return syncReaderVocabHighlightModeUI(normalized);
}

if (typeof window !== 'undefined') {
    window.setReaderVocabHighlightMode = setReaderVocabHighlightMode;
    window.getReaderVocabHighlightMode = loadReaderVocabHighlightMode;
    window.syncReaderVocabHighlightModeUI = syncReaderVocabHighlightModeUI;
}
if (typeof document !== 'undefined') {
    if (document.body) {
        syncReaderVocabHighlightModeUI();
    } else {
        document.addEventListener?.('DOMContentLoaded', () => syncReaderVocabHighlightModeUI(), { once: true });
    }
}

function toggleReaderMoreMenu(event) {
    event?.stopPropagation?.();
    const menu = document.getElementById('reader-mobile-more-menu');
    const btn = document.getElementById('reader-mobile-more-btn');
    if (!menu) return;
    const willOpen = !!menu.hidden;
    closeMobileBookmarkPopover();
    closeReaderAudioSettings();
    if (willOpen) syncReaderVocabHighlightModeUI();
    menu.hidden = !willOpen;
    if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
}

function syncReaderMobileHeader(article) {
    const body = document.body;
    if (body?.classList) {
        body.classList.remove('reader-search-open', 'reader-audio-open', 'reader-audio-playing');
    }
    closeReaderMoreMenu();
    closeMobileBookmarkPopover();
    const mobileTitle = document.getElementById('reader-mobile-title');
    if (mobileTitle) {
        const text = String(article?.name || '無題');
        mobileTitle.textContent = text;
        mobileTitle.title = text;
    }
    const isPdf = article?.renderMode === 'pdf';
    const hasText = !isPdf || article?.pdfMeta?.hasTextLayer !== false;
    const searchToggle = document.getElementById('reader-mobile-search-toggle');
    if (searchToggle) {
        searchToggle.hidden = !hasText;
        searchToggle.classList.remove('is-active');
        searchToggle.setAttribute('aria-expanded', 'false');
    }
    const audioToggle = document.getElementById('reader-mobile-audio-toggle');
    if (audioToggle) {
        const canSpeak = !isPdf && !!window.SmartReaderChinese?.hasReaderSpeech?.();
        audioToggle.hidden = !canSpeak;
        audioToggle.classList.remove('is-active');
        audioToggle.setAttribute('aria-expanded', 'false');
    }
    const moreEdit = document.getElementById('reader-more-edit-btn');
    if (moreEdit) moreEdit.hidden = !!article?.isDiscoverArticle;
    const moreSource = document.getElementById('reader-more-source-link');
    if (moreSource) {
        const url = String(article?.url || '').trim();
        moreSource.href = url || '#';
        moreSource.hidden = !url;
    }
}

function closeMobileBookmarkPopover() {
    const pop = document.getElementById('mobile-bookmark-popover');
    const btn = document.getElementById('mobile-bookmark-toggle-btn');
    if (pop) pop.hidden = true;
    if (btn) {
        btn.classList.remove('is-active');
        btn.setAttribute('aria-expanded', 'false');
    }
}

function toggleMobileBookmarkPopover(event) {
    event?.stopPropagation?.();
    const pop = document.getElementById('mobile-bookmark-popover');
    const btn = document.getElementById('mobile-bookmark-toggle-btn');
    if (!pop) return;
    const willOpen = !!pop.hidden;
    closeReaderMoreMenu();
    closeReaderAudioSettings();
    if (willOpen) renderBookmarks();
    pop.hidden = !willOpen;
    if (btn) {
        btn.classList.toggle('is-active', willOpen);
        btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    }
}

function hideReaderSelectionPopover() {
    const pop = document.getElementById('reader-selection-popover');
    if (pop) pop.hidden = true;
    pendingReaderSelectionTarget = { sentenceIndex: -1, offsetInSentence: 0, selectedText: '' };
}

function updateReaderSelectionPopover() {
    const pop = document.getElementById('reader-selection-popover');
    const display = document.getElementById('text-display');
    if (!pop || !display || typeof document === 'undefined') return;
    if (!document.body.classList.contains('reader-mode-active') || document.body.classList.contains('pdf-reader-active')) {
        hideReaderSelectionPopover();
        return;
    }
    const selection = window.getSelection?.();
    const rawSelected = selection ? selection.toString().trim() : '';
    if (!selection || selection.isCollapsed || !selection.rangeCount || !rawSelected) {
        hideReaderSelectionPopover();
        return;
    }
    const range = selection.getRangeAt(0);
    if (!display.contains(range.commonAncestorContainer)) {
        hideReaderSelectionPopover();
        return;
    }

    const speechTarget = window.SmartReaderChinese?.findSelectionSpeechTarget?.(display, selection)
        || { sentenceIndex: -1, offsetInSentence: 0, selectedText: rawSelected };
    if (!speechTarget.selectedText) speechTarget.selectedText = rawSelected;
    pendingReaderSelectionTarget = speechTarget;

    const canSpeak = !!window.SmartReaderChinese?.hasReaderSpeech?.();
    const speakBtn = document.getElementById('reader-selection-speak-btn');
    const speakDivider = pop.querySelector('[data-selection-divider="speak"]');
    if (speakBtn) speakBtn.hidden = !canSpeak || !speechTarget.selectedText;
    if (speakDivider) speakDivider.hidden = !canSpeak || !speechTarget.selectedText;

    const playBtn = document.getElementById('reader-selection-play-btn');
    const playDivider = pop.querySelector('[data-selection-divider="play"]');
    const showContinuous = canSpeak && speechTarget.sentenceIndex >= 0;
    if (playBtn) playBtn.hidden = !showContinuous;
    if (playDivider) playDivider.hidden = !showContinuous;

    const rect = range.getBoundingClientRect?.();
    if (!rect || (!rect.width && !rect.height)) {
        hideReaderSelectionPopover();
        return;
    }

    pop.hidden = false;
    const vw = window.innerWidth || 360;
    const popW = pop.offsetWidth || 236;
    const popH = pop.offsetHeight || 38;
    const centerLeft = rect.left + (rect.width / 2) - (popW / 2);
    const left = Math.max(10, Math.min(vw - popW - 10, centerLeft));
    let top = rect.top - popH - 10;
    if (top < 54) {
        top = Math.min((window.innerHeight || 720) - popH - 64, rect.bottom + 10);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(Math.max(8, top))}px`;
}

function handleReaderSelectionActionPointerDown(event) {
    event?.preventDefault?.();
}

function handleReaderSelectionSpeakPointerDown(event) {
    const sel = window.getSelection?.()?.toString().trim();
    if (sel) pendingReaderSelectionTarget = { ...pendingReaderSelectionTarget, selectedText: sel };
    event?.preventDefault?.();
}

function playReaderSelectionOnce() {
    const text = String(pendingReaderSelectionTarget?.selectedText || window.getSelection?.()?.toString().trim() || selectedText || '').trim();
    hideReaderSelectionPopover();
    if (text) window.SmartReaderChinese?.playSentence?.(text, null);
}

function handleReaderSelectionPlayPointerDown(event) {
    const display = document.getElementById('text-display');
    const target = window.SmartReaderChinese?.findSelectionSpeechTarget?.(display);
    if (target && target.sentenceIndex >= 0) {
        pendingReaderSelectionTarget = target;
    }
    event?.preventDefault?.();
}

function playReaderFromSelection() {
    const display = document.getElementById('text-display');
    const fallback = pendingReaderSelectionTarget;
    hideReaderSelectionPopover();
    window.SmartReaderChinese?.playFromSelection?.(display, fallback);
}

function hasActiveReaderTextSelection() {
    const selection = window.getSelection?.();
    const display = document.getElementById('text-display');
    const bilingualPane = document.getElementById('bilingual-reader-pane');
    if (!selection || selection.isCollapsed || !selection.toString().trim() || !selection.rangeCount) return false;
    const range = selection.getRangeAt(0);
    return !!(display?.contains(range.commonAncestorContainer) || bilingualPane?.contains(range.commonAncestorContainer));
}

function handleReaderClick(e) {
    if (hasActiveReaderTextSelection() || Date.now() < readerSelectionSuppressUntil) return;
    const target = e.target;
    const wordTarget = target?.closest?.('.word-highlight');
    if (wordTarget && (wordTarget.dataset?.jumpId || wordTarget.dataset?.wordIndex !== undefined)) {
        e.stopPropagation();
        const wordId = wordTarget.dataset.jumpId ? parseInt(wordTarget.dataset.jumpId, 10) : null;
        const sourceIndex = Number.parseInt(wordTarget.dataset.wordIndex, 10);
        jumpToResult(wordId, 'word', Number.isInteger(sourceIndex) ? sourceIndex : null);
        return;
    }
    const questionTarget = target?.closest?.('.problem-marker-badge, .problem-highlight, .question-marker');
    if (questionTarget && (hasGlobalProblemId(questionTarget.dataset?.questionId) || questionTarget.dataset?.questionIndex !== undefined)) {
        e.stopPropagation();
        const sourceIndex = Number.parseInt(questionTarget.dataset.questionIndex, 10);
        jumpToResult(questionTarget.dataset.questionId, 'question', Number.isInteger(sourceIndex) ? sourceIndex : null);
        return;
    }
    const existingTarget = target?.closest?.('[data-jump-id]');
    if (existingTarget?.dataset?.jumpId) {
        jumpToResult(parseInt(existingTarget.dataset.jumpId), existingTarget.dataset.type);
    }
}

function handleReaderKeydown(event) {
    if (event?.key !== 'Enter' && event?.key !== ' ') return;
    const wordTarget = event.target?.closest ? event.target.closest('.word-highlight') : null;
    if (wordTarget && (wordTarget.dataset?.jumpId || wordTarget.dataset?.wordIndex !== undefined) && !hasActiveReaderTextSelection()) {
        event.preventDefault();
        event.stopPropagation();
        const wordId = wordTarget.dataset.jumpId ? parseInt(wordTarget.dataset.jumpId, 10) : null;
        const sourceIndex = Number.parseInt(wordTarget.dataset.wordIndex, 10);
        jumpToResult(wordId, 'word', Number.isInteger(sourceIndex) ? sourceIndex : null);
        return;
    }
    const target = event.target?.closest ? event.target.closest('.problem-marker-badge, .problem-highlight, .question-marker') : null;
    if (!target || (!hasGlobalProblemId(target.dataset?.questionId) && target.dataset?.questionIndex === undefined) || hasActiveReaderTextSelection()) return;
    event.preventDefault();
    const sourceIndex = Number.parseInt(target.dataset.questionIndex, 10);
    jumpToResult(target.dataset.questionId, 'question', Number.isInteger(sourceIndex) ? sourceIndex : null);
}

function flashTemporaryReaderElement(element, className = 'temporary-reader-highlight') {
    if (!element) return false;
    element.classList.add(className);
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => element.classList.remove(className), 2500);
    return true;
}

async function jumpToItemInReader(id, type = 'word', sourceIndex = null) {
    if (!currentArticle) return;
    const isNote = type === 'note';
    const collection = isNote ? (currentArticle.notes || []) : (currentArticle.words || []);
    const resolvedIndex = resolveArticleCollectionIndex(collection, id, sourceIndex);
    const item = resolvedIndex >= 0 ? collection[resolvedIndex] : null;
    if (!item) return;

    const sidePanel = document.getElementById('side-panel');
    if (window.innerWidth < 768) {
        sidePanel?.classList.remove('is-open');
    }

    if (currentArticle.renderMode === 'pdf' && item.anchor?.page && window.SmartReaderPdfViewer?.jumpToAnchor) {
        await window.SmartReaderPdfViewer.jumpToAnchor(Number(item.anchor.page), item.id, isNote ? 'note' : 'word');
        return;
    }

    if (item.chapterId !== undefined && item.chapterId !== null && hasStoredChapters(currentArticle)
        && typeof switchToChapter === 'function' && String(item.chapterId) !== String(getCurrentChapterId())) {
        await switchToChapter(item.chapterId);
    }

    const bilingualPane = document.getElementById('bilingual-reader-pane');
    if (bilingualPane && !bilingualPane.hidden) {
        const selector = isNote ? '.note-highlight' : '.word-highlight';
        const bilingualTarget = Array.from(bilingualPane.querySelectorAll(selector)).find(element => {
            if (isNote) {
                return hasGlobalWordId(item.id) && globalIdsEqual(element.dataset.jumpId, item.id);
            }
            return (hasGlobalWordId(item.id) && globalIdsEqual(element.dataset.jumpId, item.id))
                || Number.parseInt(element.dataset.wordIndex, 10) === resolvedIndex;
        });
        if (flashTemporaryReaderElement(bilingualTarget)) return;
    }

    const display = document.getElementById('text-display');
    if (!isNote) {
        const paragraphs = getReaderParagraphs(getCurrentChapterContent());
        const anchor = item.anchor && typeof item.anchor === 'object'
            ? { ...item.anchor, selectedText: item.anchor.selectedText || item.surfaceText || item.word }
            : { selectedText: item.surfaceText || item.word };
        const resolution = findAnchorInParagraphs(paragraphs, anchor, item.context);
        if (resolution && flashReaderAnchor(resolution, item)) return;

        const target = display
            ? Array.from(display.querySelectorAll('.word-highlight')).find(element =>
                (hasGlobalWordId(item.id) && globalIdsEqual(element.dataset.jumpId, item.id)) ||
                Number.parseInt(element.dataset.wordIndex, 10) === resolvedIndex)
            : null;
        if (flashTemporaryReaderElement(target)) return;
    } else {
        const target = display
            ? Array.from(display.querySelectorAll('.note-highlight')).find(element =>
                hasGlobalWordId(item.id) && globalIdsEqual(element.dataset.jumpId, item.id))
            : null;
        if (flashTemporaryReaderElement(target)) return;

        const paragraphs = getReaderParagraphs(getCurrentChapterContent());
        const resolution = findAnchorInParagraphs(paragraphs, { selectedText: item.originalText }, item.originalText);
        const paragraph = resolution && display
            ? display.querySelector(`p[data-paragraph-index="${resolution.paragraphIndex}"]`)
            : null;
        if (flashTemporaryReaderElement(paragraph, 'temporary-reader-anchor')) return;
    }

    showSmartReaderToast('本文中で該当箇所が見つかりませんでした');
}

function jumpToResult(id, type, sourceIndex = null) {
    const tab = type === 'word' ? 'words' : type === 'note' ? 'notes' : type === 'question' ? 'questions' : null;
    if (!tab) return;
    if (type === 'question') {
        const search = document.getElementById('list-search');
        if (search) search.value = '';
    }
    switchTab(tab);
    document.getElementById('side-panel').classList.add('is-open');
    setTimeout(() => {
        const cardId = !hasGlobalProblemId(id) && Number.isInteger(sourceIndex)
            ? `${type}-card-index-${sourceIndex}`
            : `${type}-card-${id}`;
        const card = document.getElementById(cardId);
        if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.add('flash-card');
            setTimeout(() => card.classList.remove('flash-card'), 2000);
        }
    }, 300);
}

// --- しおり機能 (段落インデックス方式) ---
async function addBookmark() {
    if (!currentArticle) return;
    const d = document.getElementById('text-display');
    const position = rememberReadingPosition();
    const targetIdx = position ? position.paragraphIndex : 0;

    const progress = Math.round((d.scrollTop / (d.scrollHeight - d.clientHeight)) * 100) || 0;
    let name = prompt("しおりの名前", `${progress}% 付近`);
    if (name === null) return;
    if (!name.trim()) name = `${progress}% 付近`;

    if (!currentArticle.bookmarks) currentArticle.bookmarks = [];
    const bookmark = { id: Date.now(), pIndex: targetIdx, label: name };
    if (hasStoredChapters(currentArticle)) bookmark.chapterId = getCurrentChapterId();
    currentArticle.bookmarks.push(bookmark);
    await saveToDB();
    renderBookmarks();
    restoreReadingPosition(position);
}

// chapterId付きのしおりは対象章へ切り替えてから位置へ移動する。
// 既存しおりはchapterIdがないため、現在章のしおりとして従来通り扱う。
function renderBookmarks() {
    const container = document.getElementById('bookmark-list');
    const popoverList = document.getElementById('mobile-bookmark-popover-list');
    if (!currentArticle) return;
    const bookmarks = Array.isArray(currentArticle.bookmarks) ? currentArticle.bookmarks : [];

    if (container) {
        container.innerHTML = '';
        bookmarks.forEach(bk => {
            const item = document.createElement('div');
            item.style = "background: white; border: 1px solid #ddd; padding: 6px 12px; border-radius: 20px; font-size: 0.75em; cursor: pointer; display: flex; align-items: center; gap: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);";
            const jump = document.createElement('span');
            jump.textContent = `\u{1F4CD} ${bk.label || ''}`;
            jump.onclick = () => void jumpToBookmark(bk.pIndex, bk.chapterId);
            const remove = document.createElement('span');
            remove.textContent = '\u00D7';
            remove.style = 'color:#ccc; border-left:1px solid #eee; padding-left:4px;';
            remove.onclick = event => {
                event.stopPropagation();
                void deleteBookmark(bk.id);
            };
            item.appendChild(jump);
            item.appendChild(remove);
            container.appendChild(item);
        });
    }

    if (popoverList) {
        popoverList.innerHTML = '';
        if (!bookmarks.length) {
            const empty = document.createElement('p');
            empty.className = 'bookmark-popover-empty';
            empty.textContent = 'しおりはまだありません';
            popoverList.appendChild(empty);
            return;
        }
        bookmarks.forEach(bk => {
            const row = document.createElement('div');
            row.className = 'bookmark-popover-item';
            const jumpBtn = document.createElement('button');
            jumpBtn.type = 'button';
            jumpBtn.className = 'bookmark-popover-jump';
            jumpBtn.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg><span></span>`;
            jumpBtn.querySelector('span').textContent = bk.label || 'しおり';
            jumpBtn.onclick = () => {
                closeMobileBookmarkPopover();
                void jumpToBookmark(bk.pIndex, bk.chapterId);
            };
            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'bookmark-popover-delete';
            removeBtn.setAttribute('aria-label', 'しおりを削除');
            removeBtn.textContent = '×';
            removeBtn.onclick = event => {
                event.stopPropagation();
                void deleteBookmark(bk.id);
            };
            row.append(jumpBtn, removeBtn);
            popoverList.appendChild(row);
        });
    }
}

async function jumpToBookmark(pIdx, chapterId) {
    if (chapterId !== undefined && chapterId !== null && String(chapterId) !== String(getCurrentChapterId())) {
        await switchToChapter(chapterId);
    }
    const ps = document.getElementById('text-display').querySelectorAll('p');
    if (ps[pIdx]) ps[pIdx].scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function deleteBookmark(id) {
    currentArticle.bookmarks = currentArticle.bookmarks.filter(b => b.id !== id);
    await saveToDB();
    renderBookmarks();
}

// --- 単語・ノートリスト制御 ---
function normalizeQuestionType(value) {
    const type = String(value ?? '').trim();
    return QUESTION_TYPES.includes(type) ? type : 'other';
}

function normalizeQuestionTags(value) {
    const rawTags = Array.isArray(value) ? value : String(value ?? '').split(/[,、]/);
    return [...new Set(rawTags
        .flatMap(tag => String(tag ?? '').split(/[,、]/))
        .map(tag => tag.trim())
        .filter(Boolean))];
}

function normalizeQuestionDifficulty(value) {
    if (value === null || value === undefined || value === '') return null;
    const difficulty = Number(value);
    return Number.isInteger(difficulty) && difficulty >= 1 && difficulty <= 5 ? difficulty : null;
}

function getQuestionRuntimeMetadata(question) {
    return {
        questionType: normalizeQuestionType(question?.questionType),
        tags: normalizeQuestionTags(question?.tags),
        difficulty: normalizeQuestionDifficulty(question?.difficulty),
        needsReview: question?.needsReview === true,
        attempts: Array.isArray(question?.attempts) ? question.attempts : []
    };
}

function getQuestionFormValues() {
    const getValue = id => document.getElementById(id)?.value ?? '';
    return {
        selectedText: String(getValue('input-question-selected-text')),
        question: getValue('input-question-question'),
        answer: getValue('input-question-answer'),
        explanation: getValue('input-question-explanation'),
        memo: getValue('input-question-memo'),
        questionType: normalizeQuestionType(getValue('input-question-type')),
        tags: normalizeQuestionTags(getValue('input-question-tags')),
        difficulty: normalizeQuestionDifficulty(getValue('input-question-difficulty')),
        needsReview: document.getElementById('input-question-needs-review')?.checked === true
    };
}

function setQuestionFormValues(question) {
    const metadata = getQuestionRuntimeMetadata(question);
    document.getElementById('input-question-selected-text').value = question.selectedText || question.anchor?.selectedText || '';
    document.getElementById('input-question-question').value = question.question || '';
    document.getElementById('input-question-answer').value = question.answer || '';
    document.getElementById('input-question-explanation').value = question.explanation || '';
    document.getElementById('input-question-memo').value = question.memo || '';
    document.getElementById('input-question-type').value = metadata.questionType;
    document.getElementById('input-question-tags').value = metadata.tags.join(', ');
    document.getElementById('input-question-difficulty').value = metadata.difficulty ?? '';
    document.getElementById('input-question-needs-review').checked = metadata.needsReview;
}

function createQuestionAttemptId() {
    return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatQuestionAttemptDate(value) {
    const timestamp = Number(value);
    if (!Number.isFinite(timestamp)) return '日時不明';
    return new Date(timestamp).toLocaleDateString('ja-JP');
}

function formatQuestionAttemptResult(result) {
    if (result === 'correct') return '○';
    if (result === 'incorrect') return '×';
    if (result === 'partial') return '△';
    if (result === 'ungraded') return '－';
    return String(result || '－');
}

function getQuestionTypeLabel(type) {
    return {
        blank: '空欄補充',
        choice: '選択問題',
        vocabulary: '語彙',
        grammar: '文法',
        translation: '翻訳',
        reading: '内容一致',
        free: '自由記述',
        sorting: '整序',
        'true/false': '正誤',
        other: 'その他'
    }[type] || 'その他';
}

function getQuestionCardStateKey(id) {
    return `${currentArticle?.id ?? 'article'}::${String(id)}`;
}

function getQuestionCardState(id) {
    const key = getQuestionCardStateKey(id);
    if (!questionCardRevealState.has(key)) {
        questionCardRevealState.set(key, { answer: false, explanation: false, memo: false, history: false });
    }
    return questionCardRevealState.get(key);
}

function setQuestionCardField(card, question, field, visible, stateKey = question.id) {
    const state = getQuestionCardState(stateKey);
    state[field] = !!visible;
    const value = card.querySelector(`[data-question-field="${field}"]`);
    const button = card.querySelector(`[data-question-toggle="${field}"]`);
    const label = field === 'answer' ? '回答' : field === 'explanation' ? '解説' : 'メモ';
    if (value) {
        value.hidden = !state[field];
        value.textContent = String(question[field] || '');
    }
    if (button) button.textContent = state[field] ? `${label}を隠す` : `${label}を見る`;
}

function setQuestionCardHistory(card, question, visible, stateKey = question.id) {
    const state = getQuestionCardState(stateKey);
    state.history = !!visible;
    const history = card.querySelector('[data-question-history-list]');
    const button = card.querySelector('[data-question-history]');
    if (history) history.hidden = !state.history;
    if (button) button.textContent = state.history ? '履歴を隠す' : '履歴を見る';
}

async function recordQuestionAttempt(id, sourceIndex, result, event) {
    event?.stopPropagation();
    if (!currentArticle || !QUESTION_RESULTS.includes(result)) return;
    const card = event?.currentTarget?.closest?.('.question-card');
    const answerInput = card?.querySelector('[data-question-answer-input]');
    const itemIndex = resolveArticleCollectionIndex(currentArticle.questions, id, sourceIndex);
    const question = itemIndex >= 0 ? currentArticle.questions[itemIndex] : null;
    if (!question) return;

    const answeredAt = Date.now();
    const attempt = {
        id: createQuestionAttemptId(),
        userAnswer: String(answerInput?.value ?? ''),
        result,
        answeredAt
    };
    question.attempts = [...getQuestionRuntimeMetadata(question).attempts, attempt];
    question.updatedAt = answeredAt;
    await saveToDB();
    renderList('questions', document.getElementById('list-search')?.value || '');
}

async function toggleQuestionNeedsReview(id, sourceIndex, event) {
    event?.stopPropagation();
    if (!currentArticle) return;
    const itemIndex = resolveArticleCollectionIndex(currentArticle.questions, id, sourceIndex);
    const question = itemIndex >= 0 ? currentArticle.questions[itemIndex] : null;
    if (!question) return;
    question.needsReview = !getQuestionRuntimeMetadata(question).needsReview;
    question.updatedAt = Date.now();
    await saveToDB();
    renderList('questions', document.getElementById('list-search')?.value || '');
}

function renderQuestionCard(card, question, sourceIndex, filter) {
    const selectedText = question.selectedText || question.anchor?.selectedText || '';
    const metadata = getQuestionRuntimeMetadata(question);
    const attempts = metadata.attempts;
    const latestAttempt = attempts[attempts.length - 1];
    const cardKey = question.id === undefined ? `index-${sourceIndex}` : question.id;
    const highlight = value => {
        const safe = escapeHtml(value);
        if (!filter) return safe;
        const escapedFilter = escapeRegExp(escapeHtml(filter));
        return safe.replace(new RegExp(`(${escapedFilter})`, 'gi'), '<span class="text-highlight">$1</span>');
    };
    const tagText = metadata.tags.map(tag => `#${tag}`).join(' ');
    const typeText = getQuestionTypeLabel(metadata.questionType);
    const historyMarkup = attempts.length === 0
        ? '<div class="question-card-history-empty">まだ回答履歴はありません</div>'
        : attempts.map(attempt => `<div class="question-card-history-item"><span>${formatQuestionAttemptResult(attempt?.result)} ${formatQuestionAttemptDate(attempt?.answeredAt)}</span><span>${escapeHtml(attempt?.userAnswer || '（未入力）')}</span></div>`).join('');
    card.id = `question-card-${cardKey}`;
    card.className = 'note-block-card question-card';
    card.innerHTML = `
        <div class="question-card-meta"><span>種類: ${escapeHtml(typeText)}</span>${metadata.difficulty === null ? '' : `<span>難易度: ${metadata.difficulty}</span>`}${tagText ? `<span>${escapeHtml(tagText)}</span>` : ''}</div>
        <div class="question-card-selected"><strong>選択したテキスト</strong><div>${highlight(selectedText)}</div></div>
        <div class="question-card-question"><strong>問題</strong><div>${highlight(question.question || '')}</div></div>
        <div class="question-card-reveal"><button type="button" data-question-toggle="answer">回答を見る</button><div class="question-card-hidden" data-question-field="answer" hidden></div></div>
        <div class="question-card-reveal"><button type="button" data-question-toggle="explanation">解説を見る</button><div class="question-card-hidden" data-question-field="explanation" hidden></div></div>
        <div class="question-card-reveal"><button type="button" data-question-toggle="memo">メモを見る</button><div class="question-card-hidden" data-question-field="memo" hidden></div></div>
        <div class="question-card-attempt">
            <label for="question-answer-${cardKey}">自分の回答</label>
            <textarea id="question-answer-${cardKey}" data-question-answer-input rows="2" placeholder="回答を入力"></textarea>
            <div class="question-card-attempt-actions"><button type="button" data-question-attempt="correct">○ 正解</button><button type="button" data-question-attempt="incorrect">× 不正解</button></div>
        </div>
        <div class="question-card-history-summary"><span>履歴 ${attempts.length}回${latestAttempt ? ` / 最新: ${formatQuestionAttemptResult(latestAttempt.result)} ${formatQuestionAttemptDate(latestAttempt.answeredAt)}` : ''}</span><button type="button" data-question-history>履歴を見る</button></div>
        <div class="question-card-history-list" data-question-history-list hidden>${historyMarkup}</div>
        <div class="question-card-actions"><button type="button" data-question-review>${metadata.needsReview ? '★ 要復習' : '☆ 要復習'}</button><button type="button" data-question-edit>編</button><button type="button" class="del" data-question-delete>消</button></div>`;
    ['answer', 'explanation', 'memo'].forEach(field => {
        card.querySelector(`[data-question-toggle="${field}"]`).onclick = event => {
            event.stopPropagation();
            const state = getQuestionCardState(cardKey);
            setQuestionCardField(card, question, field, !state[field], cardKey);
        };
        setQuestionCardField(card, question, field, getQuestionCardState(cardKey)[field], cardKey);
    });
    ['correct', 'incorrect'].forEach(result => {
        card.querySelector(`[data-question-attempt="${result}"]`).onclick = event => {
            void recordQuestionAttempt(question.id, sourceIndex, result, event);
        };
    });
    card.querySelector('[data-question-history]').onclick = event => {
        event.stopPropagation();
        const state = getQuestionCardState(cardKey);
        setQuestionCardHistory(card, question, !state.history, cardKey);
    };
    card.querySelector('[data-question-review]').onclick = event => {
        void toggleQuestionNeedsReview(question.id, sourceIndex, event);
    };
    card.querySelector('[data-question-edit]').onclick = event => {
        event.stopPropagation();
        editItem(question.id, 'question', sourceIndex);
    };
    card.querySelector('[data-question-delete]').onclick = event => {
        event.stopPropagation();
        void deleteListItem(question.id, 'questions', sourceIndex);
    };
}

function renderList(type, filter = '') {
    window.SmartReaderChinese?.syncMaskOptions(document.getElementById('anki-target-select'));
    const container = document.getElementById('panel-content');
    if (!container || !currentArticle) return;
    container.innerHTML = '';

    const searchControls = document.getElementById('list-search-controls');
    const vocabularyControls = document.getElementById('vocabulary-controls');
    if (searchControls) searchControls.hidden = type === 'settings';
    if (vocabularyControls) vocabularyControls.hidden = type !== 'words';
    if (type === 'settings') { renderSettingsUI(container); return; }
    renderArticleVocabularyStatistics(type);

    applyAnkiMaskClass(container, type === 'words' && isAnkiMode, document.getElementById('anki-target-select')?.value);

    const sourceList = type === 'words' ? (currentArticle.words || []) : type === 'notes' ? (currentArticle.notes || []) : (currentArticle.questions || []);
    if (type === 'words') {
        const pendingWords = sourceList.filter(w => w && w.status === 'pending');
        if (pendingWords.length > 0) {
            const banner = document.createElement('div');
            banner.className = 'pending-review-banner';
            const label = document.createElement('span');
            label.textContent = `🖍 仮マーカー: ${pendingWords.length}件`;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = '順番に登録';
            btn.onclick = () => startPendingMarkerReview();
            banner.append(label, btn);
            container.appendChild(banner);
        }
    }
    let list = sourceList.map((item, sourceIndex) => ({ item, sourceIndex }));
    if (type === 'words' && document.getElementById('hide-memorized-check')?.checked) list = list.filter(entry => !entry.item.memorized);

    if (filter) {
        const q = filter.toLowerCase();
        list = list.filter(({ item }) => {
            if (type === 'words') {
                const otherSenseText = Array.isArray(item.senses) ? item.senses.map(sense => sense?.meaning || '').join(' ') : '';
                return `${item.word || ''} ${item.meaning || ''} ${otherSenseText} ${item.memo || ''} ${window.SmartReaderChinese?.reading(item) || ''}`.toLowerCase().includes(q);
            }
            if (type === 'notes') return `${item.originalText || ''} ${item.translation || ''} ${item.extra || ''}`.toLowerCase().includes(q);
            return `${item.selectedText || item.anchor?.selectedText || ''} ${item.question || ''} ${item.answer || ''} ${item.explanation || ''} ${item.memo || ''} ${normalizeQuestionTags(item.tags).join(' ')}`.toLowerCase().includes(q);
        });
    }

    list.forEach(({ item, sourceIndex }) => {
        const card = document.createElement('div');
        const itemIdArgument = item.id === undefined ? 'undefined' : escapeHtml(JSON.stringify(item.id));
        const highlight = (t) => {
            const safe = escapeHtml(t);
            if (!filter) return safe;
            const escapedFilter = escapeRegExp(escapeHtml(filter));
            return safe.replace(new RegExp(`(${escapedFilter})`, 'gi'), '<span class="text-highlight">$1</span>');
        };
        if (type === 'words') {
            const isPending = item.status === 'pending';
            card.id = item.id === undefined || item.id === null || item.id === ''
                ? `word-card-index-${sourceIndex}`
                : `word-card-${item.id}`;
            card.className = `note-card compact-card ${item.memorized ? 'memorized-item' : ''} ${isPending ? 'is-pending-word' : ''}`.trim();
            card.onclick = () => {
                if (isPending && !isAnkiMode) {
                    editItem(item.id, 'word', sourceIndex);
                    return;
                }
                if (isAnkiMode) card.classList.toggle('revealed');
            };
            const meaningDisplay = isPending && !String(item.meaning || '').trim()
                ? '<span class="pending-badge">仮マーク・未登録</span>'
                : highlight(item.meaning);
            const pdfJumpBtn = currentArticle.renderMode === 'pdf' && item.anchor?.page
                ? `<button onclick="event.stopPropagation(); window.SmartReaderPdfViewer?.jumpToAnchor?.(${Number(item.anchor.page)}, ${itemIdArgument}, 'word')">p.${Number(item.anchor.page)}</button>`
                : `<button type="button" class="jump-location-btn" onclick="event.stopPropagation(); void jumpToItemInReader(${itemIdArgument}, 'word', ${sourceIndex})" aria-label="本文の該当箇所へ移動" title="場所へ移動"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg></button>`;
            card.innerHTML = `
                <div class="word-row">
                    <div class="word-left">
                        <input type="checkbox" onchange="toggleMemorized(${itemIdArgument}, event, ${sourceIndex})" onclick="event.stopPropagation()" ${item.memorized ? 'checked' : ''}>
                        <button type="button" class="word-audio-btn" onclick="event.stopPropagation(); speakWord('${String(item.word || '').replace(/'/g, "\\'")}')" aria-label="発音を聞く" title="発音"><svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg></button>
                        <span class="word-text">${highlight(item.word)}</span>
                        ${isPending ? '<span class="pending-badge">仮</span>' : ''}
                    </div>
                    <div class="meaning-right">${meaningDisplay}</div>
                </div>
                ${item.memo ? `<div class="memo-row">${highlight(item.memo)}</div>` : ''}
                <div class="action-group"><button type="button" class="edit-item-btn" onclick="event.stopPropagation(); editItem(${itemIdArgument}, 'word', ${sourceIndex})" aria-label="編集" title="編集"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>${pdfJumpBtn}</div>`;
        } else if (type === 'notes') {
            card.id = `note-card-${item.id}`;
            card.className = 'note-block-card';
            card.innerHTML = `
                <div class="block-english">${highlight(item.originalText)}</div>
                <hr class="note-divider"><div class="block-memo">${highlight(item.translation)}</div>
                ${item.extra ? `<div class="block-extra">💡 ${highlight(item.extra)}</div>` : ''}
                <div class="note-footer"><button onclick="editItem(${itemIdArgument}, 'note', ${sourceIndex})">編</button><button type="button" class="jump-location-btn" onclick="event.stopPropagation(); void jumpToItemInReader(${itemIdArgument}, 'note', ${sourceIndex})" aria-label="本文の該当箇所へ移動" title="場所へ移動"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg></button></div>`;
        } else {
            renderQuestionCard(card, item, sourceIndex, filter);
        }
        if (type === 'words') {
            window.SmartReaderLearningTargets?.syncCheckbox(card.querySelector('.word-left input[type="checkbox"]'),item);
            window.SmartReaderChinese?.attachStudyControls(card, item, currentArticle, async (target, learned) => {
                window.SmartReaderChinese.setLearning(item, target, learned, currentArticle);
                await saveToDB();
                renderList('words', document.getElementById('list-search')?.value || '');
            });
        }
        if (type === 'notes') window.SmartReaderChinese?.decorateNote(card, currentArticle);
        container.appendChild(card);
    });
}

// --- 単語・ノート保存ロジック (モーダル内) ---
async function handleUnifiedSave(e) {
    e.preventDefault();
    if (globalVocabularyEditRef) {
        await saveGlobalVocabularyWordFromModal();
        return;
    }
    const savingGlobalProblem = currentModalType === 'question' && !!globalProblemEditRef;
    const targetArticle = savingGlobalProblem
        ? libraryItems.find(item => item?.type === 'article' && globalIdsEqual(item.id, globalProblemEditRef.articleId))
        : currentArticle;
    if (!targetArticle) return;
    const readingPosition = currentArticle ? rememberReadingPosition() : null;
    try {
        if (currentModalType === 'question') {
            const activeChapterId = targetArticle === currentArticle ? getActiveChapterIdForItem() : null;
            const now = Date.now();
            const values = getQuestionFormValues();
            ensureArticleCollections(targetArticle);
            const questionId = savingGlobalProblem ? globalProblemEditRef.questionId : editingId;
            const questionSourceIndex = savingGlobalProblem ? globalProblemEditRef.sourceIndex : editingSourceIndex;
            const editIndex = resolveArticleCollectionIndex(targetArticle.questions, questionId, questionSourceIndex);
            if (editIndex >= 0) {
                targetArticle.questions = targetArticle.questions.map((item, index) => {
                    if (index !== editIndex) return item;
                    const updated = Object.assign({}, item, values, { updatedAt: now });
                    if ((updated.chapterId === undefined || updated.chapterId === null) && activeChapterId) updated.chapterId = activeChapterId;
                    return updated;
                });
            } else {
                const question = {
                    id: now,
                    ...values,
                    attempts: [],
                    createdAt: now,
                    updatedAt: now
                };
                if (activeChapterId) question.chapterId = activeChapterId;
                if (selectedReaderCapture?.anchor && values.selectedText === selectedReaderCapture.anchor.selectedText) question.anchor = selectedReaderCapture.anchor;
                targetArticle.questions.push(question);
            }
        } else if (currentModalType === 'word') {
            const activeChapterId = getActiveChapterIdForItem();
            const values = getVocabularyFormValues();
            values.updatedAt = Date.now();
            values.status = String(values.meaning || '').trim() ? 'registered' : 'pending';
            const editIndex = resolveArticleCollectionIndex(currentArticle.words, editingId, editingSourceIndex);
            if (editIndex >= 0) {
                const old = currentArticle.words[editIndex];
                if (old) {
                    currentArticle.words = currentArticle.words.map((i, index) => {
                        if (index !== editIndex) return i;
                        const updated = Object.assign({}, i, values);
                        applyChineseWordForm(updated, i, currentArticle);
                        if ((updated.chapterId === undefined || updated.chapterId === null) && activeChapterId) {
                            updated.chapterId = activeChapterId;
                        }
                        return updated;
                    });
                }
            } else {
                const word = Object.assign({ id: Date.now(), memorized: false, createdAt: Date.now() }, values);
                applyChineseWordForm(word, null, currentArticle);
                if (activeChapterId) word.chapterId = activeChapterId;
                if (selectedReaderCapture?.anchor && selectedText === selectedReaderCapture.anchor.selectedText) {
                    word.anchor = selectedReaderCapture.anchor;
                }
                currentArticle.words.push(word);
            }
        } else {
            const activeChapterId = getActiveChapterIdForItem();
            const values = { originalText: document.getElementById('input-note-eng').value, translation: document.getElementById('input-note-trans').value, extra: document.getElementById('input-note-extra').value };
            const editIndex = resolveArticleCollectionIndex(currentArticle.notes, editingId, editingSourceIndex);
            if (editIndex >= 0) {
                const old = currentArticle.notes[editIndex];
                if (old) {
                    const updated = Object.assign({}, old, values);
                    if ((updated.chapterId === undefined || updated.chapterId === null) && activeChapterId) {
                        updated.chapterId = activeChapterId;
                    }
                    currentArticle.notes = currentArticle.notes.map((i, index) => index === editIndex ? updated : i);
                }
            } else {
                const n = { id: Date.now(), ...values };
                if (activeChapterId) n.chapterId = activeChapterId;
                currentArticle.notes.push(n);
            }
        }
        await saveToDB();
        const continuePendingReview = pendingMarkerReviewActive && currentModalType === 'word' && !savingGlobalProblem;
        closeModal();
        if (savingGlobalProblem) {
            globalProblemsState.entries = collectGlobalProblems();
            renderGlobalProblems();
            return;
        }
        rerenderReaderAtPosition(readingPosition);
        renderList(currentTab, document.getElementById('list-search').value);
        if (continuePendingReview) {
            const remaining = getPendingWordsForCurrentArticle();
            if (remaining.length > 0) {
                pendingMarkerReviewActive = true;
                editItem(remaining[0].word.id, 'word', remaining[0].sourceIndex);
            } else {
                showSmartReaderToast('すべての仮マーカーを登録しました');
            }
        }
    } catch (err) { console.error(err); }
}

function switchModalType(type) {
    currentModalType = type;
    const isW = (type === 'word');
    const isN = (type === 'note');
    document.getElementById('form-word-section').style.display = isW ? 'block' : 'none';
    document.getElementById('form-note-section').style.display = isN ? 'block' : 'none';
    document.getElementById('form-question-section').style.display = type === 'question' ? 'block' : 'none';
    document.getElementById('input-word-text').required = isW;
    document.getElementById('input-word-meaning').required = isW;
    document.getElementById('input-note-eng').required = isN;
    document.getElementById('input-question-question').required = type === 'question';
    const r = document.querySelector(`input[name="modal-type"][value="${type}"]`);
    if (r) r.checked = true;
}

function resolveArticleCollectionIndex(collection, id, sourceIndex) {
    if (!Array.isArray(collection)) return -1;
    if (id !== undefined && id !== null && id !== '') {
        return collection.findIndex(item => item && String(item.id) === String(id));
    }
    return Number.isInteger(sourceIndex) && collection[sourceIndex] ? sourceIndex : -1;
}

function editItem(id, type, sourceIndex = null) {
    globalVocabularyEditRef = null;
    const collection = type === 'word' ? currentArticle.words : type === 'note' ? currentArticle.notes : currentArticle.questions;
    const itemIndex = resolveArticleCollectionIndex(collection, id, sourceIndex);
    const item = itemIndex >= 0 ? collection[itemIndex] : null;
    if (!item) return;
    editingId = item.id;
    editingSourceIndex = itemIndex;
    switchModalType(type);
    if (type === 'word') {
        const metadata = getVocabularyWordRuntimeMetadata(item);
        document.getElementById('input-word-text').value = item.word || '';
        document.getElementById('input-word-surface-text').value = metadata.surfaceText;
        document.getElementById('input-word-meaning').value = item.meaning || '';
        document.getElementById('input-word-part-of-speech').value = metadata.partOfSpeech;
        document.getElementById('input-word-tags').value = metadata.tags.join(', ');
        document.getElementById('input-word-memo').value = item.memo || '';
        document.getElementById('input-word-context').value = item.context || '';
        const meaningInput = document.getElementById('input-word-meaning');
        if (meaningInput) delete meaningInput.dataset.dictFilled;
        window.SmartReaderDictionary?.resetModalState?.(!!String(item.meaning || '').trim());
    } else if (type === 'note') {
        document.getElementById('input-note-eng').value = item.originalText;
        document.getElementById('input-note-trans').value = item.translation;
        document.getElementById('input-note-extra').value = item.extra || '';
    } else {
        setQuestionFormValues(item);
    }
    showUnifiedModal();
    if (type === 'word') {
        window.SmartReaderChinese?.syncEditor(currentArticle, item);
        if (!String(item.meaning || '').trim()) {
            void window.SmartReaderDictionary?.performModalLookup?.(false);
        }
    }
}

// --- ＋ボタンを押した時にモーダルを新規状態で開く ---
function openUnifiedModal() {
    if (!currentArticle) {
        alert("記事を開いてから追加してください");
        return;
    }
    globalVocabularyEditRef = null;
    editingId = null; // 編集ではなく新規作成モードにする
    editingSourceIndex = null;
    
    // 入力欄をリセット（選択テキストがあれば自動入力）
    document.getElementById('input-word-text').value = selectedText || "";
    document.getElementById('input-word-surface-text').value = selectedReaderCapture?.anchor?.selectedText || selectedText || "";
    const meaningInput = document.getElementById('input-word-meaning');
    meaningInput.value = "";
    delete meaningInput.dataset.dictFilled;
    document.getElementById('input-word-part-of-speech').value = "";
    document.getElementById('input-word-tags').value = "";
    document.getElementById('input-word-memo').value = "";
    document.getElementById('input-word-context').value = selectedReaderCapture?.context || '';
    document.getElementById('input-note-eng').value = selectedText || "";
    document.getElementById('input-note-trans').value = "";
    document.getElementById('input-note-extra').value = "";
    document.getElementById('input-question-selected-text').value = selectedText || "";
    document.getElementById('input-question-question').value = "";
    document.getElementById('input-question-answer').value = "";
    document.getElementById('input-question-explanation').value = "";
    document.getElementById('input-question-memo').value = "";
    document.getElementById('input-question-type').value = 'other';
    document.getElementById('input-question-tags').value = '';
    document.getElementById('input-question-difficulty').value = '';
    document.getElementById('input-question-needs-review').checked = false;
    pendingMarkerReviewActive = false;
    window.SmartReaderDictionary?.resetModalState?.(false);

    // デフォルトで「単語」タブを選択状態にする
    switchModalType('word');

    // モーダルを表示
    showUnifiedModal();
    window.SmartReaderChinese?.syncEditor(currentArticle, null);
    if (selectedText) void window.SmartReaderDictionary?.performModalLookup?.(false);
}

function showSmartReaderToast(message, durationMs = 2000) {
    if (typeof document === 'undefined' || !message) return;
    document.querySelector('.smart-reader-toast')?.remove();
    const toast = document.createElement('div');
    toast.className = 'smart-reader-toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), durationMs);
}

async function quickAddPendingMarker(overrideCapture = null) {
    if (!currentArticle) {
        alert('記事を開いてから仮マークを追加してください');
        return null;
    }
    ensureArticleCollections(currentArticle);
    const capture = overrideCapture || selectedReaderCapture;
    const rawText = String(capture?.anchor?.selectedText || overrideCapture?.word || selectedText || '').trim();
    if (!rawText && !capture?.anchor) {
        showSmartReaderToast('テキストを選択してから仮マークを押してください');
        return null;
    }
    const now = Date.now();
    const activeChapterId = getActiveChapterIdForItem();
    const wordText = rawText || '（マーカー）';
    const word = {
        id: now,
        uuid: window.SmartReaderStorage?.generateUuid?.() || undefined,
        word: wordText,
        surfaceText: String(capture?.anchor?.selectedText || wordText),
        meaning: '',
        memo: '',
        context: String(capture?.context || ''),
        status: 'pending',
        memorized: false,
        createdAt: now,
        updatedAt: now
    };
    if (activeChapterId) word.chapterId = activeChapterId;
    if (capture?.anchor) word.anchor = capture.anchor;
    currentArticle.words.push(word);
    const readingPosition = rememberReadingPosition();
    await saveToDB();
    if (currentArticle.renderMode === 'pdf' && window.SmartReaderPdfViewer?.refreshOverlays) {
        window.SmartReaderPdfViewer.refreshOverlays();
    } else {
        rerenderReaderAtPosition(readingPosition);
    }
    renderList(currentTab, document.getElementById('list-search')?.value || '');
    selectedText = '';
    selectedReaderCapture = null;
    try { window.getSelection?.()?.removeAllRanges?.(); } catch (_) {}
    showSmartReaderToast(`仮マークを追加しました: ${wordText}`);
    return word;
}

function getPendingWordsForCurrentArticle() {
    if (!currentArticle) return [];
    return (currentArticle.words || [])
        .map((word, sourceIndex) => ({ word, sourceIndex }))
        .filter(({ word }) => word && word.status === 'pending');
}

function startPendingMarkerReview() {
    const pending = getPendingWordsForCurrentArticle();
    if (!pending.length) {
        showSmartReaderToast('未登録の仮マーカーはありません');
        return;
    }
    pendingMarkerReviewActive = true;
    const first = pending[0];
    editItem(first.word.id, 'word', first.sourceIndex);
}


// --- 共通ユーティリティ ---
function ensureArticleCollections(article) {
    if (!article) return;
    if (!Array.isArray(article.words)) article.words = [];
    if (!Array.isArray(article.notes)) article.notes = [];
    if (!Array.isArray(article.bookmarks)) article.bookmarks = [];
    if (!Array.isArray(article.questions)) article.questions = [];
}

function getActiveChapterIdForItem() {
    return hasStoredChapters(currentArticle) ? getCurrentChapterId() : null;
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[char]));
}

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getReaderParagraphs(content) {
    return String(content ?? '').replace(/\r\n?/g, '\n').split('\n').filter(paragraph => paragraph.trim());
}

// Preserve blank lines without adding paragraph indices. Paragraph indices and
// character offsets are used by saved highlights, questions and reading links.
function getReaderBlankLineCounts(content) {
    const before = [];
    let emptyLines = 0;
    String(content ?? '').replace(/\r\n?/g, '\n').split('\n').forEach(line => {
        if (!line.trim()) {
            emptyLines += 1;
        } else {
            before.push(emptyLines);
            emptyLines = 0;
        }
    });
    return { before, trailing: emptyLines };
}

function renderReaderBlankLines(count) {
    // Each source blank line adds only a quarter of the current line height.
    // The adjacent text lines already have their own line height, so 1lh here
    // made an ordinary blank line look like roughly two line steps.
    // CSS's lh unit follows the Reader line-height setting automatically.
    return count > 0
        ? `<div class="reader-blank-lines" aria-hidden="true" style="height:${count * 0.25}lh"></div>`
        : '';
}

function getReaderParagraphElement(node) {
    const element = node?.nodeType === 1 ? node : node?.parentElement;
    return element?.closest ? element.closest('#text-display p[data-paragraph-index]') : null;
}

function getTextOffsetInElement(element, node, offset) {
    if (!element || !node) return 0;
    try {
        const range = document.createRange();
        range.selectNodeContents(element);
        range.setEnd(node, offset);
        return range.toString().length;
    } catch (error) {
        return 0;
    }
}

function extractSentenceContext(text, startOffset = 0, endOffset = startOffset) {
    const raw=String(text ?? '');
    if (window.SmartReaderChinese?.isChinese()) {
        const sentence=window.SmartReaderLanguageProfile.sentences(raw).find(part=>startOffset>=part.start && startOffset<part.end);
        return sentence?sentence.text.trim():raw;
    }
    const value=raw.replace(/\s+/g,' ').trim();
    if (!value) return '';
    const start = Math.max(0, Math.min(Number(startOffset) || 0, value.length));
    const end = Math.max(start, Math.min(Number(endOffset) || start, value.length));
    const before = value.slice(0, start);
    const after = value.slice(end);
    const boundaryBefore = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? '));
    const boundaryAfter = [after.indexOf('.'), after.indexOf('!'), after.indexOf('?')]
        .filter(index => index >= 0)
        .sort((left, right) => left - right)[0];
    const sentenceStart = boundaryBefore >= 0 ? boundaryBefore + 2 : 0;
    const sentenceEnd = boundaryAfter === undefined ? value.length : end + boundaryAfter + 1;
    const sentence = value.slice(sentenceStart, sentenceEnd).trim();
    return sentence || value;
}

function captureReaderSelection(range, selected) {
    const paragraph = getReaderParagraphElement(range.startContainer);
    if (!paragraph) return null;
    const paragraphText = String(paragraph.textContent || '');
    const textOffset = getTextOffsetInElement(paragraph, range.startContainer, range.startOffset);
    const selectedText = String(selected || '').trim();
    const endOffset = textOffset + selectedText.length;
    return {
        context: extractSentenceContext(paragraphText, textOffset, endOffset),
        anchor: {
            chapterId: getCurrentChapterId(),
            paragraphIndex: Number(paragraph.dataset.paragraphIndex) || 0,
            textOffset,
            selectedText,
            prefix: paragraphText.slice(Math.max(0, textOffset - 80), textOffset),
            suffix: paragraphText.slice(endOffset, endOffset + 80)
        }
    };
}

function applyAnkiMaskClass(container, active, target) {
    if (!container) return;
    container.classList.remove('anki-mask-both','anki-mask-word','anki-mask-meaning','anki-mask-reading','anki-mask-learning');
    if (active) container.classList.add('anki-mask-' + (target || 'both'));
}

function getReaderElementTop(element, container) {
    const containerRect = container.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    return elementRect.top - containerRect.top + container.scrollTop;
}

function storeReadingPosition(position) {
    if (!position || !currentArticle) return;
    currentArticle.readingPosition = position;
    if (hasStoredChapters(currentArticle)) {
        const chapterId = position.chapterId || getCurrentChapterId();
        if (!currentArticle.readingPositions || typeof currentArticle.readingPositions !== 'object') currentArticle.readingPositions = {};
        currentArticle.readingPositions[String(chapterId)] = position;
    }
}

function captureReadingPosition() {
    const display = document.getElementById('text-display');
    if (!display || !currentArticle) return null;

    const maxScroll = Math.max(0, display.scrollHeight - display.clientHeight);
    const paragraphs = Array.from(display.querySelectorAll('p'));
    let paragraphIndex = 0;

    paragraphs.forEach((paragraph, index) => {
        if (getReaderElementTop(paragraph, display) <= display.scrollTop + 1) paragraphIndex = index;
    });

    const paragraphTop = paragraphs[paragraphIndex]
        ? getReaderElementTop(paragraphs[paragraphIndex], display)
        : display.scrollTop;

    const position = {
        paragraphIndex,
        paragraphOffset: display.scrollTop - paragraphTop,
        scrollRatio: maxScroll > 0 ? display.scrollTop / maxScroll : 0,
        updatedAt: Date.now()
    };
    if (hasStoredChapters(currentArticle)) position.chapterId = getCurrentChapterId();
    return position;
}

function rememberReadingPosition() {
    const position = captureReadingPosition();
    storeReadingPosition(position);
    return position;
}

function restoreReadingPosition(position) {
    const display = document.getElementById('text-display');
    if (!display) return;

    const articleId = currentArticle && currentArticle.id;
    const restoreToken = ++readingPositionRestoreToken;
    const apply = () => {
        if (!display || restoreToken !== readingPositionRestoreToken || (currentArticle && currentArticle.id !== articleId)) return;
        if (position?.chapterId !== undefined && String(position.chapterId) !== String(getCurrentChapterId())) return;

        suppressReadingPositionSave = true;
        const maxScroll = Math.max(0, display.scrollHeight - display.clientHeight);
        let targetScroll = 0;

        if (position) {
            const paragraphs = Array.from(display.querySelectorAll('p'));
            const paragraph = Number.isInteger(position.paragraphIndex)
                ? paragraphs[position.paragraphIndex]
                : null;

            if (paragraph) {
                const paragraphTop = getReaderElementTop(paragraph, display);
                if (Number.isFinite(position.paragraphOffset)) {
                    targetScroll = paragraphTop + position.paragraphOffset;
                } else if (Number.isFinite(position.scrollRatio)) {
                    targetScroll = maxScroll * Math.max(0, Math.min(1, position.scrollRatio));
                } else {
                    targetScroll = paragraphTop;
                }
            } else if (Number.isFinite(position.scrollTop)) {
                targetScroll = position.scrollTop;
            } else if (Number.isFinite(position.scrollRatio)) {
                targetScroll = maxScroll * Math.max(0, Math.min(1, position.scrollRatio));
            }
        }

        display.scrollTop = Math.max(0, Math.min(maxScroll, targetScroll));
        updateProgress();
        suppressReadingPositionSave = false;
    };

    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
    else setTimeout(apply, 0);
}

function rerenderReaderAtPosition(position) {
    if (currentArticle?.renderMode === 'pdf') {
        window.SmartReaderPdfViewer?.refreshOverlays?.();
        return;
    }
    renderArticleText();

    if (readerSearchState.query) {
        if (isBookWideSearchActive()) {
            readerSearchState.results = buildBookSearchResults(
                currentArticle,
                readerSearchState.query,
                readerSearchState.wholeWord,
                readerSearchState.caseSensitive
            );
            readerSearchState.currentIndex = -1;
            applySearchHighlights();
            updateSearchCount();
            restoreReadingPosition(position);
            return;
        }
        applySearchHighlights();
        readerSearchState.currentIndex = -1;
        updateSearchCount();
    } else {
        readerSearchState.matches = [];
        readerSearchState.currentIndex = -1;
        updateSearchCount();
    }

    restoreReadingPosition(position);
}

async function saveCurrentReadingPosition() {
    if (currentArticle?.renderMode === 'pdf') {
        const page = window.SmartReaderPdfViewer?.getState?.()?.currentPage;
        if (currentArticle.pdfMeta && Number.isFinite(page) && Number(currentArticle.pdfMeta.lastPage || 1) !== page) {
            currentArticle.pdfMeta.lastPage = page;
            await saveToDB();
        }
        return;
    }
    if (!currentArticle || !document.getElementById('text-display')) return;
    const position = captureReadingPosition();
    if (!position) return;
    storeReadingPosition(position);
    await saveToDB();
}

function scheduleReadingPositionSave() {
    if (!currentArticle || suppressReadingPositionSave) return;
    clearTimeout(readingPositionSaveTimer);
    const articleId = currentArticle.id;
    readingPositionSaveTimer = setTimeout(() => {
        if (currentArticle && currentArticle.id === articleId) void saveCurrentReadingPosition();
    }, 500);
}

function flushReadingPositionSave() {
    clearTimeout(readingPositionSaveTimer);
    readingPositionSaveTimer = null;
    if (currentArticle) return saveCurrentReadingPosition();
    return Promise.resolve();
}

async function saveToDB() {
    window.SmartReaderStorage?.stampLibraryMetadata?.(libraryItems);
    window.SmartReaderStorage?.stampLibraryMetadata?.(discoverReaderItems);
    await db.setItem('library_items', libraryItems);
    await db.setItem(discoverReaderStorageKey(), discoverReaderItems);
}

// Existing Chinese Workspaces can opt in to the sample without replacing any articles.
async function addChineseSampleToActiveWorkspace() {
    const workspace = window.SmartReaderWorkspaceState?.activeWorkspace;
    const samples = window.SmartReaderWorkspaceSamples;
    if (!samples?.isChineseWorkspace(workspace)) return false;
    if (samples.hasChineseSample(libraryItems)) return false;
    const additions = samples.createChineseSample(workspace);
    const original = libraryItems;
    libraryItems = [...libraryItems, ...additions];
    try {
        await saveToDB();
    } catch (error) {
        libraryItems = original;
        throw error;
    }
    showLibrary();
    return true;
}
window.addChineseSampleToActiveWorkspace = addChineseSampleToActiveWorkspace;
function hideAllSections() { document.body.classList.remove('reader-mode-active'); document.body.classList.remove('editor-mode-active'); document.body.classList.remove('pdf-reader-active', 'reader-search-open', 'reader-audio-open', 'reader-audio-playing'); window.SmartReaderLayout?.toggleReaderFullscreen?.(false); document.body.classList.remove('reader-fullscreen-mode'); window.SmartReaderBilingual?.toggle?.(false); window.SmartReaderPdfViewer?.close?.(); window.SmartReaderChinese?.stopSentenceAudio(); if (typeof closeReaderAudioSettings === 'function') closeReaderAudioSettings(); if (typeof closeReaderMoreMenu === 'function') closeReaderMoreMenu(); if (typeof closeMobileBookmarkPopover === 'function') closeMobileBookmarkPopover(); if (typeof hideReaderSelectionPopover === 'function') hideReaderSelectionPopover(); window.SmartReaderReaderHeader?.hide(document); ['library-section', 'discover-section', 'vocabulary-section', 'problems-section', 'input-area', 'import-review-area', 'reader-wrapper', 'back-to-library', 'article-meta'].forEach(id => { const el = document.getElementById(id); if(el) el.style.display = 'none'; }); }
function lockReaderScrollForModal() {
    const display = document.getElementById('text-display');
    if (!display || !currentArticle || readerScrollLockState) return;
    readerScrollLockState = { element: display, scrollTop: display.scrollTop };
    display.classList.add('is-scroll-locked');
    display.scrollTop = readerScrollLockState.scrollTop;
}

function unlockReaderScrollForModal() {
    const state = readerScrollLockState;
    readerScrollLockState = null;
    if (!state?.element) return;
    state.element.classList.remove('is-scroll-locked');
    state.element.scrollTop = state.scrollTop;
}

function showUnifiedModal() {
    lockReaderScrollForModal();
    const isEditing = (editingId !== null && editingId !== undefined)
        || (editingSourceIndex !== null && editingSourceIndex !== undefined)
        || !!globalVocabularyEditRef
        || !!globalProblemEditRef;
    const bulkBtn = document.getElementById('open-bulk-import-from-modal-btn');
    if (bulkBtn) {
        bulkBtn.hidden = isEditing || !currentArticle;
    }
    const deleteBtn = document.getElementById('modal-delete-btn');
    if (deleteBtn) {
        deleteBtn.hidden = !isEditing;
    }
    const overlay = document.getElementById('unified-modal-overlay');
    overlay?.classList.add('show');
    const content = overlay?.querySelector('.unified-modal-content');
    if (content) {
        content.scrollTop = 0;
        content.scrollLeft = 0;
    }
}

function closeModal() {
    document.getElementById('unified-modal-overlay').classList.remove('show');
    document.getElementById('unified-modal-overlay').classList.remove('study-above-session');
    unlockReaderScrollForModal();
    editingId = null;
    editingSourceIndex = null;
    globalVocabularyEditRef = null;
    globalProblemEditRef = null;
    pendingMarkerReviewActive = false;
    selectedReaderCapture = null;
}
function togglePanel() {
    const panel = document.getElementById('side-panel');
    if (!panel) return;
    const opening = !panel.classList.contains('is-open');
    panel.classList.toggle('is-open');
    if (opening) panel.classList.remove('is-expanded');
    updateMobilePanelSizeButton();
}

function updateMobilePanelSizeButton() {
    const panel = document.getElementById('side-panel');
    const button = document.getElementById('panel-expand-btn');
    if (!panel || !button) return;
    const expanded = panel.classList.contains('is-expanded');
    button.textContent = expanded ? '⤡' : '⤢';
    button.setAttribute('aria-label', expanded ? '単語帳を縮小' : '単語帳を拡大');
    button.setAttribute('aria-pressed', String(expanded));
}

function toggleMobilePanelSize() {
    const panel = document.getElementById('side-panel');
    if (!panel) return;
    panel.classList.toggle('is-expanded');
    updateMobilePanelSizeButton();
}
function countEnglishWords(text) {
    return getEnglishTokens(text).length;
}

function getEnglishTokens(text) {
    return String(text ?? '').match(/[A-Za-z]+(?:['’][A-Za-z]+)*(?:-[A-Za-z]+(?:['’][A-Za-z]+)*)*/g) || [];
}

function getArticleFullText(article) {
    if (!article) return '';
    if (hasStoredChapters(article)) return getArticleChapters(article).map(chapter => chapter.content).join('\n\n');
    return typeof article.content === 'string' ? article.content : '';
}

function getArticleSearchableText(article) {
    return getArticleFullText(article);
}

function getReaderWordCounts(article = currentArticle) {
    const chapterText = article === currentArticle ? getCurrentChapterContent() : getArticleChapters(article)[0]?.content || '';
    const bookText = getArticleFullText(article);
    const bookChars = hasStoredChapters(article)
        ? getArticleChapters(article).reduce((sum, chapter) => sum + String(chapter.content || '').length, 0)
        : bookText.length;
    const wordCount = text => window.SmartReaderChinese?.countWords(text, article) ?? countEnglishWords(text);
    return {
        chapter: wordCount(chapterText),
        book: wordCount(bookText),
        chapterChars: chapterText.length,
        bookChars
    };
}

function clampReaderProgress(value) {
    return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function getChapterScrollProgress(display) {
    const maxScroll = Math.max(0, display.scrollHeight - display.clientHeight);
    return maxScroll > 0 ? clampReaderProgress(display.scrollTop / maxScroll) : 0;
}

function getBookScrollProgress(article, chapterProgress) {
    const chapters = getArticleChapters(article);
    if (!hasStoredChapters(article) || chapters.length <= 1) return chapterProgress;
    const currentIndex = chapters.findIndex(chapter => String(chapter.id) === String(getCurrentChapterId()));
    const safeIndex = currentIndex >= 0 ? currentIndex : 0;
    const lengths = chapters.map(chapter => String(chapter.content || '').length);
    const totalLength = lengths.reduce((sum, length) => sum + length, 0);
    if (totalLength <= 0) return 0;
    const completedLength = lengths.slice(0, safeIndex).reduce((sum, length) => sum + length, 0);
    return clampReaderProgress((completedLength + (lengths[safeIndex] || 0) * chapterProgress) / totalLength);
}

function normalizeVocabularyWord(value) {
    return String(value ?? '').trim().toLocaleLowerCase();
}

function getArticleVocabularyStatistics(article = currentArticle) {
    const words = Array.isArray(article?.words) ? article.words : [];
    return {
        total: words.length,
        unique: new Set(words.map(word => normalizeVocabularyWord(word.word)).filter(Boolean)).size,
        memorized: words.filter(word => !!word.memorized).length
    };
}

function renderArticleVocabularyStatistics(type = currentTab) {
    const target = document.getElementById('article-vocabulary-statistics');
    if (!target) return;
    if (!currentArticle || type !== 'words') {
        target.textContent = '';
        return;
    }
    const stats = getArticleVocabularyStatistics(currentArticle);
    target.textContent = `${stats.total} words · ${stats.unique} unique · ${stats.memorized} memorized`;
}

function updateProgress(event, forceWordCount = false) {
    const d = document.getElementById('text-display');
    if(!d || !currentArticle) return;
    const content = getCurrentChapterContent();
    const chapterId = getCurrentChapterId();
    if (forceWordCount || readerWordCounts.articleId !== currentArticle.id || readerWordCounts.chapterId !== chapterId) {
        const counts = getReaderWordCounts(currentArticle);
        readerWordCounts = { articleId: currentArticle.id, chapterId, ...counts };
        const statusBar = document.getElementById('reading-status-bar');
        if (statusBar) {
            statusBar.dataset.chapterWordCount = String(readerWordCounts.chapter);
            statusBar.dataset.bookWordCount = String(readerWordCounts.book);
            statusBar.dataset.chapterCharCount = String(readerWordCounts.chapterChars);
            statusBar.dataset.bookCharCount = String(readerWordCounts.bookChars);
        }
    }
    const chapterProgress = getChapterScrollProgress(d);
    const bookProgress = getBookScrollProgress(currentArticle, chapterProgress);
    const hasMultipleChapters = hasStoredChapters(currentArticle) && getCurrentChapters().length > 1;
    const wordCount = document.getElementById('word-count');
    if (wordCount) wordCount.innerText = `${readerWordCounts.chapter.toLocaleString()} ${window.SmartReaderLanguageProfile.active().wordUnit}`;
    const charCount = document.getElementById('char-count');
    if (charCount) charCount.innerText = `${readerWordCounts.chapterChars.toLocaleString()}文字`;
    const progress = Math.round(chapterProgress * 100);
    const readProgress = document.getElementById('read-progress');
    if (readProgress) readProgress.innerText = `${progress}%`;

    const statusBarForScope = document.getElementById('reading-status-bar');
    if (statusBarForScope) {
        statusBarForScope.dataset.hasMultipleChapters = hasMultipleChapters ? 'true' : 'false';
        statusBarForScope.dataset.mobileStatusScope = hasMultipleChapters
            ? (mobileReadingStatusScope === 'book' ? 'book' : 'chapter')
            : 'chapter';
    }
    const chapterLabel = document.getElementById('chapter-status-label');
    const bookLine = document.getElementById('book-status-line');
    if (chapterLabel) chapterLabel.style.display = hasMultipleChapters ? '' : 'none';
    if (bookLine) bookLine.style.display = hasMultipleChapters ? '' : 'none';
    const bookWordCount = document.getElementById('book-word-count');
    const bookCharCount = document.getElementById('book-char-count');
    const bookReadProgress = document.getElementById('book-read-progress');
    if (bookWordCount) bookWordCount.innerText = `${readerWordCounts.book.toLocaleString()} ${window.SmartReaderLanguageProfile.active().wordUnit}`;
    if (bookCharCount) bookCharCount.innerText = `${readerWordCounts.bookChars.toLocaleString()}文字`;
    if (bookReadProgress) bookReadProgress.innerText = `${Math.round(bookProgress * 100)}%`;
    if (event && event.type === 'scroll') scheduleReadingPositionSave();
}
let mobileReadingStatusScope = 'chapter';
function toggleMobileReadingStatusScope() {
    const statusBar = document.getElementById('reading-status-bar');
    if (!statusBar || statusBar.dataset.hasMultipleChapters !== 'true') return;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.matchMedia('(max-width: 767px)').matches) {
        return;
    }
    mobileReadingStatusScope = mobileReadingStatusScope === 'book' ? 'chapter' : 'book';
    statusBar.dataset.mobileStatusScope = mobileReadingStatusScope;
}
function handleListSearch() { renderList(currentTab, document.getElementById('list-search').value); }
async function toggleMemorized(id, e, sourceIndex = null) {
    if (e) e.stopPropagation();
    const wordIndex = resolveArticleCollectionIndex(currentArticle.words, id, sourceIndex);
    const w = wordIndex >= 0 ? currentArticle.words[wordIndex] : null;
    if (!w) return;
    const readingPosition = rememberReadingPosition();
    w.memorized = !w.memorized;
    window.SmartReaderChinese?.mirrorMastery(w, currentArticle);
    await saveToDB();
    renderList('words', document.getElementById('list-search').value);
    restoreReadingPosition(readingPosition);
}
function speakWord(t) { if ('speechSynthesis' in window) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = window.SmartReaderSpeechLanguage?.speechLocaleFromState(window.SmartReaderWorkspaceState) || 'en-US'; speechSynthesis.speak(u); } }
function applySettings() {
    document.documentElement.style.setProperty('--reader-font-size', readerSettings.fontSize+'px');
    document.documentElement.style.setProperty('--reader-line-height', readerSettings.lineHeight);
    globalThis.SmartReaderSentenceOverlay?.refresh?.(document.getElementById('text-display'));
}
function renderSettingsUI(c) { c.innerHTML = `<div class="settings-group"><p>文字: ${readerSettings.fontSize}px</p><input type="range" min="14" max="30" value="${readerSettings.fontSize}" oninput="updateSetting('font', this.value)"><p>行間: ${readerSettings.lineHeight}</p><input type="range" min="1.2" max="2.5" step="0.1" value="${readerSettings.lineHeight}" oninput="updateSetting('line', this.value)"></div>`; }
function updateSetting(t, v) { if (t==='font') readerSettings.fontSize=v; else readerSettings.lineHeight=v; applySettings(); db.setItem('reader_settings', readerSettings); renderList('settings'); }
function getFolderLinkUrl(item) {
    return window.SmartReaderLearningUI?.folderLinkUrl(item) ?? null;
}

function openFolderLink(item) {
    const url = getFolderLinkUrl(item);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
}

function editFolderLink(id) {
    const folder = libraryItems.find(item => String(item.id) === String(id));
    if (!folder || folder.type !== 'folder') return;
    const input = prompt("フォルダのリンクURL（空欄にすると解除されます）", folder.url || "");
    if (input === null) return;
    const result = window.SmartReaderLearningUI?.normalizeFolderLinkInput(input) || { ok: false, url: null };
    if (!result.ok) { alert("URLが正しくありません。https:// で始まるURLを入力してください。"); return; }
    if (result.url) folder.url = result.url; else delete folder.url;
    saveToDB(); showLibrary();
}

function addFolderLinkControls(card, item) {
    const heading = card.querySelector('h3');
    const url = getFolderLinkUrl(item);
    if (heading && url) {
        const openButton = document.createElement('button');
        openButton.type = 'button';
        openButton.className = 'folder-link-open';
        openButton.textContent = '↗';
        openButton.title = `${item.name || 'フォルダ'}のリンクを開く`;
        openButton.setAttribute('aria-label', `${item.name || 'フォルダ'}のリンクを開く`);
        openButton.addEventListener('click', event => { event.stopPropagation(); openFolderLink(item); });
        heading.appendChild(openButton);
    }
    const actions = card.querySelector('.card-actions');
    if (actions) {
        const linkButton = document.createElement('button');
        linkButton.type = 'button';
        linkButton.className = 'small-btn folder-link-edit';
        linkButton.textContent = 'リンク';
        linkButton.title = url ? 'フォルダのリンクを編集' : 'フォルダにリンクを設定';
        linkButton.addEventListener('click', event => { event.stopPropagation(); editFolderLink(item.id); });
        actions.appendChild(linkButton);
    }
}

function createNewFolder() {
    const n = prompt("フォルダ名");
    if (n) {
        const now = Date.now();
        libraryItems.push({ id: now, type: 'folder', name: n, parentId: currentFolderId, createdAt: now, updatedAt: now });
        touchFolderAncestors(libraryItems, currentFolderId, ['updatedAt'], now);
        saveToDB();
        showLibrary();
    }
}
async function deleteLibraryItem(id) {
    if (!confirm("削除しますか？")) return;
    const deleted = libraryItems.find(i => i.id === id);
    libraryItems = libraryItems.filter(i => i.id !== id);
    await saveToDB();
    if (deleted?.renderMode === 'pdf' && deleted?.pdfMeta?.sha256) {
        const stillReferenced = libraryItems.some(item => item?.type === 'article' && item.renderMode === 'pdf' && item.pdfMeta?.sha256 === deleted.pdfMeta.sha256);
        if (!stillReferenced) {
            try {
                await window.SmartReaderStorage?.getDefaultAssetsStore?.()?.deletePdfBlob?.(deleted.pdfMeta.sha256);
            } catch (_) {}
        }
    }
    showLibrary();
}
async function deleteListItem(id, type, sourceIndex = null) {
    if (!confirm("消去しますか？")) return false;
    const readingPosition = rememberReadingPosition();
    const collection = type === 'words' ? currentArticle.words : type === 'notes' ? currentArticle.notes : currentArticle.questions;
    const itemIndex = resolveArticleCollectionIndex(collection, id, sourceIndex);
    if (itemIndex < 0) return false;
    if (type === 'questions') {
        const question = collection[itemIndex];
        const stateKey = question?.id === undefined ? `index-${itemIndex}` : question.id;
        questionCardRevealState.delete(getQuestionCardStateKey(stateKey));
    }
    collection.splice(itemIndex, 1);
    await saveToDB();
    renderList(type);
    rerenderReaderAtPosition(readingPosition);
    return true;
}

async function deleteCurrentModalItem() {
    if (globalVocabularyEditRef) {
        const reference = globalVocabularyEditRef;
        const article = allReaderArticles().find(item => globalIdsEqual(item.id, reference.articleId));
        if (!article) {
            closeModal();
            return;
        }
        ensureArticleCollections(article);
        const wordIndex = resolveGlobalWordSourceIndex(article.words, reference.wordId, reference.sourceIndex);
        if (wordIndex < 0) {
            closeModal();
            return;
        }
        if (!confirm('この単語を削除しますか？')) return;
        article.words.splice(wordIndex, 1);
        await saveToDB();
        closeModal();
        window.dispatchEvent(new CustomEvent('smartreader:word-edited', {
            detail: { articleId: reference.articleId, wordId: reference.wordId, sourceIndex: wordIndex, deleted: true }
        }));
        globalVocabularyState.expandedKey = null;
        globalVocabularyState.entries = collectGlobalVocabulary();
        renderGlobalVocabulary();
        if (currentArticle && globalIdsEqual(currentArticle.id, article.id)) {
            rerenderReaderAtPosition(rememberReadingPosition());
            renderList(currentTab, document.getElementById('list-search')?.value || '');
        }
        return;
    }

    if (globalProblemEditRef) {
        const reference = globalProblemEditRef;
        const article = allReaderArticles().find(item => globalIdsEqual(item.id, reference.articleId));
        if (!article) {
            closeModal();
            return;
        }
        ensureArticleCollections(article);
        const questionIndex = resolveArticleCollectionIndex(article.questions, reference.questionId, reference.sourceIndex);
        if (questionIndex < 0) {
            closeModal();
            return;
        }
        if (!confirm('この問題を削除しますか？本文は削除されません。')) return;
        article.questions.splice(questionIndex, 1);
        await saveToDB();
        closeModal();
        globalProblemsState.expandedKey = null;
        globalProblemsState.entries = collectGlobalProblems();
        renderGlobalProblems();
        if (currentArticle && globalIdsEqual(currentArticle.id, article.id)) {
            rerenderReaderAtPosition(rememberReadingPosition());
            renderList(currentTab, document.getElementById('list-search')?.value || '');
        }
        return;
    }

    if (!currentArticle) return;
    const collectionType = currentModalType === 'word' ? 'words' : currentModalType === 'note' ? 'notes' : 'questions';
    const continuePendingReview = pendingMarkerReviewActive && currentModalType === 'word';
    const deleted = await deleteListItem(editingId, collectionType, editingSourceIndex);
    if (!deleted) return;
    closeModal();
    if (continuePendingReview) {
        const remaining = getPendingWordsForCurrentArticle();
        if (remaining.length > 0) {
            pendingMarkerReviewActive = true;
            editItem(remaining[0].word.id, 'word', remaining[0].sourceIndex);
        }
    }
}
function switchTab(t) {
    currentTab = t;
    document.querySelectorAll('.tab-btn').forEach(button => button.classList.toggle('active', button.dataset.tab === t));
    renderList(t, document.getElementById('list-search')?.value || '');
}
function openMoveModal(id) { movingItemId = id; const item = libraryItems.find(i => i.id === id); if(!item) return; document.getElementById('move-target-name').innerText = item.name; const s = document.getElementById('move-select'); s.innerHTML = '<option value="">🏠 Root</option>'; libraryItems.filter(i=>i.type==='folder'&&i.id!==id).forEach(f=>{ const o=document.createElement('option'); o.value=f.id; o.innerText=f.name; s.appendChild(o); }); document.getElementById('move-modal-overlay').classList.add('show'); }
async function submitMove() { if(!movingItemId) return; const val = document.getElementById('move-select').value; const pid = val?parseInt(val):null; const item = libraryItems.find(i=>i.id===movingItemId); if(item){ item.parentId=pid; await saveToDB(); document.getElementById('move-modal-overlay').classList.remove('show'); showLibrary(); } }
function exportToCSV() {
    if (!currentArticle?.words?.length) { alert('データなし'); return; }
    const chinese=window.SmartReaderChinese;
    const header=['Word','Meaning','Memo','Language','ReadingSystem','Reading','ReadingLearned','MeaningLearned'];
    const rows=currentArticle.words.map(word=>[word.word,word.meaning,word.memo,
        chinese.language(),chinese.isChinese() && chinese.reading(word)?'pinyin':'',chinese.reading(word),
        chinese.isChinese()?String(chinese.learning(word).pinyin):'',
        chinese.isChinese()?String(chinese.learning(word).meaning):String(!!word.memorized)]);
    downloadGlobalVocabularyCsv([header,...rows].map(row=>row.map(globalCsvValue).join(',')).join('\r\n')+'\r\n','words.csv');
}

const COMMON_FREQUENCY_WORDS = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'for', 'with', 'at', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'it', 'that', 'this', 'as', 'i', 'you', 'he', 'she', 'we', 'they', 'his', 'her', 'their', 'my', 'your', 'not', 'do', 'does', 'did', 'have', 'has', 'had']);

function getWordFrequency(article, excludeCommon = false) {
    const counts = new Map();
    window.SmartReaderLanguageProfile.wordSegments(getArticleFullText(article)).map(part=>part.text).forEach(token => {
        const word = token.toLocaleLowerCase();
        if (excludeCommon && COMMON_FREQUENCY_WORDS.has(word)) return;
        counts.set(word, (counts.get(word) || 0) + 1);
    });
    return Array.from(counts, ([word, count]) => ({ word, count }))
        .sort((left, right) => right.count - left.count || left.word.localeCompare(right.word));
}

function openWordStatistics() {
    if (!currentArticle) return;
    document.getElementById('word-statistics-overlay')?.classList.add('show');
    renderWordStatistics();
}

function closeWordStatistics() {
    document.getElementById('word-statistics-overlay')?.classList.remove('show');
}

function renderWordStatistics() {
    const container = document.getElementById('word-statistics-list');
    const summary = document.getElementById('word-statistics-summary');
    if (!container || !currentArticle) return;
    const excludeCommon = !!document.getElementById('frequency-exclude-common')?.checked;
    const frequency = getWordFrequency(currentArticle, excludeCommon).slice(0, 80);
    const total = window.SmartReaderChinese.countWords(getArticleFullText(currentArticle));
    if (summary) summary.textContent = `${total.toLocaleString()} ${window.SmartReaderLanguageProfile.active().wordUnit} · ${frequency.length} 件を表示`;
    container.innerHTML = '';
    frequency.forEach(entry => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'word-frequency-row';
        const registered = currentArticle.words.some(word => normalizeVocabularyWord(word.word) === entry.word);
        row.textContent = `${entry.word}  ${entry.count}${registered ? ' · 登録済み' : ''}`;
        row.onclick = () => openFrequencyWord(entry.word);
        container.appendChild(row);
    });
}

function openFrequencyWord(word) {
    const text = getCurrentChapterContent();
    const matchIndex = text.toLocaleLowerCase().indexOf(String(word).toLocaleLowerCase());
    selectedText = word;
    selectedReaderCapture = {
        context: extractSentenceContext(text, Math.max(0, matchIndex), Math.max(0, matchIndex) + word.length),
        anchor: null
    };
    closeWordStatistics();
    openUnifiedModal();
}

function getLibraryBackupCounts(items = libraryItems) {
    const articles = (items || []).filter(item => item?.type === 'article');
    return {
        articles: articles.length,
        folders: (items || []).filter(item => item?.type === 'folder').length,
        chapters: articles.reduce((sum, article) => sum + (Array.isArray(article.chapters) ? article.chapters.length : 0), 0),
        words: articles.reduce((sum, article) => sum + (Array.isArray(article.words) ? article.words.length : 0), 0),
        notes: articles.reduce((sum, article) => sum + (Array.isArray(article.notes) ? article.notes.length : 0), 0),
        bookmarks: articles.reduce((sum, article) => sum + (Array.isArray(article.bookmarks) ? article.bookmarks.length : 0), 0),
        questions: articles.reduce((sum, article) => sum + (Array.isArray(article.questions) ? article.questions.length : 0), 0)
    };
}

function isBackupObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

async function collectSmartReaderPersistentData() {
    await saveToDB();
    const keys = await db.keys();
    const data = {};
    for (const key of keys) data[key] = await db.getItem(key);

    // 画面上の最新状態も必ず含め、将来追加されるLocalForage keyは上の走査で保持する。
    data.library_items = libraryItems;
    data.reader_settings = readerSettings;
    return data;
}

async function createSmartReaderBackup() {
    return {
        format: 'smart-reader-backup',
        backupVersion: 1,
        exportedAt: new Date().toISOString(),
        data: await collectSmartReaderPersistentData()
    };
}

function normalizeSmartReaderBackup(raw) {
    if (!isBackupObject(raw)) return null;
    if (raw.format === 'smart-reader-backup') return { ...raw, legacy: false };

    // Phase 4初期版で書き出したbackupも復元可能にする。
    if (raw.app === 'Smart Reader' && raw.backupVersion === 1 && Array.isArray(raw.library_items)) {
        return {
            format: 'smart-reader-backup',
            backupVersion: 1,
            exportedAt: raw.exportedAt,
            data: {
                library_items: raw.library_items,
                reader_settings: isBackupObject(raw.reader_settings)
                    ? raw.reader_settings
                    : { ...DEFAULT_READER_SETTINGS }
            },
            legacy: true
        };
    }
    return null;
}

function validateSmartReaderBackup(raw) {
    const backup = normalizeSmartReaderBackup(raw);
    if (!backup || backup.format !== 'smart-reader-backup') {
        return { valid: false, error: 'Smart Readerのバックアップ形式ではありません。' };
    }
    if (backup.backupVersion !== 1) {
        return { valid: false, error: `このバックアップVersion（${String(backup.backupVersion)}）には対応していません。` };
    }
    if (!isBackupObject(backup.data) || !Array.isArray(backup.data.library_items)) {
        return { valid: false, error: 'バックアップ内のdataまたはlibrary_itemsが不正です。' };
    }
    if (backup.data.reader_settings !== undefined && !isBackupObject(backup.data.reader_settings)) {
        return { valid: false, error: 'reader_settingsの形式が不正です。' };
    }
    if (!backup.data.library_items.every(item => isBackupObject(item) && typeof item.type === 'string')) {
        return { valid: false, error: 'ライブラリ項目の形式が不正です。' };
    }
    if (backup.data.reader_settings === undefined) {
        backup.data = { ...backup.data, reader_settings: { ...DEFAULT_READER_SETTINGS } };
    }
    return {
        valid: true,
        backup,
        counts: getLibraryBackupCounts(backup.data.library_items)
    };
}

function createBackupFilename(prefix, exportedAt = new Date().toISOString()) {
    const timestamp = String(exportedAt || new Date().toISOString())
        .replace(/[:.]/g, '-')
        .replace('T', '_')
        .replace('Z', '');
    return `${prefix}-${timestamp}.json`;
}

function downloadSmartReaderBackup(backup, prefix = 'smart-reader-backup') {
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = createBackupFilename(prefix, backup.exportedAt);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function exportSmartReaderBackup() {
    try {
        const backup = await createSmartReaderBackup();
        downloadSmartReaderBackup(backup);
    } catch (error) {
        console.error(error);
        alert('バックアップを書き出せませんでした。');
    }
}

function openSmartReaderRestore() {
    const input = document.getElementById('backup-file-input');
    if (input) {
        input.value = '';
        input.click();
    }
}

async function handleSmartReaderRestore(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    try {
        const parsed = JSON.parse(await file.text());
        const validation = validateSmartReaderBackup(parsed);
        if (!validation.valid) {
            alert(validation.error);
            return;
        }
        pendingSmartReaderRestore = {
            backup: validation.backup,
            counts: validation.counts,
            fileName: file.name
        };
        showSmartReaderRestorePreview();
    } catch (error) {
        console.error(error);
        alert('JSONを読み込めませんでした。ファイルが壊れていないか確認してください。');
    } finally {
        event.target.value = '';
    }
}

function setRestorePreviewText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value ?? '');
}

function showSmartReaderRestorePreview() {
    if (!pendingSmartReaderRestore) return;
    const { backup, counts, fileName } = pendingSmartReaderRestore;
    const exportedDate = new Date(backup.exportedAt);
    setRestorePreviewText('backup-restore-file', fileName || 'backup.json');
    setRestorePreviewText('backup-restore-date', Number.isNaN(exportedDate.getTime())
        ? '作成日時: 不明'
        : `作成日時: ${exportedDate.toLocaleString('ja-JP')}`);
    ['articles', 'folders', 'chapters', 'words', 'notes', 'bookmarks', 'questions'].forEach(key => {
        setRestorePreviewText(`backup-count-${key}`, counts[key] || 0);
    });
    const status = document.getElementById('backup-restore-status');
    if (status) {
        status.textContent = '';
        status.classList.remove('is-error');
    }
    document.getElementById('backup-restore-overlay')?.classList.add('show');
}

function closeSmartReaderRestorePreview(force = false) {
    const confirmButton = document.getElementById('backup-restore-confirm');
    if (!force && confirmButton?.disabled) return;
    document.getElementById('backup-restore-overlay')?.classList.remove('show');
    pendingSmartReaderRestore = null;
}

async function replaceSmartReaderPersistentData(targetData, options = {}) {
    const targetKeys = Object.keys(targetData);
    const existingKeys = await db.keys();
    const removeAbsentKeys = options.removeAbsentKeys === true;
    const writeKeys = targetKeys.filter(key => key !== 'library_items');
    if (targetKeys.includes('library_items')) writeKeys.push('library_items');

    // 記事本体は最後に書き込み、他keyの失敗でlibrary_itemsだけが先行更新されるのを避ける。
    for (const key of writeKeys) await db.setItem(key, targetData[key]);
    if (removeAbsentKeys) {
        for (const key of existingKeys) {
            if (!targetKeys.includes(key)) await db.removeItem(key);
        }
    }

    const finalKeys = await db.keys();
    if (targetKeys.some(key => !finalKeys.includes(key))) {
        throw new Error('LocalForage key verification failed');
    }
    if (removeAbsentKeys && finalKeys.length !== targetKeys.length) {
        throw new Error('LocalForage exact key verification failed');
    }
    for (const key of targetKeys) {
        const restoredValue = await db.getItem(key);
        if (JSON.stringify(restoredValue) !== JSON.stringify(targetData[key])) {
            throw new Error(`LocalForage value verification failed: ${key}`);
        }
    }
}

async function confirmSmartReaderRestore() {
    if (!pendingSmartReaderRestore) return;
    const confirmButton = document.getElementById('backup-restore-confirm');
    const cancelButton = document.getElementById('backup-restore-cancel');
    const status = document.getElementById('backup-restore-status');
    if (confirmButton) confirmButton.disabled = true;
    if (cancelButton) cancelButton.disabled = true;
    if (status) {
        status.textContent = '復元前の安全バックアップを作成しています…';
        status.classList.remove('is-error');
    }

    let safetyBackup = null;
    try {
        safetyBackup = await createSmartReaderBackup();
        downloadSmartReaderBackup(safetyBackup, 'smart-reader-pre-restore');
        if (status) status.textContent = 'データを復元しています…';

        const restoreBackup = pendingSmartReaderRestore.backup;
        await replaceSmartReaderPersistentData(restoreBackup.data);

        libraryItems = restoreBackup.data.library_items;
        discoverReaderItems = await db.getItem(discoverReaderStorageKey()) || [];
        if (!Array.isArray(discoverReaderItems)) discoverReaderItems = [];
        readerSettings = { ...DEFAULT_READER_SETTINGS, ...restoreBackup.data.reader_settings };
        currentArticle = null;
        currentChapterId = null;
        currentFolderId = null;
        pendingImportedDocument = null;
        importReviewState = null;
        applySettings();
        closeSmartReaderRestorePreview(true);
        showLibrary();
        alert('バックアップを復元しました。復元前のデータもJSONで保存しました。');
    } catch (error) {
        console.error(error);
        let rolledBack = false;
        if (safetyBackup) {
            try {
                await replaceSmartReaderPersistentData(safetyBackup.data, { removeAbsentKeys: true });
                libraryItems = safetyBackup.data.library_items;
                discoverReaderItems = await db.getItem(discoverReaderStorageKey()) || [];
                if (!Array.isArray(discoverReaderItems)) discoverReaderItems = [];
                readerSettings = { ...DEFAULT_READER_SETTINGS, ...safetyBackup.data.reader_settings };
                rolledBack = true;
            } catch (rollbackError) {
                console.error('Smart Reader restore rollback failed', rollbackError);
            }
        }
        if (status) {
            status.textContent = rolledBack
                ? '復元に失敗したため、元のデータへ戻しました。'
                : '復元に失敗しました。安全バックアップJSONを保管してください。';
            status.classList.add('is-error');
        }
        alert(rolledBack
            ? '復元に失敗しました。現在のデータは元の状態へ戻しました。'
            : '復元に失敗し、自動的に元へ戻せませんでした。安全バックアップJSONから復元してください。');
    } finally {
        if (confirmButton) confirmButton.disabled = false;
        if (cancelButton) cancelButton.disabled = false;
    }
}

function resetReaderSearch() {
    readerSearchState = {
        query: '',
        wholeWord: false,
        caseSensitive: false,
        scope: 'chapter',
        articleId: null,
        currentIndex: -1,
        matches: [],
        results: []
    };
    const input = document.getElementById('reader-search-input');
    const wholeWord = document.getElementById('search-whole-word');
    const caseSensitive = document.getElementById('search-case-sensitive');
    if (input) input.value = '';
    if (wholeWord) wholeWord.checked = false;
    if (caseSensitive) caseSensitive.checked = false;
    updateReaderSearchScopeUI();
    updateSearchCount();
}

function updateReaderSearchScopeUI() {
    const scope = document.getElementById('reader-search-scope');
    if (!scope) return;
    const canSearchBook = hasStoredChapters(currentArticle) && getCurrentChapters().length > 1;
    scope.style.display = canSearchBook ? '' : 'none';
    scope.value = readerSearchState.scope || 'chapter';
}

function changeReaderSearchScope(value) {
    readerSearchState.scope = value === 'book' ? 'book' : 'chapter';
    searchInText();
}

function isBookWideSearchActive() {
    return readerSearchState.scope === 'book' && hasStoredChapters(currentArticle);
}

function syncReaderSearchControls() {
    const input = document.getElementById('reader-search-input');
    const wholeWord = document.getElementById('search-whole-word');
    const caseSensitive = document.getElementById('search-case-sensitive');
    if (input) input.value = readerSearchState.query;
    if (wholeWord) wholeWord.checked = readerSearchState.wholeWord;
    if (caseSensitive) caseSensitive.checked = readerSearchState.caseSensitive;
    updateReaderSearchScopeUI();
}

function reapplyReaderSearchForCurrentContent() {
    syncReaderSearchControls();
    readerSearchState.matches = [];
    readerSearchState.currentIndex = -1;
    if (!readerSearchState.query || !currentArticle) {
        readerSearchState.results = [];
        updateSearchCount();
        return;
    }

    readerSearchState.articleId = currentArticle.id;
    if (isBookWideSearchActive()) {
        readerSearchState.results = buildBookSearchResults(
            currentArticle,
            readerSearchState.query,
            readerSearchState.wholeWord,
            readerSearchState.caseSensitive
        );
        applySearchHighlights();
        updateSearchCount();
        return;
    }

    readerSearchState.results = [];
    applySearchHighlights();
    updateSearchCount();
}

function syncReaderSearchAfterBilingualExit() {
    const input = document.getElementById('reader-search-input');
    const wholeWord = document.getElementById('search-whole-word');
    const caseSensitive = document.getElementById('search-case-sensitive');
    const query = input ? input.value.trim() : '';
    readerSearchState.query = query;
    readerSearchState.wholeWord = !!wholeWord?.checked;
    readerSearchState.caseSensitive = !!caseSensitive?.checked;
    readerSearchState.articleId = currentArticle?.id || null;
    readerSearchState.currentIndex = -1;
    readerSearchState.matches = [];
    readerSearchState.results = isBookWideSearchActive()
        ? buildBookSearchResults(currentArticle, query, readerSearchState.wholeWord, readerSearchState.caseSensitive)
        : [];
    renderArticleText();
    if (query) applySearchHighlights();
    else updateSearchCount();
}

function clearReaderSearch({ blur = false } = {}) {
    if (window.SmartReaderBilingual?.isOpen?.()) {
        readerSearchState.query = '';
        readerSearchState.currentIndex = -1;
        readerSearchState.matches = [];
        readerSearchState.results = [];
        readerSearchState.articleId = currentArticle?.id || null;
        const input = document.getElementById('reader-search-input');
        if (input) input.value = '';
        window.SmartReaderBilingual.clearSearch?.();
        if (input) {
            if (blur) input.blur();
            else input.focus();
        }
        return;
    }
    if (currentArticle?.renderMode === 'pdf') {
        readerSearchState.query = '';
        readerSearchState.currentIndex = -1;
        readerSearchState.matches = [];
        readerSearchState.results = [];
        readerSearchState.articleId = currentArticle?.id || null;
        const input = document.getElementById('reader-search-input');
        if (input) input.value = '';
        window.SmartReaderPdfViewer?.clearSearch?.();
        if (input) {
            if (blur) input.blur();
            else input.focus();
        }
        return;
    }
    const position = captureReadingPosition();
    readerSearchState.query = '';
    readerSearchState.currentIndex = -1;
    readerSearchState.matches = [];
    readerSearchState.results = [];
    readerSearchState.articleId = currentArticle?.id || null;
    const input = document.getElementById('reader-search-input');
    if (input) input.value = '';
    renderArticleText();
    updateSearchCount();
    restoreReadingPosition(position);
    if (input) {
        if (blur) input.blur();
        else input.focus();
    }
}

function handleReaderSearchFocus(event) {
    const input = event?.target;
    if (input && input.value) setTimeout(() => input.select(), 0);
}

function handleReaderSearchKeydown(event) {
    if (event?.isComposing || event?.keyCode === 229) return;
    if (event?.key === 'Escape') {
        event.preventDefault();
        clearReaderSearch({ blur: true });
        return;
    }
    if (event?.key === 'Enter') {
        event.preventDefault();
        if (event.shiftKey) previousSearchResult();
        else nextSearchResult();
    }
}

function updateSearchCount() {
    const count = document.getElementById('search-count');
    const total = isBookWideSearchActive() ? readerSearchState.results.length : readerSearchState.matches.length;
    const current = total > 0 && readerSearchState.currentIndex >= 0
        ? readerSearchState.currentIndex + 1
        : 0;
    if (count) count.innerText = `${current} / ${total}`;

    const previous = document.getElementById('search-prev-btn');
    const next = document.getElementById('search-next-btn');
    if (previous) previous.disabled = total === 0;
    if (next) next.disabled = total === 0;
}

function isSearchWordCharacter(char) {
    return !!char && /[\p{L}\p{M}\p{N}]/u.test(char);
}

function isWholeWordMatch(text, index, length) {
    if (typeof window !== 'undefined' && typeof window.SmartReaderLanguageProfile?.wholeWord === 'function') {
        return window.SmartReaderLanguageProfile.wholeWord(text, index, length);
    }
    const source = String(text ?? '');
    const before = index > 0 ? source[index - 1] : '';
    const after = index + length < source.length ? source[index + length] : '';
    return !isSearchWordCharacter(before) && !isSearchWordCharacter(after);
}

function findSearchMatches(text, query, wholeWord, caseSensitive) {
    return findTextMatches(text, query, {
        wholeWord: !!wholeWord,
        caseSensitive: !!caseSensitive,
        prefixOnly: false
    });
}

function findTextMatches(rawText, query, options = {}) {
    const text = String(rawText ?? '');
    const needleText = String(query ?? '');
    if (!needleText) return [];
    const wholeWord = !!options?.wholeWord;
    const prefixOnly = !!options?.prefixOnly;
    const caseSensitive = !!options?.caseSensitive;
    const haystack = caseSensitive ? text : text.toLocaleLowerCase();
    const needle = caseSensitive ? needleText : needleText.toLocaleLowerCase();
    const matches = [];

    let start = 0;
    while (start < haystack.length) {
        const index = haystack.indexOf(needle, start);
        if (index === -1) break;
        if (!wholeWord || isWholeWordMatch(text, index, needle.length)) {
            matches.push({ index, length: needle.length });
        }
        start = index + Math.max(needle.length, 1);
    }
    if (!prefixOnly) return matches;
    const isZh = typeof window !== 'undefined' && window.SmartReaderChinese?.isChinese?.();
    return matches.filter(match => isZh && window.SmartReaderLanguageProfile?.wordSegments
        ? window.SmartReaderLanguageProfile.wordSegments(text).some(part => part.index === match.index)
        : match.index === 0 || !isSearchWordCharacter(text[match.index - 1]));
}

if (typeof window !== 'undefined') {
    window.SmartReaderGlobalSearch = Object.freeze({
        findTextMatches,
        normalizeGlobalSearchTargets,
        collectDescendantIds,
        filterLibraryItemsByScope,
        hasCustomGlobalSearchFilters,
        getGlobalSearchMatches,
        getGlobalSearchMatchInfo
    });
}

function buildBookSearchResults(article, query, wholeWord, caseSensitive) {
    if (!article || !query) return [];
    const results = [];
    getArticleChapters(article).forEach((chapter, chapterIndex) => {
        getReaderParagraphs(chapter.content).forEach((paragraph, paragraphIndex) => {
            findSearchMatches(paragraph, query, wholeWord, caseSensitive).forEach((hit, matchIndexInParagraph) => {
                results.push({
                    chapterId: chapter.id,
                    chapterIndex,
                    paragraphIndex,
                    textOffset: hit.index,
                    length: hit.length,
                    matchIndexInParagraph
                });
            });
        });
    });
    return results;
}

function applySearchHighlights() {
    const display = document.getElementById('text-display');
    if (!display || !readerSearchState.query) {
        readerSearchState.matches = [];
        readerSearchState.currentIndex = -1;
        updateSearchCount();
        return;
    }

    display.querySelectorAll('.search-match,.search-match-part').forEach(span=>span.replaceWith(...span.childNodes));
    const matches=[];
    display.querySelectorAll('p[data-paragraph-index]').forEach(paragraph=>{
        const walker=document.createTreeWalker(paragraph,NodeFilter.SHOW_TEXT);
        const nodes=[]; let node; let length=0;
        while ((node=walker.nextNode())) {
            if (node.parentElement.closest('button')) continue;
            nodes.push({node,start:length,end:length+node.nodeValue.length});
            length+=node.nodeValue.length;
        }
        const text=nodes.map(part=>part.node.nodeValue).join('');
        const hits=findSearchMatches(text,readerSearchState.query,readerSearchState.wholeWord,readerSearchState.caseSensitive);
        const groups=hits.map(()=>[]);
        nodes.forEach(part=>{
            const fragment=document.createDocumentFragment(); let cursor=0;
            hits.forEach((hit,hitIndex)=>{
                const from=Math.max(hit.index,part.start)-part.start;
                const to=Math.min(hit.index+hit.length,part.end)-part.start;
                if(from>=to)return;
                if(from>cursor)fragment.appendChild(document.createTextNode(part.node.nodeValue.slice(cursor,from)));
                const span=document.createElement('span');
                span.className=groups[hitIndex].length?'search-match-part':'search-match';
                span.textContent=part.node.nodeValue.slice(from,to);fragment.appendChild(span);
                groups[hitIndex].push(span);cursor=to;
            });
            if(cursor<part.node.nodeValue.length)fragment.appendChild(document.createTextNode(part.node.nodeValue.slice(cursor)));
            part.node.replaceWith(fragment);
        });
        groups.forEach(parts=>{if(parts.length){parts[0].searchParts=parts;matches.push(parts[0]);}});
    });

    readerSearchState.matches = matches;
    if (!isBookWideSearchActive() && readerSearchState.currentIndex >= matches.length) readerSearchState.currentIndex = -1;
    updateSearchCount();
}

function setActiveSearchResult(index, shouldScroll = true) {
    if (isBookWideSearchActive()) {
        void setBookSearchResult(index, shouldScroll);
        return;
    }
    const matches = readerSearchState.matches;
    if (matches.length === 0) {
        readerSearchState.currentIndex = -1;
        updateSearchCount();
        return;
    }

    matches.forEach(match => (match.searchParts || [match]).forEach(part=>part.classList.remove('current-search-match')));
    readerSearchState.currentIndex = (index + matches.length) % matches.length;
    const match = matches[readerSearchState.currentIndex];
    (match.searchParts || [match]).forEach(part=>part.classList.add('current-search-match'));
    if (shouldScroll) match.scrollIntoView({ behavior: 'smooth', block: 'center' });
    updateSearchCount();
}

async function setBookSearchResult(index, shouldScroll = true) {
    const results = readerSearchState.results;
    if (!results.length) {
        readerSearchState.currentIndex = -1;
        updateSearchCount();
        return;
    }
    readerSearchState.currentIndex = (index + results.length) % results.length;
    const result = results[readerSearchState.currentIndex];
    if (String(result.chapterId) !== String(getCurrentChapterId())) {
        await switchToChapter(result.chapterId, { preserveSearch: true, skipPositionRestore: true });
    }
    applySearchHighlights();
    const paragraph = document.querySelector(`#text-display p[data-paragraph-index="${result.paragraphIndex}"]`);
    const match = paragraph ? paragraph.querySelectorAll('.search-match')[result.matchIndexInParagraph] : null;
    document.querySelectorAll('.current-search-match').forEach(element => element.classList.remove('current-search-match'));
    if (match) {
        (match.searchParts || [match]).forEach(part=>part.classList.add('current-search-match'));
        if (shouldScroll) match.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    updateSearchCount();
}

function nextSearchResult() {
    if (window.SmartReaderBilingual?.isOpen?.()) {
        window.SmartReaderBilingual.nextMatch?.();
        document.getElementById('reader-search-input')?.focus({ preventScroll: true });
        return;
    }
    if (currentArticle?.renderMode === 'pdf') {
        void window.SmartReaderPdfViewer?.nextMatch?.();
        document.getElementById('reader-search-input')?.focus({ preventScroll: true });
        return;
    }
    if ((isBookWideSearchActive() ? readerSearchState.results : readerSearchState.matches).length === 0) return;
    setActiveSearchResult(readerSearchState.currentIndex + 1);
    document.getElementById('reader-search-input')?.focus({ preventScroll: true });
}

function previousSearchResult() {
    if (window.SmartReaderBilingual?.isOpen?.()) {
        window.SmartReaderBilingual.prevMatch?.();
        document.getElementById('reader-search-input')?.focus({ preventScroll: true });
        return;
    }
    if (currentArticle?.renderMode === 'pdf') {
        void window.SmartReaderPdfViewer?.prevMatch?.();
        document.getElementById('reader-search-input')?.focus({ preventScroll: true });
        return;
    }
    if ((isBookWideSearchActive() ? readerSearchState.results : readerSearchState.matches).length === 0) return;
    const total = isBookWideSearchActive() ? readerSearchState.results.length : readerSearchState.matches.length;
    setActiveSearchResult(readerSearchState.currentIndex < 0
        ? total - 1
        : readerSearchState.currentIndex - 1);
    document.getElementById('reader-search-input')?.focus({ preventScroll: true });
}

function searchInText() {
    const input = document.getElementById('reader-search-input');
    const wholeWord = document.getElementById('search-whole-word');
    const caseSensitive = document.getElementById('search-case-sensitive');
    if (window.SmartReaderBilingual?.isOpen?.()) {
        const query = input ? input.value.trim() : '';
        readerSearchState.query = query;
        readerSearchState.wholeWord = !!wholeWord?.checked;
        readerSearchState.caseSensitive = !!caseSensitive?.checked;
        readerSearchState.articleId = currentArticle?.id || null;
        window.SmartReaderBilingual.search?.(query, {
            wholeWord: readerSearchState.wholeWord,
            caseSensitive: readerSearchState.caseSensitive
        });
        return;
    }
    if (currentArticle?.renderMode === 'pdf') {
        const query = input ? input.value.trim() : '';
        readerSearchState.query = query;
        readerSearchState.wholeWord = !!wholeWord?.checked;
        readerSearchState.caseSensitive = !!caseSensitive?.checked;
        readerSearchState.articleId = currentArticle?.id || null;
        void window.SmartReaderPdfViewer?.searchText?.(query, {
            wholeWord: readerSearchState.wholeWord,
            caseSensitive: readerSearchState.caseSensitive
        });
        return;
    }
    const position = captureReadingPosition();
    const query = input ? input.value.trim() : '';

    readerSearchState.query = query;
    readerSearchState.wholeWord = !!wholeWord?.checked;
    readerSearchState.caseSensitive = !!caseSensitive?.checked;
    readerSearchState.articleId = currentArticle?.id || null;
    readerSearchState.currentIndex = -1;
    readerSearchState.matches = [];
    readerSearchState.results = isBookWideSearchActive()
        ? buildBookSearchResults(currentArticle, query, readerSearchState.wholeWord, readerSearchState.caseSensitive)
        : [];

    renderArticleText();
    if (!query) {
        readerSearchState.results = [];
        updateSearchCount();
        restoreReadingPosition(position);
        return;
    }

    applySearchHighlights();
    readerSearchState.currentIndex = -1;
    updateSearchCount();
    restoreReadingPosition(position);
}

window.addEventListener('pagehide', flushReadingPositionSave);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushReadingPositionSave();
});

window.onload = init;

window.addEventListener('message', async event => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== 'smart-reader-extension' || data.type !== 'SMART_READER_EXTENSION_SYNC') return;
    if (!Array.isArray(data.articles) || !window.SmartReaderStorage?.mergeExternalArticlePayload) return;

    await window.SmartReaderAppReady;
    let totalAdded = 0;
    let totalMerged = 0;
    let totalMergedNotes = 0;
    data.articles.forEach(articlePayload => {
        const res = window.SmartReaderStorage.mergeExternalArticlePayload(libraryItems, articlePayload);
        totalAdded += res.addedArticles;
        totalMerged += res.mergedWords;
        totalMergedNotes += (res.mergedNotes || 0);
    });

    if (totalAdded > 0 || totalMerged > 0 || totalMergedNotes > 0) {
        await saveToDB();
        if (document.getElementById('library-section')?.style.display !== 'none') showLibrary();
        if (currentArticle) {
            rerenderReaderAtPosition(rememberReadingPosition());
            renderList(currentTab, document.getElementById('list-search')?.value || '');
        }
        const parts = [];
        if (totalMerged > 0) parts.push(`単語 ${totalMerged}件`);
        if (totalMergedNotes > 0) parts.push(`ノート ${totalMergedNotes}件`);
        const detail = parts.length ? parts.join('・') : `記事 ${totalAdded}件`;
        showSmartReaderToast(`拡張機能から ${detail} を同期しました`);
    }

    window.postMessage({
        source: 'smart-reader-app',
        type: 'SMART_READER_EXTENSION_SYNC_ACK',
        requestId: data.requestId,
        addedArticles: totalAdded,
        mergedWords: totalMerged,
        mergedNotes: totalMergedNotes
    }, window.location.origin);
});

// --- Global Vocabulary ----------------------------------------------------
// Global VocabularyはLocalForageに専用コピーを作らず、libraryItems内の
// 各article.wordsから都度作る表示用view modelだけを保持する。
function globalIdsEqual(left, right) {
    return String(left) === String(right);
}

function hasGlobalWordId(wordId) {
    return wordId !== undefined && wordId !== null && wordId !== '';
}

const VOCABULARY_PARTS_OF_SPEECH = Object.freeze(['', 'noun', 'verb', 'adjective', 'adverb', 'phrase', 'preposition', 'conjunction', 'other']);

function normalizeVocabularyTags(value) {
    const rawTags = Array.isArray(value) ? value : String(value ?? '').split(/[,、]/);
    return [...new Set(rawTags
        .flatMap(tag => String(tag ?? '').split(/[,、]/))
        .map(tag => tag.trim())
        .filter(Boolean))];
}

function normalizeVocabularyPartOfSpeech(value) {
    const partOfSpeech = String(value ?? '').trim();
    return VOCABULARY_PARTS_OF_SPEECH.includes(partOfSpeech) ? partOfSpeech : '';
}

function getVocabularyWordSurfaceText(word) {
    const surfaceText = String(word?.surfaceText || '').trim();
    if (surfaceText) return surfaceText;
    const anchorText = String(word?.anchor?.selectedText || '').trim();
    return anchorText || String(word?.word || '').trim();
}

function getVocabularyWordRuntimeMetadata(word) {
    return {
        surfaceText: getVocabularyWordSurfaceText(word),
        tags: normalizeVocabularyTags(word?.tags),
        partOfSpeech: normalizeVocabularyPartOfSpeech(word?.partOfSpeech)
    };
}

function applyChineseWordForm(word, previousWord = null, article = currentArticle) {
    const chinese = window.SmartReaderChinese;
    if (chinese?.isChinese(article)) {
        chinese.applyReading(word, previousWord, article, document.getElementById('input-word-pinyin')?.value || '');
    }
    return word;
}

function getVocabularyFormValues() {
    const canonical = String(document.getElementById('input-word-text')?.value || '').trim();
    const enteredSurfaceText = String(document.getElementById('input-word-surface-text')?.value || '').trim();
    return {
        word: canonical,
        surfaceText: enteredSurfaceText || canonical,
        meaning: String(document.getElementById('input-word-meaning')?.value || ''),
        partOfSpeech: normalizeVocabularyPartOfSpeech(document.getElementById('input-word-part-of-speech')?.value),
        tags: normalizeVocabularyTags(document.getElementById('input-word-tags')?.value),
        memo: String(document.getElementById('input-word-memo')?.value || ''),
        context: String(document.getElementById('input-word-context')?.value || '').trim()
    };
}

function getGlobalArticleTitle(article) {
    return String(article?.name || article?.title || '無題');
}

function getGlobalChapterInfo(article, word) {
    if (!word || word.chapterId === undefined || word.chapterId === null || word.chapterId === '') {
        return { id: '', title: '' };
    }

    const chapterId = word.chapterId;
    const chapters = Array.isArray(article?.chapters) ? article.chapters : [];
    const chapter = chapters.find(item => item && globalIdsEqual(item.id, chapterId));
    return {
        id: chapterId,
        title: String(chapter?.title || chapterId)
    };
}

function collectGlobalVocabulary() {
    let sequence = 0;
    const entries = [];

    allReaderArticles()
        .forEach(article => {
            const words = Array.isArray(article.words) ? article.words : [];
            words.forEach((word, sourceIndex) => {
                window.SmartReaderChinese?.normalizeLearning(word,article);
                const chapter = getGlobalChapterInfo(article, word);
                const wordId = word?.id;
                const metadata = getVocabularyWordRuntimeMetadata(word);
                const key = hasGlobalWordId(wordId)
                    ? `${String(article.id)}::id::${String(wordId)}`
                    : `${String(article.id)}::index::${String(sourceIndex)}`;
                entries.push({
                    key,
                    articleId: article.id,
                    articleTitle: getGlobalArticleTitle(article),
                    chapterId: chapter.id,
                    chapterTitle: chapter.title,
                    chapterKey: chapter.id === '' ? '' : `${String(article.id)}::${String(chapter.id)}`,
                    wordId,
                    sourceIndex,
                    word,
                    wordText: String(word?.word || ''),
                    language: window.SmartReaderChinese?.language(article) || 'en',
                    reading: window.SmartReaderChinese?.reading(word) || '',
                    surfaceText: metadata.surfaceText,
                    tags: metadata.tags,
                    partOfSpeech: metadata.partOfSpeech,
                    meaning: String(word?.meaning || ''),
                    memo: String(word?.memo || ''),
                    context: word?.context,
                    contextMeaning: word?.contextMeaning,
                    status: word?.status === 'pending' ? 'pending' : 'registered',
                    memorized: !!word?.memorized,
                    createdAt: word?.createdAt,
                    updatedAt: word?.updatedAt,
                    sourceName: String(article?.sourceName || article?.name || article?.title || ''),
                    sequence: sequence++
                });
            });
        });

    return entries;
}

function findGlobalEntry(key) {
    return globalVocabularyState.entries.find(entry => entry.key === String(key)) || null;
}

function resolveGlobalWordSourceIndex(words, wordId, sourceIndex) {
    if (!Array.isArray(words)) return -1;
    if (hasGlobalWordId(wordId)) {
        return words.findIndex(word => word && globalIdsEqual(word.id, wordId));
    }
    return Number.isInteger(sourceIndex) && words[sourceIndex] ? sourceIndex : -1;
}

function getGlobalEntrySource(entry) {
    if (!entry) return null;
    const article = allReaderArticles().find(item => globalIdsEqual(item.id, entry.articleId));
    if (!article) return null;
    ensureArticleCollections(article);

    const index = resolveGlobalWordSourceIndex(article.words, entry.wordId, entry.sourceIndex);
    if (index < 0 || !article.words[index]) return null;
    return { article, word: article.words[index], index };
}

function getGlobalCreatedTimestamp(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value instanceof Date) return value.getTime();
    if (value) {
        const parsed = Date.parse(String(value));
        if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
}

function globalVocabularyFieldMatches(value, query, exact) {
    const normalizedValue = String(value ?? '').toLocaleLowerCase();
    const normalizedQuery = String(query ?? '').toLocaleLowerCase();
    return exact ? normalizedValue === normalizedQuery : normalizedValue.includes(normalizedQuery);
}

function getFilteredGlobalVocabulary() {
    const state = globalVocabularyState;
    const query = String(state.query || '').trim();
    let entries = state.entries.filter(entry => {
        if (state.status === 'pending' && entry.status !== 'pending') return false;
        if (state.status === 'memorized' && (entry.status === 'pending' || !entry.memorized)) return false;
        if (state.status === 'unmemorized' && (entry.status === 'pending' || entry.memorized)) return false;
        if (state.tag !== 'all' && !entry.tags.includes(state.tag)) return false;
        if (state.partOfSpeech === 'unset' && entry.partOfSpeech !== '') return false;
        if (state.partOfSpeech !== 'all' && state.partOfSpeech !== 'unset' && entry.partOfSpeech !== state.partOfSpeech) return false;
        if (state.sourceId !== 'all' && String(entry.articleId) !== String(state.sourceId)) return false;
        if (state.chapterId !== 'all' && String(entry.chapterKey) !== String(state.chapterId)) return false;

        if (!query) return true;
        return [
            entry.wordText,
            entry.reading,
            entry.surfaceText,
            entry.meaning,
            entry.memo,
            entry.context,
            entry.tags.join(' '),
            entry.articleTitle,
            entry.sourceName,
            entry.chapterTitle
        ].some(value => globalVocabularyFieldMatches(value, query, state.exact));
    });

    entries.sort((left, right) => {
        if (state.sort === 'az' || state.sort === 'za') {
            const direction = state.sort === 'az' ? 1 : -1;
            const wordCompare = left.wordText.localeCompare(right.wordText, undefined, { sensitivity: 'base' });
            if (wordCompare !== 0) return wordCompare * direction;
            return left.sequence - right.sequence;
        }

        const leftTime = getGlobalCreatedTimestamp(left.createdAt);
        const rightTime = getGlobalCreatedTimestamp(right.createdAt);
        if (leftTime !== rightTime) {
            return state.sort === 'oldest' ? leftTime - rightTime : rightTime - leftTime;
        }
        // createdAtを持たないlegacy word同士も安定して並べる。
        return state.sort === 'oldest'
            ? left.sequence - right.sequence
            : right.sequence - left.sequence;
    });

    return entries;
}

function getGlobalVocabularyStatistics(entries = globalVocabularyState.entries) {
    const list = Array.isArray(entries) ? entries : [];
    return {
        total: list.length,
        unique: new Set(list.map(entry => normalizeVocabularyWord(entry.wordText)).filter(Boolean)).size,
        memorized: list.filter(entry => entry.memorized).length
    };
}

function groupGlobalVocabularyEntries(entries) {
    const groups = new Map();
    (entries || []).forEach(entry => {
        const key = window.SmartReaderChinese?.groupKey(entry.word) || normalizeVocabularyWord(entry.wordText) || `__empty__${entry.key}`;
        if (!groups.has(key)) groups.set(key, { key, wordText: entry.wordText, entries: [] });
        groups.get(key).entries.push(entry);
    });
    return Array.from(groups.values());
}

function appendGlobalVocabularyOption(select, value, label) {
    if (!select) return;
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = String(label);
    select.appendChild(option);
}

function renderGlobalVocabularyControls() {
    const state = globalVocabularyState;
    const maskSelect=document.getElementById('global-vocab-anki-target');
    window.SmartReaderChinese?.syncMaskOptions(maskSelect);
    if (maskSelect && ![...maskSelect.options].some(option=>option.value===state.ankiTarget)) state.ankiTarget=maskSelect.value;
    const sourceSelect = document.getElementById('global-vocab-source');
    const chapterSelect = document.getElementById('global-vocab-chapter');
    const tagSelect = document.getElementById('global-vocab-tag');
    const partOfSpeechSelect = document.getElementById('global-vocab-part-of-speech');
    if (!sourceSelect || !chapterSelect) return;

    const title = document.getElementById('global-vocab-title');
    const selectedArticle = state.sourceId === 'all'
        ? null
        : state.entries.find(entry => String(entry.articleId) === String(state.sourceId));
    if (title) title.textContent = selectedArticle ? `単語帳 · ${selectedArticle.articleTitle}` : '単語帳';

    const articles = [];
    state.entries.forEach(entry => {
        if (!articles.some(article => globalIdsEqual(article.id, entry.articleId))) {
            articles.push({ id: entry.articleId, title: entry.articleTitle });
        }
    });

    sourceSelect.innerHTML = '';
    const allSources = document.createElement('option');
    allSources.value = 'all';
    allSources.textContent = 'すべての記事・書籍';
    sourceSelect.appendChild(allSources);
    articles.forEach(article => {
        const option = document.createElement('option');
        option.value = String(article.id);
        option.textContent = article.title;
        sourceSelect.appendChild(option);
    });
    if (!articles.some(article => String(article.id) === String(state.sourceId))) state.sourceId = 'all';
    sourceSelect.value = String(state.sourceId);

    const tags = Array.from(new Set(state.entries.flatMap(entry => entry.tags || [])))
        .sort((left, right) => left.localeCompare(right, undefined, { sensitivity: 'base' }));
    if (tagSelect) {
        tagSelect.innerHTML = '';
        appendGlobalVocabularyOption(tagSelect, 'all', 'すべてのタグ');
        tags.forEach(tag => appendGlobalVocabularyOption(tagSelect, tag, tag));
        if (!tags.includes(state.tag)) state.tag = 'all';
        tagSelect.value = state.tag;
    }

    const partOfSpeechLabels = {
        '': '未設定',
        noun: '名詞',
        verb: '動詞',
        adjective: '形容詞',
        adverb: '副詞',
        phrase: '句・フレーズ',
        preposition: '前置詞',
        conjunction: '接続詞',
        other: 'その他'
    };
    if (partOfSpeechSelect) {
        partOfSpeechSelect.innerHTML = '';
        appendGlobalVocabularyOption(partOfSpeechSelect, 'all', 'すべての品詞');
        appendGlobalVocabularyOption(partOfSpeechSelect, 'unset', partOfSpeechLabels['']);
        VOCABULARY_PARTS_OF_SPEECH.filter(value => value !== '').forEach(value => {
            appendGlobalVocabularyOption(partOfSpeechSelect, value, partOfSpeechLabels[value] || value);
        });
        if (!VOCABULARY_PARTS_OF_SPEECH.includes(state.partOfSpeech) && !['all', 'unset'].includes(state.partOfSpeech)) state.partOfSpeech = 'all';
        partOfSpeechSelect.value = state.partOfSpeech;
    }

    const chapters = [];
    state.entries
        .filter(entry => state.sourceId === 'all' || String(entry.articleId) === String(state.sourceId))
        .forEach(entry => {
            if (!entry.chapterId) return;
            const key = String(entry.articleId) + '::' + String(entry.chapterId);
            if (!chapters.some(chapter => chapter.key === key)) {
                chapters.push({
                    key,
                    id: entry.chapterId,
                    title: entry.chapterTitle || String(entry.chapterId)
                });
            }
        });

    chapterSelect.innerHTML = '';
    const allChapters = document.createElement('option');
    allChapters.value = 'all';
    allChapters.textContent = 'すべての章';
    chapterSelect.appendChild(allChapters);
    chapters.forEach(chapter => {
        const option = document.createElement('option');
        option.value = String(chapter.key);
        option.textContent = chapter.title;
        chapterSelect.appendChild(option);
    });
    if (!chapters.some(chapter => String(chapter.key) === String(state.chapterId))) state.chapterId = 'all';
    chapterSelect.value = String(state.chapterId);
    chapterSelect.style.display = chapters.length > 0 ? '' : 'none';

    const queryInput = document.getElementById('global-vocab-search');
    const exactInput = document.getElementById('global-vocab-exact');
    const statusSelect = document.getElementById('global-vocab-status');
    const sortSelect = document.getElementById('global-vocab-sort');
    const ankiInput = document.getElementById('global-vocab-anki');
    const ankiTarget = document.getElementById('global-vocab-anki-target');
    const groupedInput = document.getElementById('global-vocab-grouped');
    if (queryInput) queryInput.value = state.query;
    if (exactInput) exactInput.checked = state.exact;
    if (statusSelect) statusSelect.value = state.status;
    if (sortSelect) sortSelect.value = state.sort;
    if (ankiInput) ankiInput.checked = state.ankiMode;
    if (ankiTarget) ankiTarget.value = state.ankiTarget;
    if (groupedInput) groupedInput.checked = state.grouped;
}

function addGlobalVocabularyDetail(container, label, value) {
    if (value === undefined || value === null || String(value) === '') return;
    const row = document.createElement('div');
    row.className = 'global-vocabulary-detail-row';
    const labelElement = document.createElement('span');
    labelElement.className = 'global-vocabulary-detail-label';
    labelElement.textContent = label;
    const valueElement = document.createElement('span');
    valueElement.className = 'global-vocabulary-detail-value';
    valueElement.textContent = String(value);
    row.append(labelElement, valueElement);
    container.appendChild(row);
}

function formatGlobalVocabularyDate(value) {
    const timestamp = getGlobalCreatedTimestamp(value);
    return timestamp > 0 ? new Date(timestamp).toLocaleDateString('ja-JP') : '';
}

function globalVocabularySelectionIntersects(element) {
    const selection = window.getSelection?.();
    if (!selection || selection.isCollapsed || !selection.toString().trim() || !selection.rangeCount) return false;
    const range = selection.getRangeAt(0);
    if (element.contains(range.commonAncestorContainer)) return true;
    try {
        return range.intersectsNode(element);
    } catch (_error) {
        return false;
    }
}

function setGlobalVocabularyContextMaskState(mask, answer, placeholder, revealed) {
    mask.classList.toggle('global-vocabulary-context-mask', !revealed);
    mask.classList.toggle('global-vocabulary-context-answer', revealed);
    mask.textContent = revealed ? answer : placeholder;
    mask.setAttribute('aria-label', revealed ? '単語を隠す' : '伏字を表示');
    mask.setAttribute('aria-pressed', String(revealed));
}

function appendGlobalVocabularyContextText(container, context, word, { interactive = false, entryKey = '' } = {}) {
    const text = String(context ?? '');
    const phrase = String(word ?? '').trim();
    if (!text) return;
    const matches = phrase
        ? getGlobalSearchMatches(text, { query: phrase, wholeWord: false, caseSensitive: false })
        : [];
    if (!phrase || !matches.length) {
        container.textContent = text;
        return;
    }
    let cursor = 0;
    matches.forEach((match, occurrenceIndex) => {
        if (match.index > cursor) container.appendChild(document.createTextNode(text.slice(cursor, match.index)));
        if (interactive) {
            const answer = text.slice(match.index, match.index + match.length);
            const placeholder = '＿'.repeat(Math.max(4, Math.min(20, Array.from(answer).length)));
            const maskKey = `${entryKey}::${occurrenceIndex}`;
            const isRevealed = globalVocabularyState.contextRevealedMaskKeys.has(maskKey);
            const mask = document.createElement('span');
            mask.setAttribute('role', 'button');
            mask.setAttribute('tabindex', '0');
            mask.dataset.contextMaskKey = maskKey;
            setGlobalVocabularyContextMaskState(mask, answer, placeholder, isRevealed);

            const toggleMask = () => {
                const shouldReveal = !globalVocabularyState.contextRevealedMaskKeys.has(maskKey);
                if (shouldReveal) globalVocabularyState.contextRevealedMaskKeys.add(maskKey);
                else globalVocabularyState.contextRevealedMaskKeys.delete(maskKey);
                setGlobalVocabularyContextMaskState(mask, answer, placeholder, shouldReveal);
            };
            mask.addEventListener('click', event => {
                event.stopPropagation();
                if (globalVocabularySelectionIntersects(mask)) return;
                toggleMask();
            });
            mask.addEventListener('keydown', event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                event.stopPropagation();
                toggleMask();
            });
            container.appendChild(mask);
        } else {
            const highlight = document.createElement('mark');
            highlight.className = 'global-vocabulary-context-highlight';
            highlight.textContent = text.slice(match.index, match.index + match.length);
            container.appendChild(highlight);
        }
        cursor = match.index + match.length;
    });
    if (cursor < text.length) container.appendChild(document.createTextNode(text.slice(cursor)));
}

function appendGlobalVocabularyContext(container, entry) {
    const context = String(entry?.context ?? '');
    if (!context.trim()) return false;

    const key = String(entry.key);
    const isAnkiModeActive = !!globalVocabularyState.ankiMode;
    const isOpen = isAnkiModeActive
        ? globalVocabularyState.contextExpandedKeys.has(key)
        : !globalVocabularyState.contextCollapsedKeys.has(key);

    const wrapper = document.createElement('div');
    wrapper.className = 'global-vocabulary-context';
    wrapper.addEventListener('click', event => event.stopPropagation());

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'global-vocabulary-context-toggle';
    toggle.textContent = isOpen ? '例文を隠す' : '例文';
    toggle.setAttribute('aria-expanded', String(isOpen));
    toggle.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        if (isAnkiModeActive) {
            if (isOpen) globalVocabularyState.contextExpandedKeys.delete(key);
            else globalVocabularyState.contextExpandedKeys.add(key);
        } else if (isOpen) {
            globalVocabularyState.contextCollapsedKeys.add(key);
        } else {
            globalVocabularyState.contextCollapsedKeys.delete(key);
        }
        renderGlobalVocabulary();
    });
    wrapper.appendChild(toggle);

    if (isOpen) {
        const panel = document.createElement('div');
        panel.className = 'global-vocabulary-context-panel';
        appendGlobalVocabularyContextText(panel, context, entry.surfaceText || entry.wordText, {
            interactive: isAnkiModeActive,
            entryKey: key
        });

        if (entry.contextMeaning) {
            const contextMeaning = document.createElement('div');
            contextMeaning.className = 'global-vocabulary-context-meaning';
            contextMeaning.textContent = `Context meaning: ${String(entry.contextMeaning)}`;
            panel.appendChild(contextMeaning);
        }

        if (isAnkiModeActive) {
            const openButton = document.createElement('button');
            openButton.type = 'button';
            openButton.className = 'small-btn global-vocabulary-context-open';
            openButton.textContent = '本文で開く';
            openButton.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                openGlobalVocabularyEntry(entry.key);
            });
            panel.appendChild(openButton);
        }
        wrapper.appendChild(panel);
    }
    container.appendChild(wrapper);
    return true;
}

function createGlobalVocabularyCard(entry, { forceExpanded = false } = {}) {
    const card = document.createElement('article');
    card.className = 'note-card compact-card global-vocabulary-card' + (entry.memorized ? ' memorized-item' : '');
    const entryKey = String(entry.key);
    if (globalVocabularyState.ankiRevealedKeys.has(entryKey)) card.classList.add('revealed');
    card.addEventListener('click', event => {
        if (event.target.closest('button, input, select, a')) return;
        if (globalVocabularyState.ankiMode) {
            if (globalVocabularyState.ankiRevealedKeys.has(entryKey)) {
                globalVocabularyState.ankiRevealedKeys.delete(entryKey);
                card.classList.remove('revealed');
            } else {
                globalVocabularyState.ankiRevealedKeys.add(entryKey);
                card.classList.add('revealed');
            }
            return;
        }
        if (forceExpanded) return;
        const opening = globalVocabularyState.expandedKey !== entry.key;
        globalVocabularyState.expandedKey = opening ? entry.key : null;
        if (opening) globalVocabularyState.contextCollapsedKeys.delete(entryKey);
        renderGlobalVocabulary();
    });

    const summary = document.createElement('div');
    summary.className = 'word-row global-vocabulary-summary';
    const left = document.createElement('div');
    left.className = 'word-left';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = entry.memorized;
    window.SmartReaderLearningTargets?.syncCheckbox(check,entry.word);
    check.title = '暗記済み';
    check.addEventListener('click', event => event.stopPropagation());
    check.addEventListener('change', event => toggleGlobalMemorized(entry.key, event));
    const speaker = document.createElement('button');
    speaker.type = 'button';
    speaker.className = 'word-audio-btn';
    speaker.setAttribute('aria-label', '発音を聞く');
    speaker.title = '発音';
    speaker.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
    speaker.addEventListener('click', event => {
        event.stopPropagation();
        speakWord(entry.wordText);
    });
    const word = document.createElement('span');
    word.className = 'word-text';
    word.textContent = entry.wordText;
    const metadata = document.createElement('span');
    metadata.className = 'global-vocabulary-card-metadata';
    if (entry.partOfSpeech) {
        const partOfSpeech = document.createElement('span');
        partOfSpeech.className = 'global-vocabulary-chip';
        partOfSpeech.textContent = getVocabularyPartOfSpeechLabel(entry.partOfSpeech);
        metadata.appendChild(partOfSpeech);
    }
    if (entry.status === 'pending') {
        const pendingBadge = document.createElement('span');
        pendingBadge.className = 'pending-badge';
        pendingBadge.textContent = '仮';
        metadata.appendChild(pendingBadge);
    }
    left.append(check, speaker, word, metadata);
    const meaning = document.createElement('div');
    meaning.className = 'meaning-right';
    meaning.textContent = entry.meaning;
    summary.append(left, meaning);
    card.appendChild(summary);
    window.SmartReaderChinese?.attachStudyControls(card, entry.word, null, async (target, learned) => {
        const source = getGlobalEntrySource(entry);
        if (!source) return;
        window.SmartReaderChinese.setLearning(source.word, target, learned, source.article);
        await saveToDB();
        globalVocabularyState.entries = collectGlobalVocabulary();
        renderGlobalVocabulary();
    });

    const isExpanded = !globalVocabularyState.ankiMode && (forceExpanded || globalVocabularyState.expandedKey === entry.key);
    if (isExpanded) {
        const details = document.createElement('div');
        details.className = 'global-vocabulary-details';
        appendGlobalVocabularyContext(details, entry);
        addGlobalVocabularyDetail(details, '出典', entry.articleTitle);
        if (entry.chapterTitle) addGlobalVocabularyDetail(details, '章', entry.chapterTitle);
        if (entry.surfaceText && entry.surfaceText !== entry.wordText) addGlobalVocabularyDetail(details, '本文での表現', entry.surfaceText);
        if (entry.partOfSpeech) addGlobalVocabularyDetail(details, '品詞', getVocabularyPartOfSpeechLabel(entry.partOfSpeech));
        if (entry.tags.length) addGlobalVocabularyDetail(details, 'タグ', entry.tags.join(', '));
        if (entry.memo) addGlobalVocabularyDetail(details, 'Memo', entry.memo);
        if (entry.contextMeaning) addGlobalVocabularyDetail(details, 'Context訳', entry.contextMeaning);
        if (entry.createdAt) addGlobalVocabularyDetail(details, '登録日', formatGlobalVocabularyDate(entry.createdAt));

        const actions = document.createElement('div');
        actions.className = 'global-vocabulary-actions';
        const editButton = document.createElement('button');
        editButton.className = 'small-btn';
        editButton.textContent = '編集';
        editButton.addEventListener('click', event => {
            event.stopPropagation();
            openGlobalVocabularyWordEditor(entry.key);
        });
        const deleteButton = document.createElement('button');
        deleteButton.className = 'small-btn del';
        deleteButton.textContent = '削除';
        deleteButton.addEventListener('click', event => {
            event.stopPropagation();
            deleteGlobalVocabularyWord(entry.key);
        });
        const openButton = document.createElement('button');
        openButton.className = 'small-btn';
        openButton.textContent = '本文で開く';
        openButton.addEventListener('click', event => {
            event.stopPropagation();
            openGlobalVocabularyEntry(entry.key);
        });
        actions.append(openButton, editButton, deleteButton);
        details.appendChild(actions);
        card.appendChild(details);
    } else if (globalVocabularyState.ankiMode) {
        appendGlobalVocabularyContext(card, entry);
    }

    return card;
}

function createGlobalVocabularyGroupCard(group) {
    const card = document.createElement('article');
    const memorized = group.entries.filter(entry => entry.memorized).length;
    const expanded = globalVocabularyState.expandedKey === `group:${group.key}`;
    card.className = 'note-card compact-card global-vocabulary-card global-vocabulary-group';
    const summary = document.createElement('div');
    summary.className = 'word-row global-vocabulary-summary';
    const word = document.createElement('span');
    word.className = 'word-text';
    word.textContent = group.wordText;
    const label = document.createElement('div');
    label.className = 'meaning-right global-vocabulary-group-count';
    const meanings = Array.from(new Set(group.entries.map(entry => entry.meaning).filter(Boolean)));
    const meaningLabel = meanings.length <= 1 ? (meanings[0] || '') : `${meanings.length} meanings`;
    label.textContent = `${meaningLabel} · × ${group.entries.length} · ${memorized}/${group.entries.length} 暗記済み`;
    summary.append(word, label);
    summary.addEventListener('click', () => {
        globalVocabularyState.expandedKey = expanded ? null : `group:${group.key}`;
        renderGlobalVocabulary();
    });
    card.appendChild(summary);
    if (!expanded) return card;

    const actions = document.createElement('div');
    actions.className = 'global-vocabulary-actions global-vocabulary-group-actions';
    const markAll = document.createElement('button');
    markAll.className = 'small-btn';
    markAll.textContent = 'すべて暗記済みにする';
    markAll.onclick = () => void setGlobalGroupMemorized(group.key, true);
    const clearAll = document.createElement('button');
    clearAll.className = 'small-btn';
    clearAll.textContent = 'すべて未暗記にする';
    clearAll.onclick = () => void setGlobalGroupMemorized(group.key, false);
    actions.append(markAll, clearAll);
    card.appendChild(actions);
    const entries = document.createElement('div');
    entries.className = 'global-vocabulary-group-entries';
    group.entries.forEach(entry => entries.appendChild(createGlobalVocabularyCard(entry, { forceExpanded: true })));
    card.appendChild(entries);
    return card;
}

function renderGlobalVocabulary() {
    const container = document.getElementById('global-vocabulary-list');
    if (!container) return;

    renderGlobalVocabularyControls();
    const entries = getFilteredGlobalVocabulary();
    const total = globalVocabularyState.entries.length;
    const count = document.getElementById('global-vocab-count');
    if (count) {
        count.textContent = entries.length === total
            ? total.toLocaleString() + ' words'
            : entries.length.toLocaleString() + ' / ' + total.toLocaleString() + ' words';
    }
    const statsTarget = document.getElementById('global-vocab-statistics');
    if (statsTarget) {
        const filteredStats = getGlobalVocabularyStatistics(entries);
        const unmemorized = Math.max(0, filteredStats.total - filteredStats.memorized);
        const countEl = document.createElement('span');
        countEl.className = 'sr-list-summary-count';
        countEl.textContent = entries.length === total
            ? `${total.toLocaleString()}語`
            : `${entries.length.toLocaleString()} / ${total.toLocaleString()}語`;
        const metaParts = [];
        if (filteredStats.unique !== filteredStats.total) {
            metaParts.push(`重複除く ${filteredStats.unique.toLocaleString()}`);
        }
        metaParts.push(`暗記済 ${filteredStats.memorized.toLocaleString()}`);
        metaParts.push(`未暗記 ${unmemorized.toLocaleString()}`);
        const metaEl = document.createElement('span');
        metaEl.className = 'sr-list-summary-meta';
        metaEl.textContent = metaParts.join(' · ');
        statsTarget.replaceChildren(countEl, metaEl);
    }

    applyAnkiMaskClass(container, globalVocabularyState.ankiMode, globalVocabularyState.ankiTarget);
    container.innerHTML = '';
    if (entries.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'global-vocabulary-empty';
        empty.textContent = total === 0 ? '登録された単語はありません。' : '条件に一致する単語はありません。';
        container.appendChild(empty);
        return;
    }
    if (globalVocabularyState.grouped) {
        groupGlobalVocabularyEntries(entries).forEach(group => container.appendChild(createGlobalVocabularyGroupCard(group)));
    } else {
        entries.forEach(entry => container.appendChild(createGlobalVocabularyCard(entry)));
    }
}

function showGlobalVocabulary() {
    flushReadingPositionSave();
    hideAllSections();
    window.SmartReaderMainNavigation?.setActiveTab?.('vocabulary');
    document.getElementById('side-panel')?.classList.remove('is-open');
    document.getElementById('add-btn').style.display = 'none';
    document.getElementById('fab-toggle').style.display = 'none';
    const section = document.getElementById('vocabulary-section');
    if (!section) return;
    section.style.display = 'block';
    globalVocabularyState.entries = collectGlobalVocabulary();
    renderGlobalVocabulary();
}

function updateGlobalVocabulary(field, value) {
    if (field === 'query') globalVocabularyState.query = String(value || '');
    if (field === 'exact') globalVocabularyState.exact = !!value;
    if (field === 'status') globalVocabularyState.status = value;
    if (field === 'tag') globalVocabularyState.tag = value || 'all';
    if (field === 'partOfSpeech') globalVocabularyState.partOfSpeech = value || 'all';
    if (field === 'sourceId') {
        globalVocabularyState.sourceId = value;
        globalVocabularyState.chapterId = 'all';
    }
    if (field === 'chapterId') globalVocabularyState.chapterId = value;
    if (field === 'sort') globalVocabularyState.sort = value;
    renderGlobalVocabulary();
}

function showGlobalVocabularyForArticle(articleId) {
    globalVocabularyState.sourceId = articleId === undefined || articleId === null ? 'all' : String(articleId);
    globalVocabularyState.chapterId = 'all';
    showGlobalVocabulary();
}

function showCurrentArticleVocabulary() {
    if (currentArticle) showGlobalVocabularyForArticle(currentArticle.id);
    else showGlobalVocabulary();
}

function toggleGlobalAnkiMode() {
    const checkbox = document.getElementById('global-vocab-anki');
    globalVocabularyState.ankiMode = !!checkbox?.checked;
    renderGlobalVocabulary();
}

function toggleGlobalVocabularyGrouping() {
    globalVocabularyState.grouped = !!document.getElementById('global-vocab-grouped')?.checked;
    globalVocabularyState.expandedKey = null;
    renderGlobalVocabulary();
}

function updateGlobalAnkiTarget(value) {
    globalVocabularyState.ankiTarget = value || 'both';
    renderGlobalVocabulary();
}

async function toggleGlobalMemorized(key, event) {
    if (event) event.stopPropagation();
    const entry = findGlobalEntry(key);
    const source = getGlobalEntrySource(entry);
    if (!source) return;
    source.word.memorized = !source.word.memorized;
    window.SmartReaderChinese?.mirrorMastery(source.word, source.article);
    await saveToDB();
    globalVocabularyState.entries = collectGlobalVocabulary();
    renderGlobalVocabulary();
}

async function setGlobalGroupMemorized(groupKey, memorized) {
    const entries = globalVocabularyState.entries.filter(entry =>
        (window.SmartReaderChinese?.groupKey(entry.word) || normalizeVocabularyWord(entry.wordText)) === groupKey);
    entries.forEach(entry => {
        const source = getGlobalEntrySource(entry);
        if (source) {
            source.word.memorized = memorized;
            window.SmartReaderChinese?.mirrorMastery(source.word, source.article);
        }
    });
    await saveToDB();
    globalVocabularyState.entries = collectGlobalVocabulary();
    renderGlobalVocabulary();
}

function openWordEditorByRef(articleId, wordId, sourceIndex = null) {
    const article = allReaderArticles().find(item => globalIdsEqual(item.id, articleId));
    if (!article) return false;
    ensureArticleCollections(article);
    const index = resolveGlobalWordSourceIndex(article.words, wordId, sourceIndex);
    const word = index >= 0 ? article.words[index] : null;
    if (!word) return false;
    globalVocabularyEditRef = {
        articleId: article.id,
        wordId: word.id,
        sourceIndex: index
    };
    editingId = word.id;
    switchModalType('word');
    const metadata = getVocabularyWordRuntimeMetadata(word);
    document.getElementById('input-word-text').value = word.word || '';
    document.getElementById('input-word-surface-text').value = metadata.surfaceText;
    document.getElementById('input-word-meaning').value = word.meaning || '';
    document.getElementById('input-word-part-of-speech').value = metadata.partOfSpeech;
    document.getElementById('input-word-tags').value = metadata.tags.join(', ');
    document.getElementById('input-word-memo').value = word.memo || '';
    document.getElementById('input-word-context').value = word.context || '';
    // The study session overlay sits above the modal's usual layer.
    document.getElementById('unified-modal-overlay')?.classList.add('study-above-session');
    showUnifiedModal();
    window.SmartReaderChinese?.syncEditor(article, word);
    return true;
}

window.SmartReaderWordEditor = { openByRef: openWordEditorByRef };

function openGlobalVocabularyWordEditor(key) {
    const entry = findGlobalEntry(key);
    const source = getGlobalEntrySource(entry);
    if (!entry || !source) return;
    openWordEditorByRef(source.article.id, source.word.id, source.index);
}

async function saveGlobalVocabularyWordFromModal() {
    const reference = globalVocabularyEditRef;
    if (!reference) return;
    const article = allReaderArticles().find(item => globalIdsEqual(item.id, reference.articleId));
    if (!article) {
        closeModal();
        return;
    }
    ensureArticleCollections(article);
    const wordIndex = resolveGlobalWordSourceIndex(article.words, reference.wordId, reference.sourceIndex);
    const oldWord = article.words[wordIndex];
    if (!oldWord) {
        closeModal();
        return;
    }

    const formValues = getVocabularyFormValues();
    formValues.status = String(formValues.meaning || '').trim() ? 'registered' : 'pending';
    const updatedWord = Object.assign({}, oldWord, formValues, { updatedAt: Date.now() });
    applyChineseWordForm(updatedWord, oldWord, article);
    article.words[wordIndex] = updatedWord;
    await saveToDB();
    closeModal();
    globalVocabularyState.entries = collectGlobalVocabulary();
    renderGlobalVocabulary();
    window.dispatchEvent(new CustomEvent('smartreader:word-edited', {
        detail: { articleId: reference.articleId, wordId: reference.wordId, sourceIndex: wordIndex }
    }));
}

async function deleteGlobalVocabularyWord(key) {
    const entry = findGlobalEntry(key);
    const source = getGlobalEntrySource(entry);
    if (!source) return;
    if (!confirm('この単語を削除しますか？')) return;
    source.article.words.splice(source.index, 1);
    await saveToDB();
    globalVocabularyState.expandedKey = null;
    globalVocabularyState.entries = collectGlobalVocabulary();
    renderGlobalVocabulary();
}

function getGlobalWordPosition(word) {
    if (!word) return null;
    if (word.position && typeof word.position === 'object') return word.position;
    if (word.readingPosition && typeof word.readingPosition === 'object') return word.readingPosition;
    if (Number.isInteger(word.paragraphIndex)) {
        return {
            paragraphIndex: word.paragraphIndex,
            paragraphOffset: Number.isFinite(word.paragraphOffset) ? word.paragraphOffset : 0,
            scrollRatio: Number.isFinite(word.scrollRatio) ? word.scrollRatio : 0
        };
    }
    return null;
}

function findAnchorInParagraphs(paragraphs, anchor, context = '') {
    const list = Array.isArray(paragraphs) ? paragraphs.map(value => String(value ?? '')) : [];
    const selectedText = String(anchor?.selectedText || '').trim();
    const paragraphIndex = Number.isInteger(anchor?.paragraphIndex) ? anchor.paragraphIndex : -1;
    const textOffset = Number.isFinite(anchor?.textOffset) ? anchor.textOffset : -1;
    const tryParagraph = (index, source) => {
        const paragraph = list[index];
        if (paragraph === undefined) return null;
        if (selectedText && textOffset >= 0 && paragraph.slice(textOffset, textOffset + selectedText.length) === selectedText) {
            return { paragraphIndex: index, textOffset, length: selectedText.length, source };
        }
        if (selectedText) {
            const indexInParagraph = paragraph.indexOf(selectedText);
            if (indexInParagraph >= 0) return { paragraphIndex: index, textOffset: indexInParagraph, length: selectedText.length, source: `${source}-text` };
        }
        return null;
    };
    if (paragraphIndex >= 0) {
        const exact = tryParagraph(paragraphIndex, 'anchor');
        if (exact) return exact;
    }
    const needle = String(context || '').trim();
    if (needle) {
        for (let index = 0; index < list.length; index += 1) {
            const offset = list[index].indexOf(needle);
            if (offset >= 0) return { paragraphIndex: index, textOffset: offset, length: needle.length, source: 'context' };
        }
    }
    if (anchor?.prefix || anchor?.suffix) {
        for (let index = 0; index < list.length; index += 1) {
            const prefixIndex = anchor.prefix ? list[index].indexOf(anchor.prefix) : 0;
            const suffixIndex = anchor.suffix ? list[index].indexOf(anchor.suffix, Math.max(0, prefixIndex)) : -1;
            if (prefixIndex >= 0 && (suffixIndex >= 0 || !anchor.suffix)) {
                return { paragraphIndex: index, textOffset: prefixIndex + String(anchor.prefix || '').length, length: selectedText.length, source: 'surrounding-text' };
            }
        }
    }
    if (paragraphIndex >= 0 && list[paragraphIndex] !== undefined && textOffset >= 0) {
        return { paragraphIndex, textOffset: Math.min(textOffset, list[paragraphIndex].length), length: selectedText.length, source: 'paragraph-offset' };
    }
    return null;
}

function flashReaderAnchor(resolution, word) {
    const display = document.getElementById('text-display');
    const paragraph = display?.querySelector(`p[data-paragraph-index="${resolution.paragraphIndex}"]`);
    if (!paragraph) return false;
    paragraph.classList.add('temporary-reader-anchor');
    const wordTarget = Array.from(paragraph.querySelectorAll('[data-jump-id]')).find(element =>
        globalIdsEqual(element.dataset.jumpId, word.id) && element.dataset.type === 'word');
    if (wordTarget) wordTarget.classList.add('temporary-reader-highlight');
    paragraph.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
        paragraph.classList.remove('temporary-reader-anchor');
        wordTarget?.classList.remove('temporary-reader-highlight');
    }, 2500);
    return true;
}

function openGlobalVocabularyEntry(key) {
    const entry = findGlobalEntry(key);
    const source = getGlobalEntrySource(entry);
    if (!entry || !source) return;

    openArticle(entry.articleId);
    setTimeout(async () => {
        if (!currentArticle || !globalIdsEqual(currentArticle.id, entry.articleId)) return;
        if (currentArticle.renderMode === 'pdf' && source.word?.anchor?.page && window.SmartReaderPdfViewer?.jumpToAnchor) {
            await window.SmartReaderPdfViewer.jumpToAnchor(source.word.anchor.page, source.word.id, 'word');
            return;
        }
        if (entry.chapterId && hasStoredChapters(currentArticle) && typeof switchToChapter === 'function') {
            await switchToChapter(entry.chapterId);
        }

        const paragraphs = getReaderParagraphs(getCurrentChapterContent());
        const anchor = source.word.anchor && typeof source.word.anchor === 'object'
            ? { ...source.word.anchor, selectedText: source.word.anchor.selectedText || entry.surfaceText || entry.wordText }
            : { selectedText: entry.surfaceText || entry.wordText };
        const resolution = findAnchorInParagraphs(paragraphs, anchor, source.word.context);
        if (resolution && flashReaderAnchor(resolution, source.word)) return;

        const position = getGlobalWordPosition(source.word);
        if (position) restoreReadingPosition(position);

        const display = document.getElementById('text-display');
        const target = display
            ? Array.from(display.querySelectorAll('.word-highlight')).find(element =>
                (hasGlobalWordId(source.word.id) && globalIdsEqual(element.dataset.jumpId, source.word.id)) ||
                Number.parseInt(element.dataset.wordIndex, 10) === source.index)
            : null;
        if (target) {
            target.classList.add('temporary-reader-highlight');
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => target.classList.remove('temporary-reader-highlight'), 2500);
        }
    }, 120);
}

function globalCsvValue(value) {
    const text = String(value ?? '');
    return '"' + text.replace(/"/g, '""') + '"';
}

function downloadGlobalVocabularyCsv(csv, filename) {
    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csv], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}

function exportGlobalVocabularyCSV() {
    const entries = collectGlobalVocabulary();
    if (entries.length === 0) {
        alert('データなし');
        return;
    }
    const header = ['Word', 'SurfaceText', 'Meaning', 'PartOfSpeech', 'Tags', 'Memo', 'Context', 'Article', 'Chapter', 'Memorized', 'CreatedAt', 'UpdatedAt', 'Language', 'Reading', 'PinyinLearned','MeaningLearned','ReadingSystem','ReadingLearned'];
    const rows = entries.map(entry => [
        entry.wordText,
        entry.surfaceText,
        entry.meaning,
        entry.partOfSpeech,
        entry.tags.join(', '),
        entry.memo,
        entry.context || '',
        entry.articleTitle,
        entry.chapterTitle,
        entry.memorized ? 'true' : 'false',
        entry.createdAt || '',
        entry.updatedAt || '',
        entry.language || 'en',
        entry.reading || '',
        window.SmartReaderChinese?.isChinese() && entry.reading ? String(!!window.SmartReaderChinese.learning(entry.word).pinyin) : '',
        window.SmartReaderChinese?.isChinese() ? String(!!window.SmartReaderChinese.learning(entry.word).meaning) : '',
        window.SmartReaderChinese?.isChinese() && entry.reading ? 'pinyin' : '',
        window.SmartReaderChinese?.isChinese() ? String(!!window.SmartReaderChinese.learning(entry.word).pinyin) : ''
    ]);
    const csv = [header, ...rows].map(row => row.map(globalCsvValue).join(',')).join('\r\n') + '\r\n';
    downloadGlobalVocabularyCsv(csv, 'global-vocabulary.csv');
}

// --- Global Problems ------------------------------------------------------
// Global ProblemsはLocalForageに専用コピーを作らず、各article.questionsから
// 画面表示用のruntime entryを毎回構築する。
function hasGlobalProblemId(questionId) {
    return questionId !== undefined && questionId !== null && questionId !== '';
}

function getGlobalProblemChapterInfo(article, question) {
    const chapter = getGlobalChapterInfo(article, question);
    if (chapter.id !== '') return chapter;
    if (!hasStoredChapters(article)) return { id: 'legacy-main', title: '本文' };
    const firstChapter = getArticleChapters(article)[0];
    if (firstChapter) return { id: firstChapter.id, title: firstChapter.title };
    return chapter;
}

function collectGlobalProblems() {
    let sequence = 0;
    const entries = [];
    allReaderArticles()
        .forEach(article => {
            const questions = Array.isArray(article.questions) ? article.questions : [];
            questions.forEach((question, sourceIndex) => {
                if (!question || typeof question !== 'object') return;
                const metadata = getQuestionRuntimeMetadata(question);
                const chapter = getGlobalProblemChapterInfo(article, question);
                const questionId = question.id;
                const key = hasGlobalProblemId(questionId)
                    ? `${String(article.id)}::id::${String(questionId)}`
                    : `${String(article.id)}::index::${String(sourceIndex)}`;
                entries.push({
                    key,
                    articleId: article.id,
                    articleTitle: getGlobalArticleTitle(article),
                    chapterId: chapter.id,
                    chapterTitle: chapter.title,
                    chapterKey: chapter.id === '' ? '' : `${String(article.id)}::${String(chapter.id)}`,
                    questionId,
                    sourceIndex,
                    selectedText: String(question.selectedText || question.anchor?.selectedText || ''),
                    question: String(question.question || ''),
                    answer: String(question.answer || ''),
                    explanation: String(question.explanation || ''),
                    memo: String(question.memo || ''),
                    questionType: metadata.questionType,
                    tags: metadata.tags,
                    difficulty: metadata.difficulty,
                    needsReview: metadata.needsReview,
                    attempts: metadata.attempts,
                    createdAt: question.createdAt,
                    updatedAt: question.updatedAt ?? question.createdAt ?? null,
                    sequence: sequence++
                });
            });
        });
    return entries;
}

function findGlobalProblemEntry(key) {
    return globalProblemsState.entries.find(entry => entry.key === String(key)) || null;
}

function resolveGlobalProblemSourceIndex(questions, questionId, sourceIndex) {
    if (!Array.isArray(questions)) return -1;
    if (hasGlobalProblemId(questionId)) {
        return questions.findIndex(question => question && globalIdsEqual(question.id, questionId));
    }
    return Number.isInteger(sourceIndex) && questions[sourceIndex] ? sourceIndex : -1;
}

function getGlobalProblemEntrySource(entry) {
    if (!entry) return null;
    const article = allReaderArticles().find(item => globalIdsEqual(item.id, entry.articleId));
    if (!article) return null;
    ensureArticleCollections(article);
    const index = resolveGlobalProblemSourceIndex(article.questions, entry.questionId, entry.sourceIndex);
    if (index < 0 || !article.questions[index]) return null;
    return { article, question: article.questions[index], index };
}

function getGlobalProblemAttemptSummary(attempts) {
    const list = Array.isArray(attempts) ? attempts : [];
    let correctCount = 0;
    let incorrectCount = 0;
    let partialCount = 0;
    let latestAttempt = null;
    let latestTimestamp = -1;
    list.forEach((attempt, index) => {
        if (attempt?.result === 'correct') correctCount += 1;
        if (attempt?.result === 'incorrect') incorrectCount += 1;
        if (attempt?.result === 'partial') partialCount += 1;
        const timestamp = getGlobalCreatedTimestamp(attempt?.answeredAt);
        if (timestamp > latestTimestamp || (timestamp === latestTimestamp && latestAttempt === null)) {
            latestTimestamp = timestamp;
            latestAttempt = attempt;
        } else if (timestamp === latestTimestamp && latestAttempt !== null) {
            // 同時刻の履歴は配列後方を最新として扱う。
            const latestIndex = list.indexOf(latestAttempt);
            if (index > latestIndex) latestAttempt = attempt;
        }
    });
    const gradedCount = correctCount + incorrectCount + partialCount;
    return {
        attemptCount: list.length,
        correctCount,
        incorrectCount,
        gradedCount,
        accuracy: gradedCount > 0 ? correctCount / gradedCount : null,
        latestAttempt,
        lastAnsweredAt: latestAttempt?.answeredAt ?? null
    };
}

function getGlobalProblemAttemptMark(attempt) {
    return formatQuestionAttemptResult(attempt?.result);
}

function formatGlobalProblemAccuracy(summary) {
    return summary.accuracy === null ? '未挑戦' : `${Math.round(summary.accuracy * 100)}%`;
}

function getFilteredGlobalProblems() {
    const state = globalProblemsState;
    const query = String(state.query || '').trim().toLocaleLowerCase();
    let entries = state.entries.filter(entry => {
        const summary = getGlobalProblemAttemptSummary(entry.attempts);
        if (state.status === 'unattempted' && summary.attemptCount !== 0) return false;
        if (state.status === 'answered' && summary.attemptCount === 0) return false;
        if (state.status === 'latestCorrect' && summary.latestAttempt?.result !== 'correct') return false;
        if (state.status === 'latestIncorrect' && summary.latestAttempt?.result !== 'incorrect') return false;
        if (state.status === 'everIncorrect' && summary.incorrectCount === 0) return false;
        if (state.status === 'needsReview' && !entry.needsReview) return false;
        if (state.questionType !== 'all' && entry.questionType !== state.questionType) return false;
        if (state.tag !== 'all' && !entry.tags.includes(state.tag)) return false;
        if (state.sourceId !== 'all' && String(entry.articleId) !== String(state.sourceId)) return false;
        if (state.chapterId !== 'all' && entry.chapterKey !== state.chapterId) return false;
        if (state.difficulty === 'unset' && entry.difficulty !== null) return false;
        if (state.difficulty !== 'all' && state.difficulty !== 'unset' && String(entry.difficulty) !== String(state.difficulty)) return false;
        if (!query) return true;
        return [
            entry.selectedText,
            entry.question,
            entry.answer,
            entry.explanation,
            entry.memo,
            ...entry.tags,
            entry.articleTitle,
            entry.chapterTitle
        ].some(value => String(value ?? '').toLocaleLowerCase().includes(query));
    });

    const createdTimestamp = entry => getGlobalCreatedTimestamp(entry.createdAt);
    const recentTimestamp = entry => getGlobalProblemAttemptSummary(entry.attempts).lastAnsweredAt
        ? getGlobalCreatedTimestamp(getGlobalProblemAttemptSummary(entry.attempts).lastAnsweredAt)
        : 0;
    entries.sort((left, right) => {
        const leftCreated = createdTimestamp(left);
        const rightCreated = createdTimestamp(right);
        if (state.sort === 'oldest') return leftCreated - rightCreated || left.sequence - right.sequence;
        if (state.sort === 'recentAnswered') {
            const leftAnswered = recentTimestamp(left);
            const rightAnswered = recentTimestamp(right);
            if (leftAnswered === 0 && rightAnswered !== 0) return 1;
            if (leftAnswered !== 0 && rightAnswered === 0) return -1;
            return rightAnswered - leftAnswered || rightCreated - leftCreated || left.sequence - right.sequence;
        }
        if (state.sort === 'mostIncorrect') {
            const leftIncorrect = getGlobalProblemAttemptSummary(left.attempts).incorrectCount;
            const rightIncorrect = getGlobalProblemAttemptSummary(right.attempts).incorrectCount;
            return rightIncorrect - leftIncorrect || rightCreated - leftCreated || left.sequence - right.sequence;
        }
        if (state.sort === 'lowestAccuracy') {
            const leftAccuracy = getGlobalProblemAttemptSummary(left.attempts).accuracy;
            const rightAccuracy = getGlobalProblemAttemptSummary(right.attempts).accuracy;
            if (leftAccuracy === null && rightAccuracy !== null) return 1;
            if (leftAccuracy !== null && rightAccuracy === null) return -1;
            return (leftAccuracy ?? 0) - (rightAccuracy ?? 0) || rightCreated - leftCreated || left.sequence - right.sequence;
        }
        return rightCreated - leftCreated || left.sequence - right.sequence;
    });
    return entries;
}

function getGlobalProblemsStatistics(entries = globalProblemsState.entries) {
    const statistics = { total: entries.length, unattempted: 0, latestCorrect: 0, latestIncorrect: 0, needsReview: 0 };
    entries.forEach(entry => {
        const summary = getGlobalProblemAttemptSummary(entry.attempts);
        if (summary.attemptCount === 0) statistics.unattempted += 1;
        if (summary.latestAttempt?.result === 'correct') statistics.latestCorrect += 1;
        if (summary.latestAttempt?.result === 'incorrect') statistics.latestIncorrect += 1;
        if (entry.needsReview) statistics.needsReview += 1;
    });
    return statistics;
}

function appendGlobalProblemOption(select, value, label) {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = label;
    select.appendChild(option);
}

function renderGlobalProblemsControls() {
    const state = globalProblemsState;
    const tagSelect = document.getElementById('global-problems-tag');
    const sourceSelect = document.getElementById('global-problems-source');
    const chapterSelect = document.getElementById('global-problems-chapter');
    if (!tagSelect || !sourceSelect || !chapterSelect) return;

    tagSelect.innerHTML = '';
    appendGlobalProblemOption(tagSelect, 'all', 'すべてのタグ');
    const tags = Array.from(new Set(state.entries.flatMap(entry => entry.tags))).sort((left, right) => left.localeCompare(right, 'ja'));
    tags.forEach(tag => appendGlobalProblemOption(tagSelect, tag, tag));
    if (!tags.includes(state.tag)) state.tag = 'all';
    tagSelect.value = state.tag;

    sourceSelect.innerHTML = '';
    appendGlobalProblemOption(sourceSelect, 'all', 'すべての出典');
    const articles = allReaderArticles();
    articles.forEach(article => appendGlobalProblemOption(sourceSelect, article.id, getGlobalArticleTitle(article)));
    if (!articles.some(article => String(article.id) === String(state.sourceId))) state.sourceId = 'all';
    sourceSelect.value = String(state.sourceId);

    chapterSelect.innerHTML = '';
    appendGlobalProblemOption(chapterSelect, 'all', 'すべての章');
    const chapters = [];
    articles
        .filter(article => state.sourceId === 'all' || String(article.id) === String(state.sourceId))
        .forEach(article => getArticleChapters(article).forEach(chapter => {
            const chapterKey = `${String(article.id)}::${String(chapter.id)}`;
            if (!chapters.some(item => item.key === chapterKey)) chapters.push({ key: chapterKey, title: `${getGlobalArticleTitle(article)} / ${chapter.title}` });
        }));
    chapters.forEach(chapter => appendGlobalProblemOption(chapterSelect, chapter.key, chapter.title));
    if (!chapters.some(chapter => chapter.key === state.chapterId)) state.chapterId = 'all';
    chapterSelect.value = state.chapterId;

    const query = document.getElementById('global-problems-search');
    const status = document.getElementById('global-problems-status');
    const type = document.getElementById('global-problems-type');
    const difficulty = document.getElementById('global-problems-difficulty');
    const sort = document.getElementById('global-problems-sort');
    if (query) query.value = state.query;
    if (status) status.value = state.status;
    if (type) type.value = state.questionType;
    if (difficulty) difficulty.value = state.difficulty;
    if (sort) sort.value = state.sort;
}

function appendGlobalProblemDetail(container, label, value) {
    const row = document.createElement('div');
    row.className = 'global-problem-detail-row';
    const labelElement = document.createElement('span');
    labelElement.className = 'global-problem-detail-label';
    labelElement.textContent = label;
    const valueElement = document.createElement('span');
    valueElement.className = 'global-problem-detail-value';
    valueElement.textContent = String(value ?? '');
    row.append(labelElement, valueElement);
    container.appendChild(row);
}

function getVocabularyPartOfSpeechLabel(value) {
    const labels = {
        noun: '名詞',
        verb: '動詞',
        adjective: '形容詞',
        adverb: '副詞',
        phrase: '句・フレーズ',
        preposition: '前置詞',
        conjunction: '接続詞',
        other: 'その他'
    };
    return labels[value] || '';
}

function createGlobalProblemReveal(container, entry, field, label, stateSet) {
    const group = document.createElement('div');
    group.className = 'global-problem-reveal-group';
    const button = document.createElement('button');
    button.type = 'button';
    const value = document.createElement('div');
    value.className = 'global-problem-hidden-value';
    const revealed = stateSet.has(entry.key);
    button.textContent = revealed ? `${label}を隠す` : `${label}を見る`;
    value.textContent = entry[field];
    value.hidden = !revealed;
    button.onclick = event => {
        event.stopPropagation();
        if (stateSet.has(entry.key)) stateSet.delete(entry.key);
        else stateSet.add(entry.key);
        renderGlobalProblems();
    };
    group.append(button, value);
    container.appendChild(group);
}

function createGlobalProblemHistory(container, entry, summary) {
    const historyButton = document.createElement('button');
    historyButton.type = 'button';
    historyButton.className = 'small-btn';
    const expanded = globalProblemsState.historyExpandedKeys.has(entry.key);
    historyButton.textContent = expanded ? '履歴を隠す' : `履歴を見る（${summary.attemptCount}回）`;
    historyButton.onclick = event => {
        event.stopPropagation();
        if (expanded) globalProblemsState.historyExpandedKeys.delete(entry.key);
        else globalProblemsState.historyExpandedKeys.add(entry.key);
        renderGlobalProblems();
    };
    container.appendChild(historyButton);
    if (!expanded) return;

    const history = document.createElement('div');
    history.className = 'global-problem-history';
    const attempts = [...entry.attempts].sort((left, right) => getGlobalCreatedTimestamp(right?.answeredAt) - getGlobalCreatedTimestamp(left?.answeredAt));
    attempts.forEach(attempt => {
        const item = document.createElement('div');
        item.className = 'global-problem-history-item';
        const result = document.createElement('strong');
        result.textContent = `${formatGlobalVocabularyDate(attempt?.answeredAt) || '日時不明'} ${getGlobalProblemAttemptMark(attempt)}`;
        const answer = document.createElement('span');
        answer.textContent = `自分の回答：${String(attempt?.userAnswer || '（未入力）')}`;
        item.append(result, answer);
        history.appendChild(item);
    });
    container.appendChild(history);
}

function createGlobalProblemCard(entry) {
    const summary = getGlobalProblemAttemptSummary(entry.attempts);
    const card = document.createElement('article');
    const expanded = globalProblemsState.expandedKey === entry.key;
    card.className = `global-problem-card${expanded ? ' is-expanded' : ''}`;
    card.setAttribute('aria-expanded', String(expanded));
    card.addEventListener('click', event => {
        if (event.target.closest('button, input, select, textarea, a')) return;
        globalProblemsState.expandedKey = expanded ? null : entry.key;
        renderGlobalProblems();
    });

    const meta = document.createElement('div');
    meta.className = 'global-problem-meta';
    const type = document.createElement('span');
    type.className = 'global-problem-chip';
    type.textContent = getQuestionTypeLabel(entry.questionType);
    meta.appendChild(type);
    entry.tags.forEach(tag => {
        const tagElement = document.createElement('span');
        tagElement.className = 'global-problem-chip';
        tagElement.textContent = `#${tag}`;
        meta.appendChild(tagElement);
    });
    const reviewButton = document.createElement('button');
    reviewButton.type = 'button';
    reviewButton.className = 'global-problem-review';
    reviewButton.textContent = entry.needsReview ? '★ 要復習' : '☆ 要復習';
    reviewButton.title = entry.needsReview ? '要復習を解除' : '要復習にする';
    reviewButton.onclick = event => void toggleGlobalProblemNeedsReview(entry.key, event);
    meta.appendChild(reviewButton);
    card.appendChild(meta);

    const selected = document.createElement('div');
    selected.className = 'global-problem-selected';
    selected.textContent = entry.selectedText || '選択テキストなし';
    card.appendChild(selected);
    const question = document.createElement('div');
    question.className = 'global-problem-question';
    question.textContent = entry.question || '問題文なし';
    card.appendChild(question);

    const source = document.createElement('div');
    source.className = 'global-problem-source';
    source.textContent = `${entry.articleTitle}${entry.chapterTitle ? ` / ${entry.chapterTitle}` : ''}`;
    card.appendChild(source);

    const progress = document.createElement('div');
    progress.className = 'global-problem-progress';
    progress.textContent = `${summary.attemptCount}回 | ○${summary.correctCount} ×${summary.incorrectCount} | ${formatGlobalProblemAccuracy(summary)} | 最新 ${summary.latestAttempt ? getGlobalProblemAttemptMark(summary.latestAttempt) : '－'}${summary.lastAnsweredAt ? ` ${formatGlobalVocabularyDate(summary.lastAnsweredAt)}` : ''}`;
    card.appendChild(progress);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'global-problem-expand-toggle';
    toggle.textContent = expanded ? '詳細を隠す' : '詳細を見る';
    toggle.onclick = event => {
        event.stopPropagation();
        globalProblemsState.expandedKey = expanded ? null : entry.key;
        renderGlobalProblems();
    };
    card.appendChild(toggle);

    if (!expanded) return card;

    const details = document.createElement('div');
    details.className = 'global-problem-details';
    appendGlobalProblemDetail(details, '問題種類', getQuestionTypeLabel(entry.questionType));
    appendGlobalProblemDetail(details, 'タグ', entry.tags.join(', '));
    appendGlobalProblemDetail(details, '難易度', entry.difficulty === null ? '未設定' : entry.difficulty);
    appendGlobalProblemDetail(details, '選択範囲', entry.selectedText);
    createGlobalProblemReveal(details, entry, 'answer', '回答', globalProblemsState.answerExpandedKeys);
    createGlobalProblemReveal(details, entry, 'explanation', '解説', globalProblemsState.explanationExpandedKeys);
    createGlobalProblemReveal(details, entry, 'memo', 'メモ', globalProblemsState.memoExpandedKeys);
    createGlobalProblemHistory(details, entry, summary);

    const actions = document.createElement('div');
    actions.className = 'global-problem-actions';
    const openButton = document.createElement('button');
    openButton.type = 'button';
    openButton.className = 'small-btn';
    openButton.textContent = '本文で開く';
    openButton.onclick = event => {
        event.stopPropagation();
        openGlobalProblemEntry(entry.key);
    };
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'small-btn';
    editButton.textContent = '編集';
    editButton.onclick = event => {
        event.stopPropagation();
        openGlobalProblemEditor(entry.key);
    };
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'small-btn del';
    deleteButton.textContent = '削除';
    deleteButton.onclick = event => {
        event.stopPropagation();
        void deleteGlobalProblem(entry.key);
    };
    actions.append(openButton, editButton, deleteButton);
    details.appendChild(actions);
    card.appendChild(details);
    return card;
}

function renderGlobalProblems() {
    const container = document.getElementById('global-problems-list');
    if (!container) return;
    renderGlobalProblemsControls();
    const entries = getFilteredGlobalProblems();
    const total = globalProblemsState.entries.length;
    const count = document.getElementById('global-problems-count');
    if (count) count.textContent = entries.length === total ? `${total.toLocaleString()} problems` : `${entries.length.toLocaleString()} / ${total.toLocaleString()} problems`;
    const statistics = getGlobalProblemsStatistics(entries);
    const statisticsTarget = document.getElementById('global-problems-statistics');
    if (statisticsTarget) {
        const countEl = document.createElement('span');
        countEl.className = 'sr-list-summary-count';
        countEl.textContent = entries.length === total
            ? `${total.toLocaleString()}問`
            : `${entries.length.toLocaleString()} / ${total.toLocaleString()}問`;
        const metaEl = document.createElement('span');
        metaEl.className = 'sr-list-summary-meta';
        metaEl.textContent = `未挑戦 ${statistics.unattempted} · ○${statistics.latestCorrect} ×${statistics.latestIncorrect} · 要復習 ${statistics.needsReview}`;
        statisticsTarget.replaceChildren(countEl, metaEl);
    }
    container.innerHTML = '';
    if (entries.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'global-problems-empty';
        empty.textContent = total === 0 ? '登録された問題はありません。' : '条件に一致する問題はありません。';
        container.appendChild(empty);
        return;
    }
    entries.forEach(entry => container.appendChild(createGlobalProblemCard(entry)));
}

function showGlobalProblems() {
    flushReadingPositionSave();
    hideAllSections();
    window.SmartReaderMainNavigation?.setActiveTab?.('problems');
    document.getElementById('side-panel')?.classList.remove('is-open');
    document.getElementById('add-btn').style.display = 'none';
    document.getElementById('fab-toggle').style.display = 'none';
    const section = document.getElementById('problems-section');
    if (!section) return;
    section.style.display = 'block';
    globalProblemsState.entries = collectGlobalProblems();
    renderGlobalProblems();
}

function updateGlobalProblems(field, value) {
    if (field === 'query') globalProblemsState.query = String(value || '');
    if (field === 'status') globalProblemsState.status = value;
    if (field === 'questionType') globalProblemsState.questionType = value;
    if (field === 'tag') globalProblemsState.tag = value;
    if (field === 'sourceId') {
        globalProblemsState.sourceId = value;
        globalProblemsState.chapterId = 'all';
    }
    if (field === 'chapterId') globalProblemsState.chapterId = value;
    if (field === 'difficulty') globalProblemsState.difficulty = value;
    if (field === 'sort') globalProblemsState.sort = value;
    renderGlobalProblems();
}

async function toggleGlobalProblemNeedsReview(key, event) {
    event?.stopPropagation();
    const entry = findGlobalProblemEntry(key);
    const source = getGlobalProblemEntrySource(entry);
    if (!source) return;
    source.question.needsReview = !getQuestionRuntimeMetadata(source.question).needsReview;
    source.question.updatedAt = Date.now();
    await saveToDB();
    globalProblemsState.entries = collectGlobalProblems();
    renderGlobalProblems();
}

function openGlobalProblemEditor(key) {
    const entry = findGlobalProblemEntry(key);
    const source = getGlobalProblemEntrySource(entry);
    if (!entry || !source) return;
    globalVocabularyEditRef = null;
    globalProblemEditRef = {
        articleId: source.article.id,
        questionId: entry.questionId,
        sourceIndex: entry.sourceIndex
    };
    editingId = source.question.id;
    editingSourceIndex = source.index;
    switchModalType('question');
    setQuestionFormValues(source.question);
    showUnifiedModal();
}

async function deleteGlobalProblem(key) {
    const entry = findGlobalProblemEntry(key);
    const source = getGlobalProblemEntrySource(entry);
    if (!source || !confirm('この問題を削除しますか？本文は削除されません。')) return;
    source.article.questions.splice(source.index, 1);
    await saveToDB();
    globalProblemsState.expandedKey = null;
    globalProblemsState.historyExpandedKeys.delete(key);
    globalProblemsState.answerExpandedKeys.delete(key);
    globalProblemsState.explanationExpandedKeys.delete(key);
    globalProblemsState.memoExpandedKeys.delete(key);
    globalProblemsState.entries = collectGlobalProblems();
    renderGlobalProblems();
}

function flashGlobalProblemAnchor(resolution, question) {
    const display = document.getElementById('text-display');
    const paragraph = display?.querySelector(`p[data-paragraph-index="${resolution.paragraphIndex}"]`);
    if (!paragraph) return false;
    paragraph.classList.add('temporary-reader-anchor');
    const questionId = question?.id;
    const target = Array.from(paragraph.querySelectorAll('[data-question-id]')).find(element =>
        String(element.dataset.questionId) === String(questionId));
    const highlight = target || paragraph;
    highlight.classList.add('temporary-reader-highlight');
    paragraph.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
        paragraph.classList.remove('temporary-reader-anchor');
        highlight.classList.remove('temporary-reader-highlight');
    }, 2500);
    return true;
}

function openGlobalProblemEntry(key) {
    const entry = findGlobalProblemEntry(key);
    const source = getGlobalProblemEntrySource(entry);
    if (!entry || !source) return;
    openArticle(entry.articleId);
    setTimeout(async () => {
        if (!currentArticle || !globalIdsEqual(currentArticle.id, entry.articleId)) return;
        if (currentArticle.renderMode === 'pdf' && source.question?.anchor?.page && window.SmartReaderPdfViewer?.jumpToAnchor) {
            await window.SmartReaderPdfViewer.jumpToAnchor(source.question.anchor.page, source.question.id, 'question');
            return;
        }
        if (entry.chapterId && entry.chapterId !== 'legacy-main' && hasStoredChapters(currentArticle)) await switchToChapter(entry.chapterId);
        const paragraphs = getReaderParagraphs(getCurrentChapterContent());
        const anchor = source.question.anchor && typeof source.question.anchor === 'object'
            ? { ...source.question.anchor, selectedText: source.question.anchor.selectedText || entry.selectedText }
            : { selectedText: entry.selectedText };
        const resolution = findAnchorInParagraphs(paragraphs, anchor, source.question.context);
        if (resolution && flashGlobalProblemAnchor(resolution, source.question)) return;
        const position = getGlobalWordPosition(source.question);
        if (position) restoreReadingPosition(position);
        const display = document.getElementById('text-display');
        const target = display
            ? Array.from(display.querySelectorAll('[data-question-id]')).find(element => String(element.dataset.questionId) === String(entry.questionId))
            : null;
        if (target) {
            target.classList.add('temporary-reader-highlight');
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => target.classList.remove('temporary-reader-highlight'), 2500);
        }
    }, 120);
}

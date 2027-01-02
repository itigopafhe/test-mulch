const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const style = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const polish = fs.readFileSync(path.join(root, 'library-toolbar-polish.css'), 'utf8');
const readerLayout = fs.readFileSync(path.join(root, 'reader-layout.css'), 'utf8');
const workspaceUi = fs.readFileSync(path.join(root, 'workspace-ui.js'), 'utf8');
const settingsHub = fs.readFileSync(path.join(root, 'settings-hub.js'), 'utf8');
const mainNav = fs.readFileSync(path.join(root, 'main-navigation.js'), 'utf8');
const studyCenter = fs.readFileSync(path.join(root, 'study-center.js'), 'utf8');
const learningUi = fs.readFileSync(path.join(root, 'learning-ui.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('Slim home header uses Smart Reader | workspace button, PC nav/search/add, and mobile search toggle', () => {
  assert.match(index, /<h1 id="app-title">Smart Reader<\/h1>/);
  assert.match(index, /class="header-brand-divider"/);
  assert.match(index, /id="header-workspace-btn"[^>]*window\.SmartReaderSettingsHub\?\.openWorkspaces\?\.\(\)/);
  assert.match(index, /id="header-workspace-name">英語<\/span>/);
  assert.match(index, /id="header-main-tabs"[^>]*data-main-nav/);
  assert.match(index, /id="header-pc-search-input"/);
  assert.match(index, /id="header-pc-add-btn"/);
  assert.match(index, /id="library-mobile-search-toggle"[^>]*onclick="toggleLibraryMobileSearch\(\)"/);

  // SVG gear in settings-hub instead of gear emoji
  assert.doesNotMatch(settingsHub, /⚙️|⚙/);
  assert.match(settingsHub, /createGearIconSvg/);
  assert.match(settingsHub, /\.header-right-actions/);
  assert.match(settingsHub, /createWorkspaceTopCard/);
  assert.match(settingsHub, /openWorkspaces/);

  // workspace-ui updates header workspace name instead of injecting header select/+ buttons
  assert.match(workspaceUi, /header-workspace-name/);
  assert.match(workspaceUi, /SmartReaderWorkspaceUI\s*=\s*Object\.freeze/);
  assert.doesNotMatch(workspaceUi, /headerLeft\.appendChild\(control\)/);
});

test('Mobile floating pill bottom tab bar displays 5 tabs and hides during Reader and editor screens', () => {
  assert.match(index, /<nav id="mobile-floating-tabbar" class="mobile-floating-tabbar" data-main-nav-floating/);
  assert.match(style, /body\.learning-ui \.mobile-floating-tabbar\s*\{[\s\S]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\);[\s\S]*border-radius:\s*999px;[\s\S]*backdrop-filter:\s*blur\(14px\)/);
  assert.match(style, /body\.learning-ui \.mobile-tabbar-label\s*\{[\s\S]*white-space:\s*nowrap;[\s\S]*font-size:\s*9\.5px;/);
  assert.match(style, /body\.reader-mode-active #mobile-floating-tabbar,\s*body\.editor-mode-active #mobile-floating-tabbar\s*\{\s*display:\s*none\s*!important;/);
  assert.match(mainNav, /renderFloatingTabbar/);
  assert.match(mainNav, /vocabulary:\s*'<svg/);
  assert.match(app, /function showGlobalVocabulary\(\)[\s\S]*setActiveTab\?\.\('vocabulary'\)/);
  assert.match(studyCenter, /querySelectorAll\('\.study-center-entry-button, \[data-study-badge-host\]/);
});

test('Mobile Add FAB sits cleanly above the floating bottom tab bar', () => {
  assert.match(readerLayout, /\.library-mobile-fab-wrap\s*\{[\s\S]*bottom:\s*calc\(82px \+ env\(safe-area-inset-bottom/);
  assert.match(readerLayout, /\.library-add-fab\s*\{[\s\S]*border-radius:\s*50%/);
  assert.match(polish, /#library-section\s*\{\s*padding-bottom:\s*calc\(144px \+ env\(safe-area-inset-bottom/);
});

test('On-demand search bar, recent history bar & popover, item count, and cache versions are configured', () => {
  assert.match(index, /<div id="library-search-wrap" class="library-search-wrap" hidden>/);
  assert.match(index, /id="global-search-clear-btn"[^>]*hidden>/);
  assert.match(index, /<span id="library-item-count" class="library-item-count"/);
  assert.match(app, /function toggleLibraryMobileSearch\(\)/);
  assert.match(app, /countEl\.textContent\s*=\s*`\$\{sortedItems\.length\} 件`/);

  // Recent bar splits into left SVG clock history trigger + right continue button without "前回の続き"
  const recentBlock = index.slice(index.indexOf('<div id="recent-article"'), index.indexOf('<div id="library-view-bar"'));
  assert.doesNotMatch(recentBlock, /前回の続き/);
  assert.match(recentBlock, /id="recent-history-toggle"[^>]*aria-label="閲覧履歴を表示"[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"/);
  assert.match(recentBlock, /onclick="toggleRecentHistoryPopover\(event\)"/);
  assert.match(recentBlock, /<svg[^>]*stroke="currentColor"[^>]*><circle[^>]*\/><polyline[^>]*\/><\/svg>/);
  assert.match(recentBlock, /id="recent-article-open-btn"/);
  assert.match(recentBlock, /続きを読む →/);
  assert.match(recentBlock, /id="recent-history-popover"[^>]*role="menu"[^>]*hidden/);

  assert.match(sw, /CACHE_NAME = 'smart-reader-shell-v31'/);
  assert.match(index, /style\.css\?v=1\.27/);
  assert.match(index, /learning-ui\.js\?v=4/);
  assert.match(index, /app\.js\?v=4\.40/);
  assert.match(index, /note-structure-ui\.js\?v=2\.10/);
  assert.match(index, /main-navigation\.js\?v=3/);

  // Regression check: override legacy .learning-resume > div horizontal flex so top items never clip
  assert.match(polish, /#recent-article \.recent-history-popover\s*\{[\s\S]*flex-direction:\s*column;[\s\S]*align-items:\s*stretch;[\s\S]*overflow-y:\s*auto;/);
  assert.match(polish, /#recent-article \.recent-history-list\s*\{[\s\S]*min-width:\s*0;/);
  assert.match(style, /#recent-article \.recent-history-popover\s*\{[\s\S]*flex-direction:\s*column;[\s\S]*align-items:\s*stretch;[\s\S]*overflow-y:\s*auto;/);
  assert.match(app, /popover\.scrollTop = 0;/);
});

test('Study stats and settings actions stay reachable while the page title is hidden', () => {
  assert.match(studyCenter, /data-open-stats-sheet/);
  assert.match(studyCenter, /data-open-settings-sheet/);
  assert.doesNotMatch(readerLayout, /#study-center-section \.study-center-header,\n[^}]*display:\s*none/);
  assert.match(readerLayout, /#study-center-section \.study-center-header \.learning-section-heading\s*\{\s*display:\s*none;/);
});

test('getRecentViewedArticles and metadata helpers work across folders and cap at 10 items', () => {
  const vm = require('node:vm');
  const sortStart = app.indexOf("const LIBRARY_VIEW_STORAGE_KEY = 'smart_reader_library_view_v1';");
  const historyEnd = app.indexOf('function renderRecentArticleBar(', sortStart);
  assert.ok(sortStart >= 0 && historyEnd > sortStart);

  const ctx = vm.createContext({
    window: {},
    Intl,
    Date,
    libraryItems: []
  });
  vm.runInContext(app.slice(sortStart, historyEnd), ctx);
  const api = ctx.window.SmartReaderRecentHistory;
  assert.ok(api);
  assert.equal(api.MAX_ITEMS, 10);

  const now = 1_760_000_000_000;
  const items = [
    { id: 101, type: 'folder', name: '英語ニュース', parentId: null, lastOpenedAt: now - 1000 },
    { id: 102, type: 'article', name: 'Unviewed Article', parentId: null, lastOpenedAt: 0 }
  ];
  for (let i = 1; i <= 12; i += 1) {
    items.push({
      id: 200 + i,
      type: 'article',
      name: `Article ${i}`,
      parentId: i === 12 ? 101 : null,
      lastOpenedAt: i === 11 ? 0 : now - (13 - i) * 3600_000,
      readingPosition: {
        scrollRatio: i === 12 ? 0.42 : 0.1 * (i % 10),
        updatedAt: i === 11 ? now - 7200_000 : now - (13 - i) * 3600_000
      }
    });
  }
  const pdfArticle = {
    id: 999,
    type: 'article',
    name: 'PDF Handout',
    parentId: 101,
    renderMode: 'pdf',
    lastOpenedAt: now - 180_000,
    pdfMeta: { pageCount: 10, lastPage: 3 }
  };
  items.push(pdfArticle);

  const recentList = api.getRecentViewedArticles(10, items);
  assert.equal(recentList.length, 10);
  assert.equal(recentList.some(item => item.type === 'folder'), false);
  assert.equal(recentList.some(item => item.id === 102), false);
  assert.equal(recentList[0].id, 999);
  assert.equal(recentList[1].id, 212);

  assert.equal(api.buildRecentHistoryMetaText(recentList[1], items, now), '英語ニュース ・ 42% ・ 1時間前');
  assert.equal(api.buildRecentHistoryMetaText(pdfArticle, items, now), '英語ニュース ・ 30% ・ 3分前');
});

test('Mobile reading status bar toggles between chapter and whole book on tap and pins progress right', () => {
  assert.match(index, /onclick="toggleMobileReadingStatusScope\(\)"/);
  assert.match(index, /reader-layout\.css\?v=17/);
  assert.match(app, /function toggleMobileReadingStatusScope\(\)/);
  assert.match(readerLayout, /data-mobile-status-scope="chapter"\] #book-status-line/);
  assert.match(readerLayout, /data-mobile-status-scope="book"\] #chapter-status-line/);
  assert.match(readerLayout, /#read-progress,\s*body\.reader-mode-active #reader-wrapper #reading-status-bar #book-read-progress[\s\S]*margin-left:\s*auto;/);
});

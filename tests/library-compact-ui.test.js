const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const polish = fs.readFileSync(path.join(root, 'library-toolbar-polish.css'), 'utf8');
const folderPanel = fs.readFileSync(path.join(root, 'folder-panel-context.js'), 'utf8');

test('Library search options are collapsed by default behind a toggle', () => {
  assert.match(index, /id="library-search-options-toggle"[^>]*aria-expanded="false"/);
  assert.match(index, /id="library-search-options-toggle"[^>]*onclick="toggleLibrarySearchOptions\(\)"/);
  assert.match(index, /class="library-search-options" id="library-search-options"/);
  assert.match(app, /function toggleLibrarySearchOptions\(\)/);
  assert.match(app, /classList\.toggle\('is-open'\)/);
  assert.match(polish, /#library-section \.library-search-options \{\s*display: none;/);
  assert.match(polish, /\.library-search-options\.is-open \{\s*display: flex;/);
  // The existing option inputs keep their ids and handlers.
  assert.match(index, /id="global-search-whole-word" onchange="performGlobalSearch\(\)"/);
  assert.match(index, /id="global-search-prefix" onchange="performGlobalSearch\(\)"/);
  assert.match(index, /id="global-search-case-sensitive" onchange="performGlobalSearch\(\)"/);
});

test('Folder study bar is a slim single row', () => {
  assert.match(folderPanel, /\.folder-study-bar button\{[^}]*min-height:34px/);
  assert.doesNotMatch(folderPanel, /\.folder-study-bar button\{[^}]*min-height:48px/);
});

test('Library uses 記事追加 label, slim sort bar/popover, and scoped mobile add FAB', () => {
  assert.match(index, /onclick="showInputArea\(\)">＋ 記事追加</);
  assert.doesNotMatch(index, /記事・ファイル追加/);
  const librarySection = index.slice(index.indexOf('<div id="library-section">'), index.indexOf('<div id="discover-section"'));
  assert.match(librarySection, /id="library-view-bar"/);
  assert.match(librarySection, /id="library-sort-popover"/);
  assert.match(librarySection, /id="library-add-fab"/);
  assert.match(librarySection, /id="library-add-menu"/);
});

function loadLibrarySortHelpers(localStorageMock = null) {
  const start = app.indexOf("const LIBRARY_VIEW_STORAGE_KEY = 'smart_reader_library_view_v1';");
  const end = app.indexOf('window.SmartReaderLibrarySort = Object.freeze', start);
  assert.ok(start >= 0 && end > start, 'Library sort block exists in app.js');
  const ctx = vm.createContext({
    window: localStorageMock ? { localStorage: localStorageMock } : {},
    Intl
  });
  vm.runInContext(app.slice(start, end), ctx);
  return ctx;
}

test('sortLibraryItems keeps folders first and sorts by viewed, updated, created, and natural name order', () => {
  const { sortLibraryItems } = loadLibrarySortHelpers();
  const items = [
    { id: 1700000000100, type: 'article', name: '第10章', updatedAt: 200, lastOpenedAt: 100 },
    { id: 1700000000300, type: 'article', name: '第2章', updatedAt: 500, lastOpenedAt: 0 },
    { id: 1700000000200, type: 'folder', name: 'B Folder', updatedAt: 300, lastOpenedAt: 50 },
    { id: 1700000000400, type: 'folder', name: 'A Folder', updatedAt: 100, lastOpenedAt: 900 }
  ];

  // 閲覧順 (desc): folders first (A Folder viewed=900, B Folder viewed=50), then articles (第10章 viewed=100, 第2章 unviewed=0)
  const byViewed = sortLibraryItems(items, { sortBy: 'viewed', sortDir: 'desc' });
  assert.deepEqual(byViewed.map(i => i.name), ['A Folder', 'B Folder', '第10章', '第2章']);

  // 編集順 (desc)
  const byUpdated = sortLibraryItems(items, { sortBy: 'updated', sortDir: 'desc' });
  assert.deepEqual(byUpdated.map(i => i.name), ['B Folder', 'A Folder', '第2章', '第10章']);

  // 作成順 (desc, falling back to id timestamp)
  const byCreated = sortLibraryItems(items, { sortBy: 'created', sortDir: 'desc' });
  assert.deepEqual(byCreated.map(i => i.name), ['A Folder', 'B Folder', '第2章', '第10章']);

  // 名前順 (asc natural numeric order: 第2章 before 第10章)
  const byNameAsc = sortLibraryItems(items, { sortBy: 'name', sortDir: 'asc' });
  assert.deepEqual(byNameAsc.map(i => i.name), ['A Folder', 'B Folder', '第2章', '第10章']);
});

test('touchFolderAncestors propagates lastOpenedAt to nested parent folders so read articles surface their folder first', () => {
  const { sortLibraryItems, touchFolderAncestors } = loadLibrarySortHelpers();
  const rootOld = { id: 1, type: 'folder', name: 'Old Root', parentId: null, lastOpenedAt: 1000 };
  const rootParent = { id: 2, type: 'folder', name: 'Parent', parentId: null, lastOpenedAt: 200 };
  const childFolder = { id: 3, type: 'folder', name: 'Child', parentId: 2, lastOpenedAt: 100 };
  const article = { id: 4, type: 'article', name: 'Inside Nested', parentId: 3, lastOpenedAt: 0 };
  const items = [rootOld, rootParent, childFolder, article];

  // Simulate reading an article inside Child -> Parent
  const readTime = 5000;
  article.lastOpenedAt = readTime;
  touchFolderAncestors(items, article.parentId, ['lastOpenedAt'], readTime);

  assert.equal(childFolder.lastOpenedAt, 5000);
  assert.equal(rootParent.lastOpenedAt, 5000);
  assert.equal(rootOld.lastOpenedAt, 1000);

  const rootOrder = sortLibraryItems([rootOld, rootParent], { sortBy: 'viewed', sortDir: 'desc' });
  assert.deepEqual(rootOrder.map(i => i.name), ['Parent', 'Old Root']);

  // Cyclic parentId guard terminates cleanly without throwing
  const cycA = { id: 10, type: 'folder', name: 'CA', parentId: 11 };
  const cycB = { id: 11, type: 'folder', name: 'CB', parentId: 10 };
  touchFolderAncestors([cycA, cycB], 10, ['lastOpenedAt'], 9000);
  assert.equal(cycA.lastOpenedAt, 9000);
  assert.equal(cycB.lastOpenedAt, 9000);
});

test('Library list view collapses card actions behind a right-edge ... menu trigger', () => {
  const readerLayout = fs.readFileSync(path.join(root, 'reader-layout.css'), 'utf8');
  assert.match(app, /function attachLibraryRowMenu\(card\)/);
  assert.match(app, /library-row-more-btn/);
  assert.match(app, /is-menu-open/);
  assert.match(readerLayout, /#library-list\.is-list-view \.item-card\s*\{[^}]*overflow:\s*visible\s*!important;/);
  assert.match(readerLayout, /#library-list\.is-list-view \.card-actions\s*\{\s*display:\s*none\s*!important;/);
  assert.match(readerLayout, /#library-list\.is-list-view \.item-card\.is-menu-open \.card-actions\s*\{/);
});

test('Library sort menu consolidates view toggle and supports foldersFirst persistence and mixed sorting', () => {
  const librarySection = index.slice(index.indexOf('<div id="library-section">'), index.indexOf('<div id="discover-section"'));
  assert.doesNotMatch(librarySection, /id="library-view-toggle-btn"/);
  assert.match(librarySection, /id="library-view-mode-icon"/);
  assert.match(librarySection, /id="library-folders-first-toggle"[^>]*role="menuitemcheckbox"[^>]*aria-checked="true"/);

  // Legacy saved state without foldersFirst defaults to true; explicit false is preserved
  const store = new Map([
    ['smart_reader_library_view_v1', JSON.stringify({ sortBy: 'updated', sortDir: 'asc', viewMode: 'list' })]
  ]);
  const mockStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value))
  };
  const legacyHelpers = loadLibrarySortHelpers(mockStorage);
  assert.deepEqual({ ...legacyHelpers.loadLibraryViewState() }, {
    sortBy: 'updated',
    sortDir: 'asc',
    viewMode: 'list',
    foldersFirst: true
  });

  store.set('smart_reader_library_view_v1', JSON.stringify({ sortBy: 'name', sortDir: 'asc', viewMode: 'grid', foldersFirst: false }));
  const disabledHelpers = loadLibrarySortHelpers(mockStorage);
  assert.equal(disabledHelpers.loadLibraryViewState().foldersFirst, false);

  // Mixed sorting when foldersFirst is false across viewed, updated, created, and name
  const items = [
    { id: 1700000000100, type: 'article', name: '第10章', updatedAt: 200, lastOpenedAt: 400 },
    { id: 1700000000300, type: 'article', name: '第2章', updatedAt: 500, lastOpenedAt: 0 },
    { id: 1700000000200, type: 'folder', name: 'B Folder', updatedAt: 300, lastOpenedAt: 50 },
    { id: 1700000000400, type: 'folder', name: 'A Folder', updatedAt: 100, lastOpenedAt: 900 }
  ];

  assert.deepEqual(
    Array.from(disabledHelpers.sortLibraryItems(items, { sortBy: 'viewed', sortDir: 'desc', foldersFirst: false }), i => i.name),
    ['A Folder', '第10章', 'B Folder', '第2章']
  );
  assert.deepEqual(
    Array.from(disabledHelpers.sortLibraryItems(items, { sortBy: 'updated', sortDir: 'desc', foldersFirst: false }), i => i.name),
    ['第2章', 'B Folder', '第10章', 'A Folder']
  );
  assert.deepEqual(
    Array.from(disabledHelpers.sortLibraryItems(items, { sortBy: 'created', sortDir: 'desc', foldersFirst: false }), i => i.name),
    ['A Folder', '第2章', 'B Folder', '第10章']
  );
  assert.deepEqual(
    Array.from(disabledHelpers.sortLibraryItems(items, { sortBy: 'name', sortDir: 'asc', foldersFirst: false }), i => i.name),
    ['A Folder', 'B Folder', '第2章', '第10章']
  );
});

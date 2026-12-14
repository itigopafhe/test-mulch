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

test('Mobile floating pill bottom tab bar hides during Reader and editor screens', () => {
  assert.match(index, /<nav id="mobile-floating-tabbar" class="mobile-floating-tabbar" data-main-nav-floating/);
  assert.match(style, /body\.learning-ui \.mobile-floating-tabbar\s*\{[\s\S]*border-radius:\s*999px;[\s\S]*backdrop-filter:\s*blur\(14px\)/);
  assert.match(style, /body\.reader-mode-active #mobile-floating-tabbar,\s*body\.editor-mode-active #mobile-floating-tabbar\s*\{\s*display:\s*none\s*!important;/);
  assert.match(mainNav, /renderFloatingTabbar/);
  assert.match(studyCenter, /querySelectorAll\('\.study-center-entry-button, \[data-study-badge-host\]/);
});

test('Mobile Add FAB sits cleanly above the floating bottom tab bar', () => {
  assert.match(readerLayout, /\.library-mobile-fab-wrap\s*\{[\s\S]*bottom:\s*calc\(82px \+ env\(safe-area-inset-bottom/);
  assert.match(readerLayout, /\.library-add-fab\s*\{[\s\S]*border-radius:\s*50%/);
  assert.match(polish, /#library-section\s*\{\s*padding-bottom:\s*calc\(144px \+ env\(safe-area-inset-bottom/);
});

test('On-demand search bar, slim recent article, item count, and cache versions are configured', () => {
  assert.match(index, /<div id="library-search-wrap" class="library-search-wrap" hidden>/);
  assert.match(index, /id="global-search-clear-btn"[^>]*hidden>/);
  assert.match(index, /<span id="library-item-count" class="library-item-count"/);
  assert.match(app, /function toggleLibraryMobileSearch\(\)/);
  assert.match(app, /countEl\.textContent\s*=\s*`\$\{sortedItems\.length\} 件`/);
  assert.match(learningUi, /learning-resume-bar/);
  assert.match(learningUi, /learning-resume-chevron/);
  assert.match(sw, /CACHE_NAME = 'smart-reader-shell-v2'/);
  assert.match(index, /style\.css\?v=1\.21/);
  assert.match(index, /app\.js\?v=4\.30/);
  assert.match(index, /main-navigation\.js\?v=2/);
});

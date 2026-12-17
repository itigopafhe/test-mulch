const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'settings-hub.js'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'note-structure-ui.js'), 'utf8');

test('settings hub uses DOM APIs instead of dynamic innerHTML', () => {
  assert.equal(/\.innerHTML\s*=/.test(source), false);
});

test('settings hub exposes the agreed global sections', () => {
  for (const label of ['アカウント', 'バックアップ', '画面設定', '言語', '学習スペース']) {
    assert.match(source, new RegExp(label));
  }
});

test('explanation language remains global while appearance is temporarily fixed to light', () => {
  assert.match(source, /updateGlobalSettings/);
  assert.match(source, /explanationLanguage/);
  assert.match(source, /return 'light'/);
  assert.match(source, /smartReaderThemeMode = 'light-fixed'/);
  assert.match(source, /ライト（現在固定）/);
});

test('settings hub can switch directly to another workspace with rollback-safe core API', () => {
  assert.match(source, /switchWorkspaceFromSettings/);
  assert.match(source, /api\.switchWorkspace\(dbRef, item\.id, window\.localStorage\)/);
  assert.match(source, /window\.location\.reload\(\)/);
  assert.match(source, /データは元のスペースに戻されています/);
});

test('loader cache-busts updated workspace modules and loads settings hub', () => {
  assert.match(loader, /workspace-core\.js\?v=5/);
  assert.match(loader, /workspace-ui\.js\?v=5/);
  assert.match(loader, /settings-hub\.js\?v=6/);
  assert.match(loader, /library-toolbar-polish\.css\?v=12/);
  assert.match(loader, /workspace-ui\.css\?v=3/);
  assert.match(loader, /settings-hub\.css\?v=4/);
});

test('settings hub ends with an about section and its documents', () => {
  for (const label of ['このアプリについて', 'データの保存先', 'この端末内のみ', 'プライバシー', '利用規約', '使い方・ヘルプ', '外部のサーバーへ送信されることはありません']) {
    assert.match(source, new RegExp(label));
  }
  assert.match(source, /ABOUT_DOCS/);
  assert.match(source, /createAboutSection\(\)/);
  assert.match(source, /renderAboutDoc/);
});

test('document sub-views mark settingsHubView=doc so workspace backup/management sections are not injected', () => {
  const backupUi = fs.readFileSync(path.join(root, 'workspace-backup-ui.js'), 'utf8');
  const managementUi = fs.readFileSync(path.join(root, 'workspace-management-ui.js'), 'utf8');
  assert.match(source, /settingsHubView\s*=\s*'doc'/);
  assert.match(source, /settingsHubView\s*=\s*'main'/);
  assert.match(backupUi, /settingsHubView\s*===\s*'doc'/);
  assert.match(managementUi, /settingsHubView\s*===\s*'doc'/);
});

test('settings hub storage section shows PDF blob count and provides orphan/all cleanup buttons', () => {
  assert.match(source, /保存済みPDF本体/);
  assert.match(source, /不要なPDFを整理/);
  assert.match(source, /PDF本体をすべて削除/);
  assert.match(source, /listPdfBlobMetas/);
  assert.match(source, /deletePdfBlob/);
});

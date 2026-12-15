const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('mobile vocabulary source filter sheet stays open above bottom tab bar and resists document click auto-close', () => {
    const multiselect = fs.readFileSync(path.join(root, 'global-vocab-multiselect.js'), 'utf8');
    const mobileUi = fs.readFileSync(path.join(root, 'global-vocab-mobile-ui.js'), 'utf8');
    const styleCss = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

    // Multiselect must not hide the menu while mounted inside the mobile sheet
    assert.match(multiselect, /menu\.classList\.contains\('gv-mobile-source-menu'\)/);
    assert.match(multiselect, /menu\.contains\(event\.target\)/);

    // Mobile UI must stop propagation on the source row button and keep overlay z-index above mobile-floating-tabbar
    assert.match(mobileUi, /sourceButton\.addEventListener\('click',\s*event\s*=>\s*\{\s*event\.stopPropagation\(\);\s*openSourceSheet\(\);\s*\}\)/);

    const overlayZMatch = mobileUi.match(/#gv-mobile-sheet-overlay\s*\{[^}]*z-index:\s*(\d+)/);
    const tabbarZMatch = styleCss.match(/\.mobile-floating-tabbar\s*\{[^}]*z-index:\s*(\d+)/);
    assert.ok(overlayZMatch && tabbarZMatch);
    assert.ok(Number(overlayZMatch[1]) > Number(tabbarZMatch[1]),
        `Expected #gv-mobile-sheet-overlay z-index (${overlayZMatch[1]}) > .mobile-floating-tabbar z-index (${tabbarZMatch[1]})`);

    // Cache-busting query versions updated
    assert.match(indexHtml, /global-vocab-multiselect\.js\?v=1\.3/);
    assert.match(indexHtml, /global-vocab-mobile-ui\.js\?v=1\.4/);
});

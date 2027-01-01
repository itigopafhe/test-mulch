import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = resolve(__dirname, '..');

const MODULE_ORDER = [
    'constants.js',
    'storage.js',
    'highlights.js',
    'styles.js',
    'ui.js',
    'main.js'
];

function formatJstBuildTime(date) {
    const jst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
    const yyyy = jst.getUTCFullYear();
    const mm = String(jst.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(jst.getUTCDate()).padStart(2, '0');
    const hh = String(jst.getUTCHours()).padStart(2, '0');
    const mi = String(jst.getUTCMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${mi} JST`;
}

function stripModuleSyntax(source) {
    return source
        .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*\n?/gm, '')
        .replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, '')
        .trim();
}

function bumpSemver(version, kind) {
    const parts = String(version || '0.4.0').split('.').map(n => parseInt(n, 10) || 0);
    while (parts.length < 3) parts.push(0);
    if (kind === 'major') return `${parts[0] + 1}.0.0`;
    if (kind === 'minor') return `${parts[0]}.${parts[1] + 1}.0`;
    return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
}

function buildUserscriptHeader(version) {
    return [
        '// ==UserScript==',
        '// @name         Smart Reader Companion',
        '// @namespace    https://itigopafhe.github.io/test-mulch/',
        `// @version      ${version}`,
        '// @author       itigopafhe',
        '// @description  Webページ上で単語・ノート・仮マークの登録、一覧確認、ハイライト復元を行い、Smart Reader本体へ自動同期します',
        '// @icon         https://itigopafhe.github.io/test-mulch/apple-touch-icon.png',
        '// @match        https://*/*',
        '// @match        http://*/*',
        '// @grant        GM_getValue',
        '// @grant        GM_setValue',
        '// @grant        GM.getValue',
        '// @grant        GM.setValue',
        '// @homepageURL  https://itigopafhe.github.io/test-mulch/',
        '// @updateURL    https://itigopafhe.github.io/test-mulch/downloads/smart-reader-companion.user.js',
        '// @downloadURL  https://itigopafhe.github.io/test-mulch/downloads/smart-reader-companion.user.js',
        '// @run-at       document-idle',
        '// ==/UserScript==',
        ''
    ].join('\n');
}

function buildCoreBundle(version, buildTime) {
    const sections = MODULE_ORDER.map(filename => {
        const filePath = resolve(ROOT_DIR, 'companion', 'src', filename);
        const raw = readFileSync(filePath, 'utf8');
        const stripped = stripModuleSyntax(raw);
        return `    // --- companion/src/${filename} ---\n` + stripped.replace(/^/gm, '    ');
    });

    return [
        '(function () {',
        "    'use strict';",
        '',
        `    const __SR_COMPANION_VERSION__ = ${JSON.stringify(version)};`,
        `    const __SR_COMPANION_BUILD_TIME__ = ${JSON.stringify(buildTime)};`,
        '',
        sections.join('\n\n'),
        '})();',
        ''
    ].join('\n');
}

function main() {
    const versionPath = resolve(ROOT_DIR, 'companion', 'version.json');
    const meta = JSON.parse(readFileSync(versionPath, 'utf8'));
    const bumpArg = process.argv.find(a => a.startsWith('--bump='));
    if (bumpArg) {
        const kind = bumpArg.split('=')[1] || 'patch';
        meta.version = bumpSemver(meta.version || '0.4.0', kind);
        writeFileSync(versionPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');
    }

    const version = meta.version || '0.4.0';
    const buildTime = formatJstBuildTime(new Date());
    const output = buildUserscriptHeader(version) + buildCoreBundle(version, buildTime);

    const outDir = resolve(ROOT_DIR, 'downloads');
    mkdirSync(outDir, { recursive: true });
    const outPath = resolve(outDir, 'smart-reader-companion.user.js');
    writeFileSync(outPath, output, 'utf8');

    console.log(`Built Smart Reader Companion v${version} (${buildTime})`);
    console.log(`  - downloads/smart-reader-companion.user.js (${Buffer.byteLength(output, 'utf8')} bytes)`);
}

main();

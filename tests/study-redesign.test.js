const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

function extractSlice(source, startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    assert.ok(start !== -1, `Missing marker: ${startMarker}`);
    const end = source.indexOf(endMarker, start);
    assert.ok(end !== -1, `Missing end marker: ${endMarker}`);
    return source.slice(start, end);
}

test('SRS logic: Lv.4+ lapse demotes to Lv.2, clears stale overdue, and Lv.6 extends interval', () => {
    const source = read('flashcard-study.js');
    const applyCode = extractSlice(source, '    function applyStudyResult(', '    function sessionSnapshot(');
    const adaptiveCode = extractSlice(source, '    function adaptiveIntervalDays(', '    function previewNextIntervals(');
    const DAY = 86400000;
    const now = Date.now();
    const localDayAfter = (days, ts = now) => ts + days * DAY;
    const startOfNextLocalDay = (ts = now) => ts + DAY;

    const context = vm.createContext({
        LEVEL_INTERVAL_DAYS: [0, 1, 3, 7, 14, 30, 60],
        DEFAULT_DIFFICULTY: 45,
        clampInteger: (v, min, max, fb = 0) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.trunc(Number(v)))) : fb,
        window: {},
        session: { evaluated: new Set() },
        Date: { now: () => now },
        Math,
        ensureStudy: w => w.study,
        startOfNextLocalDay,
        localDayAfter,
        sessionAttemptState: () => ({ responses: 0, known: 0, unsure: 0, wrong: 0, firstResult: null }),
        adjustDifficulty: (s, d) => { s.difficultyScore = Math.max(0, Math.min(100, s.difficultyScore + d)); }
    });
    vm.runInContext(`${adaptiveCode}\n${applyCode}\nthis.applyStudyResult = applyStudyResult;\nthis.adaptiveIntervalDays = adaptiveIntervalDays;`, context);

    // 1. Lv.5 overdue word answered wrong -> demotes to Lv.2 & clears stale overdue to tomorrow
    const overdueWrong = {
        memorized: true,
        study: {
            level: 5, sessionCount: 5, firstKnownCount: 4, seenCount: 6, knownCount: 4, unsureCount: 1, wrongCount: 1,
            correctStreak: 2, firstResponseCount: 5, lapseCount: 0, difficultyScore: 45, intervalDays: 30,
            nextReviewAt: now - 10 * DAY
        }
    };
    context.applyStudyResult({ key: 'w1', word: overdueWrong }, 'wrong');
    assert.equal(overdueWrong.study.level, 2);
    assert.equal(overdueWrong.study.intervalDays, 1);
    assert.equal(overdueWrong.study.nextReviewAt, now + DAY);
    assert.equal(overdueWrong.memorized, false);

    // 2. Overdue word answered unsure -> clears stale overdue to tomorrow
    const overdueUnsure = {
        memorized: false,
        study: {
            level: 2, sessionCount: 2, firstKnownCount: 1, seenCount: 3, knownCount: 1, unsureCount: 1, wrongCount: 1,
            correctStreak: 0, firstResponseCount: 2, lapseCount: 0, difficultyScore: 50, intervalDays: 3,
            nextReviewAt: now - 7 * DAY
        }
    };
    context.applyStudyResult({ key: 'w2', word: overdueUnsure }, 'unsure');
    assert.equal(overdueUnsure.study.intervalDays, 1);
    assert.equal(overdueUnsure.study.nextReviewAt, now + DAY);

    // 3. Lv.6 word answered known extends interval by 1.6x up to 365
    assert.equal(context.adaptiveIntervalDays(6, 45, 60), 96);
    assert.equal(context.adaptiveIntervalDays(6, 45, 300), 365);
});

test('Study Center uses clean 2-card UI with multi-select sheet, stats/settings sheets, and no sub-tabs', () => {
    const centerJs = read('study-center.js');
    const centerCss = read('study-center.css');

    assert.doesNotMatch(centerJs, /data-study-tab=/);
    assert.match(centerJs, /<h2>今日の復習<\/h2>/);
    assert.match(centerJs, /<h2>絞り込み学習<\/h2>/);
    assert.match(centerJs, /\$\{doneToday\} \/ \$\{dailyGoal\}語/);
    assert.match(centerJs, /study-stats-sheet-overlay/);
    assert.match(centerJs, /study-settings-sheet-overlay/);
    assert.match(centerJs, /data-toggle-panel="docs"|data-toggle-panel/);
    assert.match(centerJs, /data-toggle-status/);
    assert.match(centerJs, /data-filter-limit/);
    assert.match(centerJs, /data-set-new-limit/);
    assert.match(centerJs, /expandedFolders/);
    assert.match(centerCss, /\.study-sheet-overlay/);
});

test('Flashcard session uses symbol-only × / △ / ✓ buttons, interval hints, card-back actions, and no UI emojis', () => {
    const studyJs = read('flashcard-study.js');

    assert.doesNotMatch(studyJs, /▶️|⧉|🎴/);
    assert.match(studyJs, /previewNextIntervals/);
    assert.match(studyJs, /SmartReaderStudyCore/);
    assert.match(studyJs, /study-launch-sheet/);
    assert.match(studyJs, /data-study-open-article/);
    assert.match(studyJs, /data-study-mark-mastered/);
    assert.match(studyJs, /タップで答えを表示/);
    assert.match(studyJs, /△・×（\$\{missedEntries\.length\}語）だけもう1周する/);
    assert.match(studyJs, /\[hidden\]\{display:none!important\}/);
});

test('Entry points remove emojis and polish folder bar and word edit icon', () => {
    const folderJs = read('folder-panel-context.js');
    const appJs = read('app.js');

    assert.doesNotMatch(folderJs, /🎴|📁/);
    assert.match(folderJs, /min-height:34px/);
    assert.match(appJs, /class="edit-item-btn"[^>]*aria-label="編集"/);
});

test('custom study count controls exist in both study-center and launch sheet', () => {
  const studyCenterJs = read('study-center.js');
  const flashcardJs = read('flashcard-study.js');
  assert.match(studyCenterJs, /\['custom', 'カスタム'\]/);
  assert.match(studyCenterJs, /data-daily-custom-input/);
  assert.match(studyCenterJs, /data-daily-custom-step/);
  assert.match(flashcardJs, /data-launch-limit="custom"/);
  assert.match(flashcardJs, /id="study-launch-custom-input"/);
  assert.match(flashcardJs, /customLaunchLimit/);
});

test('flashcard-study.js and study-center.js initialize and open Study tab without runtime errors', () => {
  const makeEl = (tag = 'div') => ({
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    style: {},
    dataset: {},
    innerHTML: '',
    textContent: '',
    hidden: false,
    children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    getAttribute() { return null; },
    addEventListener() {},
    removeEventListener() {},
    appendChild(c) { this.children.push(c); return c; },
    insertBefore(c) { this.children.push(c); return c; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    remove() {},
    focus() {},
  });
  const byId = new Map();
  const mainReader = makeEl('main');
  mainReader.id = 'main-reader';
  byId.set('main-reader', mainReader);
  const doc = {
    readyState: 'complete',
    body: makeEl('body'),
    head: makeEl('head'),
    hidden: false,
    activeElement: null,
    getElementById: id => byId.get(id) || null,
    createElement: tag => new Proxy(makeEl(tag), {
      set(target, prop, val) {
        target[prop] = val;
        if (prop === 'id' && val) byId.set(val, target);
        return true;
      }
    }),
    querySelector: () => null,
    querySelectorAll: sel => byId.get('study-session-stage')?.querySelectorAll(sel) || [],
    addEventListener() {},
    removeEventListener() {},
  };
  const storage = new Map();
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    JSON,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Promise,
    CustomEvent: class CustomEvent { constructor(t, d) { this.type = t; this.detail = d?.detail; } },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    document: doc,
    navigator: {},
    speechSynthesis: { cancel() {}, speak() {}, getVoices() { return []; } },
    libraryItems: [],
    hideAllSections() {},
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.addEventListener = () => {};
  sandbox.dispatchEvent = () => {};

  vm.runInNewContext(read('flashcard-study.js'), sandbox, { filename: 'flashcard-study.js' });
  vm.runInNewContext(read('study-center.js'), sandbox, { filename: 'study-center.js' });

  assert.equal(typeof sandbox.SmartReaderStudy, 'object');
  assert.equal(typeof sandbox.showStudyCenter, 'function');
  assert.equal(typeof sandbox.SmartReaderStudyCenter, 'object');
  assert.doesNotThrow(() => sandbox.showStudyCenter());
});

test('reverse study, flashcard settings sheet, autoplay, and continue-studying controls are wired', () => {
  const studyCenterJs = read('study-center.js');
  const flashcardJs = read('flashcard-study.js');
  assert.match(studyCenterJs, /data-custom-direction="meaning"/);
  assert.match(flashcardJs, /word\.reverseStudy = study/);
  assert.match(flashcardJs, /id="study-session-settings"/);
  assert.match(flashcardJs, /id="study-session-autoplay"/);
  assert.match(flashcardJs, /data-ss-front="meaning"/);
  assert.match(flashcardJs, /id="study-ss-speak-term"/);
  assert.match(flashcardJs, /id="study-ss-speak-meaning"/);
  assert.match(flashcardJs, /id="study-summary-continue"/);
  assert.match(flashcardJs, /id="study-summary-continue-input"/);
  assert.match(flashcardJs, /出題された単語/);
  assert.match(flashcardJs, /data-summary-hide/);
  assert.match(flashcardJs, /data-summary-edit/);
  assert.match(flashcardJs, /data-summary-article/);
  assert.match(read('app.js'), /SmartReaderWordEditor/);
});

test('filtered study doc tree prevents horizontal overflow and truncates long labels with ellipsis', () => {
    const centerCss = read('study-center.css');
    assert.match(centerCss, /\.study-doc-tree\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    assert.match(centerCss, /\.study-doc-tree\s*\{[^}]*overflow-x:\s*hidden/);
    assert.match(centerCss, /\.study-doc-row\s*\{[^}]*min-width:\s*0/);
    assert.match(centerCss, /\.study-doc-label\s*\{[^}]*text-overflow:\s*ellipsis/);
});

test('folder study button opens launch sheet without recursion when study-preset-settings and folder-study-range are both loaded', () => {
  const byId = new Map();
  class FakeEl {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase();
      this.id = '';
      this.className = '';
      this.style = { display: 'block', setProperty() {}, removeProperty() {} };
      this.dataset = {};
      this._innerHTML = '';
      this.textContent = '';
      this.hidden = false;
      this.disabled = false;
      this.children = [];
      this.parentNode = null;
      this._listeners = new Map();
      this._classes = new Set();
      this.classList = {
        add: (...cs) => cs.forEach(c => this._classes.add(c)),
        remove: (...cs) => cs.forEach(c => this._classes.delete(c)),
        toggle: (c, force) => {
          if (force === undefined) {
            if (this._classes.has(c)) { this._classes.delete(c); return false; }
            this._classes.add(c); return true;
          }
          if (force) this._classes.add(c); else this._classes.delete(c);
          return !!force;
        },
        contains: c => this._classes.has(c)
      };
      this.attributes = new Map();
    }
    set innerHTML(val) {
      this._innerHTML = String(val);
      this.children = [];
      const re = /<(button|div|span|strong|input|select|details|summary|section|p|h2|header|label|small)([^>]*)>/gi;
      let m;
      while ((m = re.exec(this._innerHTML))) {
        const el = new FakeEl(m[1]);
        const attrs = m[2];
        const idM = attrs.match(/\bid="([^"]+)"/);
        if (idM) { el.id = idM[1]; byId.set(el.id, el); }
        const clsM = attrs.match(/\bclass="([^"]+)"/);
        if (clsM) { el.className = clsM[1]; clsM[1].split(/\s+/).forEach(c => c && el._classes.add(c)); }
        const dataRe = /\bdata-([a-z-]+)="([^"]+)"/g;
        let dm;
        while ((dm = dataRe.exec(attrs))) {
          const key = dm[1].replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          el.dataset[key] = dm[2];
        }
        el.parentNode = this;
        this.children.push(el);
      }
    }
    get innerHTML() { return this._innerHTML; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'hidden') this.hidden = true; }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    toggleAttribute(k, force) { if (k === 'disabled') this.disabled = !!force; }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    }
    removeEventListener() {}
    click() {
      if (this.disabled) return;
      for (const fn of (this._listeners.get('click') || [])) {
        fn({ target: this, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
      }
    }
    appendChild(c) { c.parentNode = this; this.children.push(c); if (c.id) byId.set(c.id, c); return c; }
    insertBefore(c) { return this.appendChild(c); }
    insertAdjacentElement(pos, el) { if (el.id) byId.set(el.id, el); return el; }
    querySelector(sel) {
      if (sel.startsWith('#')) return byId.get(sel.slice(1)) || null;
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        return this.children.find(c => c._classes.has(cls)) || null;
      }
      return null;
    }
    querySelectorAll(sel) {
      if (sel.startsWith('[data-')) {
        const attr = sel.slice(6, -1).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        return this.children.filter(c => attr in c.dataset);
      }
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        return this.children.filter(c => c._classes.has(cls));
      }
      return [];
    }
    closest() { return null; }
    remove() {}
    focus() {}
    getBoundingClientRect() { return { width: 320, height: 340, top: 0, left: 0 }; }
  }

  const makeAndReg = (tag, id) => { const el = new FakeEl(tag); el.id = id; byId.set(id, el); return el; };
  makeAndReg('main', 'main-reader');
  const libSection = makeAndReg('div', 'library-section');
  libSection.style.display = 'block';
  makeAndReg('div', 'library-list');
  makeAndReg('div', 'side-panel');
  makeAndReg('div', 'panel-content');
  makeAndReg('div', 'list-search-controls');

  const observerCallbacks = [];
  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; observerCallbacks.push(cb); }
    observe() {}
    disconnect() {}
  }

  const doc = {
    readyState: 'complete',
    documentElement: new FakeEl('html'),
    body: new FakeEl('body'),
    head: new FakeEl('head'),
    hidden: false,
    activeElement: null,
    getElementById: id => byId.get(id) || null,
    createElement: tag => new Proxy(new FakeEl(tag), {
      set(target, prop, val) {
        target[prop] = val;
        if (prop === 'id' && val) byId.set(val, target);
        return true;
      }
    }),
    querySelector: sel => {
      if (sel === '#study-hub-overlay .study-hub') return byId.get('study-hub-overlay')?.querySelector('.study-hub') || null;
      return null;
    },
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {}
  };

  const storage = new Map();
  const sandbox = {
    console,
    setTimeout: fn => fn(),
    clearTimeout() {},
    Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp, Promise,
    Element: FakeEl,
    MutationObserver: FakeMutationObserver,
    CustomEvent: class CustomEvent { constructor(t, d) { this.type = t; this.detail = d?.detail; } },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k)
    },
    getComputedStyle: el => el.style,
    document: doc,
    navigator: {},
    speechSynthesis: { cancel() {}, speak() {}, getVoices() { return []; } },
    libraryItems: [
      { id: 101, type: 'folder', name: '英語フォルダ', parentId: null },
      {
        id: 102, type: 'article', name: '記事A', parentId: 101,
        words: [
          { id: 'w1', word: 'apple', meaning: 'りんご', status: 'saved' },
          { id: 'w2', word: 'banana', meaning: 'バナナ', status: 'saved' }
        ]
      }
    ],
    currentFolderId: null,
    currentArticle: null,
    currentTab: 'words',
    escapeHtml: s => String(s),
    hideAllSections() {},
    showLibrary() { libSection.style.display = 'block'; },
    openArticle() {},
    togglePanel() {},
    renderList() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.addEventListener = () => {};
  sandbox.dispatchEvent = () => {};

  vm.runInNewContext(read('flashcard-study.js'), sandbox, { filename: 'flashcard-study.js' });
  vm.runInNewContext(read('study-preset-settings.js'), sandbox, { filename: 'study-preset-settings.js' });
  vm.runInNewContext(read('folder-panel-context.js'), sandbox, { filename: 'folder-panel-context.js' });
  vm.runInNewContext(read('folder-study-range.js'), sandbox, { filename: 'folder-study-range.js' });

  // Simulate DOM mutations firing MutationObserver after folder-study-range.js wrapped SmartReaderStudy.open
  observerCallbacks.forEach(cb => cb([]));

  sandbox.currentFolderId = 101;
  sandbox.showLibrary();

  const btn = byId.get('folder-study-button');
  assert.ok(btn, 'folder-study-button should exist');
  assert.equal(btn.disabled, false);
  assert.doesNotThrow(() => btn.click());
  assert.equal(byId.get('study-hub-overlay')?.classList.contains('show'), true);
  assert.equal(byId.get('study-hub-title')?.textContent, 'このフォルダ · 英語フォルダ');
  assert.equal(byId.get('study-launch-count')?.textContent, '2語');
});

test('daily study session renders result summary with continue button and mobile header fits all action buttons', () => {
  const tuningJs = read('flashcard-ui-tuning.js');
  assert.match(tuningJs, /\.study-session-header\s*\{\s*grid-template-columns:\s*36px minmax\(0, 1fr\) auto;/);
  assert.doesNotMatch(tuningJs, /grid-template-columns:\s*40px 1fr 40px/);

  const byId = new Map();
  class FakeEl {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase();
      this.id = '';
      this.className = '';
      this.style = { display: 'block', setProperty() {}, removeProperty() {} };
      this.dataset = {};
      this._innerHTML = '';
      this.textContent = '';
      this.hidden = false;
      this.disabled = false;
      this.children = [];
      this.parentNode = null;
      this._listeners = new Map();
      this._classes = new Set();
      this.classList = {
        add: (...cs) => cs.forEach(c => this._classes.add(c)),
        remove: (...cs) => cs.forEach(c => this._classes.delete(c)),
        toggle: (c, force) => {
          if (force === undefined) {
            if (this._classes.has(c)) { this._classes.delete(c); return false; }
            this._classes.add(c); return true;
          }
          if (force) this._classes.add(c); else this._classes.delete(c);
          return !!force;
        },
        contains: c => this._classes.has(c)
      };
      this.attributes = new Map();
    }
    set innerHTML(val) {
      this._innerHTML = String(val);
      this.children = [];
      const re = /<(button|div|span|strong|input|select|details|summary|section|p|h2|header|label|small)([^>]*)>/gi;
      let m;
      while ((m = re.exec(this._innerHTML))) {
        const el = new FakeEl(m[1]);
        const attrs = m[2];
        const idM = attrs.match(/\bid="([^"]+)"/);
        if (idM) { el.id = idM[1]; byId.set(el.id, el); }
        const clsM = attrs.match(/\bclass="([^"]+)"/);
        if (clsM) { el.className = clsM[1]; clsM[1].split(/\s+/).forEach(c => c && el._classes.add(c)); }
        const dataRe = /\bdata-([a-z-]+)(?:="([^"]*)")?/g;
        let dm;
        while ((dm = dataRe.exec(attrs))) {
          const key = dm[1].replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          el.dataset[key] = dm[2] ?? '';
        }
        el.parentNode = this;
        this.children.push(el);
      }
    }
    get innerHTML() { return this._innerHTML; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'hidden') this.hidden = true; }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    toggleAttribute(k, force) { if (k === 'disabled') this.disabled = !!force; }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    }
    removeEventListener() {}
    click() {
      if (this.disabled) return;
      for (const fn of (this._listeners.get('click') || [])) {
        fn({ target: this, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
      }
    }
    appendChild(c) { c.parentNode = this; this.children.push(c); if (c.id) byId.set(c.id, c); return c; }
    insertBefore(c) { return this.appendChild(c); }
    insertAdjacentElement(pos, el) { if (el.id) byId.set(el.id, el); return el; }
    querySelector(sel) {
      if (sel.startsWith('#')) return byId.get(sel.slice(1)) || null;
      if (sel.startsWith('[data-')) {
        const attr = sel.slice(6, -1).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        return this.children.find(c => attr in c.dataset) || null;
      }
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        return this.children.find(c => c._classes.has(cls)) || null;
      }
      return null;
    }
    querySelectorAll(sel) {
      if (sel.startsWith('[data-')) {
        const attr = sel.slice(6, -1).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        return this.children.filter(c => attr in c.dataset);
      }
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        return this.children.filter(c => c._classes.has(cls));
      }
      return [];
    }
    closest() { return null; }
    remove() {}
    focus() {}
    getBoundingClientRect() { return { width: 320, height: 340, top: 0, left: 0 }; }
  }

  const doc = {
    readyState: 'complete',
    body: new FakeEl('body'),
    head: new FakeEl('head'),
    hidden: false,
    activeElement: null,
    getElementById: id => byId.get(id) || null,
    createElement: tag => new Proxy(new FakeEl(tag), {
      set(target, prop, val) {
        target[prop] = val;
        if (prop === 'id' && val) byId.set(val, target);
        return true;
      }
    }),
    querySelector: () => null,
    querySelectorAll: sel => byId.get('study-session-stage')?.querySelectorAll(sel) || [],
    addEventListener() {},
    removeEventListener() {}
  };
  const storage = new Map();
  const article = {
    id: 1,
    type: 'article',
    name: 'Test Article',
    words: [
      { id: 'w1', word: 'one', meaning: '1', status: 'saved' },
      { id: 'w2', word: 'two', meaning: '2', status: 'saved' },
      { id: 'w3', word: 'three', meaning: '3', status: 'saved' },
      { id: 'w4', word: 'four', meaning: '4', status: 'saved' }
    ]
  };
  const timers = [];
  const flushTimers = () => {
    while (timers.length) {
      const t = timers.shift();
      if (!t.cleared) t.fn();
    }
  };
  const sandbox = {
    console,
    setTimeout: fn => { const id = timers.length + 1; timers.push({ id, fn, cleared: false }); return id; },
    clearTimeout: id => { const t = timers.find(item => item.id === id); if (t) t.cleared = true; },
    requestAnimationFrame: fn => { fn(); return 1; },
    Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp, Promise,
    CustomEvent: class CustomEvent { constructor(t, d) { this.type = t; this.detail = d?.detail; } },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k)
    },
    document: doc,
    navigator: {},
    speechSynthesis: { cancel() {}, speak() {}, getVoices() { return []; } },
    libraryItems: [article],
    escapeHtml: s => String(s),
    hideAllSections() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.addEventListener = () => {};
  sandbox.dispatchEvent = () => {};

  vm.runInNewContext(read('flashcard-study.js'), sandbox, { filename: 'flashcard-study.js' });

  const entries = article.words.slice(0, 2).map((word, index) => ({
    key: `1::id::${word.id}`,
    article,
    articleId: 1,
    articleTitle: article.name,
    chapterId: null,
    chapterTitle: '',
    word,
    sourceIndex: index
  }));
  sandbox.SmartReaderStudy.startEntries(entries, '今日の復習 · 2語', {
    preserveOrder: true,
    continueSource: 'daily',
    requestedCount: 2,
    baseLabel: '今日の復習'
  });

  // Judge both cards as known -> feedback/streak update and session completes with summary layout classes
  for (let i = 0; i < 2; i += 1) {
    const stage = byId.get('study-session-stage');
    const knownBtn = stage.querySelectorAll('[data-result]').find(b => b.dataset.result === 'known');
    assert.ok(knownBtn, `known button should exist on card ${i + 1}`);
    assert.doesNotThrow(() => { knownBtn.click(); });
    const feedback = byId.get('study-answer-feedback');
    assert.equal(feedback?.classList.contains('show'), true, `feedback should show on card ${i + 1}`);
    assert.equal(feedback?.classList.contains('known'), true, `feedback should mark known on card ${i + 1}`);
    flushTimers();
  }

  const streak = byId.get('study-session-streak');
  assert.equal(streak?.hidden, false);
  assert.equal(streak?.textContent, '🔥 2');

  const stageEl = byId.get('study-session-stage');
  const overlayEl = byId.get('study-session-overlay');
  assert.equal(stageEl?.classList.contains('study-summary-active'), true);
  assert.equal(overlayEl?.classList.contains('study-summary-mode'), true);

  const stageHtml = stageEl?.innerHTML || '';
  assert.match(stageHtml, /study-session-summary/);
  assert.doesNotMatch(stageHtml, /data-reward-enhanced/);
  assert.doesNotMatch(stageHtml, /study-reward-retry/);
  assert.match(stageHtml, /お疲れさまでした/);
  assert.match(stageHtml, /続けて次の2語を学習/);

  // Closing the session resets summary layout mode and streak badge
  byId.get('study-summary-close')?.click();
  assert.equal(stageEl?.classList.contains('study-summary-active'), false);
  assert.equal(overlayEl?.classList.contains('study-summary-mode'), false);
  assert.equal(streak?.hidden, true);
  assert.equal(streak?.textContent, '');

  // Session with an unsure card renders a single native retry button without legacy duplicates
  sandbox.SmartReaderStudy.startEntries(entries, '今日の復習 · 2語', {
    preserveOrder: true,
    continueSource: 'daily',
    requestedCount: 2,
    baseLabel: '今日の復習'
  });
  byId.get('study-session-stage').querySelectorAll('[data-result]').find(b => b.dataset.result === 'unsure').click();
  flushTimers();
  byId.get('study-session-stage').querySelectorAll('[data-result]').find(b => b.dataset.result === 'known').click();
  flushTimers();
  const retryHtml = byId.get('study-session-stage')?.innerHTML || '';
  assert.equal((retryHtml.match(/id="study-summary-retry-missed"/g) || []).length, 1);
  assert.doesNotMatch(retryHtml, /study-reward-retry/);
});

test('audit fixes: mobile autoplay hides touch actions, reward UI is integrated into flashcard-study, reverse mode & autoplay safety work', () => {
  const tuningSrc = read('flashcard-ui-tuning.js');
  const indexHtml = read('index.html');
  const studySrc = read('flashcard-study.js');
  const centerSrc = read('study-center.js');

  // 1. Mobile .study-touch-actions respects [hidden]
  assert.match(tuningSrc, /\.study-touch-actions\[hidden\]\s*\{[\s\S]*?display:\s*none\s*!important/);

  // 2. study-reward-ui.js is removed and integrated into flashcard-study.js without MutationObserver or data-reward-enhanced
  assert.equal(fs.existsSync(path.join(root, 'study-reward-ui.js')), false);
  assert.doesNotMatch(indexHtml, /study-reward-ui\.js/);
  assert.match(studySrc, /function showAnswerReward\(/);
  assert.match(studySrc, /function setSummaryLayoutMode\(/);
  assert.match(studySrc, /\.study-summary-active/);
  assert.match(studySrc, /\.study-summary-mode/);
  assert.doesNotMatch(studySrc, /MutationObserver/);
  assert.doesNotMatch(studySrc, /data-reward-enhanced/);

  // 5, 6, 7. flashcard-study preserves direction on retry, passes mode to studyView in commitResult & snapshot, and guards autoplay
  assert.match(studySrc, /const direction = session\.direction \|\| uiState\.cardFront \|\| 'term';[\s\S]*?startSession\(selected, label, \{ preserveOrder: true, direction, selectionReason: 'custom' \}\)/);
  assert.match(studySrc, /const rewardStudyMode = session\.direction === 'meaning' \? 'meaning' : 'term';[\s\S]*?studyView\(rewardEntry\.word, rewardStudyMode\)/);
  assert.match(studySrc, /const snapStudyMode = session\.direction === 'meaning' \? 'meaning' : 'term';[\s\S]*?studyView\(entry\.word, snapStudyMode\)/);
  assert.match(studySrc, /if \(autoplayState\.active\) stopAutoplay\(\);/);
  assert.match(studySrc, /function closeSessionSettingsSheet\(\)[\s\S]*?if \(wasOpen && autoplayState\.active && session && !session\.finished\)[\s\S]*?scheduleAutoplayStep\(\);/);

  // 8. study-center syncs uiState.direction with saved cardFront setting
  assert.match(centerSrc, /smartreader:study-settings-updated', event =>[\s\S]*?uiState\.direction = front/);
  assert.match(centerSrc, /if \(settings\.cardFront === 'term' \|\| settings\.cardFront === 'meaning'\)/);
});

test('filtered study: doc tree, status OR filter, excluded articles, and saved conditions', () => {
  const DAY = 86400000;
  const now = Date.now();
  const word = (id, study, extra = {}) => ({ id, word: id, meaning: id, study, ...extra });
  const libraryItems = [
    { id: 'f1', type: 'folder', name: '英語', parentId: null },
    { id: 'f2', type: 'folder', name: 'VOA', parentId: 'f1' },
    { id: 'a1', type: 'article', name: '記事A', parentId: 'f2', words: [
      word('new1', {}),
      word('weakdue', { seenCount: 3, wrongCount: 2, difficultyScore: 90, nextReviewAt: now - DAY }),
      word('due1', { seenCount: 2, knownCount: 2, difficultyScore: 45, nextReviewAt: now - DAY }),
      word('other1', { seenCount: 2, knownCount: 2, difficultyScore: 45, nextReviewAt: now + 7 * DAY }),
      word('suspended1', { seenCount: 1, difficultyScore: 90, nextReviewAt: now - DAY, suspended: true })
    ] },
    { id: 'a2', type: 'article', name: '記事B', parentId: 'f1', words: [
      word('excluded1', { seenCount: 3, wrongCount: 2, difficultyScore: 90, nextReviewAt: now - DAY })
    ] },
    { id: 'a3', type: 'article', name: '単独記事', parentId: null, words: [
      word('rootweak', { seenCount: 3, wrongCount: 2, difficultyScore: 90, nextReviewAt: now + 7 * DAY }, { tags: ['重要'] })
    ] }
  ];
  const storage = new Map();
  storage.set('smart-reader-study-center-settings-v1', JSON.stringify({
    filtered: { excludedArticleIds: ['a2'], selectedTags: [], status: ['weak', 'due'], sort: 'weak', limit: '10', customLimit: 30 }
  }));
  const makeEl = () => ({
    style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, addEventListener() {}, appendChild(c) { return c; },
    querySelector: () => null, querySelectorAll: () => []
  });
  const sandbox = {
    console, setTimeout, clearTimeout, Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp, Promise,
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k)
    },
    document: {
      readyState: 'complete', body: makeEl(), head: makeEl(), hidden: false,
      getElementById: () => null, createElement: makeEl,
      querySelector: () => null, querySelectorAll: () => [], addEventListener() {}
    },
    navigator: {},
    libraryItems,
    hideAllSections() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.addEventListener = () => {};
  sandbox.dispatchEvent = () => {};
  vm.runInNewContext(read('study-center.js'), sandbox, { filename: 'study-center.js' });

  const api = sandbox.SmartReaderStudyCenter;
  // Saved conditions are restored.
  assert.deepEqual([...api.getSettings().filtered.status], ['weak', 'due']);
  assert.deepEqual([...api.getSettings().filtered.excludedArticleIds], ['a2']);
  // weak OR due: weak+due and due-only and weak-only are in;
  // new, other, suspended, and the excluded article are out.
  const ids = [...api.getFilteredEntries().map(entry => entry.word.id)].sort();
  assert.deepEqual(ids, ['due1', 'rootweak', 'weakdue']);
  // One tree: the parent folder covers the subfolder article and its own.
  const tree = api.getDocTree();
  const english = tree.find(node => node.id === 'f1');
  assert.deepEqual([...english.articleIds].sort(), ['a1', 'a2']);
  assert.equal(tree.find(node => node.id === 'a3').type, 'article');
});

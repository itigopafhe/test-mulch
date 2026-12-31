const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const chinese = require('../chinese-learning.js');

const makeState = language => ({activeWorkspace: {kind:'language', contentLanguage:language}});
function withWindow(state, impl) {
    const before = global.window;
    global.window = {SmartReaderWorkspaceState:state};
    try {return impl(global.window);}
    finally {
        chinese.stopSentenceAudio();
        if (before === undefined) delete global.window;
        else global.window = before;
    }
}

test('Reader speech works for English, Japanese, Korean and Spanish Workspace locales', () => {
    for (const [language,locale] of [['en','en-US'],['ja','ja-JP'],['ko','ko-KR'],['es','es-ES'],['fr','fr-FR']]) {
        withWindow(makeState(language), win => {
            const spoken=[];
            win.speechSynthesis={cancel(){},speak(utterance){spoken.push(utterance);}};
            win.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
            chinese.setSpeechRate(1.2);
            assert.equal(chinese.hasReaderSpeech(),true);
            assert.equal(chinese.isChinese(),false);
            assert.equal(chinese.playSentence('Hello. テスト。',null),true);
            assert.equal(spoken[0].lang,locale);
            assert.equal(spoken[0].rate,1.2);
            chinese.stopSentenceAudio();
        });
    }
    chinese.setSpeechRate(0.85);
});

test('general Workspace without content language does not silently use an English voice', () => {
    withWindow({activeWorkspace:{kind:'general'}}, win => {
        win.speechSynthesis={cancel(){},speak(){throw Error('must not speak');}};
        win.SpeechSynthesisUtterance=class {};
        assert.equal(chinese.hasReaderSpeech(), false);
        assert.equal(chinese.playSentence('hello',null),false);
    });
});

function makeDisplay(text) {
    const classes=()=>{const values=new Set();return {
        add:name=>values.add(name),remove:name=>values.delete(name),contains:name=>values.has(name),
        toggle(name,on){if(on)values.add(name);else values.delete(name);}
    };};
    const node={ nodeValue:text, textContent:text, parentElement:{closest:()=>null} };
    const paragraph={
        dataset:{}, children:[node],
        insertAdjacentElement(position, value){
            assert.equal(position,'afterend');
            this.sentenceControls=value;
        }
    };
    const doc={
        createElement(tag){return {
            tagName:tag,className:'',dataset:{},textContent:'',disabled:false,
            classList:classes(), attributes:{}, children:[],
            setAttribute(name,v){this.attributes[name]=v;},
            addEventListener(name,fn){this[name]=fn;},
            appendChild(child){this.children.push(child);}
        };},
        createTextNode(value){return {nodeValue:value,textContent:value};},
        createDocumentFragment(){return {children:[],appendChild(child){this.children.push(child);}};},
        createTreeWalker(){let used=false;return {currentNode:null,nextNode(){
            if(used)return false;used=true;this.currentNode=node;return true;
        }};}
    };
    const display={
        ownerDocument:doc, classList:classes(),
        querySelectorAll:selector=>selector==='p[data-paragraph-index]'?[paragraph]:[]
    };
    return {display,paragraph};
}

test('English Reader preserves original text nodes and places sentence controls outside paragraphs', () => {
    withWindow(makeState('en'), win => {
        const spoken=[];
        win.speechSynthesis={cancel(){},speak(u){spoken.push(u);}};
        win.SpeechSynthesisUtterance=class{constructor(t){this.text=t;}};
        const {display,paragraph}=makeDisplay('Hello world. How are you?');
        chinese.decorateReader(display,{words:[]},true);
        const buttons=paragraph.sentenceControls?.children || [];
        assert.equal(buttons.length,2);
        assert.equal(paragraph.children.length,1, 'paragraph must retain its single original text node');
        assert.equal(paragraph.children[0].nodeValue,'Hello world. How are you?');
        assert.equal(buttons[0].dataset.sentenceNumber, '1');
        assert.equal(buttons[1].dataset.sentenceNumber, '2');
        assert.ok(!paragraph.children.some(n=>n.className==='chinese-character'));
        assert.equal(display.classList.contains('chinese-reader'),false);
        chinese.decorateReader(display,{words:[]},true);
        assert.equal(paragraph.sentenceControls.children.length,2);
        assert.equal(paragraph.children.length,1);
        chinese.playAllSentences(display);
        assert.equal(spoken.length,1);
        assert.equal(spoken[0].text,'Hello world.');
        assert.equal(spoken[0].lang,'en-US');
        spoken[0].onend();
        assert.equal(spoken.length,2);
        assert.equal(spoken[1].text,'How are you?');
        chinese.stopSentenceAudio();
        spoken[1].onend();
        assert.equal(spoken.length,2);
    });
});

test('Reader, new article and chapter editor FAB visibility are screen scoped', () => {
    const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
    const css=fs.readFileSync(require.resolve('../chinese-learning.css'),'utf8');
    const input=app.slice(app.indexOf('function showInputArea('),app.indexOf('function editCurrentArticle('));
    const library=app.slice(app.indexOf('function showLibrary('),app.indexOf('function goToFolder('));
    const reader=app.slice(app.indexOf('function openArticle('),app.indexOf('function isQuestionInChapter('));
    const hide=app.slice(app.indexOf('function hideAllSections('),app.indexOf('function lockReaderScrollForModal('));
    assert.ok(input.includes('hideAllSections()'));
    assert.ok(!input.includes("getElementById('add-btn').style.display = ''"));
    assert.ok(!library.includes("getElementById('add-btn').style.display = ''"));
    assert.ok(reader.includes("classList.add('reader-mode-active')"));
    assert.ok(hide.includes("classList.remove('reader-mode-active')"));
    for (const id of ['#add-btn','#fab-toggle','#bulk-add-btn']) {
        assert.ok(css.includes(id));
    }
    assert.match(css,/not\(\.reader-mode-active\)[\s\S]+display:none !important/);
    assert.match(css,/body\.reader-mode-active #bulk-add-btn/);
});

test('all language Workspaces see audio toolbar, but pinyin toggle is Chinese-only', () => {
    const js=fs.readFileSync(require.resolve('../chinese-learning.js'),'utf8');
    const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
    const css=fs.readFileSync(require.resolve('../chinese-learning.css'),'utf8');
    assert.ok(js.includes('if (wrap) wrap.hidden = !hasReaderSpeech()'));
    assert.ok(js.includes('if (displayOptions) displayOptions.hidden = !isChinese(article)'));
    assert.ok(css.includes('.reader-display-options[hidden]'));
    assert.match(html, /id="reader-mobile-more-menu"[\s\S]*class="reader-display-options[^>]*hidden[\s\S]*id="chinese-reader-pinyin-visible"/);
    assert.doesNotMatch(html, /id="reader-audio-settings-popover"[\s\S]*id="chinese-reader-pinyin-visible"/);
    assert.ok(html.includes('id="reader-selection-play-btn"'));
    assert.ok(html.includes('id="chinese-speech-rate"'));
});

test('Phase 6 supports sentence-level pause/resume, prev/next navigation, and play from selection', () => {
    withWindow(makeState('en'), win => {
        const spoken = [];
        let cancelCount = 0;
        win.speechSynthesis = {
            cancel() { cancelCount += 1; },
            pause() { throw new Error('must use sentence-level cancel instead of unstable speechSynthesis.pause()'); },
            speak(u) { spoken.push(u); }
        };
        win.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };

        const { display, paragraph } = makeDisplay('First sentence. Second sentence. Third sentence.');
        chinese.decorateReader(display, { words: [] }, true);
        assert.equal(chinese.getPlaybackState().totalSentences, 3);
        assert.equal(chinese.getPlaybackState().status, 'idle');

        // Start playback via togglePlayPause, advance to sentence 2, pause, then resume at sentence 2
        assert.equal(chinese.togglePlayPause(display), true);
        assert.equal(chinese.getPlaybackState().status, 'playing');
        assert.equal(chinese.getPlaybackState().currentIndex, 0);
        assert.equal(spoken[0].text, 'First sentence.');

        spoken[0].onend();
        assert.equal(chinese.getPlaybackState().currentIndex, 1);
        assert.equal(spoken[1].text, 'Second sentence.');

        assert.equal(chinese.togglePlayPause(display), true);
        assert.equal(chinese.getPlaybackState().status, 'paused');
        assert.equal(chinese.getPlaybackState().paused, true);
        assert.equal(chinese.getPlaybackState().currentIndex, 1);
        assert.ok(cancelCount >= 1);

        // Resuming replays the paused sentence (index 1), then proceeds to index 2
        assert.equal(chinese.togglePlayPause(display), true);
        assert.equal(chinese.getPlaybackState().status, 'playing');
        assert.equal(spoken.at(-1).text, 'Second sentence.');

        // Next / prev navigation
        assert.equal(chinese.playNextSentence(display), true);
        assert.equal(chinese.getPlaybackState().currentIndex, 2);
        assert.equal(spoken.at(-1).text, 'Third sentence.');

        assert.equal(chinese.playPrevSentence(display), true);
        assert.equal(chinese.getPlaybackState().currentIndex, 1);
        assert.equal(spoken.at(-1).text, 'Second sentence.');

        // Play directly from a selection inside the 2nd sentence
        const textNode = paragraph.children[0];
        const fakeSelection = {
            rangeCount: 1,
            isCollapsed: false,
            getRangeAt: () => ({ startContainer: textNode, startOffset: 19 }),
            toString: () => 'Second sentence'
        };
        display.contains = node => node === textNode || node === paragraph;
        paragraph.contains = node => node === textNode || node === paragraph;
        const foundIdx = chinese.findSentenceIndexFromSelection(display, fakeSelection);
        assert.equal(foundIdx, 1);

        assert.equal(chinese.playAllSentences(display, foundIdx), true);
        assert.equal(spoken.at(-1).text, 'Second sentence.');
        spoken.at(-1).onend();
        assert.equal(spoken.at(-1).text, 'Third sentence.');
        spoken.at(-1).onend();
        assert.equal(chinese.getPlaybackState().status, 'idle');
        assert.equal(chinese.getPlaybackState().currentIndex, -1);

        // Mid-sentence continuous playback speaks from selected offset first, then full subsequent sentences
        const midSelection = {
            rangeCount: 1,
            isCollapsed: false,
            getRangeAt: () => ({ startContainer: textNode, startOffset: 23 }),
            toString: () => 'sentence'
        };
        const target = chinese.findSelectionSpeechTarget(display, midSelection);
        assert.equal(target.sentenceIndex, 1);
        assert.ok(target.offsetInSentence > 0);
        assert.equal(chinese.playFromSelection(display, target), true);
        assert.equal(spoken.at(-1).text, 'sentence.');
        spoken.at(-1).onend();
        assert.equal(spoken.at(-1).text, 'Third sentence.');
        spoken.at(-1).onend();
        assert.equal(chinese.getPlaybackState().status, 'idle');

        // Seekbar navigation when idle and while playing
        assert.equal(chinese.seekToSentence(display, 3), true);
        assert.equal(chinese.getPlaybackState().currentIndex, 2);
        assert.equal(chinese.getPlaybackState().status, 'idle');

        assert.equal(chinese.playAllSentences(display, 0), true);
        assert.equal(chinese.seekToSentence(display, 2), true);
        assert.equal(chinese.getPlaybackState().currentIndex, 1);
        assert.equal(spoken.at(-1).text, 'Second sentence.');
    });
});

test('Phase 6 collapsible audio bar, seekbar slot, selection popover, mobile header, and quickbar are wired cleanly', () => {
    const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
    const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
    const css = fs.readFileSync(require.resolve('../reader-layout.css'), 'utf8');

    // Collapsible audio bar & range seekbar
    assert.match(html, /class="reader-audio-progress-slot"/);
    assert.match(html, /<input type="range" id="reader-audio-seekbar"/);
    assert.match(html, /id="reader-audio-play-btn"/);
    assert.match(html, /id="reader-audio-prev-btn"/);
    assert.match(html, /id="reader-audio-next-btn"/);
    assert.match(html, /id="reader-audio-collapse-btn"/);
    assert.match(html, /polyline points="18 15 12 9 6 15"/);
    assert.match(html, /id="reader-audio-settings-popover"/);
    assert.doesNotMatch(html, /class="reader-audio-rate-label"/);
    assert.doesNotMatch(html, /■ 停止/);
    assert.doesNotMatch(html, /id="chinese-selection-audio"/);

    // 4-item selection pill ("再生 | 連続 | 追加 | 仮")
    assert.match(html, /id="reader-selection-popover"/);
    assert.match(html, /id="reader-selection-speak-btn"[\s\S]*?>再生</);
    assert.match(html, /id="reader-selection-play-btn"[\s\S]*?>連続</);
    assert.match(html, /id="reader-selection-add-btn"[\s\S]*?>追加</);
    assert.match(html, /id="reader-selection-mark-btn"[\s\S]*?>仮</);

    // Mobile 1-row topbar with 3 right buttons & 2-item overflow menu
    assert.match(html, /id="reader-mobile-back-btn"/);
    assert.match(html, /id="reader-mobile-title"/);
    assert.match(html, /id="reader-mobile-search-toggle"/);
    assert.match(html, /id="reader-mobile-audio-toggle"/);
    assert.match(html, /id="reader-mobile-more-btn"/);
    const moreMenuMatch = html.match(/id="reader-mobile-more-menu"[\s\S]*?<\/div>\s*<\/div>/);
    assert.ok(moreMenuMatch);
    assert.match(moreMenuMatch[0], /記事を編集/);
    assert.match(moreMenuMatch[0], /元記事を開く/);
    assert.doesNotMatch(moreMenuMatch[0], /問題/);

    // Bottom quickbar: 4 nav buttons + divider + brown Add button + bookmark popover, no standalone 仮 button
    const quickbarMatch = html.match(/id="mobile-reader-quickbar"[\s\S]*?<\/nav>/);
    assert.ok(quickbarMatch);
    assert.match(html, /id="mobile-bookmark-popover"/);
    assert.match(quickbarMatch[0], /class="quickbar-nav-group"/);
    assert.match(quickbarMatch[0], /class="quickbar-divider"/);
    assert.match(quickbarMatch[0], /id="mobile-quick-add-btn"/);
    assert.doesNotMatch(quickbarMatch[0], /quickAddPendingMarker/);

    assert.match(app, /audioBarCollapsed:\s*false/);
    assert.match(app, /function toggleReaderAudioBarCollapsed\(\)/);
    assert.match(app, /function toggleReaderSearchBar\(/);
    assert.match(app, /function toggleReaderAudioPanel\(/);
    assert.match(app, /function toggleMobileBookmarkPopover\(/);
    assert.match(app, /function playReaderSelectionOnce\(\)/);
    assert.match(app, /function playReaderFromSelection\(\)/);

    assert.match(css, /#reader-wrapper #chinese-reader-options\.reader-audio-bar[\s\S]*var\(--sr-surface-subtle,\s*#faf7f2\)/);
    assert.match(css, /\.reader-audio-bar\.is-collapsed \.reader-audio-progress-slot/);
    assert.match(css, /\.reader-selection-popover\s*\{[\s\S]*var\(--sr-surface,\s*#ffffff\)/);
    assert.match(css, /\.reader-audio-seekbar/);
});

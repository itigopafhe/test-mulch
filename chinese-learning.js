/* Chinese reading and vocabulary adapter. Non-Chinese articles retain legacy data/behavior. */
(function (root, factory) {
    const profile = typeof module === 'object' && module.exports ? require('./language-profile.js') : root.SmartReaderLanguageProfile;
    const targets = typeof module === 'object' && module.exports ? require('./learning-targets.js') : root.SmartReaderLearningTargets;
    const api = factory(profile,targets);
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) {
        root.SmartReaderChinese=api;
        root.addEventListener?.('pagehide',api.stopSentenceAudio);
        root.addEventListener?.('smartreader:workspace-ready',api.stopSentenceAudio);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (profiles,targets) {
    'use strict';

    const PINYIN = 'pinyin';
    let activeSpeech = null;

    function splitSentences(text) { return profiles.sentences(text); }
    function hasReaderSpeech(state) {
        const profile = profiles.active(state);
        return !!(profile.language && profile.locale);
    }

    function characterReadings(text, engine) {
        const api = engine || (typeof window !== 'undefined' ? window.pinyinPro : null);
        const readings = new Map();
        if (!api?.pinyin) return readings;
        // Generate whole Han runs to retain phrase context across highlight spans.
        for (const match of String(text).matchAll(/\p{Script=Han}+/gu)) {
            try {
                const values = api.pinyin(match[0], { toneType: 'symbol', type: 'array' });
                const chars = Array.from(match[0]);
                if (!Array.isArray(values) || values.length !== chars.length) continue;
                let offset = match.index;
                chars.forEach((char, index) => { readings.set(offset, String(values[index])); offset += char.length; });
            } catch (_) { /* Text and audio remain usable without the generator. */ }
        }
        return readings;
    }

    let sequenceToken = 0;
    let speechRate = 0.85;
    let isSeeking = false;
    const sentenceRecords = new WeakMap();
    const buttonRecords = new WeakMap();
    const playbackState = {
        status: 'idle', // 'idle' | 'playing' | 'paused'
        display: null,
        currentIndex: -1,
        totalSentences: 0,
        paused: false
    };

    const PLAY_ICON_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
    const PAUSE_ICON_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';

    function formatSpeechRate(rate) {
        const num = Number(rate);
        if (!Number.isFinite(num)) return '0.85×';
        return `${num === 0.85 ? '0.85' : num.toFixed(1)}×`;
    }

    function getPlaybackState() {
        return { ...playbackState };
    }

    function computeSeekPercent(currentNum, total) {
        if (total <= 0) return 0;
        if (total === 1) return playbackState.currentIndex >= 0 ? 100 : 0;
        const clamped = Math.max(1, Math.min(total, currentNum));
        return Math.round(((clamped - 1) / (total - 1)) * 100);
    }

    function syncBodyAudioState() {
        if (typeof document === 'undefined' || !document.body?.classList) return;
        const isPlaying = playbackState.status === 'playing';
        document.body.classList.toggle('reader-audio-playing', isPlaying);
        if (isPlaying) {
            document.body.classList.add('reader-audio-open');
        }
        const mobileAudioBtn = document.getElementById('reader-mobile-audio-toggle');
        if (mobileAudioBtn) {
            const openOrPlaying = document.body.classList.contains('reader-audio-open') || isPlaying;
            mobileAudioBtn.classList.toggle('is-active', openOrPlaying);
            mobileAudioBtn.setAttribute('aria-expanded', openOrPlaying ? 'true' : 'false');
        }
    }

    function syncAudioBarUi() {
        if (typeof document === 'undefined') return;
        const total = Math.max(0, Number(playbackState.totalSentences) || 0);
        const activeSentenceNum = playbackState.currentIndex >= 0 && total > 0
            ? Math.min(total, playbackState.currentIndex + 1)
            : 0;
        const seekDisplayNum = activeSentenceNum > 0 ? activeSentenceNum : (total > 0 ? 1 : 0);
        const pct = playbackState.currentIndex >= 0 ? computeSeekPercent(seekDisplayNum, total) : 0;
        const isPlaying = playbackState.status === 'playing';
        const isPaused = playbackState.status === 'paused';

        const playBtn = document.getElementById('reader-audio-play-btn');
        if (playBtn) {
            playBtn.classList.toggle('is-playing', isPlaying);
            playBtn.classList.toggle('is-paused', isPaused);
            playBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
            playBtn.setAttribute('aria-label', isPlaying ? '一時停止' : isPaused ? '続きから再生' : '連続再生');
            playBtn.title = isPlaying ? '一時停止' : isPaused ? '続きから再生' : '連続再生';
            const icon = playBtn.querySelector('.reader-audio-play-icon');
            if (icon) icon.innerHTML = isPlaying ? PAUSE_ICON_SVG : PLAY_ICON_SVG;
        }

        if (!isSeeking) {
            const seekbar = document.getElementById('reader-audio-seekbar');
            if (seekbar) {
                seekbar.min = '1';
                seekbar.max = String(Math.max(1, total));
                seekbar.value = String(Math.max(1, seekDisplayNum));
                seekbar.disabled = total === 0;
                seekbar.style?.setProperty?.('--seek-pct', `${pct}%`);
            }
            const progressText = document.getElementById('reader-audio-progress-text');
            if (progressText) progressText.textContent = `${total > 0 ? Math.max(1, activeSentenceNum) : 0} / ${total} 文`;
        }

        const footerSentences = document.getElementById('reader-footer-sentence-count');
        if (footerSentences) {
            footerSentences.textContent = total > 0 ? `${total}文` : '';
        }

        const rateBadge = document.getElementById('reader-audio-rate-badge');
        if (rateBadge) rateBadge.textContent = formatSpeechRate(speechRate);

        const prevBtn = document.getElementById('reader-audio-prev-btn');
        const nextBtn = document.getElementById('reader-audio-next-btn');
        if (prevBtn) prevBtn.disabled = total === 0;
        if (nextBtn) nextBtn.disabled = total === 0;
        if (playBtn) playBtn.disabled = total === 0 || !hasReaderSpeech();
        syncBodyAudioState();
    }

    function previewSeekSentence(value) {
        isSeeking = true;
        if (typeof document === 'undefined') return;
        const total = Math.max(0, Number(playbackState.totalSentences) || 0);
        const num = total > 0 ? Math.max(1, Math.min(total, Number.parseInt(value, 10) || 1)) : 0;
        const progressText = document.getElementById('reader-audio-progress-text');
        if (progressText) progressText.textContent = `${num} / ${total} 文`;
        const seekbar = document.getElementById('reader-audio-seekbar');
        if (seekbar) {
            const pct = total > 1 ? Math.round(((num - 1) / (total - 1)) * 100) : (total === 1 ? 100 : 0);
            seekbar.style?.setProperty?.('--seek-pct', `${pct}%`);
        }
    }

    function seekToSentence(display, value) {
        isSeeking = false;
        const targetDisplay = display || playbackState.display || (typeof document !== 'undefined' ? document.getElementById('text-display') : null);
        const records = targetDisplay ? (sentenceRecords.get(targetDisplay) || []) : [];
        if (!records.length) {
            syncAudioBarUi();
            return false;
        }
        const targetIdx = Math.max(0, Math.min(records.length - 1, (Number.parseInt(value, 10) || 1) - 1));
        const record = records[targetIdx];
        (record.parts[0] || record.paragraph)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        if (playbackState.status === 'playing') {
            return playAllSentences(targetDisplay, targetIdx, 0);
        }
        playbackState.display = targetDisplay;
        playbackState.totalSentences = records.length;
        playbackState.currentIndex = targetIdx;
        syncAudioBarUi();
        return true;
    }

    function setSpeechRate(value) {
        const rate = Number(value);
        if ([0.7,0.85,1,1.2].includes(rate)) speechRate = rate;
        syncAudioBarUi();
        return speechRate;
    }
    function clearSpeech(speech) {
        speech?.button?.setAttribute('aria-pressed','false');
        speech?.overlayButton?.setAttribute('aria-pressed','false');
        speech?.parts?.forEach(part => part.classList.remove('is-speaking'));
    }
    function stopSentenceAudio() {
        sequenceToken++;
        isSeeking = false;
        if (activeSpeech) {
            const previous = activeSpeech;
            activeSpeech = null;
            clearSpeech(previous);
            previous.synthesis?.cancel?.();
        }
        playbackState.status = 'idle';
        playbackState.paused = false;
        playbackState.currentIndex = -1;
        syncAudioBarUi();
    }
    function audioStatus(message) {
        if (typeof document === 'undefined') return;
        const node = document.getElementById('chinese-audio-status');
        if (node) node.textContent = message;
    }
    function speakSentence(text, button, onEnd) {
        const synthesis = typeof window !== 'undefined' ? window.speechSynthesis : null;
        if (!hasReaderSpeech() || !synthesis || !window.SpeechSynthesisUtterance || !String(text).trim()) {
            audioStatus('このWorkspaceでは読み上げを利用できません。音声機能または学習言語を確認してください。'); return false;
        }
        const utterance = new window.SpeechSynthesisUtterance(String(text).trim());
        utterance.lang = profiles.active().locale; utterance.rate = speechRate;
        const record = buttonRecords.get(button);
        const speech = { synthesis, button, utterance, parts:record?.parts || [], overlayButton:record?.overlayButton };
        activeSpeech = speech; button?.setAttribute('aria-pressed','true');
        speech.overlayButton?.setAttribute('aria-pressed','true');
        speech.parts.forEach(part => part.classList.add('is-speaking'));
        utterance.onend = () => {
            if (activeSpeech !== speech) return;
            clearSpeech(speech); activeSpeech = null;
            if (onEnd) onEnd();
        };
        utterance.onerror = () => {
            if (activeSpeech !== speech) return;
            clearSpeech(speech); activeSpeech = null; sequenceToken++;
            playbackState.status = 'idle';
            playbackState.paused = false;
            syncAudioBarUi();
            audioStatus('読み上げできませんでした。端末の音声設定と言語を確認してください。');
        };
        try { synthesis.speak(utterance); return true; }
        catch (_) { utterance.onerror(); return false; }
    }
    function playSentence(text, button) {
        const sameButton = !!activeSpeech && activeSpeech.button === button;
        stopSentenceAudio(); if (sameButton) return true;
        if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
        audioStatus(''); return speakSentence(text,button);
    }
    function playAllSentences(display, startIndex = 0, firstSentenceOffset = 0) {
        const targetDisplay = display || playbackState.display || (typeof document !== 'undefined' ? document.getElementById('text-display') : null);
        const records = targetDisplay ? (sentenceRecords.get(targetDisplay) || []) : [];
        stopSentenceAudio();
        playbackState.display = targetDisplay || null;
        playbackState.totalSentences = records.length;
        if (!records.length) {
            syncAudioBarUi();
            return false;
        }
        const rawStart = Number.parseInt(startIndex, 10);
        const start = Number.isFinite(rawStart) ? Math.max(0, Math.min(records.length - 1, rawStart)) : 0;
        const safeOffset = Math.max(0, Number.parseInt(firstSentenceOffset, 10) || 0);
        const token = sequenceToken;
        let index = start;
        playbackState.status = 'playing';
        playbackState.paused = false;
        playbackState.currentIndex = start;

        const next = () => {
            if (token !== sequenceToken) return;
            if (index >= records.length) {
                playbackState.status = 'idle';
                playbackState.paused = false;
                playbackState.currentIndex = -1;
                syncAudioBarUi();
                return;
            }
            const recordIndex = index;
            const record = records[index++];
            playbackState.currentIndex = recordIndex;
            syncAudioBarUi();
            (record.parts[0] || record.paragraph)?.scrollIntoView?.({ block:'nearest', behavior:'smooth' });
            let textToSpeak = String(record.text || '');
            if (recordIndex === start && safeOffset > 0 && safeOffset < textToSpeak.length) {
                const sliced = textToSpeak.slice(safeOffset).trim();
                if (sliced) textToSpeak = sliced;
            }
            const started = speakSentence(textToSpeak, record.button, next);
            if (!started) {
                playbackState.status = 'idle';
                playbackState.paused = false;
                playbackState.currentIndex = -1;
                syncAudioBarUi();
            }
        };
        audioStatus('');
        if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
        next();
        return true;
    }
    function pauseSentenceAudio() {
        if (playbackState.status !== 'playing') return false;
        sequenceToken++;
        if (activeSpeech) {
            const previous = activeSpeech;
            activeSpeech = null;
            clearSpeech(previous);
            previous.synthesis?.cancel?.();
        }
        playbackState.status = 'paused';
        playbackState.paused = true;
        syncAudioBarUi();
        return true;
    }
    function togglePlayPause(display) {
        const target = display || playbackState.display || (typeof document !== 'undefined' ? document.getElementById('text-display') : null);
        if (playbackState.status === 'playing') {
            return pauseSentenceAudio();
        }
        if (activeSpeech) {
            stopSentenceAudio();
            return true;
        }
        if (playbackState.status === 'paused' && playbackState.currentIndex >= 0) {
            return playAllSentences(target, playbackState.currentIndex, 0);
        }
        return playAllSentences(target, Math.max(0, playbackState.currentIndex), 0);
    }
    function playPrevSentence(display) {
        const target = display || playbackState.display || (typeof document !== 'undefined' ? document.getElementById('text-display') : null);
        const records = target ? (sentenceRecords.get(target) || []) : [];
        if (!records.length) return false;
        const idx = playbackState.currentIndex <= 0 ? 0 : playbackState.currentIndex - 1;
        return playAllSentences(target, idx, 0);
    }
    function playNextSentence(display) {
        const target = display || playbackState.display || (typeof document !== 'undefined' ? document.getElementById('text-display') : null);
        const records = target ? (sentenceRecords.get(target) || []) : [];
        if (!records.length) return false;
        const idx = playbackState.currentIndex < 0 ? 0 : Math.min(records.length - 1, playbackState.currentIndex + 1);
        return playAllSentences(target, idx, 0);
    }
    function findSelectionSpeechTarget(display, selectionOverride = null) {
        const empty = { sentenceIndex: -1, offsetInSentence: 0, selectedText: '' };
        if (!display) return empty;
        const records = sentenceRecords.get(display) || [];
        if (!records.length) return empty;
        const doc = display.ownerDocument;
        const selection = selectionOverride
            || doc?.defaultView?.getSelection?.()
            || (typeof window !== 'undefined' ? window.getSelection?.() : null);
        if (!selection) return empty;
        const range = selection.rangeCount ? selection.getRangeAt(0) : null;
        const startNode = range?.startContainer || selection.anchorNode;
        const startOffset = range ? (Number(range.startOffset) || 0) : (Number(selection.anchorOffset) || 0);
        const selectedStr = String(selection.toString?.() || '').trim();
        if (!startNode) return empty;

        const hasContains = typeof display.contains === 'function';
        if (hasContains && !display.contains(startNode)) return empty;

        // 1. Find enclosing paragraph record group
        const startEl = startNode.nodeType === 1 ? startNode : startNode.parentElement;
        const partOwner = records.find(rec => Array.isArray(rec.parts) && rec.parts.some(part =>
            part === startNode || part?.contains?.(startNode) || startNode?.parentElement === part
        ));
        const matchedParagraph = startEl?.closest?.('p[data-paragraph-index]')
            || partOwner?.paragraph
            || records.find(rec => rec.paragraph && (
                rec.paragraph === startNode
                || rec.paragraph?.contains?.(startNode)
                || rec.paragraph?.children?.includes?.(startNode)
            ))?.paragraph;
        const paraSentences = matchedParagraph ? (sentenceRecords.get(matchedParagraph) || []) : [];

        if (matchedParagraph && paraSentences.length > 0) {
            let charOffset = -1;
            if (doc && typeof doc.createTreeWalker === 'function') {
                const walker = doc.createTreeWalker(matchedParagraph, 4);
                let running = 0;
                while (walker.nextNode()) {
                    const node = walker.currentNode;
                    if (node?.parentElement?.closest?.('button, .reader-sentence-controls')) continue;
                    const len = String(node?.nodeValue ?? '').length;
                    if (node === startNode || node === startEl) {
                        charOffset = running + Math.min(startOffset, len);
                        break;
                    }
                    running += len;
                }
            }
            if (charOffset >= 0) {
                const hit = paraSentences.find(s => charOffset >= Number(s.start || 0) && charOffset < Number(s.end || 0))
                    || paraSentences.find(s => charOffset <= Number(s.end || 0))
                    || paraSentences[paraSentences.length - 1];
                if (hit && Number.isInteger(hit.sentenceIndex)) {
                    return {
                        sentenceIndex: hit.sentenceIndex,
                        offsetInSentence: Math.max(0, charOffset - Number(hit.start || 0)),
                        selectedText: selectedStr
                    };
                }
            }
            if (partOwner && Number.isInteger(partOwner.sentenceIndex)) {
                const subIdx = selectedStr ? String(partOwner.text || '').indexOf(selectedStr) : -1;
                return {
                    sentenceIndex: partOwner.sentenceIndex,
                    offsetInSentence: subIdx >= 0 ? subIdx : 0,
                    selectedText: selectedStr
                };
            }
            if (selectedStr) {
                const textHit = paraSentences.find(s => String(s.text || '').includes(selectedStr));
                if (textHit && Number.isInteger(textHit.sentenceIndex)) {
                    const subIdx = String(textHit.text || '').indexOf(selectedStr);
                    return {
                        sentenceIndex: textHit.sentenceIndex,
                        offsetInSentence: subIdx >= 0 ? subIdx : 0,
                        selectedText: selectedStr
                    };
                }
            }
            if (Number.isInteger(paraSentences[0].sentenceIndex)) {
                return { sentenceIndex: paraSentences[0].sentenceIndex, offsetInSentence: 0, selectedText: selectedStr };
            }
        }

        if (partOwner && Number.isInteger(partOwner.sentenceIndex)) {
            const subIdx = selectedStr ? String(partOwner.text || '').indexOf(selectedStr) : -1;
            return {
                sentenceIndex: partOwner.sentenceIndex,
                offsetInSentence: subIdx >= 0 ? subIdx : 0,
                selectedText: selectedStr
            };
        }

        if (selectedStr) {
            const globalHit = records.find(r => String(r.text || '').includes(selectedStr));
            if (globalHit && Number.isInteger(globalHit.sentenceIndex)) {
                const subIdx = String(globalHit.text || '').indexOf(selectedStr);
                return {
                    sentenceIndex: globalHit.sentenceIndex,
                    offsetInSentence: subIdx >= 0 ? subIdx : 0,
                    selectedText: selectedStr
                };
            }
        }
        return empty;
    }
    function findSentenceIndexFromSelection(display, selectionOverride = null) {
        return findSelectionSpeechTarget(display, selectionOverride).sentenceIndex;
    }
    function playFromSelection(display, fallbackTarget = -1) {
        const target = display || playbackState.display || (typeof document !== 'undefined' ? document.getElementById('text-display') : null);
        const live = findSelectionSpeechTarget(target);
        let idx = live.sentenceIndex;
        let offset = live.offsetInSentence;
        if (idx < 0) {
            if (fallbackTarget && typeof fallbackTarget === 'object' && Number.isInteger(fallbackTarget.sentenceIndex)) {
                idx = fallbackTarget.sentenceIndex;
                offset = Math.max(0, Number.parseInt(fallbackTarget.offsetInSentence, 10) || 0);
            } else if (Number.isInteger(fallbackTarget) && fallbackTarget >= 0) {
                idx = fallbackTarget;
                offset = 0;
            }
        }
        if (idx >= 0) return playAllSentences(target, idx, offset);
        audioStatus('再生を開始したい本文の位置を選択してください。');
        return false;
    }
    function beforeSpeech(utterance) {
        if (activeSpeech && activeSpeech.utterance !== utterance) stopSentenceAudio();
    }

    function language(article, state) { return profiles.active(state).language; }
    function isChinese(article,state) { return profiles.active(state).id === 'zh'; }

    function reading(word) {
        return String((Array.isArray(word?.annotations) ? word.annotations : [])
            .find(item => item?.id === PINYIN)?.value || '').trim();
    }
    function generate(text, engine) {
        const pinyin = engine || (typeof window !== 'undefined' ? window.pinyinPro : null);
        if (!pinyin || typeof pinyin.pinyin !== 'function' || !String(text || '').trim()) return '';
        try {
            return String(pinyin.pinyin(String(text).trim(), { toneType: 'symbol', type: 'string' }) || '').trim();
        } catch (error) {
            if (typeof console !== 'undefined') console.warn('Pinyin generation failed', error);
            return '';
        }
    }
    function applyReading(word, previousWord, article, value) {
        if (!word || !isChinese(article)) return word;
        const previousReading=reading(previousWord || word);
        targets.normalize(word);
        const previous=previousWord?.annotations || word.annotations;
        const annotations=(Array.isArray(previous)?previous:[]).filter(item=>item && item.id!==PINYIN).map(item=>({...item}));
        const input=String(value || '').trim();
        if(input)annotations.push({ id:PINYIN,category:'reading',system:PINYIN,value:input,learnable:true,display:'ruby' });
        word.annotations=annotations;
        if(input && previousReading!==input)targets.changed(word,targets.PINYIN);
        else targets.normalize(word);
        return word;
    }
    function learning(word) {
        return { pinyin:!!reading(word) && targets.readState(word,targets.PINYIN), meaning:targets.readState(word,targets.MEANING) };
    }
    function normalizeLearning(word) { return targets.normalize(word); }
    function setLearning(word,target,learned) {
        if(!word || !targets.managed(word))return;
        if(target==='__all')return targets.setAll(word,learned);
        return targets.set(word,target==='pinyin'?targets.PINYIN:target,learned);
    }
    function setAllLearning(word,learned) { return targets.setAll(word,learned); }
    function mirrorMastery(word) {
        if(word && targets.managed(word))targets.setAll(word,!!word.memorized);
    }
    function countWords(text, article,state) { return profiles.wordSegments(text,state).length; }

    function groupKey(word, article, state) {
        return language(article, state) + '::' + String(word?.word || '').trim().toLocaleLowerCase() + '::'
            + (isChinese(article, state) ? reading(word).toLocaleLowerCase() : '');
    }

    function syncMaskOptions(select) {
        if (!select) return;
        const chinese = isChinese();
        if (select.dataset.languageProfile === String(chinese)) return;
        const value = select.value;
        select.replaceChildren();
        const options = chinese
            ? [['learning','拼音と意味を隠す'],['reading','拼音を隠す'],['meaning','意味を隠す'],['word','単語を隠す']]
            : [['both','両方隠す'],['word','単語を隠す'],['meaning','意味を隠す']];
        options.forEach(([id,label]) => {
            const option = select.ownerDocument.createElement('option');
            option.value=id; option.textContent=label; select.appendChild(option);
        });
        select.value=options.some(([id])=>id===value)?value:options[0][0];
        select.dataset.languageProfile=String(chinese);
    }

    // UI entry points; no DOM work during module load.
    function generationHint(text, value, attempted=true) {
        if (typeof document === 'undefined') return;
        const hint=document.querySelector('#chinese-word-field small');
        if(hint)hint.textContent=attempted && /\p{Script=Han}/u.test(text) && !value
            ? '拼音を自動生成できませんでした。手動で入力できます。'
            : '拼音は任意です。空欄のまま保存できます。';
    }
    function syncEditor(article, word) {
        if (typeof document === 'undefined') return;
        const box = document.getElementById('chinese-word-field');
        const input = document.getElementById('input-word-pinyin');
        if (!box || !input) return;
        const active = isChinese(article);
        box.hidden = !active;
        if (!active) { input.value = ''; input.dataset.generated = ''; return; }
        const text = document.getElementById('input-word-text')?.value || '';
        const saved = reading(word);
        const automatic = !word && !saved ? generate(text) : '';
        input.value = saved || automatic;
        input.dataset.generated = automatic;
        input.dataset.userEdited = word && !saved ? "true" : "false";
        generationHint(text,input.value,!word);
    }
    function wordTextChanged() {
        if (typeof document === 'undefined') return;
        const input = document.getElementById('input-word-pinyin');
        if (!input || document.getElementById('chinese-word-field')?.hidden) return;
        if (input.dataset.userEdited === 'true' || (input.value.trim() && input.value !== (input.dataset.generated || ''))) return;
        input.value = generate(document.getElementById('input-word-text')?.value || '');
        input.dataset.generated = input.value;
        generationHint(document.getElementById('input-word-text')?.value || '',input.value);
    }
    function readingEdited() {
        const input=typeof document!=='undefined'?document.getElementById('input-word-pinyin'):null;
        if(input){ input.dataset.userEdited='true'; generationHint('',input.value,false); }
    }
    function regenerate() {
        if (typeof document === 'undefined') return;
        const input = document.getElementById('input-word-pinyin');
        if (!input) return;
        input.dataset.userEdited='false';
        input.value = generate(document.getElementById('input-word-text')?.value || '');
        input.dataset.generated = input.value;
        generationHint(document.getElementById('input-word-text')?.value || '',input.value);
    }
    function syncReaderControls(article, visible) {
        if (typeof document === 'undefined') return;
        const wrap = document.getElementById('chinese-reader-options');
        const toggle = document.getElementById('chinese-reader-pinyin-visible');
        const select = document.getElementById('reader-article-language');
        if (select) select.value = isChinese(article) ? 'zh' : 'en';
        if (wrap) wrap.hidden = !hasReaderSpeech();
        const displayOptions = document.querySelector('.reader-display-options') || wrap?.querySelector('.reader-display-options');
        if (displayOptions) displayOptions.hidden = !isChinese(article);
        if (toggle) toggle.checked = visible !== false;
        const selectionButton = document.getElementById('chinese-selection-audio');
        const display = document.getElementById('text-display');
        if (selectionButton && display) installSelectionAudio(display, selectionButton);
        syncAudioBarUi();
    }
    const selectionSources = new WeakMap();
    const selectionValues = new WeakMap();
    const selectionDocuments = new WeakSet();
    function selectedSourceText(source, selection) {
        if (!source || !selection?.rangeCount || selection.isCollapsed) return '';
        const range = selection.getRangeAt(0);
        return source.contains(range.startContainer) && source.contains(range.endContainer)
            ? String(selection.toString()).trim() : '';
    }
    function installSelectionAudio(source, button) {
        const doc = source.ownerDocument;
        if (!selectionDocuments.has(doc)) {
            selectionDocuments.add(doc);
            doc.addEventListener('selectionchange', () => {
                const selection = doc.defaultView?.getSelection();
                doc.querySelectorAll('[data-chinese-selection-audio]').forEach(control => {
                    const text = hasReaderSpeech() ? selectedSourceText(selectionSources.get(control), selection) : '';
                    // iOS Safari owns the native selection handles and editing menu.
                    // Mutating button.disabled during selectionchange can dismiss them.
                    // Cache only the text here; change the button only on initialization.
                    selectionValues.set(control, text);
                });
            });
        }
        if (!selectionSources.has(button)) {
            button.dataset.chineseSelectionAudio = 'true';
            let pending = '';
            // The selection may collapse when the user taps the playback button.
            // Read it before focus changes, without intercepting text gestures.
            button.addEventListener('pointerdown', event => {
                pending = selectedSourceText(selectionSources.get(button), doc.defaultView?.getSelection())
                    || selectionValues.get(button) || '';
                if (pending) event.preventDefault();
            });
            button.addEventListener('click', event => {
                event.stopPropagation();
                const value = pending
                    || selectedSourceText(selectionSources.get(button), doc.defaultView?.getSelection())
                    || selectionValues.get(button);
                pending = '';
                if (value) playSentence(value, button);
                else audioStatus('先に本文の単語や句を選択してください。');
            });
            const cancelPress = () => {
                pending = '';
            };
            button.addEventListener('pointercancel', cancelPress);
            button.addEventListener('pointerleave', cancelPress);
        }
        selectionSources.set(button, source);
        selectionValues.set(button, '');
        // Keep the control's disabled state stable while a text selection is active.
        button.disabled = !hasReaderSpeech() || !doc.defaultView?.speechSynthesis;
    }
    function decorateNote(card, article) {
        if (!card || !hasReaderSpeech() || card.querySelector('.chinese-note-controls')) return;
        const source = card.querySelector('.block-english');
        if (!source) return;
        source.dataset.chineseNoteSource = 'true';
        decorateReader(source, article, true);
        const doc = card.ownerDocument;
        const controls = doc.createElement('div');
        controls.className = 'chinese-note-controls';
        const label = doc.createElement('label');
        const toggle = doc.createElement('input'); toggle.type = 'checkbox'; toggle.checked = true;
        toggle.addEventListener('change', () => source.classList.toggle('chinese-pinyin-visible', toggle.checked));
        label.append(toggle, doc.createTextNode('拼音'));
        label.hidden = !isChinese(article);
        const selected = doc.createElement('button'); selected.type = 'button'; selected.textContent = '選択範囲を再生';
        selected.title = '原文の単語や句を長押しで選択して再生';
        selected.setAttribute('aria-pressed', 'false');
        controls.append(label, selected);
        source.insertAdjacentElement('afterend', controls);
        installSelectionAudio(source, selected);
    }

    // Keep the original Reader text nodes untouched for iOS Safari selection.
    // Sentence playback controls live after each paragraph, never between words.
    function installParagraphAudioButtons(paragraph, doc, sentences) {
        if (!sentences.length) return;
        const controls = doc.createElement('div');
        controls.className = 'reader-sentence-controls';
        controls.setAttribute('role', 'group');
        controls.setAttribute('aria-label', '文ごとの再生');
        sentences.forEach((record, index) => {
            record.paragraph = paragraph;
            const button = doc.createElement('button');
            button.type = 'button';
            button.className = 'chinese-sentence-audio';
            button.dataset.sentenceNumber = String(index + 1);
            button.setAttribute('aria-label', '文' + (index + 1) + 'を再生: ' + record.text.trim());
            button.setAttribute('aria-pressed', 'false');
            button.title = '文' + (index + 1) + 'を再生／停止';
            button.disabled = !window.speechSynthesis || !window.SpeechSynthesisUtterance;
            record.button = button;
            buttonRecords.set(button, record);
            button.addEventListener('click', event => {
                event.stopPropagation();
                playSentence(record.text, button);
            });
            controls.appendChild(button);
        });
        // Notes use a non-paragraph source element. Put controls after its text.
        // Article controls are siblings, leaving the selectable <p> DOM intact.
        if (paragraph.dataset?.chineseNoteSource) paragraph.appendChild(controls);
        else paragraph.insertAdjacentElement('afterend', controls);
    }

    function decoratePlainSpeechParagraph(paragraph, doc) {
        const walker = doc.createTreeWalker(paragraph, 4);
        const nodes = [];
        while (walker.nextNode()) {
            if (!walker.currentNode.parentElement?.closest?.('button, .chinese-character')) {
                nodes.push(walker.currentNode);
            }
        }
        const text = nodes.map(node => node.nodeValue).join('');
        const sentences = splitSentences(text).map(sentence => ({ ...sentence, parts: [], paragraph }));
        // Do not split, wrap, or replace even a single text node.
        // Keeping text continuous restores Safari's normal selection model.
        installParagraphAudioButtons(paragraph, doc, sentences);
        paragraph.dataset.chineseDecorated = 'true';
        sentenceRecords.set(paragraph, sentences);
        return sentences;
    }

    function decorateReader(display, article, visible) {
        if (!display) return;
        const enabled = isChinese(article);
        display.classList.toggle('chinese-reader', enabled);
        display.classList.toggle('chinese-pinyin-visible', enabled && visible !== false);
        if (!hasReaderSpeech()) return;
        const doc = display.ownerDocument;
        const records = [];
        const paragraphs = display.dataset?.chineseNoteSource ? [display] : display.querySelectorAll('p[data-paragraph-index]');
        paragraphs.forEach(paragraph => {
            if (paragraph.dataset.chineseDecorated) { records.push(...(sentenceRecords.get(paragraph) || [])); return; }
            if (!enabled) {
                records.push(...decoratePlainSpeechParagraph(paragraph, doc));
                return;
            }
            const walker = doc.createTreeWalker(paragraph, 4);
            const nodes = [];
            while (walker.nextNode()) {
                if (!walker.currentNode.parentElement.closest('button, .chinese-character')) nodes.push(walker.currentNode);
            }
            const text = nodes.map(node => node.nodeValue).join('');
            const readings = characterReadings(text);
            const wordRanges=new Map();
            let sourceOffset=0;
            nodes.forEach(node=>{
                const element=node.parentElement.closest('.word-highlight[data-word-index]');
                if(element){
                    const range=wordRanges.get(element) || {start:sourceOffset,text:''};
                    range.text+=node.nodeValue; wordRanges.set(element,range);
                }
                sourceOffset+=node.nodeValue.length;
            });
            wordRanges.forEach((range,element)=>{
                if (Array.from(range.text).length <= 8) element.classList.add('chinese-word-unit');
                const value=reading(article?.words?.[Number(element.dataset.wordIndex)]);
                if(!value)return;
                const syllables=value.split(/\s+/).filter(Boolean);
                const chars=Array.from(range.text);
                if(syllables.length===chars.length){
                    let index=range.start;
                    chars.forEach((char,i)=>{readings.set(index,syllables[i]);index+=char.length;});
                }else{
                    element.dataset.manualPinyin=value;
                    element.classList.add('chinese-manual-reading');
                }
            });
            const sentences = splitSentences(text).map(sentence => ({...sentence,parts:[]}));
            sentenceRecords.set(paragraph,sentences); records.push(...sentences);
            let sentenceIndex = 0;
            let offset = 0;
            nodes.forEach(node => {
                const fragment = doc.createDocumentFragment();
                const wordElement = node.parentElement.closest('.word-highlight[data-word-index]');
                const word = article?.words?.[Number(wordElement?.dataset.wordIndex)];
                const manual = reading(word).split(/\s+/).filter(Boolean);
                const chars = Array.from(node.nodeValue);
                const override = wordElement && wordElement.textContent === node.nodeValue
                    && manual.length === chars.length;
                chars.forEach((char, index) => {
                    const pinyin = override ? manual[index] : readings.get(offset);
                    if (pinyin && /\p{Script=Han}/u.test(char)) {
                        const span = doc.createElement('span');
                        span.className = 'chinese-character';
                        span.dataset.pinyin = pinyin;
                        span.textContent = char;
                        while (sentences[sentenceIndex] && offset >= sentences[sentenceIndex].end) sentenceIndex++;
                        sentences[sentenceIndex]?.parts.push(span);
                        fragment.appendChild(span);
                    } else fragment.appendChild(doc.createTextNode(char));
                    offset += char.length;
                });
                node.replaceWith(fragment);
            });
            installParagraphAudioButtons(paragraph, doc, sentences);
            paragraph.dataset.chineseDecorated = 'true';
        });
        records.forEach((rec, idx) => { rec.sentenceIndex = idx; });
        sentenceRecords.set(display,records);
        if (!display.dataset?.chineseNoteSource) {
            playbackState.display = display;
            playbackState.totalSentences = records.length;
            if (playbackState.status === 'idle') playbackState.currentIndex = -1;
            syncAudioBarUi();
        }
        // The Reader overlay never wraps or edits its paragraph text nodes.
        // If geometric positioning is unavailable, the paragraph controls remain.
        if (!display.dataset?.chineseNoteSource) {
            window.SmartReaderSentenceOverlay?.attach(display, records,
                record => playSentence(record.text, record.button));
        }
    }
    function attachStudyControls(card,word,article,onChange) {
        if(!card || !targets.managed(word) || typeof document==='undefined')return;
        targets.normalize(word);
        const controls=document.createElement('div');
        controls.className='chinese-study-controls';
        const value=isChinese(article)?reading(word):'';
        if(value){
            const pronunciation=document.createElement('span');
            pronunciation.className='chinese-pinyin-label';
            pronunciation.textContent='拼音: '+value;
            controls.appendChild(pronunciation);
        }
        const status=document.createElement('span');
        status.className='learning-target-summary';
        const summary=targets.summary(word);
        status.textContent=summary.all?'すべて習得済み':summary.partial?'一部習得':'未習得';
        controls.appendChild(status);
        if(!card.querySelector('.word-left input[type="checkbox"]')){
            const label=document.createElement('label');
            label.className='chinese-study-check';
            const all=document.createElement('input');all.type='checkbox';
            targets.syncCheckbox(all,word);
            label.addEventListener('click',event=>event.stopPropagation());
            all.addEventListener('change',()=>{
                if(typeof onChange==='function')onChange('__all',all.checked);
            });
            label.append(all,document.createTextNode('全体習得'));
            controls.appendChild(label);
        }
        targets.targets(word).forEach(target=>{
            const wrapper=document.createElement('label');
            wrapper.className='chinese-study-check';
            const input=document.createElement('input');
            input.type='checkbox';input.checked=target.learned;
            wrapper.addEventListener('click',event=>event.stopPropagation());
            input.addEventListener('change',event=>{
                event.stopPropagation();
                if(typeof onChange==='function')onChange(target.id===targets.PINYIN?'pinyin':target.id,input.checked);
            });
            wrapper.append(input,document.createTextNode(target.label+' 習得済み'));
            controls.appendChild(wrapper);
        });
        card.appendChild(controls);
    }

    return Object.freeze({
        language, isChinese, hasReaderSpeech, reading, generate, applyReading, learning, normalizeLearning,
        setLearning, setAllLearning, mirrorMastery, countWords, groupKey,
        syncEditor, wordTextChanged, readingEdited, regenerate, syncReaderControls,
        decorateReader, decorateNote, selectedSourceText, attachStudyControls, syncMaskOptions, splitSentences, characterReadings,
        playSentence, stopSentenceAudio, pauseSentenceAudio, togglePlayPause, playPrevSentence, playNextSentence,
        playAllSentences, findSelectionSpeechTarget, findSentenceIndexFromSelection, playFromSelection,
        previewSeekSentence, seekToSentence, getPlaybackState, syncAudioBarUi,
        setSpeechRate, beforeSpeech
    });
});

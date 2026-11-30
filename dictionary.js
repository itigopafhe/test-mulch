(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderDictionary = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const AUTO_FILL_SETTING_KEY = 'smart-reader-dict-auto-fill-v1';
    const DEFAULT_BASE_PATH = 'dict-data/ejdict';
    const CHUNK_VERSION = 1;

    const IRREGULAR_LEMMAS = Object.freeze({
        am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
        has: 'have', had: 'have', having: 'have',
        does: 'do', did: 'do', done: 'do',
        went: 'go', gone: 'go', goes: 'go',
        came: 'come',
        saw: 'see', seen: 'see',
        ate: 'eat', eaten: 'eat',
        drank: 'drink', drunk: 'drink',
        wrote: 'write', written: 'write',
        spoke: 'speak', spoken: 'speak',
        broke: 'break', broken: 'break',
        chose: 'choose', chosen: 'choose',
        took: 'take', taken: 'take',
        gave: 'give', given: 'give',
        made: 'make',
        said: 'say',
        told: 'tell',
        knew: 'know', known: 'know',
        thought: 'think',
        brought: 'bring',
        bought: 'buy',
        caught: 'catch',
        taught: 'teach',
        fought: 'fight',
        sought: 'seek',
        found: 'find',
        felt: 'feel',
        kept: 'keep',
        left: 'leave',
        lost: 'lose',
        met: 'meet',
        paid: 'pay',
        read: 'read',
        ran: 'run',
        sat: 'sit',
        slept: 'sleep',
        stood: 'stand',
        understood: 'understand',
        won: 'win',
        held: 'hold',
        heard: 'hear',
        built: 'build',
        sent: 'send',
        spent: 'spend',
        lent: 'lend',
        bent: 'bend',
        began: 'begin', begun: 'begin',
        sang: 'sing', sung: 'sing',
        swam: 'swim', swum: 'swim',
        flew: 'fly', flown: 'fly',
        grew: 'grow', grown: 'grow',
        drew: 'draw', drawn: 'draw',
        threw: 'throw', thrown: 'throw',
        wore: 'wear', worn: 'wear',
        tore: 'tear', torn: 'tear',
        forgot: 'forget', forgotten: 'forget',
        got: 'get', gotten: 'get',
        became: 'become',
        fell: 'fall', fallen: 'fall',
        drove: 'drive', driven: 'drive',
        rode: 'ride', ridden: 'ride',
        rose: 'rise', risen: 'rise',
        hid: 'hide', hidden: 'hide',
        bit: 'bite', bitten: 'bite',
        struck: 'strike',
        led: 'lead',
        fed: 'feed',
        bled: 'bleed',
        shook: 'shake', shaken: 'shake',
        stole: 'steal', stolen: 'steal',
        froze: 'freeze', frozen: 'freeze',
        proved: 'prove', proven: 'prove',
        shown: 'show',
        children: 'child',
        men: 'man',
        women: 'woman',
        people: 'person',
        mice: 'mouse',
        geese: 'goose',
        teeth: 'tooth',
        feet: 'foot',
        criteria: 'criterion',
        phenomena: 'phenomenon',
        analyses: 'analysis',
        theses: 'thesis',
        hypotheses: 'hypothesis',
        crises: 'crisis',
        data: 'datum',
        better: 'good', best: 'good',
        worse: 'bad', worst: 'bad',
        further: 'far', furthest: 'far', farther: 'far', farthest: 'far',
        less: 'little', least: 'little',
        more: 'much', most: 'much'
    });

    function normalizeLookupWord(raw) {
        return String(raw || '')
            .trim()
            .toLowerCase()
            .replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
    }

    function pushUnique(list, value) {
        if (value && !list.includes(value)) list.push(value);
    }

    function lemmatizeEnglish(rawWord) {
        const word = normalizeLookupWord(rawWord);
        if (!word) return [];
        const candidates = [word];

        if (IRREGULAR_LEMMAS[word]) {
            pushUnique(candidates, IRREGULAR_LEMMAS[word]);
        }

        // Possessive 's
        if (word.endsWith("'s") && word.length > 2) {
            pushUnique(candidates, word.slice(0, -2));
        }

        // Plurals / 3rd-person singular
        if (word.endsWith('ies') && word.length > 4) {
            pushUnique(candidates, word.slice(0, -3) + 'y');
        }
        if (word.endsWith('ves') && word.length > 4) {
            pushUnique(candidates, word.slice(0, -3) + 'f');
            pushUnique(candidates, word.slice(0, -3) + 'fe');
        }
        if (word.endsWith('es') && word.length > 3) {
            pushUnique(candidates, word.slice(0, -2));
            pushUnique(candidates, word.slice(0, -1));
        }
        if (word.endsWith('s') && word.length > 2 && !word.endsWith('ss')) {
            pushUnique(candidates, word.slice(0, -1));
        }

        // Past tense / participle -ed
        if (word.endsWith('ied') && word.length > 4) {
            pushUnique(candidates, word.slice(0, -3) + 'y');
        }
        if (word.endsWith('ed') && word.length > 3) {
            const stem = word.slice(0, -2);
            pushUnique(candidates, stem);
            pushUnique(candidates, stem + 'e');
            if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
                pushUnique(candidates, stem.slice(0, -1));
            }
        }

        // Progressive / gerund -ing
        if (word.endsWith('ying') && word.length > 4) {
            pushUnique(candidates, word.slice(0, -4) + 'ie');
        }
        if (word.endsWith('ing') && word.length > 4) {
            const stem = word.slice(0, -3);
            pushUnique(candidates, stem);
            pushUnique(candidates, stem + 'e');
            if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
                pushUnique(candidates, stem.slice(0, -1));
            }
        }

        // Comparatives / superlatives / adverbs
        if (word.endsWith('iest') && word.length > 5) {
            pushUnique(candidates, word.slice(0, -4) + 'y');
        }
        if (word.endsWith('est') && word.length > 4) {
            const stem = word.slice(0, -3);
            pushUnique(candidates, stem);
            pushUnique(candidates, stem + 'e');
            if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
                pushUnique(candidates, stem.slice(0, -1));
            }
        }
        if (word.endsWith('ier') && word.length > 4) {
            pushUnique(candidates, word.slice(0, -3) + 'y');
        }
        if (word.endsWith('er') && word.length > 3) {
            const stem = word.slice(0, -2);
            pushUnique(candidates, stem);
            pushUnique(candidates, stem + 'e');
            if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
                pushUnique(candidates, stem.slice(0, -1));
            }
        }
        if (word.endsWith('ily') && word.length > 4) {
            pushUnique(candidates, word.slice(0, -3) + 'y');
        }
        if (word.endsWith('ly') && word.length > 3) {
            const stem = word.slice(0, -2);
            pushUnique(candidates, stem);
            pushUnique(candidates, stem + 'le');
        }

        return candidates;
    }

    function getBucketKey(word) {
        const first = String(word || '').trim().toLowerCase()[0] || '';
        return /^[a-z]$/.test(first) ? first : 'other';
    }

    function createDictionaryClient(options = {}) {
        const memoryCache = new Map();
        const basePath = String(options.basePath || DEFAULT_BASE_PATH).replace(/\/+$/, '');
        const getAssetsStore = () => options.assetsStore || (typeof globalThis !== 'undefined' ? globalThis.SmartReaderStorage?.getDefaultAssetsStore?.() : null);
        const fetcher = options.fetcher || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);

        async function loadChunk(bucketKey) {
            if (memoryCache.has(bucketKey)) return memoryCache.get(bucketKey);

            const store = getAssetsStore();
            const cacheKey = `ejdict:${bucketKey}`;
            if (store && typeof store.getDictChunk === 'function') {
                try {
                    const cached = await store.getDictChunk(cacheKey);
                    if (cached && cached.version === CHUNK_VERSION && cached.entries && typeof cached.entries === 'object') {
                        memoryCache.set(bucketKey, cached.entries);
                        return cached.entries;
                    }
                } catch (_) {}
            }

            if (!fetcher) return {};
            try {
                const response = await fetcher(`${basePath}/${bucketKey}.json`);
                if (!response || !response.ok) return {};
                const entries = await response.json();
                if (!entries || typeof entries !== 'object') return {};
                memoryCache.set(bucketKey, entries);
                if (store && typeof store.putDictChunk === 'function') {
                    store.putDictChunk(cacheKey, entries, CHUNK_VERSION).catch(() => undefined);
                }
                return entries;
            } catch (_) {
                return {};
            }
        }

        async function lookupWord(rawWord) {
            const candidates = lemmatizeEnglish(rawWord);
            if (!candidates.length) {
                return { found: false, headword: '', matchedFrom: '', meaning: '' };
            }

            const loadedBuckets = new Map();
            for (const candidate of candidates) {
                const bucketKey = getBucketKey(candidate);
                if (!loadedBuckets.has(bucketKey)) {
                    loadedBuckets.set(bucketKey, await loadChunk(bucketKey));
                }
                const entries = loadedBuckets.get(bucketKey);
                if (entries && Object.prototype.hasOwnProperty.call(entries, candidate) && entries[candidate]) {
                    return {
                        found: true,
                        headword: candidate,
                        matchedFrom: candidates[0],
                        meaning: String(entries[candidate])
                    };
                }
            }

            return {
                found: false,
                headword: '',
                matchedFrom: candidates[0],
                meaning: ''
            };
        }

        return { loadChunk, lookupWord, clearMemoryCache: () => memoryCache.clear() };
    }

    const defaultClient = createDictionaryClient();

    function isAutoFillEnabled(localStorageRef = typeof localStorage !== 'undefined' ? localStorage : null) {
        try {
            if (!localStorageRef) return true;
            const raw = localStorageRef.getItem(AUTO_FILL_SETTING_KEY);
            return raw === null ? true : raw !== 'false';
        } catch (_) {
            return true;
        }
    }

    function setAutoFillEnabled(enabled, localStorageRef = typeof localStorage !== 'undefined' ? localStorage : null) {
        try {
            if (localStorageRef) localStorageRef.setItem(AUTO_FILL_SETTING_KEY, enabled ? 'true' : 'false');
        } catch (_) {}
    }

    let lookupTimer = null;
    let lookupSeq = 0;
    let meaningUserEdited = false;

    function resetModalState(hasExistingMeaning = false) {
        meaningUserEdited = !!hasExistingMeaning;
        const toggle = typeof document !== 'undefined' ? document.getElementById('dict-autofill-toggle') : null;
        if (toggle) toggle.checked = isAutoFillEnabled();
        const hint = typeof document !== 'undefined' ? document.getElementById('dict-lookup-hint') : null;
        if (hint) {
            hint.textContent = '';
            hint.hidden = true;
        }
    }

    function markMeaningEdited() {
        meaningUserEdited = true;
    }

    async function performModalLookup(forceFill = false) {
        if (typeof document === 'undefined') return null;
        const wordInput = document.getElementById('input-word-text');
        const meaningInput = document.getElementById('input-word-meaning');
        const hint = document.getElementById('dict-lookup-hint');
        if (!wordInput || !meaningInput) return null;

        const query = String(wordInput.value || '').trim();
        if (!query || query.includes(' ') || !/[a-zA-Z]/.test(query)) {
            if (hint) {
                hint.textContent = '';
                hint.hidden = true;
            }
            return null;
        }

        const chinese = typeof globalThis !== 'undefined' ? globalThis.SmartReaderChinese : null;
        const activeArticle = typeof currentArticle !== 'undefined' ? currentArticle : null;
        if (!forceFill && chinese?.isChinese?.(activeArticle)) return null;

        const enabled = isAutoFillEnabled();
        if (!forceFill && !enabled) return null;

        const currentSeq = ++lookupSeq;
        const result = await defaultClient.lookupWord(query);
        if (currentSeq !== lookupSeq) return null;

        if (!result.found) {
            if (hint) {
                hint.textContent = '';
                hint.hidden = true;
            }
            return result;
        }

        const lemmaNote = result.headword !== result.matchedFrom ? ` (${result.headword})` : '';
        if (hint) {
            hint.textContent = `📖 ${result.headword}${lemmaNote}: ${result.meaning}`;
            hint.hidden = false;
        }

        if (forceFill || (!meaningUserEdited && !String(meaningInput.value || '').trim())) {
            meaningInput.value = result.meaning;
        } else if (!meaningUserEdited && meaningInput.dataset?.dictFilled === 'true') {
            meaningInput.value = result.meaning;
        }
        if (meaningInput.value === result.meaning) {
            meaningInput.dataset.dictFilled = 'true';
        }
        return result;
    }

    function onWordInputChanged() {
        clearTimeout(lookupTimer);
        lookupTimer = setTimeout(() => {
            void performModalLookup(false);
        }, 150);
    }

    function onToggleAutoFill(checked) {
        setAutoFillEnabled(!!checked);
        if (checked) void performModalLookup(false);
    }

    return Object.freeze({
        AUTO_FILL_SETTING_KEY,
        normalizeLookupWord,
        lemmatizeEnglish,
        getBucketKey,
        createDictionaryClient,
        lookupWord: defaultClient.lookupWord,
        loadChunk: defaultClient.loadChunk,
        isAutoFillEnabled,
        setAutoFillEnabled,
        resetModalState,
        markMeaningEdited,
        performModalLookup,
        onWordInputChanged,
        onToggleAutoFill
    });
});

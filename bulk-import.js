(function () {
    'use strict';

    const BULK_FORMAT = 'smart-reader-bulk';
    const BULK_VERSION = 2;
    const SUPPORTED_BULK_VERSIONS = new Set([1, 2]);
    const WORD_POS = new Set(['', 'noun', 'verb', 'adjective', 'adverb', 'phrase', 'preposition', 'conjunction', 'other']);
    const QUESTION_TYPES = new Set(['blank', 'choice', 'vocabulary', 'grammar', 'translation', 'reading', 'free', 'sorting', 'true/false', 'other']);
    const STRUCTURE_KINDS = new Set(['core', 'modifier', 'target']);
    const STRUCTURE_NOTATIONS = new Set(['angle', 'square', 'round']);
    const STRUCTURE_RELATION_TYPES = new Set(['modifies']);

    const state = {
        items: [],
        parsedAt: 0,
        status: '',
        error: false
    };

    function text(value) {
        return String(value ?? '').trim();
    }

    function uniqStrings(value) {
        const source = Array.isArray(value) ? value : String(value ?? '').split(',');
        return [...new Set(source.map(item => String(item ?? '').trim()).filter(Boolean))];
    }

    function activeChapterId() {
        try {
            if (typeof getActiveChapterIdForItem === 'function') return getActiveChapterIdForItem();
        } catch (_) {}
        return currentChapterId ?? null;
    }

    function activeChapter() {
        if (!currentArticle) return null;
        try {
            const chapters = typeof getArticleChapters === 'function' ? getArticleChapters(currentArticle) : [];
            if (!chapters.length) return null;
            const id = activeChapterId();
            return chapters.find(chapter => String(chapter.id) === String(id)) || chapters[0];
        } catch (_) {
            return null;
        }
    }

    function targetLabel() {
        if (!currentArticle) return '記事が開かれていません';
        const chapter = activeChapter();
        return chapter
            ? `${currentArticle.name || '無題'} / ${chapter.title || '本文'}`
            : (currentArticle.name || '無題');
    }

    function getPromptSourceText() {
        const chapter = activeChapter();
        if (chapter && typeof chapter.content === 'string') return chapter.content;
        return String(currentArticle?.content || '');
    }

    function buildAiPrompt() {
        const articleTitle = currentArticle?.name || '無題';
        const chapter = activeChapter();
        const chapterTitle = chapter?.title || '本文';
        const sample = {
            format: BULK_FORMAT,
            version: BULK_VERSION,
            words: [
                {
                    word: '基本形（必須）',
                    surfaceText: '本文中の実際の表記（任意）',
                    meaning: '意味（任意）',
                    partOfSpeech: 'noun | verb | adjective | adverb | phrase | preposition | conjunction | other（任意）',
                    tags: [],
                    memo: '',
                    context: '該当する例文（任意）'
                }
            ],
            notes: [
                {
                    originalText: '対象の原文（必須）',
                    translation: '訳・要約（任意）',
                    extra: '補足解説（任意）',
                    structure: {
                        annotations: [
                            { id: 'a1', text: '対象語句', occurrence: 1, kind: 'core', label: 'S' }
                        ],
                        relations: []
                    }
                }
            ],
            questions: [
                {
                    selectedText: '根拠となる本文（任意）',
                    question: '問題文（必須）',
                    answer: '答え（任意）',
                    explanation: '解説（任意）',
                    memo: '',
                    questionType: 'blank | choice | vocabulary | grammar | translation | reading | free | sorting | true/false | other（任意）',
                    tags: [],
                    difficulty: 3,
                    needsReview: false
                }
            ]
        };

        return `Smart Reader に取り込む学習データを作成してください。\n下の【ユーザーからの指示】に従って作成し、指定の JSON 形式（Smart Reader Bulk Import v2）で出力してください。\n\n対象資料: ${articleTitle}\n対象章: ${chapterTitle}\n\n【厳守ルール】\n- 【ユーザーからの指示】で求められた項目（words / notes / questions）だけを作成し、求められていない配列は [] にする\n- tags・memo・partOfSpeech・structure（文構造）など、指示されていない項目は勝手に作らない（省略または [] / "" にする）\n- id / articleId / chapterId / createdAt / updatedAt は絶対に出力しない\n- JSON データは \`\`\`json コードブロックで出力する\n\n【機能案内・提案（会話の中で適宜）】\n- Smart Reader は単語（words）だけでなく、文構造つきノート（notes.structure で S/V/O/C や修飾関係）や復習問題（questions: blank/choice/grammar/translation 等）も取り込めます。\n- ユーザーの指示がシンプルな場合や初回は、JSON の外で短く「必要であれば文構造ノートや復習問題も作成できます」と適宜提案してください（ただし JSON 内には指示された項目以外は絶対に入れないこと）。\n\n【データ形式（Smart Reader Bulk Import v2）】\n- note.structure を使う場合のみ: annotation.kind は core / modifier / target、modifier.notation は angle / square / round、relation.type は modifies\n\`\`\`json\n${JSON.stringify(sample, null, 2)}\n\`\`\`\n\n【ユーザーからの指示】\n（例: 「これから貼る英文から重要な単語だけ10個抜き出して。タグや問題は不要です」）`;
    }

    function extractJsonCandidate(raw) {
        const input = String(raw || '').trim();
        if (!input) throw new Error('貼り付け内容が空です。');

        const fenced = input.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (fenced) return fenced[1].trim();

        const first = input.indexOf('{');
        const last = input.lastIndexOf('}');
        if (first >= 0 && last > first) return input.slice(first, last + 1);
        return input;
    }

    function isTsvHeaderRow(cols) {
        const c0 = text(cols[0]).toLowerCase();
        const c1 = text(cols[1]).toLowerCase();
        return (c0 === 'word' || c0 === '単語') && (c1 === 'meaning' || c1 === '意味');
    }

    function parseTsvWords(raw) {
        const rows = String(raw || '').split(/\r?\n/).filter(line => line.trim() && !line.trim().startsWith('#'));
        if (!rows.length || !rows.some(line => line.includes('\t'))) return null;
        const words = rows.map(line => {
            const cols = line.split('\t');
            if (isTsvHeaderRow(cols)) return null;
            return {
                word: text(cols[0]),
                meaning: text(cols[1]),
                partOfSpeech: text(cols[2]),
                tags: uniqStrings(cols[3]),
                memo: text(cols[4]),
                context: text(cols[5]),
                surfaceText: text(cols[6]) || text(cols[0]),
                ...(cols.length > 7 ? { pinyin: text(cols[7]) } : {})
            };
        }).filter(item => item && item.word && item.meaning);
        return words.length ? { format: BULK_FORMAT, version: BULK_VERSION, words, notes: [], questions: [] } : null;
    }

    function parseBulkPayload(raw) {
        let payload;
        try {
            payload = JSON.parse(extractJsonCandidate(raw));
        } catch (jsonError) {
            const tsv = parseTsvWords(raw);
            if (tsv) return tsv;
            throw new Error('JSONとして解析できませんでした。AIの出力をコードブロックごと貼っても大丈夫です。');
        }

        if (Array.isArray(payload)) {
            throw new Error('トップレベルは配列ではなく Smart Reader Bulk Import のJSONオブジェクトにしてください。');
        }
        if (!payload || typeof payload !== 'object') throw new Error('JSONオブジェクトが必要です。');
        if (payload.data && typeof payload.data === 'object' && !payload.words && !payload.notes && !payload.questions) payload = payload.data;
        if (payload.format !== undefined && text(payload.format) !== BULK_FORMAT) {
            throw new Error(`format は ${BULK_FORMAT} にしてください。`);
        }
        if (payload.version !== undefined) {
            const version = Number(payload.version);
            if (!Number.isInteger(version) || !SUPPORTED_BULK_VERSIONS.has(version)) {
                throw new Error(`Bulk Import version ${payload.version} には対応していません。対応: 1 / 2`);
            }
        }
        return payload;
    }

    function normalizeWord(raw) {
        const word = text(raw?.word);
        const meaning = text(raw?.meaning);
        if (!word || !meaning) return null;
        const partOfSpeech = text(raw?.partOfSpeech);
        const result = {
            word,
            surfaceText: text(raw?.surfaceText) || word,
            meaning,
            partOfSpeech: WORD_POS.has(partOfSpeech) ? partOfSpeech : '',
            tags: uniqStrings(raw?.tags),
            memo: text(raw?.memo),
            context: text(raw?.context)
        };
        if (window.SmartReaderChinese?.isChinese()) {
            const supplied = Array.isArray(raw?.annotations) ? raw.annotations.find(a => a?.id === 'pinyin') : null;
            if (Object.hasOwn(raw, 'pinyin') || supplied) {
                const value = text(Object.hasOwn(raw, 'pinyin') ? raw.pinyin : supplied.value);
                result.annotations = value ? [{ id:'pinyin', category:'reading', system:'pinyin', display:'ruby', learnable:true, value }] : [];
            }
        }
        return result;
    }

    function normalizeStructure(raw) {
        if (raw === undefined || raw === null) return null;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            throw new Error('note.structure はオブジェクトにしてください。');
        }

        const annotationSource = raw.annotations === undefined ? [] : raw.annotations;
        const relationSource = raw.relations === undefined ? [] : raw.relations;
        if (!Array.isArray(annotationSource)) throw new Error('structure.annotations は配列にしてください。');
        if (!Array.isArray(relationSource)) throw new Error('structure.relations は配列にしてください。');

        const ids = new Set();
        const annotations = annotationSource.map((annotation, index) => {
            if (!annotation || typeof annotation !== 'object' || Array.isArray(annotation)) {
                throw new Error(`structure.annotations[${index}] が不正です。`);
            }
            const id = text(annotation.id);
            const annotationText = text(annotation.text);
            const kind = text(annotation.kind);
            if (!id) throw new Error(`structure.annotations[${index}].id は必須です。`);
            if (ids.has(id)) throw new Error(`structure annotation id「${id}」が重複しています。`);
            if (!annotationText) throw new Error(`structure.annotations[${index}].text は必須です。`);
            if (!STRUCTURE_KINDS.has(kind)) {
                throw new Error(`structure.annotations[${index}].kind は core / modifier / target のいずれかにしてください。`);
            }

            let occurrence = 1;
            if (annotation.occurrence !== undefined && annotation.occurrence !== null && annotation.occurrence !== '') {
                occurrence = Number(annotation.occurrence);
                if (!Number.isInteger(occurrence) || occurrence < 1) {
                    throw new Error(`structure.annotations[${index}].occurrence は1以上の整数にしてください。`);
                }
            }

            const normalized = { id, text: annotationText, occurrence, kind };
            if (kind === 'core') {
                const label = text(annotation.label);
                if (!label) throw new Error(`structure.annotations[${index}].label は core では必須です。`);
                normalized.label = label;
            }
            if (kind === 'modifier') {
                const notation = text(annotation.notation);
                if (!STRUCTURE_NOTATIONS.has(notation)) {
                    throw new Error(`structure.annotations[${index}].notation は angle / square / round のいずれかにしてください。`);
                }
                normalized.notation = notation;
            }
            ids.add(id);
            return normalized;
        });

        const relations = relationSource.map((relation, index) => {
            if (!relation || typeof relation !== 'object' || Array.isArray(relation)) {
                throw new Error(`structure.relations[${index}] が不正です。`);
            }
            const from = text(relation.from);
            const to = text(relation.to);
            const type = text(relation.type);
            if (!from || !to) throw new Error(`structure.relations[${index}] の from / to は必須です。`);
            if (!ids.has(from)) throw new Error(`structure.relations[${index}].from「${from}」に対応するannotationがありません。`);
            if (!ids.has(to)) throw new Error(`structure.relations[${index}].to「${to}」に対応するannotationがありません。`);
            if (!STRUCTURE_RELATION_TYPES.has(type)) {
                throw new Error(`structure.relations[${index}].type は modifies にしてください。`);
            }
            return { from, to, type };
        });

        return { annotations, relations };
    }

    function normalizeNote(raw) {
        const originalText = text(raw?.originalText);
        const translation = text(raw?.translation);
        if (!originalText || !translation) return null;
        const note = {
            originalText,
            translation,
            extra: text(raw?.extra)
        };
        const structure = normalizeStructure(raw?.structure);
        if (structure) note.structure = structure;
        return note;
    }

    function normalizeQuestion(raw) {
        const question = text(raw?.question);
        const answer = text(raw?.answer);
        if (!question || !answer) return null;
        const questionType = text(raw?.questionType);
        const difficulty = Number(raw?.difficulty);
        return {
            selectedText: text(raw?.selectedText),
            question,
            answer,
            explanation: text(raw?.explanation),
            memo: text(raw?.memo),
            questionType: QUESTION_TYPES.has(questionType) ? questionType : 'other',
            tags: uniqStrings(raw?.tags),
            difficulty: Number.isInteger(difficulty) && difficulty >= 1 && difficulty <= 5 ? difficulty : null,
            needsReview: raw?.needsReview === true
        };
    }

    function sameChapter(item, chapterId) {
        if (chapterId === null || chapterId === undefined || chapterId === '') {
            return item?.chapterId === null || item?.chapterId === undefined || item?.chapterId === '';
        }
        return String(item?.chapterId) === String(chapterId);
    }

    function findDuplicate(type, data, chapterId) {
        if (!currentArticle) return -1;
        const list = type === 'word' ? currentArticle.words : type === 'note' ? currentArticle.notes : currentArticle.questions;
        if (!Array.isArray(list)) return -1;
        return list.findIndex(item => {
            if (!item || !sameChapter(item, chapterId)) return false;
            if (type === 'word') return text(item.word).toLowerCase() === data.word.toLowerCase();
            if (type === 'note') return text(item.originalText) === data.originalText;
            return text(item.question) === data.question;
        });
    }

    function buildReviewItems(payload) {
        const chapterId = activeChapterId();
        const items = [];
        const invalid = { words: 0, notes: 0, questions: 0 };

        (Array.isArray(payload.words) ? payload.words : []).forEach((raw, sourceIndex) => {
            const data = normalizeWord(raw);
            if (!data) { invalid.words += 1; return; }
            items.push({ type: 'word', sourceIndex, data, selected: true, duplicateIndex: findDuplicate('word', data, chapterId) });
        });
        (Array.isArray(payload.notes) ? payload.notes : []).forEach((raw, sourceIndex) => {
            const data = normalizeNote(raw);
            if (!data) { invalid.notes += 1; return; }
            items.push({ type: 'note', sourceIndex, data, selected: true, duplicateIndex: findDuplicate('note', data, chapterId) });
        });
        (Array.isArray(payload.questions) ? payload.questions : []).forEach((raw, sourceIndex) => {
            const data = normalizeQuestion(raw);
            if (!data) { invalid.questions += 1; return; }
            items.push({ type: 'question', sourceIndex, data, selected: true, duplicateIndex: findDuplicate('question', data, chapterId) });
        });

        return { items, invalid };
    }

    function modal() {
        return document.getElementById('bulk-import-overlay');
    }

    function setStatus(message, isError = false) {
        state.status = message || '';
        state.error = !!isError;
        const el = document.getElementById('bulk-import-status');
        if (!el) return;
        el.textContent = state.status;
        el.classList.toggle('is-error', state.error);
    }

    function typeLabel(type) {
        return type === 'word' ? '単語' : type === 'note' ? 'ノート' : '問題';
    }

    function itemTitle(item) {
        if (item.type === 'word') return `${item.data.word} — ${item.data.meaning}`;
        if (item.type === 'note') return item.data.originalText;
        return item.data.question;
    }

    function itemSubtitle(item) {
        if (item.type === 'word') return [item.data.surfaceText, window.SmartReaderChinese?.reading(item.data), item.data.partOfSpeech, item.data.tags.map(t => `#${t}`).join(' ')].filter(Boolean).join(' · ');
        if (item.type === 'note') return [
            item.data.translation,
            item.data.structure ? `文構造 ${item.data.structure.annotations.length} annotation` : ''
        ].filter(Boolean).join(' · ');
        return [item.data.answer, item.data.questionType, item.data.difficulty ? `難易度${item.data.difficulty}` : ''].filter(Boolean).join(' · ');
    }

    function renderReview() {
        const container = document.getElementById('bulk-import-review');
        const summary = document.getElementById('bulk-import-summary');
        const saveButton = document.getElementById('bulk-import-save');
        if (!container || !summary || !saveButton) return;

        const counts = { word: 0, note: 0, question: 0, duplicate: 0 };
        state.items.forEach(item => {
            counts[item.type] += 1;
            if (item.duplicateIndex >= 0) counts.duplicate += 1;
        });
        summary.textContent = `単語 ${counts.word}件 / ノート ${counts.note}件 / 問題 ${counts.question}件${counts.duplicate ? ` / 重複候補 ${counts.duplicate}件` : ''}`;
        container.innerHTML = '';

        state.items.forEach((item, index) => {
            const row = document.createElement('div');
            row.className = 'bulk-import-row';
            row.innerHTML = `
                <label class="bulk-import-row-main">
                    <input type="checkbox" data-bulk-check="${index}" ${item.selected ? 'checked' : ''}>
                    <span class="bulk-import-kind">${typeLabel(item.type)}</span>
                    <span class="bulk-import-row-text">
                        <strong></strong>
                        <small></small>
                    </span>
                    ${item.duplicateIndex >= 0 ? '<span class="bulk-import-duplicate">重複</span>' : ''}
                </label>
                <details class="bulk-import-json-details">
                    <summary>内容を編集</summary>
                    <textarea data-bulk-edit="${index}" spellcheck="false"></textarea>
                    <button type="button" data-bulk-apply="${index}">編集を反映</button>
                </details>`;
            row.querySelector('strong').textContent = itemTitle(item);
            row.querySelector('small').textContent = itemSubtitle(item);
            row.querySelector('textarea').value = JSON.stringify(item.data, null, 2);
            container.appendChild(row);
        });

        container.querySelectorAll('[data-bulk-check]').forEach(input => {
            input.addEventListener('change', () => {
                const index = Number(input.dataset.bulkCheck);
                if (state.items[index]) state.items[index].selected = input.checked;
                updateSaveButton();
            });
        });
        container.querySelectorAll('[data-bulk-apply]').forEach(button => {
            button.addEventListener('click', () => applyItemEdit(Number(button.dataset.bulkApply)));
        });
        updateSaveButton();
    }

    function applyItemEdit(index) {
        const item = state.items[index];
        const area = document.querySelector(`[data-bulk-edit="${index}"]`);
        if (!item || !area) return;
        try {
            const raw = JSON.parse(area.value);
            const data = item.type === 'word' ? normalizeWord(raw) : item.type === 'note' ? normalizeNote(raw) : normalizeQuestion(raw);
            if (!data) throw new Error('必須項目が不足しています。');
            item.data = data;
            item.duplicateIndex = findDuplicate(item.type, data, activeChapterId());
            setStatus('編集内容を反映しました。');
            renderReview();
        } catch (error) {
            setStatus(`編集内容を反映できません: ${error.message}`, true);
        }
    }

    function updateSaveButton() {
        const button = document.getElementById('bulk-import-save');
        if (!button) return;
        const count = state.items.filter(item => item.selected).length;
        button.disabled = count === 0;
        button.textContent = count ? `選択した${count}件を追加` : '追加する項目を選択';
    }

    function parseFromTextarea() {
        if (!currentArticle) {
            setStatus('先に登録先の記事を開いてください。', true);
            return;
        }
        const textarea = document.getElementById('bulk-import-input');
        try {
            const payload = parseBulkPayload(textarea?.value || '');
            const { items, invalid } = buildReviewItems(payload);
            state.items = items;
            state.parsedAt = Date.now();
            const invalidCount = invalid.words + invalid.notes + invalid.questions;
            if (!items.length) throw new Error('追加できる単語・ノート・問題が見つかりませんでした。');
            setStatus(invalidCount ? `${items.length}件を解析しました。必須項目不足で${invalidCount}件を除外しました。` : `${items.length}件を解析しました。内容を確認してください。`);
            renderReview();
        } catch (error) {
            state.items = [];
            renderReview();
            setStatus(error.message || '解析に失敗しました。', true);
        }
    }

    async function pasteClipboard() {
        const textarea = document.getElementById('bulk-import-input');
        try {
            if (!navigator.clipboard?.readText) throw new Error('このブラウザではクリップボード読み取りを利用できません。');
            textarea.value = await navigator.clipboard.readText();
            setStatus('クリップボードから貼り付けました。');
        } catch (error) {
            setStatus(`${error.message} テキスト欄へ通常の貼り付けをしてください。`, true);
        }
    }

    async function copyPrompt() {
        if (!currentArticle) {
            setStatus('先に記事を開いてください。', true);
            return;
        }
        try {
            const prompt = window.buildSmartReaderBulkAiPrompt();
            if (!navigator.clipboard?.writeText) throw new Error('クリップボードへコピーできません。');
            await navigator.clipboard.writeText(prompt);
            setStatus('AI用プロンプトをコピーしました。希望の指示と本文を添えてAIへ送ってください。');
        } catch (error) {
            setStatus(error.message || 'コピーに失敗しました。', true);
        }
    }

    async function copyArticleBody() {
        if (!currentArticle) {
            setStatus('先に記事を開いてください。', true);
            return;
        }
        try {
            const body = getPromptSourceText();
            if (!body) throw new Error('コピーできる本文がありません。');
            if (!navigator.clipboard?.writeText) throw new Error('クリップボードへコピーできません。');
            await navigator.clipboard.writeText(body);
            setStatus('現在の章の本文をコピーしました。');
        } catch (error) {
            setStatus(error.message || '本文のコピーに失敗しました。', true);
        }
    }

    function downloadTemplate(kind) {
        let filename;
        let content;
        let mime;
        if (kind === 'tsv') {
            filename = 'smart-reader-words-template.tsv';
            mime = 'text/tab-separated-values;charset=utf-8';
            content = '\uFEFF' + [
                '単語\t意味\t品詞\tタグ\tメモ\t例文\t本文表記',
                'derive\t～に由来する\tverb\t重要,語法\tderive A from B\tThe word is derived from Latin.\tderived'
            ].join('\n');
        } else {
            filename = 'smart-reader-bulk-template.json';
            mime = 'application/json;charset=utf-8';
            content = JSON.stringify({
                format: BULK_FORMAT,
                version: BULK_VERSION,
                words: [
                    {
                        word: 'derive',
                        surfaceText: 'derived',
                        meaning: '～に由来する',
                        partOfSpeech: 'verb',
                        tags: ['重要'],
                        memo: '',
                        context: 'The word is derived from Latin.'
                    }
                ],
                notes: [
                    {
                        originalText: 'The word is derived from Latin.',
                        translation: 'その言葉はラテン語に由来する。',
                        extra: 'be derived from ～「～に由来する」'
                    }
                ],
                questions: [
                    {
                        selectedText: 'The word is derived from Latin.',
                        question: 'be derived from の意味は？',
                        answer: '～に由来する',
                        explanation: 'derive A from B の受動態',
                        questionType: 'grammar',
                        tags: ['語法'],
                        difficulty: 2,
                        needsReview: false
                    }
                ]
            }, null, 2);
        }
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus(`${filename} をダウンロードしました。編集後に貼り付けるか「ファイル読込」で読み込めます。`);
    }

    async function handleTemplateFileUpload(event) {
        const file = event?.target?.files?.[0];
        if (!file) return;
        try {
            const raw = await file.text();
            const input = document.getElementById('bulk-import-input');
            if (input) input.value = raw;
            setStatus(`「${file.name}」を読み込みました。「解析して確認」を押してください。`);
        } catch (error) {
            setStatus(`ファイルの読み込みに失敗しました: ${error.message || error}`, true);
        } finally {
            if (event?.target) event.target.value = '';
        }
    }

    function createNewItem(type, data, chapterId, id, now) {
        if (type === 'word') {
            const item = { id, memorized: false, createdAt: now, updatedAt: now, ...data };
            if (chapterId) item.chapterId = chapterId;
            if (window.SmartReaderChinese?.isChinese()) window.SmartReaderChinese.normalizeLearning(item);
            return item;
        }
        if (type === 'note') {
            const item = { id, createdAt: now, updatedAt: now, ...data };
            if (chapterId) item.chapterId = chapterId;
            return item;
        }
        const item = { id, attempts: [], createdAt: now, updatedAt: now, ...data };
        if (chapterId) item.chapterId = chapterId;
        return item;
    }

    function updateDuplicate(type, index, data, chapterId, now) {
        const list = type === 'word' ? currentArticle.words : type === 'note' ? currentArticle.notes : currentArticle.questions;
        const old = list[index];
        if (!old) return false;
        const preserved = { ...old, ...data, updatedAt: now };
        if (chapterId) preserved.chapterId = old.chapterId || chapterId;
        if (type === 'word') {
            preserved.id = old.id;
            preserved.memorized = !!old.memorized;
            if (window.SmartReaderChinese?.isChinese()) {
                // Omission leaves the saved reading unchanged. Explicit empty input removes it.
                preserved.annotations = old.annotations;
                if (Object.hasOwn(data, 'annotations')) {
                    window.SmartReaderChinese.applyReading(preserved, old, currentArticle, window.SmartReaderChinese.reading(data));
                } else window.SmartReaderChinese.normalizeLearning(preserved);
                if (old.meaning !== data.meaning) window.SmartReaderLearningTargets?.changed(preserved, 'meaning');
            }
            if (old.createdAt !== undefined) preserved.createdAt = old.createdAt;
        }
        if (type === 'question') {
            preserved.id = old.id;
            preserved.attempts = Array.isArray(old.attempts) ? old.attempts : [];
            if (old.createdAt !== undefined) preserved.createdAt = old.createdAt;
        }
        list[index] = preserved;
        return true;
    }

    async function saveSelected() {
        if (!currentArticle) {
            setStatus('登録先の記事がありません。', true);
            return;
        }
        const selectedItems = state.items.filter(item => item.selected);
        if (!selectedItems.length) return;
        const policy = document.getElementById('bulk-import-duplicate-policy')?.value || 'skip';
        const chapterId = activeChapterId();
        const now = Date.now();
        let sequence = 0;
        let added = 0;
        let updated = 0;
        let skipped = 0;
        const readingPosition = typeof rememberReadingPosition === 'function' ? rememberReadingPosition() : null;

        try {
            ensureArticleCollections(currentArticle);
            selectedItems.forEach(item => {
                item.duplicateIndex = findDuplicate(item.type, item.data, chapterId);
                if (item.duplicateIndex >= 0 && policy === 'skip') {
                    skipped += 1;
                    return;
                }
                if (item.duplicateIndex >= 0 && policy === 'update') {
                    if (updateDuplicate(item.type, item.duplicateIndex, item.data, chapterId, now)) updated += 1;
                    return;
                }
                const id = now * 100 + (++sequence);
                const newItem = createNewItem(item.type, item.data, chapterId, id, now);
                if (item.type === 'word') currentArticle.words.push(newItem);
                else if (item.type === 'note') currentArticle.notes.push(newItem);
                else currentArticle.questions.push(newItem);
                added += 1;
            });

            await saveToDB();
            if (typeof rerenderReaderAtPosition === 'function') rerenderReaderAtPosition(readingPosition);
            if (typeof renderList === 'function') renderList(currentTab, document.getElementById('list-search')?.value || '');
            closeBulkImport();
            setTimeout(() => {
                const message = `一括追加完了: 新規 ${added}件${updated ? ` / 更新 ${updated}件` : ''}${skipped ? ` / 重複スキップ ${skipped}件` : ''}`;
                if (typeof alert === 'function') alert(message);
            }, 0);
        } catch (error) {
            console.error(error);
            setStatus(`保存に失敗しました: ${error.message || error}`, true);
        }
    }

    function openBulkImport() {
        if (!currentArticle) {
            alert('一括追加する記事を先に開いてください。');
            return;
        }
        state.items = [];
        const target = document.getElementById('bulk-import-target');
        const input = document.getElementById('bulk-import-input');
        if (target) target.textContent = targetLabel();
        if (input) {
            input.value = '';
            input.placeholder = window.SmartReaderChinese?.isChinese()
                ? 'JSON、またはTSV: 単語・意味・品詞・タグ・メモ・例文・本文表記・拼音（8列目、任意）\n学习\t学ぶ\tverb\t\t\t\t学习\txué xí'
                : 'JSON、またはTSV: 単語・意味・品詞・タグ・メモ・例文・本文表記';
        }
        setStatus('');
        renderReview();
        modal()?.classList.add('show');
        if (typeof lockReaderScrollForModal === 'function') lockReaderScrollForModal();
    }

    function closeBulkImport() {
        modal()?.classList.remove('show');
        state.items = [];
        if (typeof unlockReaderScrollForModal === 'function') unlockReaderScrollForModal();
    }

    function createBulkModal() {
        if (document.getElementById('bulk-import-overlay')) return;
        const overlay = document.createElement('div');
        overlay.id = 'bulk-import-overlay';
        overlay.className = 'modal-overlay';
        overlay.innerHTML = `
            <div class="modal-content bulk-import-modal" role="dialog" aria-modal="true" aria-labelledby="bulk-import-title">
                <div class="bulk-import-heading">
                    <div>
                        <h2 id="bulk-import-title">一括追加</h2>
                        <div class="bulk-import-target-line">追加先: <strong id="bulk-import-target"></strong></div>
                    </div>
                    <button type="button" class="bulk-import-close" aria-label="閉じる">×</button>
                </div>
                <p class="bulk-import-intro">単語・ノート・問題をまとめて追加できます。スプレッドシート等の単語リストや JSON データを下の欄に貼るか、ファイルから読み込んで「解析して確認」を押してください。</p>
                <details class="bulk-import-format-details">
                    <summary>入力できる形式・雛形ダウンロード</summary>
                    <div class="bulk-import-format-body">
                        <p><strong>1. 単語リスト（Excel・スプレッドシートからのコピペ / タブ区切り .tsv）</strong><br>1行に1単語で「単語[Tab]意味[Tab]品詞[Tab]タグ[Tab]メモ[Tab]例文[Tab]本文表記」の順に並べます（単語と意味の2列だけでも取り込めます）。</p>
                        <p><strong>2. JSON 形式（.json）</strong><br>単語・ノート（文構造つき可）・問題をまとめて登録できる形式です。</p>
                        <div class="bulk-import-template-actions">
                            <button type="button" id="bulk-download-tsv" class="btn-sub">単語リスト雛形 (.tsv)</button>
                            <button type="button" id="bulk-download-json" class="btn-sub">一括追加雛形 (.json)</button>
                        </div>
                    </div>
                </details>
                <div class="bulk-import-input-head">
                    <strong>データをここに貼る</strong>
                    <div class="bulk-import-input-tools">
                        <button type="button" id="bulk-import-paste" class="btn-sub">貼付</button>
                        <button type="button" id="bulk-import-file-btn" class="btn-sub">ファイル読込</button>
                        <input type="file" id="bulk-import-file-input" accept=".json,.tsv,.txt,application/json,text/tab-separated-values,text/plain" hidden>
                    </div>
                </div>
                <textarea id="bulk-import-input" class="bulk-import-input" spellcheck="false" placeholder="スプレッドシートからコピーした単語リスト、または JSON データをここに貼り付け…"></textarea>
                <div class="bulk-import-parse-row">
                    <button type="button" id="bulk-import-parse" class="start-btn">解析して確認</button>
                </div>
                <details class="bulk-import-duplicate-details" id="bulk-import-duplicate-details">
                    <summary>重複データの扱い</summary>
                    <label>重複時の処理
                        <select id="bulk-import-duplicate-policy">
                            <option value="skip">スキップ</option>
                            <option value="update">既存を更新</option>
                            <option value="keep">両方保存</option>
                        </select>
                    </label>
                </details>
                <div class="bulk-import-divider"><span>こちらの方法でもできます</span></div>
                <details class="bulk-import-ai-details" id="bulk-import-ai-details">
                    <summary>
                        <span class="bulk-import-ai-summary-main">
                            <span class="bulk-import-ai-badge">AI</span>
                            <span class="bulk-import-ai-title-wrap">
                                <strong>AIで取り込み</strong>
                                <small>形式プロンプトをコピーして ChatGPT 等で作成</small>
                            </span>
                        </span>
                        <span class="bulk-import-ai-chevron" aria-hidden="true">▾</span>
                    </summary>
                    <div class="bulk-import-ai-body">
                        <p class="bulk-import-ai-note">形式とルールだけのプロンプトをコピーできます。作りたい内容の指示や「記事本文をコピー」した本文を添えて AI に送り、返ってきた JSON を上の欄へ貼ってください。</p>
                        <div class="bulk-import-actions-top">
                            <button type="button" id="bulk-import-copy-prompt" class="start-btn">AI用プロンプトをコピー</button>
                            <button type="button" id="bulk-import-copy-article" class="btn-sub">記事本文をコピー</button>
                        </div>
                    </div>
                </details>
                <div id="bulk-import-status" class="bulk-import-status" role="status" aria-live="polite"></div>
                <div id="bulk-import-summary" class="bulk-import-summary"></div>
                <div id="bulk-import-review" class="bulk-import-review"></div>
                <div class="modal-actions bulk-import-bottom-actions">
                    <button type="button" id="bulk-import-cancel" class="btn-cancel">キャンセル</button>
                    <button type="button" id="bulk-import-save" class="btn-save" disabled>追加する項目を選択</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);

        overlay.querySelector('.bulk-import-close').addEventListener('click', closeBulkImport);
        document.getElementById('bulk-import-cancel').addEventListener('click', closeBulkImport);
        document.getElementById('bulk-download-tsv').addEventListener('click', () => downloadTemplate('tsv'));
        document.getElementById('bulk-download-json').addEventListener('click', () => downloadTemplate('json'));
        document.getElementById('bulk-import-file-btn').addEventListener('click', () => document.getElementById('bulk-import-file-input')?.click());
        document.getElementById('bulk-import-file-input').addEventListener('change', handleTemplateFileUpload);
        document.getElementById('bulk-import-copy-prompt').addEventListener('click', copyPrompt);
        document.getElementById('bulk-import-copy-article').addEventListener('click', copyArticleBody);
        document.getElementById('bulk-import-paste').addEventListener('click', pasteClipboard);
        document.getElementById('bulk-import-parse').addEventListener('click', parseFromTextarea);
        document.getElementById('bulk-import-save').addEventListener('click', saveSelected);
        overlay.addEventListener('click', event => {
            if (event.target === overlay) closeBulkImport();
        });
    }

    function createBulkButton() {
        if (document.getElementById('bulk-add-btn')) return;
        const addBtn = document.getElementById('add-btn');
        if (!addBtn) return;
        const button = document.createElement('button');
        button.id = 'bulk-add-btn';
        button.className = 'fab-btn';
        button.type = 'button';
        button.textContent = '一括';
        button.title = '単語・ノート・問題を一括追加';
        button.addEventListener('click', openBulkImport);
        addBtn.insertAdjacentElement('beforebegin', button);

        const syncVisibility = () => {
            const visible = getComputedStyle(addBtn).display !== 'none' && !!currentArticle;
            button.style.display = visible ? '' : 'none';
        };
        new MutationObserver(syncVisibility).observe(addBtn, { attributes: true, attributeFilter: ['style', 'class'] });
        setInterval(syncVisibility, 1000);
        syncVisibility();
    }

    function injectStyle() {
        if (document.getElementById('bulk-import-style')) return;
        const style = document.createElement('style');
        style.id = 'bulk-import-style';
        style.textContent = `
            #bulk-add-btn { bottom: 222px; width: 55px; height: 38px; border-radius: 19px; background: #4f7e88; font-size: 13px; font-weight: 700; }
            .bulk-import-modal { width: min(96vw, 760px); max-width: 760px; max-height: 92vh; padding: 14px 16px; font-size: 14px; overflow-x: hidden; touch-action: pan-y; overscroll-behavior: contain; }
            .bulk-import-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
            .bulk-import-heading h2 { margin: 0 0 2px; font-size: 1.12rem; font-weight: 700; }
            .bulk-import-target-line { color: #6b6055; font-size: 12px; }
            .bulk-import-close { border: 0; background: transparent; width: 30px; height: 30px; font-size: 22px; line-height: 1; cursor: pointer; color: #6b6055; padding: 0; flex: 0 0 auto; }
            .bulk-import-intro { margin: 8px 0; color: #594c3f; font-size: 13px; line-height: 1.5; }
            .bulk-import-format-details { margin: 6px 0 10px; padding: 8px 10px; border: 1px solid #e6dfd5; border-radius: 8px; background: #faf8f5; font-size: 12.5px; }
            .bulk-import-format-details summary { cursor: pointer; font-weight: 700; color: #5c4632; }
            .bulk-import-format-body { margin-top: 8px; display: flex; flex-direction: column; gap: 8px; }
            .bulk-import-format-body p { margin: 0; color: #5c5349; font-size: 12px; line-height: 1.45; }
            .bulk-import-template-actions { display: flex; flex-wrap: wrap; gap: 6px; }
            .bulk-import-input-tools button, .bulk-import-template-actions button { padding: 5px 10px; font-size: 12px; font-weight: 600; border-radius: 7px; border: 1px solid #d7cbbd; background: #fff; color: #4f4135; cursor: pointer; min-height: 30px; }
            .bulk-import-input-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 10px 0 6px; font-size: 13px; color: #3f352d; }
            .bulk-import-input-tools { display: flex; gap: 6px; }
            .bulk-import-input { width: 100%; min-height: 116px; max-height: 30vh; resize: vertical; padding: 9px 10px; border: 1px solid #d5c7b7; border-radius: 8px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; line-height: 1.45; background: #fff; box-sizing: border-box; }
            .bulk-import-parse-row { display: flex; align-items: center; margin-top: 8px; }
            #bulk-import-parse { width: 100%; min-height: 38px; padding: 8px 14px; border-radius: 8px; font-size: 13.5px; font-weight: 700; background: var(--primary); color: #fff; border: none; cursor: pointer; }
            .bulk-import-duplicate-details { margin: 6px 0 0; padding: 2px 2px; border: none; background: transparent; font-size: 12.5px; color: #7a6f64; }
            .bulk-import-duplicate-details summary { cursor: pointer; font-weight: 600; }
            .bulk-import-duplicate-details label { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; padding: 6px 8px; background: #faf8f5; border: 1px solid #ebe4da; border-radius: 7px; color: #5c5349; font-size: 12.5px; }
            .bulk-import-divider { display: flex; align-items: center; gap: 10px; margin: 14px 0 10px; color: #7c7063; font-size: 12px; font-weight: 600; }
            .bulk-import-divider::before, .bulk-import-divider::after { content: ''; flex: 1; height: 1px; background: #e2d8cc; }
            .bulk-import-ai-details { margin: 0; border: 1.5px solid #8eb3be; border-radius: 10px; background: #f2f7f9; overflow: hidden; }
            .bulk-import-ai-details summary { list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; cursor: pointer; }
            .bulk-import-ai-details summary::-webkit-details-marker { display: none; }
            .bulk-import-ai-summary-main { display: flex; align-items: center; gap: 9px; min-width: 0; }
            .bulk-import-ai-badge { display: inline-flex; align-items: center; justify-content: center; padding: 2px 7px; border-radius: 6px; background: #4f7e88; color: #fff; font-size: 11px; font-weight: 700; flex: 0 0 auto; }
            .bulk-import-ai-title-wrap { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
            .bulk-import-ai-title-wrap strong { font-size: 13.5px; color: #244852; }
            .bulk-import-ai-title-wrap small { font-size: 11.5px; color: #4e6b73; font-weight: 400; }
            .bulk-import-ai-chevron { color: #4f7e88; font-size: 14px; transition: transform 0.16s ease; flex: 0 0 auto; }
            .bulk-import-ai-details[open] .bulk-import-ai-chevron { transform: rotate(180deg); }
            .bulk-import-ai-body { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #d9e7ec; }
            .bulk-import-ai-note { margin: 0; color: #3d5860; font-size: 12px; line-height: 1.45; }
            .bulk-import-actions-top { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 2px; }
            .bulk-import-actions-top button { min-height: 36px; padding: 7px 10px; border-radius: 8px; font-size: 12.5px; font-weight: 700; cursor: pointer; }
            #bulk-import-copy-prompt { background: #4f7e88; color: #fff; border: none; }
            #bulk-import-copy-article { background: #fff; color: #244852; border: 1px solid #a8c4cd; }
            .bulk-import-status { min-height: 0; margin-top: 8px; padding: 7px 10px; border-radius: 7px; background: #f3f6f7; color: #3f4e5a; font-size: 12.5px; line-height: 1.4; }
            .bulk-import-status:empty { display: none; }
            .bulk-import-status.is-error { color: #b42318; background: #fff0ed; }
            .bulk-import-summary { margin-top: 8px; font-weight: 700; font-size: 13px; }
            .bulk-import-review { display: grid; gap: 7px; margin-top: 8px; max-height: 34vh; overflow: auto; }
            .bulk-import-row { border: 1px solid #e4dbd1; border-radius: 9px; background: #fff; overflow: hidden; }
            .bulk-import-row-main { display: flex; align-items: center; gap: 8px; padding: 8px 10px; cursor: pointer; }
            .bulk-import-row-main input { flex: 0 0 auto; }
            .bulk-import-kind { flex: 0 0 auto; padding: 2px 7px; border-radius: 999px; background: #eee7de; color: #684b32; font-size: .75em; font-weight: 700; }
            .bulk-import-row-text { min-width: 0; display: grid; gap: 2px; flex: 1; }
            .bulk-import-row-text strong, .bulk-import-row-text small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .bulk-import-row-text small { color: #777; }
            .bulk-import-duplicate { flex: 0 0 auto; color: #9a6700; background: #fff4ce; border-radius: 999px; padding: 2px 7px; font-size: .72em; }
            .bulk-import-json-details { border-top: 1px solid #eee; padding: 7px 10px; background: #fafafa; }
            .bulk-import-json-details summary { cursor: pointer; color: #666; font-size: .8em; }
            .bulk-import-json-details textarea { width: 100%; min-height: 120px; margin-top: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px !important; }
            .bulk-import-json-details button { margin-top: 5px; padding: 5px 9px; border: 1px solid #ccc; border-radius: 6px; background: #fff; cursor: pointer; }
            .bulk-import-bottom-actions { position: sticky; bottom: 0; display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 8px; margin: 12px 0 0; padding: 9px 0 max(6px, env(safe-area-inset-bottom)); background: rgba(255,255,255,.98); border-top: 1px solid #ebe4da; }
            .bulk-import-bottom-actions button { min-height: 38px; padding: 7px 12px; border-radius: 8px; font-size: 13px; font-weight: 600; margin: 0; cursor: pointer; }
            .bulk-import-bottom-actions .btn-cancel { background: #f5f2ed; color: #5c5349; border: 1px solid #ddd4c8; }
            .bulk-import-bottom-actions .btn-save:disabled { opacity: 0.48; cursor: not-allowed; }
            @media (max-width: 700px) {
                #bulk-add-btn { right: 82px; bottom: 30px; width: 56px; height: 36px; }
                .bulk-import-modal { width: 100vw; max-width: none; max-height: 92vh; padding: 13px 14px 10px; }
                .bulk-import-input { min-height: 110px; max-height: 26vh; }
                .bulk-import-review { max-height: 32vh; }
                .bulk-import-row-text strong, .bulk-import-row-text small { white-space: normal; }
            }`;
        document.head.appendChild(style);
    }

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && modal()?.classList.contains('show')) closeBulkImport();
    });

    function initBulkImport() {
        injectStyle();
        createBulkModal();
        createBulkButton();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBulkImport);
    else initBulkImport();

    window.openBulkImport = openBulkImport;
    window.buildSmartReaderBulkAiPrompt = buildAiPrompt;
    window.getSmartReaderBulkArticleText = getPromptSourceText;
})();

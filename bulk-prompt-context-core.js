(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.SmartReaderBulkPromptContext = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const LANGUAGE_NAMES = Object.freeze({
        en: '英語',
        ja: '日本語',
        zh: '中国語',
        es: 'スペイン語',
        ko: '韓国語',
        fr: 'フランス語',
        de: 'ドイツ語',
        pt: 'ポルトガル語',
        it: 'イタリア語'
    });

    function baseLanguageCode(value) {
        return String(value || '').trim().toLowerCase().split(/[-_]/)[0];
    }

    function languageName(value) {
        const code = baseLanguageCode(value);
        return LANGUAGE_NAMES[code] || String(value || '').trim() || '指定言語';
    }

    function parseLegacyPrompt(prompt) {
        const source = String(prompt || '');
        const articleTitle = source.match(/^対象資料:\s*(.+)$/m)?.[1]?.trim() || '無題';
        const chapterTitle = source.match(/^対象章:\s*(.+)$/m)?.[1]?.trim() || '本文';
        const marker = source.match(/【対象(?:英文|本文)】\s*\n([\s\S]*)$/);
        const sourceText = marker ? marker[1] : '';
        return { articleTitle, chapterTitle, sourceText };
    }

    function shouldKeepLegacyEnglishPrompt(state) {
        const active = state?.activeWorkspace;
        const explanation = state?.globalSettings?.explanationLanguage || 'ja';
        return active?.kind === 'language'
            && baseLanguageCode(active.contentLanguage) === 'en'
            && baseLanguageCode(explanation) === 'ja';
    }

    function buildSchemaSample(kind) {
        const wordHint = kind === 'general' ? '<重要語句・用語・概念>' : '<学習対象言語の基本形>';
        const surfaceHint = kind === 'general' ? '<本文中の表記>' : '<本文中の実際の形>';
        const meaningHint = kind === 'general' ? '<要点・定義・意味>' : '<この文脈での意味>';
        const translationHint = kind === 'general' ? '<内容の要約・言い換え>' : '<自然な訳>';
        return {
            format: 'smart-reader-bulk',
            version: 2,
            words: [{
                word: wordHint,
                surfaceText: surfaceHint,
                meaning: meaningHint,
                partOfSpeech: 'other',
                tags: ['重要'],
                memo: '',
                context: '<本文中の該当箇所>'
            }],
            notes: [{
                originalText: '<該当する原文・本文>',
                translation: translationHint,
                extra: '<補足解説>'
            }],
            questions: [{
                selectedText: '<本文中の根拠>',
                question: '<復習問題>',
                answer: '<答え>',
                explanation: '<解説>',
                memo: '',
                questionType: 'other',
                tags: ['重要'],
                difficulty: 3,
                needsReview: true
            }]
        };
    }

    function languagePrompt(parts, state) {
        const active = state.activeWorkspace;
        const targetName = languageName(active.contentLanguage);
        const explanationName = languageName(state?.globalSettings?.explanationLanguage || 'ja');
        const sample = buildSchemaSample('language');
        const chinese = baseLanguageCode(active.contentLanguage) === 'zh';
        if (chinese) sample.words[0].annotations = [{id:'pinyin',category:'reading',system:'pinyin',display:'ruby',learnable:true,value:'<声調記号付きの拼音（任意）>'}];
        const readingInstruction = chinese ? '\n- 拼音は任意。確認できる読みだけ annotations に id:pinyin の形式で入れる。未確認・不要なら省略し、学習済み状態は出力しない' : '';
        return `Smart Reader に取り込む${targetName}学習データを作成してください。\n下の【ユーザーからの指示】に従って作成し、指定の JSON 形式（Smart Reader Bulk Import v2）で出力してください。\n\n学習対象言語: ${targetName}\n解説・意味・翻訳に使う言語: ${explanationName}\n対象資料: ${parts.articleTitle}\n対象章: ${parts.chapterTitle}\n\n【厳守ルール】\n- 【ユーザーからの指示】で求められた項目（words / notes / questions）だけを作成し、求められていない配列は [] にする\n- meaning / translation / extra / 問題文・答え・解説は${explanationName}で書く\n- tags・memo・partOfSpeech・structure（文構造）など、指示されていない項目は勝手に作らない（省略または [] / "" にする）${readingInstruction}\n- id / articleId / chapterId / createdAt / updatedAt は絶対に出力しない\n- サンプル内の山括弧の文字は説明用なので、そのまま出力しない\n- JSON データは \`\`\`json コードブロックで出力する\n\n【機能案内・提案（会話の中で適宜）】\n- Smart Reader は単語（words）だけでなく、文構造つきノート（notes.structure: core/modifier/target）や復習問題（questions）も取り込めます。\n- ユーザーの指示がシンプルな場合や初回は、JSON の外で短く「必要であれば文構造ノートや復習問題も作成できます」と適宜提案してください（ただし JSON 内には指示された項目以外は絶対に入れないこと）。\n\n【データ形式（Smart Reader Bulk Import v2）】\n\`\`\`json\n${JSON.stringify(sample, null, 2)}\n\`\`\`\n\n【ユーザーからの指示】\n（ここに作りたい内容や本文を貼って指示してください）`;
    }

    function generalPrompt(parts, state) {
        const explanationName = languageName(state?.globalSettings?.explanationLanguage || 'ja');
        const sample = buildSchemaSample('general');
        return `Smart Reader に取り込む一般学習・資格学習データを作成してください。\n下の【ユーザーからの指示】に従って作成し、指定の JSON 形式（Smart Reader Bulk Import v2）で出力してください。\n\n解説に使う言語: ${explanationName}\n対象資料: ${parts.articleTitle}\n対象章: ${parts.chapterTitle}\n\n【厳守ルール】\n- 【ユーザーからの指示】で求められた項目（words / notes / questions）だけを作成し、求められていない配列は [] にする\n- 意味・要約・解説は${explanationName}で簡潔に書く（partOfSpeech は言語学的な品詞が不要なら other にする）\n- tags・memo・structure など、指示されていない項目は勝手に作らない（省略または [] / "" にする）\n- id / articleId / chapterId / createdAt / updatedAt は絶対に出力しない\n- サンプル内の山括弧の文字は説明用なので、そのまま出力しない\n- JSON データは \`\`\`json コードブロックで出力する\n\n【機能案内・提案（会話の中で適宜）】\n- Smart Reader は重要語句（words）だけでなく、要約ノート（notes）や確認問題（questions: blank/choice/true/false 等）も取り込めます。\n- ユーザーの指示がシンプルな場合や初回は、JSON の外で短く「必要であれば要約ノートや確認問題も作成できます」と適宜提案してください（ただし JSON 内には指示された項目以外は絶対に入れないこと）。\n\n【データ形式（Smart Reader Bulk Import v2）】\n\`\`\`json\n${JSON.stringify(sample, null, 2)}\n\`\`\`\n\n【ユーザーからの指示】\n（ここに作りたい内容や本文を貼って指示してください）`;
    }

    function contextualizePrompt(originalPrompt, state) {
        if (!state?.activeWorkspace) return String(originalPrompt || '');
        if (shouldKeepLegacyEnglishPrompt(state)) return String(originalPrompt || '');
        const parts = parseLegacyPrompt(originalPrompt);
        return state.activeWorkspace.kind === 'general'
            ? generalPrompt(parts, state)
            : languagePrompt(parts, state);
    }

    return Object.freeze({
        LANGUAGE_NAMES,
        baseLanguageCode,
        languageName,
        parseLegacyPrompt,
        shouldKeepLegacyEnglishPrompt,
        buildSchemaSample,
        contextualizePrompt
    });
});

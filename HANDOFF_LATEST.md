# Smart Reader 最新引き継ぎ補足

> 最終更新: 2026-12-19
> 運用ルールは `AGENTS.md`、過去の経緯は `HANDOFF.md` を参照。ここには現在のリポジトリ状態と直近の変更（PR #47〜#58）をまとめる。

## 現在のリポジトリ / 環境状態

- **Repository**: `itigopafhe/test-mulch`
- **GitHub Pages**: `https://itigopafhe.github.io/test-mulch/`（`main` への反映で自動デプロイ）
- **テストコマンド**: `npm run check:foundation && npm test`（現在 **246/246 pass**）
- **Service Worker キャッシュ**: `smart-reader-shell-v15`（`sw.js`）
- **主要アセットのキャッシュバージョン（`index.html`）**:
  - `style.css?v=1.26` / `study-center.css?v=15` / `reader-layout.css?v=15`
  - `app.js?v=4.36` / `study-center.js?v=26` / `flashcard-study.js?v=1.24` / `bilingual-reader.js?v=5`
  - `reader-vocabulary-highlights.js?v=3` / `global-vocab-multiselect.js?v=1.3` / `global-vocab-mobile-ui.js?v=1.4`
- **外部連携ツール**:
  - iPhone 用ユーザースクリプト: `downloads/smart-reader-companion.user.js`（`v0.3.3`）
  - PC 用 Chrome 拡張機能: `extension/` および `downloads/smart-reader-extension.zip`

## 直近で実装・修正した内容（PR #47〜#58）

### Study（単語学習・フラッシュカード）
- **PR #47**: Study タブを2カード構成に刷新、SRS 判定改善、フラッシュカード UI・導線整理。
- **PR #48**: 今日の復習・起動シートにカスタム出題数（`10語 / 20語 / 全部 / カスタム`）を追加。
- **PR #49**: `study-center.js` 初期化時の TDZ `ReferenceError` 修正と VM 起動スモークテスト追加。
- **PR #50**:
  - **逆向き学習（通常 / 逆向き）**: 絞り込み学習カード・起動シートで選択可能。進捗は `word.reverseStudy` に別カウントで保存し、通常の SRS・`word.memorized` へ影響しない（Undo 対応）。
  - **フラッシュカード内 ⚙ 設定シート**: カードの表（`用語 | 意味`）、用語・意味の自動読み上げ、聞き流し自動進行（ヘッダー `▶/⏸` と同期・めくり間隔 2/3/5秒・Wake Lock）、例文表示（`裏面 | 常に | なし`）。
  - **リザルト画面の続けて学習**: 前回の出題数を引き継ぐ「続けて次の N 語を学習」ボタンと、`−5 / 数値入力 / +5`・「残り全部」カスタム調整。
- **PR #55**: 記事・フォルダ・タグ選択シートの横スクロールを禁止（`grid-template-columns: minmax(0, 1fr)` / `overflow-x: hidden`）、長いタイトルを1行「…」省略して右端の単語数を常時表示。

### Reader（本文・対訳・PDF）
- **PR #51**: 登録語に SRS 習得度ティア（`data-mastery-tier="low" | "mid" | "high"`）を付与し、初期表示オンの**習得度カラーハイライト**を追加。リーダー右上 `…` メニュー（PC は上部バー）から `習得度 / 単色 / 未習得 / オフ` を切替可能（`localStorage` 保存）。
- **PR #52**: iOS Safari で PDF を再度開いた際に白紙になる不具合を修正。
- **PR #57**: 対訳表示中に単語を追加した際、再描画で先頭へ戻らず直前の `.bilingual-rows` スクロール位置を保持するよう修正。
- **PR #58**: 対訳の原文欄（`.bilingual-src`）でも単語・ノートハイライト、習得度カラー切替、ハイライトタップからの詳細・ジャンプに対応。

### Vocabulary / 拡張機能・ユーザースクリプト
- **PR #53**: スマホ版 Vocabulary 絞り込みシートで「出典」を開いた直後に閉じる競合を修正し、ボトムシート（`z-index: 1200`）を下部タブバー（`1100`）より手前に配置。
- **PR #54**: `extension/content.js` および `downloads/smart-reader-companion.user.js`（`v0.3.3`）で、同一テキストノード内の複数単語・複数回出現をすべてハイライトするよう修正（`smart-reader-extension.zip` も再生成済み）。

## 次のチャットで進める予定・候補

1. **ドキュメントの棚卸し・統合**:
   - 古い引き継ぎ・計画メモ（`HANDOFF.md` / `HANDOFF_PHASE4.md` / `STUDY_CENTER_PLAN.md` / `CHINESE_PHASE_A_STATUS.md` など）の整理・アーカイブ判断。
2. **ファイル・コードの整理（リファクタリング）**:
   - 未使用・重複ファイルや CSS の確認、`app.js`・`flashcard-study.js` など肥大化ファイルの安全な整理（既存データ保護・テスト全通過を維持）。
3. **将来検討中の機能**:
   - クラウド同期・アカウント共有（Firebase / Supabase 等の設計から別フェーズで検討）。

## 開発時の注意点

- 既存ユーザーの学習データ（IndexedDB / localStorage）保護を最優先にする（`AGENTS.md` 参照）。
- ユーザーは主に iPhone Safari PWA で利用しているため、JS/CSS 変更時は `sw.js` の `CACHE_NAME` と `index.html` の `?v=` を忘れずに更新する（`tests/library-home-redesign.test.js` にキャッシュバージョンの検証あり）。
- iOS Safari の自動ズーム防止のため、フォーム入力欄は `font-size: 16px` 以上を維持する。
- 変更後は必ず `npm run check:foundation && npm test` を実行して全件通過を確認する。

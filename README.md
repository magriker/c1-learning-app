# C1 English Learning App

Cambridge C1 Advancedの個人用・ローカル学習アプリです。
現在は、サンプル文章と6問の4択問題を読み、全問をまとめて回答できます。
サーバーで採点・保存した後、合計正解数と各問の正答・解説・根拠を表示します。
履歴一覧画面とダッシュボードは今後の開発タスクです。

## 開発環境

- Node.js: 24.22.1以上の24系（`package.json`の`engines`に指定）
- パッケージマネージャー: npm（確認環境: 11.19.1）
- Nuxt 4.6.4 / Vue 3 / TypeScript
- Prisma 7.10.1 / SQLite

バージョンは`node --version`と`npm --version`で確認できます。
Node.js更新直後に古いバージョンが表示される場合は、ターミナルを開き直してください。
`package.json`の`allowScripts`には、Prisma・SQLiteドライバー・esbuildの
インストール処理を、確認したバージョンに限定して許可しています。

## 起動する

プロジェクトルートで以下を実行します。

```powershell
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

ブラウザーで http://127.0.0.1:3000 を開きます。
ポートが使用中の場合は、ターミナルに表示されたURLを使ってください。
終了するときはターミナルで`Ctrl+C`を押します。

ホームの「文章を選んで読む」から文章一覧へ進み、サンプルを開いてください。
開発用の自作教材であり、Cambridgeの公式問題ではありません。

各問で選択肢を選び、最後の「6問まとめて回答する」を押してください。
全問が選択済みになるまでは送信できません。結果表示後は「もう一度解く」で再回答できます。
回答は解くたびに追加保存され、過去の記録は上書きしません。
ページを再読み込みすると未送信の選択と画面の結果は消えますが、保存済みの回答記録はDBに残ります。

## DBと画面のつながり

```text
文章一覧・読解画面（app/pages/reading/）
  → GET /api/passages または GET /api/passages/:id
  → server/services/passages.ts
  → Prisma → SQLite（prisma/dev.db）
```

- DBは文章・設問・選択肢・回答履歴の4テーブルです。
- `db:migrate`は保存済みのマイグレーションを適用し、既存DBを初期化しません。
  Windowsでの初回作成に備えて、ファイルが未作成なら空ファイルだけを先に作ります。
- `db:seed`はサンプルを1件登録します。再実行しても既存の文章や回答履歴を上書きしません。
- 教材取得APIは非アーカイブの教材だけを返し、正答フラグ・解説・根拠は返しません。
- `POST /api/attempts`は`passageId`と全問の`answers`を受け取り、全件を検証・採点・保存します。
  6問の送信につきAttemptを6件作成し、途中で失敗した場合は全件取り消します。
  保存が成功してから正答・解説を返します。送信中は入力を無効にし、HTTPの自動再送もしません。
- 接続先を変える場合は`.env.example`を参考に`.env`を作成してください。
  標準では設定不要で`prisma/dev.db`を使います。相対パスの基準はプロジェクトルートです。
- DB・生成クライアント・個人用の環境変数はGit管理対象外です。
- バックアップはアプリを停止してからDBファイルをコピーしてください。

## 確認する

```powershell
npm run typecheck
npm test
npm run build
```

ブラウザーのテストは、初回にChromiumをインストールしてから実行します。

```powershell
npx playwright install chromium
npm run test:e2e
```

`npm test`はDB登録・再登録・表示順・非公開項目・アーカイブ除外に加え、
一括採点・入力検証・保存失敗時の取り消し・再回答・接続し直した後の永続化を確認します。
`test:e2e`は画面遷移、6問と24選択肢の表示、APIとSSRへの正答漏れ、
存在しない教材の表示、モバイル幅での横はみ出し、一括送信・結果表示・送信失敗時の再操作を確認します。
テスト実行時にOSの一時フォルダーへ専用DBを作るため、個人用DBは使いません。
ブラウザーテストは専用のポート3210と`.nuxt-e2e`ビルド先で起動します。

## 現時点の制約

- 依存関係の監査は`npm audit`で確認できます。
- Nuxt 4.6.4への更新で、旧バージョンのNuxt本体・開発サーバーに関する
  監査警告の原因は解消しました。ただし、間接依存の警告は残っています。
  今回の構成の監査は13件（低7件・中6件）で、高・緊急は0件です。
  主な原因はNitroが利用する`deepmerge`、`glob`、`minimatch`です。
  警告件数には、影響を受ける親パッケージも含まれます。
  `npm audit fix --force`によるNuxtの旧版への変更や、互換性を無視した
  間接依存の強制更新は行っていません。
- サンプルのC1相当の難易度は、公式な評価・保証を受けたものではありません。

## ファイルの役割

- `app/app.vue`: アプリの入口。現在のページを表示します。
- `app/pages/index.vue`: `/`に表示するトップ画面です。
- `app/pages/reading/`: 文章一覧と本文・設問の表示画面です。
- `server/api/passages/`: ブラウザーから呼び出す取得APIです。
- `server/services/passages.ts`: DBから学習用データだけを取得します。
- `server/services/attempts.ts`: 全問の検証・採点・一括保存を行います。
- `server/api/attempts/`: 一括回答APIです。
- `shared/types/attempts.ts`: 回答結果の型を画面とサーバーで共有します。
- `server/utils/`: DB接続先とPrismaクライアントを管理します。
- `prisma/schema.prisma`: 4テーブルの構造を定義します。
- `prisma/migrations/`: DB構造を再現する変更履歴です。
- `prisma/seed-data.ts`: サンプル文章・設問・正答・解説を定義します。
- `prisma7.config.ts`: Prismaの接続先・生成元・シードの設定です。
- `tests/`: テスト専用DBを使う検証です。
- `nuxt.config.ts`: Nuxtの設定とページ共通のタイトルなどを指定します。
- `tsconfig.json`: Nuxtが生成するTypeScript設定を参照します。
- `package.json`: 使用するパッケージと実行コマンドを定義します。
- `package-lock.json`: インストールする依存パッケージのバージョンを固定します。

個人用DBと秘密情報はGitに含めません。

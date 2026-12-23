# C1英語学習アプリ — データベース設計書

- バージョン: 1.0
- 状態: 草案
- データベース: SQLite
- ORM: Prisma
- 対象範囲: Reading and Use of English Part 1〜8の演習

## 1. 設計方針

MVPでは、次の4種類の情報を保存する。

1. **Passage（文章）:** 設問で共有する読解本文。
2. **Question（設問）:** 文章に関連付けられた1つの設問。
3. **QuestionOption（選択肢）:** 4つの選択肢（A〜D）のうちの1つ。
4. **Attempt（回答履歴）:** 学習者が送信した1回の回答。

本文は1件だけ保存し、設問を関連付ける。`Passage.part` は1〜8のいずれかで、既定値は5。Part 1〜3では本文内の `[[1]]`〜`[[8]]` が `Question.order` に対応する。Part 4の `Passage.text` は空文字列とする。Part 6のサンプルはA〜Dの4文を空行で結び、4問の各選択肢で筆者を示す。回答には既存の `Attempt.selectedOptionLabel` を使う。

Part 6の登録フォームと生成下書きでは文章A〜Dを `texts` 配列で扱い、保存時は文章内の空白・改行を整えて同じ `Passage.text` に結合する。設問の比較の根拠には `Question.evidence` を使用する。

Part 2〜4の正答は `Question.acceptedWordsJson` に文字列の配列で保存し、Part 3の元の単語は `Question.wordStem` に保存する。Part 2〜4の入力語・語句は `Attempt.enteredWord` に、Part 1・5で選択したラベルは `Attempt.selectedOptionLabel` に保存する。いずれか一方だけを設定する。

Part 1〜3の解説に使う選択位置は、正答を入れた段落内のUTF-16位置とする。保存した文脈には完成した段落と教材IDを記録し、空欄付きの教材本文はそのまま保持する。Part 1〜3の段落訳の本文ハッシュには、正答を入れた本文を使う。

Part 4は各問の先頭の正答で完成した文を1段落として扱う。設問順に0〜5の段落番号を割り当て、選択位置と完成した文を既存の単語・構文テーブルに保存する。日本語訳は設問順の6文を空行で結んだ本文のハッシュとともに `Passage.translationJson` に保存する。

このMVPでは、AIプロンプト、生成問題、苦手分野、他の試験技能のための専用テーブルは不要とする。
追加機能の単語帳には§10の2テーブルを使用する。

## 2. データモデルの関連

``` text
Passage 1 ─────── * Question 1 ─────── * QuestionOption
                         |
                         |
                         1
                         |
                         *
                      Attempt
```

- 1つのPassageに複数のQuestionが所属する。
- 1つのQuestionに4つのQuestionOptionが所属する。
- 1つのQuestionに、複数回のAttemptが時系列で蓄積される。
- 各Attemptは、回答したQuestionを参照する。

## 3. テーブル定義

### Passage（文章）

設問で共有する読解本文を保存する。

Part 5の記事入力では、本文の語句・改行・前後の空白をそのまま保存する。設問生成で原文を書き換えず、既存の出典カラムと設問・根拠カラムを使うため、専用テーブルや追加カラムは設けない。

| カラム | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| id | String | はい | 主キー |
| title | String? | いいえ | 文章を識別するための任意のタイトル |
| text | String | はい | 読解本文の全文 |
| translationJson | String? | いいえ | 生成モデル・本文ハッシュ・段落順に並ぶ日本語訳のJSON文字列。未生成はnull |
| sourceType | String | はい | 出典種別。例: `official`（公式）、`custom`（自作）、`other`（その他） |
| sourceTitle | String? | いいえ | 書籍、Webサイト、教材の名称 |
| sourceReference | String? | いいえ | ページ、URLなど、出典内の場所を特定する情報 |
| createdAt | DateTime | はい | 作成日時 |
| updatedAt | DateTime | はい | 最終更新日時 |
| isArchived | Boolean | はい | 新しい演習の対象から外されているか |

### Question（設問）

文章に関する1つの設問を保存する。

| カラム | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| id | String | はい | 主キー |
| passageId | String | はい | Passageへの外部キー |
| order | Int | はい | 文章内での表示順 |
| prompt | String | はい | 設問文。Part 4では元の文 |
| keyWord | String? | Part 4 | 変更せずに使う指定語 |
| targetSentence | String? | Part 4 | `[[1]]` で空欄を示した言い換え先の文 |
| explanation | String | はい | 正答の解説 |
| evidence | String? | いいえ | 根拠となる文・段落、または根拠を説明するメモ |
| difficulty | String | はい | 難易度。例: `easy`、`medium`、`hard` |
| category | String | はい | カテゴリ。例: `inference`、`main_idea`、`attitude` |
| createdAt | DateTime | はい | 作成日時 |
| updatedAt | DateTime | はい | 最終更新日時 |
| isArchived | Boolean | はい | 新しい演習の対象から外されているか |

初期カテゴリの推奨値は以下とする。

- `inference`（推論）
- `main_idea`（主旨）
- `author_attitude`（筆者の態度）
- `vocabulary`（語彙）
- `paraphrasing`（言い換え）
- `text_structure`（文章構成）

初期段階では単純な文字列として扱う。カテゴリ独自の説明、並び順、管理画面が必要になるまでは、Categoryテーブルを別途設ける必要はない。

### QuestionOption（選択肢）

設問に対する4つの選択肢を保存する。

| カラム | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| id | String | はい | 主キー |
| questionId | String | はい | Questionへの外部キー |
| label | String | はい | `A`、`B`、`C`、`D`のいずれか |
| text | String | はい | 選択肢の本文 |
| order | Int | はい | 表示順 |
| isCorrect | Boolean | はい | 正答であるか |

各設問の選択肢がちょうど4つであり、正答がちょうど1つであることを、アプリ側の入力検証で保証する。

### Attempt（回答履歴）

送信された1回の回答を保存する。同じ設問に対して複数回の回答を許可する。

| カラム | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| id | String | はい | 主キー |
| questionId | String | はい | Questionへの外部キー |
| selectedOptionLabel | String? | 4択の場合 | 選択したラベル（`A`〜`D`） |
| enteredWord | String? | 記述式の場合 | 入力語・語句（前後の空白を除いた表記） |
| isCorrect | Boolean | はい | サーバー側で判定した正誤 |
| categorySnapshot | String | はい | 回答時点のカテゴリ |
| answeredAt | DateTime | はい | 回答送信日時 |

`categorySnapshot`により、後から設問のカテゴリを変更しても、過去のカテゴリ別集計が変わらないようにする。回答履歴は、変更される可能性がある選択肢の行に依存せず、回答ラベルを保存する。

## 4. データ例

1つの文章に2問の設問がある場合を考える（実際のPart 5のセットには6問を含められる）。

**Passage（文章）**

- id: `passage-001`
- title: `都市の緑地`
- text: `...読解本文...`
- sourceType: `custom`

**Question（設問）**

- id: `question-001`
- passageId: `passage-001`
- order: `1`
- prompt: `筆者は……について何を示唆しているか？`
- category: `inference`

**QuestionOption（選択肢）**

- questionId: `question-001`
- A: `...`、B: `...`、C: `...`、D: `...`
- 1つの選択肢だけを`isCorrect = true`とする。

**Attempt（回答履歴）**

- questionId: `question-001`
- selectedOptionLabel: `B`
- isCorrect: `false`
- categorySnapshot: `inference`

## 5. Prismaスキーマの草案

以下のモデルをPrisma 7.10.1で実装している。接続URLはPrisma 7の設定形式に合わせて
`prisma7.config.ts`で指定し、`server/utils/database-url.ts`でCLIとサーバーの参照先を統一する。
標準のDBファイルは`prisma/dev.db`。生成クライアントはGit管理対象外とする。

``` prisma
generator client {
  provider = "prisma-client"
  output   = "../server/generated/prisma"
}

datasource db {
  provider = "sqlite"
}

model Passage {
  id              String     @id @default(cuid())
  part            Int        @default(5)
  title           String?
  text            String
  sourceType      String     @default("custom")
  sourceTitle     String?
  sourceReference String?
  isArchived      Boolean    @default(false)
  createdAt       DateTime   @default(now())
  updatedAt       DateTime   @updatedAt

  questions       Question[]
}

model Question {
  id          String           @id @default(cuid())
  passageId   String
  order       Int
  prompt      String
  acceptedWordsJson String?
  wordStem    String?
  keyWord     String?
  targetSentence String?
  explanation String
  evidence    String?
  difficulty  String           @default("medium")
  category    String
  isArchived  Boolean          @default(false)
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt

  passage     Passage          @relation(fields: [passageId], references: [id], onDelete: Restrict)
  options     QuestionOption[]
  attempts    Attempt[]

  @@unique([passageId, order])
  @@index([passageId])
  @@index([category])
}

model QuestionOption {
  id         String   @id @default(cuid())
  questionId String
  label      String
  text       String
  order      Int
  isCorrect  Boolean  @default(false)

  question   Question @relation(fields: [questionId], references: [id], onDelete: Cascade)

  @@unique([questionId, label])
  @@unique([questionId, order])
}

model Attempt {
  id                  String   @id @default(cuid())
  questionId          String
  selectedOptionLabel String?
  enteredWord         String?
  isCorrect           Boolean
  categorySnapshot    String
  answeredAt          DateTime @default(now())

  question            Question @relation(fields: [questionId], references: [id], onDelete: Restrict)

  @@index([questionId])
  @@index([answeredAt])
  @@index([categorySnapshot])
}
```

## 6. 重要なデータルール

サーバー側の入力検証とサービスの処理で、以下を保証する。

- 演習で利用する文章には、少なくとも1問の設問があること。
- 各設問にA〜Dの4つの選択肢があること。
- 正答がちょうど1つであること。
- 選択された選択肢が、回答対象の設問に所属すること。
- `isCorrect`はサーバーで計算し、ブラウザーから送信させないこと。
- アーカイブ済みの文章・設問は新しい演習から除外し、履歴では引き続き参照できること。

SQLiteの制約だけで「子レコードが常にちょうど4件あり、そのうち正答がちょうど1件であること」を保証するのは容易ではない。設問や文章の作成・更新時に検証する。可能であれば、DBトランザクション内で実施する。

## 7. 編集・削除の方針

回答履歴は学習記録なので、その意味が知らないうちに変わらないようにする。

MVPでは以下の方針とする。

- 回答履歴のない設問は通常どおり編集できる。
- 回答履歴がある設問は物理削除しない。
- アーカイブを優先する。設問文・選択肢・正答を大幅に変更する必要がある場合は、新しい設問を作り、古い設問をアーカイブする。
- 文章・設問のアーカイブ時に、回答履歴を連鎖的に削除しない。

これにより、過去の正答率を維持しながら、本格的な問題の版管理の仕組みを早期に導入せずに済む。

## 8. バックエンドでのスキーマ利用方法

### 教材の登録

1. 本文、出典情報、6問の設問データを受け取る。
2. 文章と、すべての設問・選択肢を検証する。各問の正答は`correctOptionLabel`（A〜D）で1つ指定する。
3. Prismaのネスト作成（1つのトランザクション）で、Passage、6件のQuestion、24件のQuestionOptionを作成する。
4. 作成した文章のID・タイトルのみ返す。管理一覧もメタデータだけを返す。

文章単位のアーカイブはPassageの`isArchived`のみを変更する。
Question・QuestionOption・Attemptは残し、履歴と成績の集計対象からは外さない。

### 演習の読み込み

1. アーカイブされていないPassageを取得する。
2. その文章に所属する、アーカイブされていないQuestionを含める。
3. 各設問の選択肢を含める。
4. 教材をフロントエンドに返す。
5. 演習用レスポンスに`isCorrect`などの内部的な正答情報を含めない。正答は回答送信後にのみ公開する。

### 回答の送信

1. `passageId`と全問分の`answers: [{ questionId, selectedOptionId }]`を受け取る。
2. 非アーカイブの文章・設問と選択肢を取得する。
3. 全問の回答が過不足・重複なく含まれ、各選択肢がその設問に所属することを検証する。
4. サーバー側で各問の正答と比較する。
5. 1つのトランザクションで、各問につきAttemptを1件作成する（6問なら6件）。回答日時は共通とする。
6. 途中で失敗した場合は全件取り消す。成功した場合だけ、合計正解数と各問の結果・解説・根拠・正答を返す。

一括送信用の新しいテーブルは追加しない。既存のAttemptを使い、再回答は新しい行として追加する。

### ダッシュボードの集計

Attemptを取得し、`categorySnapshot`でグループ化して、カテゴリ別の件数と正答率を計算する。苦手分野専用のテーブルは不要とする。

## 9. 意図的に後回しにするもの

実際の機能で必要になるまで、以下を追加しない。

- Userテーブルと認証。
- Skill、ExamPart、汎用Activityの専用テーブル。
- ライティングの提出データと英作文へのフィードバック。
- リスニング音声ファイルと文字起こし。
- スピーキングの録音と文字起こし。
- AI生成コンテンツの付随情報。
- PDFファイル、OCR結果、抽出処理のジョブ。
- ベクトル埋め込みやRAG用のテーブル。
- 事前計算した苦手分野・分析用のテーブル。

他技能を追加するときは、その具体的な教材と利用の流れに合わせてデータモデルを設計する。MVPのスキーマは、現在のReading Part 5の用途に合わせて意図的に最適化している。

## 10. 追加機能：単語帳

`VocabularyWord 1 ─ * VocabularyContext * ─ 0..1 Passage`

### VocabularyWord（単語・共通解説）

| カラム | 内容 |
| --- | --- |
| id | 主キー |
| term | 登録した単語・短い表現 |
| normalizedTerm | NFKC・空白・大小文字を正規化した一意キー。活用形は別の単語として扱う |
| generalJson | 意味・品詞ごとの使い方・例文・コロケーション・類義語とニュアンス。検証済みJSON文字列。未取得時はnull |
| model | 共通解説の生成モデル。未取得時はnull |
| createdAt / updatedAt | 作成・更新日時 |

### VocabularyContext（出会った文脈）

| カラム | 内容 |
| --- | --- |
| id / wordId | 主キー・単語への外部キー |
| contextKey | 出典ID・段落・選択位置・本文から作るSHA-256。wordIdとの複合一意制約 |
| text | 本文の該当段落、または手入力の英文 |
| explanationJson | 文脈での表現・種類・意味・理由・不確実性の注記。検証済みJSON文字列。未取得時はnull。旧形式のtranslationは任意で保持 |
| model | 文脈解説の生成モデル。未取得時はnull |
| passageId / sourceTitle | 任意の教材参照・保存時の教材タイトル。本文からの登録時だけ設定 |
| paragraphIndex / startOffset / endOffset | 0始まりの段落indexと、段落内のUTF-16選択位置。手動登録はnull |
| createdAt | 保存日時 |

解説だけを調べる場合はDBへ書き込まず、明示的に保存する。解説の生成失敗時はnullのまま保存できる。
単語のみの手動登録は文脈行を作らない。教材のアーカイブでも単語・文脈は保持し、外部キーはRestrictとする。

## 11. 教材に保存する段落訳

`Passage.translationJson`の形式は`{ model: string | null, sourceHash: string, paragraphs: string[] }`。
本文を既存の空行区切りで分け、各訳を同じindexに保存する。本文ハッシュと配列長が一致する場合だけ利用する。
`model`は現在`gpt-6-luna`。モデル名の専用カラムは設けない。訳の追加は既存の本文・設問・回答履歴・単語データを変更しない。
単語解説で表示する`paragraphTranslation`は教材からの派生値とし、`VocabularyContext`の追加カラムは作らない。

## 12. 追加機能：SyntaxEntry（保存した英文の構文解説）

`Passage 1 ─ * SyntaxEntry`。単語テーブルとは分け、今回必要な構文解説だけを保存する。

| カラム | 内容 |
| --- | --- |
| id / sourceKey | 主キー・出典と選択範囲と周辺本文から計算したSHA-256の一意キー |
| sentence / contextText | 選択した英文・保存時の周辺段落 |
| passageId / sourceTitle | 教材への外部キー・保存時の教材名 |
| paragraphIndex / startOffset / endOffset | 0始まりの段落とUTF-16の選択位置 |
| analysisJson | `{ model, analysis }`形式の検証済みJSON文字列。解説未取得時はnull |
| createdAt / updatedAt | 作成・更新日時 |

`analysis`には文の骨格・主節の要素・節の役割・修飾関係・構文のポイント・別例文・注記を含める。
モデル名の専用カラムは設けない。解説の閲覧・生成だけでは保存せず、保存操作で1行をupsertする。
教材のアーカイブ後も保持し、外部キーはRestrictとする。既存の教材・回答・単語データは変更しない。

## Part 7の保存形式

`Passage.part` は1〜7を許可する。Part 7では本文の6空欄と、各問に共通するA〜Gの7選択肢を保存する。選択肢のIDは設問ごとに異なり、同じ候補かどうかはラベルと本文で照合する。回答は `Attempt.selectedOptionLabel` に保存する。

教材登録入力の `paragraphOptions` は共通候補の配列であり、専用カラムは追加しない。入力検証でラベル順に揃えて6問へ展開し、42件の既存 `QuestionOption` に保存する。正答は各問に1つ、全6問で異なるラベルとする。

## Part 8の保存形式

`Passage.part` のDB制約を追加マイグレーションで1〜8に広げる。Part 8は入力の `texts`（2〜6セクション）の内部空白・改行を1空白に整えて空行で結び、`Passage.text` に保存する。セクション数は本文の分割から復元できるため専用テーブル・カラムは追加しない。
`Question.order` は1〜10。各問に実在するセクション数の `QuestionOption`（A〜F、本文は `Section A`等）を作り、各問に正答を1つ設定する。同じ正答ラベルを複数問に設定できる。解説と任意の根拠は既存カラムへ、回答は `Attempt.selectedOptionLabel` へ保存する。

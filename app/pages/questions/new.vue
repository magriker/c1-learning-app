<script setup lang="ts">
import type { CreatedPassage, PassagePart } from '#shared/types/materials'
import { generationTopicMaxLength, type GeneratedPassageDraft } from '#shared/types/generation'
import { articleLengthNotice, articleWordGuide, countArticleWords } from '#shared/utils/article-generation'
import { categoryLabels } from '#shared/utils/learning'
import { difficultyLabels, emptyPassageInput, fieldLimits, isClozePart, optionLabels, sourceLabels, validatePassageInput } from '#shared/utils/passage-input'
import { isWrittenPart, openClozeAcceptedWordLimit, openClozeWordMaxLength } from '#shared/utils/open-cloze'
import { sectionLabels, minimumSections, maximumSections } from '#shared/utils/multiple-matching'
import { paragraphLabels } from '#shared/utils/gapped-text'
import { transformationAnswerMaxLength } from '#shared/utils/key-word-transformation'

useHead({ title: '教材の新規登録 | C1 English Learning App' })
const part = ref<PassagePart>(5)
const drafts = reactive({ 1: emptyPassageInput(1), 2: emptyPassageInput(2), 3: emptyPassageInput(3), 4: emptyPassageInput(4), 5: emptyPassageInput(5), 6: emptyPassageInput(6), 7: emptyPassageInput(7), 8: emptyPassageInput(8) })
const writtenAnswerLists = reactive({
  2: drafts[2].questions.map(() => ''),
  3: drafts[3].questions.map(() => ''),
  4: drafts[4].questions.map(() => ''),
})
const answerLists = computed(() => writtenAnswerLists[part.value === 4 ? 4 : part.value === 3 ? 3 : 2])
const draft = computed(() => drafts[part.value])
const isPartOne = computed(() => part.value === 1)
const isPartThree = computed(() => part.value === 3)
const isPartSix = computed(() => part.value === 6)
const isPartEight = computed(() => part.value === 8)
const isTextMatching = computed(() => isPartSix.value || isPartEight.value)
const matchingLabels = computed(() => isPartEight.value ? sectionLabels.slice(0, matchingTexts.value.length) : optionLabels)
const isPartSeven = computed(() => part.value === 7)
const paragraphOptions = computed(() => draft.value.paragraphOptions ?? [])
const matchingTexts = computed(() => draft.value.texts ?? [])
const isTransformation = computed(() => part.value === 4)
const isWritten = computed(() => isTransformation.value || isWrittenPart(part.value))
const isCloze = computed(() => isClozePart(part.value))
const questionCount = computed(() => draft.value.questions.length)
const ready = ref(false)
onMounted(() => { ready.value = true })
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const saveError = ref('')
const errorSummary = ref<HTMLElement | null>(null)
const successSummary = ref<HTMLElement | null>(null)
const created = ref<CreatedPassage | null>(null)
const topics = reactive({ 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '' })
const topic = computed({
  get: () => topics[part.value],
  set: value => { topics[part.value] = value },
})
const generating = ref(false)
const generationMode = ref('topic')
const articleMode = computed(() => part.value === 5 && generationMode.value === 'article')
const articleError = ref('')
const articleWords = computed(() => countArticleWords(drafts[5].text))
const articleNotice = computed(() => articleLengthNotice(drafts[5].text))
const topicError = ref('')
const generationError = ref('')
const generationNotice = ref<HTMLElement | null>(null)
const generatedNotice = ref(false)
const pendingGenerated = ref<GeneratedPassageDraft | null>(null)
const defaultCategory = computed(() => isPartEight.value ? 'paraphrasing' : isPartSeven.value ? 'text_structure' : isPartSix.value ? 'author_attitude' : isTransformation.value ? 'paraphrasing' : part.value === 2 ? 'grammar' : isCloze.value ? 'vocabulary' : '')
const hasInput = computed(() => !!(draft.value.title.trim() || draft.value.text.trim() || draft.value.sourceTitle.trim()
  || (isPartSeven.value && paragraphOptions.value.some(option => option.text.trim()))
  || (isTextMatching.value && matchingTexts.value.some(text => text.trim()))
  || (isWritten.value && answerLists.value.some(words => words.trim()))
  || draft.value.sourceReference.trim() || draft.value.sourceType !== 'custom' || draft.value.questions.some(question => question.prompt.trim()
    || question.wordStem?.trim() || question.keyWord?.trim() || question.targetSentence?.trim() || question.category !== defaultCategory.value || question.difficulty !== 'medium' || question.correctOptionLabel || question.explanation.trim() || question.evidence.trim()
    || question.options.some(option => option.text.trim()))))
const fieldId = (path: string) => `field-${path.replaceAll('.', '-')}`

function addSection() {
  if (matchingTexts.value.length < maximumSections) matchingTexts.value.push('')
}
function removeSection() {
  if (matchingTexts.value.length <= minimumSections) return
  const removedLabel = matchingLabels.value.at(-1)
  matchingTexts.value.pop()
  draft.value.questions.forEach(question => {
    if (question.correctOptionLabel === removedLabel) question.correctOptionLabel = ''
  })
  errors.value = {}
}

function changePart() {
  articleError.value = ''
  errors.value = {}
  saveError.value = ''
  topicError.value = ''
  generationError.value = ''
  generatedNotice.value = false
}

async function applyGenerated(result: GeneratedPassageDraft) {
  drafts[part.value] = articleMode.value
    ? { ...drafts[5], questions: result.draft.questions, sourceType: drafts[5].sourceType === 'custom' ? 'other' : drafts[5].sourceType }
    : { ...result.draft, part: part.value }
  if (part.value === 2 || part.value === 3 || part.value === 4) {
    writtenAnswerLists[part.value] = result.draft.questions.map(question => question.acceptedWords?.join(', ') ?? '')
  }
  pendingGenerated.value = null
  errors.value = {}
  saveError.value = ''
  generatedNotice.value = true
  await nextTick()
  generationNotice.value?.focus()
}

async function generate() {
  if (!ready.value || saving.value || generating.value || created.value || pendingGenerated.value) return
  topicError.value = ''
  articleError.value = ''
  generationError.value = ''
  if (articleMode.value && (!draft.value.text.trim() || draft.value.text.length > fieldLimits.text)) {
    articleError.value = `記事の本文を1〜${fieldLimits.text}文字で入力してください。全文を自動で切り取ることはありません。`
    await nextTick()
    document.getElementById('field-text')?.focus()
    return
  }
  if (!articleMode.value && ((!topic.value.trim() && !isTransformation.value) || topic.value.trim().length > generationTopicMaxLength)) {
    topicError.value = isTransformation.value
      ? `テーマは${generationTopicMaxLength}文字以内で入力してください。`
      : `テーマを1〜${generationTopicMaxLength}文字で入力してください。`
    return
  }
  generating.value = true
  try {
    const result = await $fetch<GeneratedPassageDraft>('/api/generation/passages', {
      method: 'POST', retry: 0, timeout: 100000, body: articleMode.value
        ? { part: 5, mode: 'article', sourceText: draft.value.text }
        : { part: part.value, topic: topic.value.trim(), ...(isPartEight.value ? { sectionCount: matchingTexts.value.length } : {}) },
    })
    if (hasInput.value) pendingGenerated.value = result
    else await applyGenerated(result)
  } catch (error: unknown) {
    const failure = error as { data?: { data?: { message?: string } } }
    generationError.value = failure.data?.data?.message || '教材を生成できませんでした。入力を残したまま、時間をおいて再度お試しください。'
  } finally {
    generating.value = false
  }
}

async function save() {
  if (!ready.value || saving.value || generating.value || pendingGenerated.value || created.value) return
  saveError.value = ''
  errors.value = {}
  const input = isWritten.value ? {
    ...draft.value,
    questions: draft.value.questions.map((question, index) => {
      const words = answerLists.value[index]?.trim() || ''
      return { ...question, acceptedWords: words ? words.split(/[,、，]/) : [] }
    }),
  } : draft.value
  const validation = validatePassageInput(input)
  if (!validation.valid) {
    errors.value = validation.errors
    await nextTick()
    errorSummary.value?.focus()
    return
  }
  saving.value = true
  try {
    created.value = await $fetch<CreatedPassage>('/api/passages', { method: 'POST', retry: 0, body: validation.data })
    await nextTick()
    successSummary.value?.focus()
  } catch (error: unknown) {
    const failure = error as { data?: { data?: { fieldErrors?: Record<string, string> } } }
    errors.value = failure.data?.data?.fieldErrors || {}
    saveError.value = '教材の登録を確認できませんでした。入力内容を確認し、通信状況が戻ってから再度お試しください。'
    await nextTick()
    errorSummary.value?.focus()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="page material-form">
    <NuxtLink class="back-link" to="/questions">← 教材管理</NuxtLink>
    <h1>教材の新規登録</h1>
    <div class="form-field">
      <label for="field-part">パート</label>
      <select id="field-part" v-model="part" :disabled="!ready || saving || generating || !!pendingGenerated || !!created"
        :aria-invalid="!!errors.part" :aria-describedby="errors.part ? 'part-error' : undefined" @change="changePart">
        <option :value="1">Part 1 · 4択穴埋め</option>
        <option :value="2">Part 2 · 1語穴埋め</option>
        <option :value="3">Part 3 · 語形変化</option>
        <option :value="4">Part 4 · 指定語で言い換え</option>
        <option :value="5">Part 5 · 長文読解</option>
        <option :value="6">Part 6 · 意見の比較</option>
        <option :value="7">Part 7 · 段落補充</option>
        <option :value="8">Part 8 · 情報の照合</option>
      </select>
      <p v-if="errors.part" id="part-error" class="error">{{ errors.part }}</p>
    </div>
    <p v-if="isTransformation">6問の言い換え問題をまとめて登録します。正答・別解は指定語を変えずに使って3〜6語にします。短縮形は2語と数えます。</p>
    <p v-else-if="isPartEight">本文を2〜6つのセクションに分け、10問の設問・正答・解説を登録します。同じセクションを複数問の正答にできます。</p>
    <p v-else-if="isPartSeven">6つの空欄がある本文と段落候補A〜Gを登録します。各候補は1回だけ使い、1つは使いません。各空欄の正答と、前後のつながりの解説を入力してください。</p>
    <p v-else-if="isPartSix">共通テーマの文章A〜Dと、意見の一致・相違を問う4問を登録します。各問の正答は筆者A〜Dから選び、同じ筆者を複数回正答にできます。</p>
    <p v-else>本文と{{ questionCount }}問の設問をまとめて登録します。{{ isWritten ? '正答はそれぞれ英単語1語です。' : '各問の選択肢はA〜Dの4つです。' }}</p>
    <section v-if="!created" aria-labelledby="generation-heading" :aria-busy="generating">
      <h2 id="generation-heading">AIで教材の下書きを作る</h2>
      <div v-if="part === 5" class="form-field">
        <label for="generation-mode">生成方法</label>
        <select id="generation-mode" v-model="generationMode" :disabled="!ready || saving || generating || !!pendingGenerated" @change="generationError = ''; articleError = ''; topicError = ''; generatedNotice = false">
          <option value="topic">テーマから本文と設問を作る</option>
          <option value="article">貼り付けた原文から設問だけ作る</option>
        </select>
      </div>
      <p v-if="articleMode">下の「本文・出典」に記事を貼り付けてください。原文を要約・切り取り・書き換えせず、4択6問と日本語解説・根拠を作ります。タイトル・出典は入力した内容を引き継ぎます。</p>
      <p v-else-if="isTransformation">C1向けの言い換え問題6問と正答・別解・解説を作ります。テーマが空欄なら、幅広い題材から出題します。</p>
      <p v-else-if="isPartEight">テーマからC1レベルの本文{{ matchingTexts.length }}セクションと、情報・意見・経験を照合する10問・正答・日本語解説・根拠を作ります。下の本文欄でセクション数を変更できます。</p>
      <p v-else-if="isPartSeven">テーマからC1レベルの空欄付き本文・段落候補A〜G・6空欄の正答・日本語解説・根拠を作ります。</p>
      <p v-else-if="isPartSix">テーマからC1レベルの文章A〜Dと、筆者の意見を比較する4問・正答・日本語解説・根拠を作ります。</p>
      <p v-else>テーマからC1向けの{{ isCloze ? '空欄付きの英文と8問' : '英文と6問' }}を作ります。例：都市の緑化、働き方、心理学。</p>
      <p class="muted">生成時は{{ articleMode ? '貼り付けた本文の全文' : 'テーマ' }}をOpenAIへ送信し、API利用料が発生します。下書きは内容を確認してから登録してください。</p>
      <fieldset :disabled="!ready || saving || generating || !!pendingGenerated">
        <MaterialTextField v-if="!articleMode" id="generation-topic" v-model="topic" label="テーマ" :required="!isTransformation" :max-length="generationTopicMaxLength" :error="topicError" />
        <p v-if="articleMode"><a href="#field-text">記事の本文を入力する ↓</a></p>
        <button type="button" :disabled="!ready || saving || generating || !!pendingGenerated" @click="generate">{{ generating ? '生成中…' : articleMode ? '原文から6問を生成する' : isTransformation ? '教材の下書きを生成する' : 'テーマから教材を生成する' }}</button>
      </fieldset>
      <p v-if="generating" role="status">{{ articleMode ? '原文に基づく6問・解説・根拠' : isTransformation ? '言い換え問題6問と正答・解説' : `本文・${questionCount}問・解説` }}を生成しています。完了までこのままお待ちください。</p>
      <p v-if="generationError" class="error" role="alert">{{ generationError }}</p>
      <div v-if="pendingGenerated" class="archive-confirmation" role="status">
        <p>{{ articleMode ? '設問・選択肢・正答・解説・根拠を生成結果で置き換えますか？本文・タイトル・出典名・出典の場所は保持します。' : 'すでに入力した内容があります。生成結果で置き換えますか？' }}</p>
        <button type="button" @click="applyGenerated(pendingGenerated)">生成結果で置き換える</button>
        <button type="button" class="button-secondary" @click="pendingGenerated = null">今の入力を残す</button>
      </div>
      <div v-if="generatedNotice" ref="generationNotice" tabindex="-1" class="card result-summary" role="status">
        <h3>生成した下書きを読み込みました</h3>
        <p>{{ isTransformation ? '元の文・指定語・空欄付きの文・正答・別解・解説' : isPartThree ? '空欄と元の単語・正答・解説' : isWritten ? '空欄と正答・別解・解説' : isPartOne ? '空欄と選択肢・正答・解説' : '本文・正答・解説・根拠' }}を確認し、必要な箇所を修正してから、末尾の「教材を登録する」を押してください。</p>
      </div>
    </section>
    <nav class="page-links" aria-label="入力項目へ移動">
      <a href="#passage-fields">{{ isTransformation ? 'タイトル・出典' : '本文・出典' }}</a>
      <a v-if="isPartSeven" href="#paragraph-options-fields">段落候補A〜G</a>
      <a v-for="index in questionCount" :key="index" :href="`#question-fields-${index}`">{{ isCloze || isPartSeven ? '空欄' : '設問' }}{{ index }}</a>
    </nav>
    <div v-if="created" ref="successSummary" tabindex="-1" class="card result-summary" role="status">
      <h2>教材を登録しました</h2>
      <p>{{ created.title || 'タイトルなし' }}</p>
      <PassageTranslationControl v-if="part === 5" :passage-id="created.id" auto-generate />
      <nav class="page-links" aria-label="登録した教材">
        <NuxtLink :to="`/reading/${created.id}`">登録した教材を解く →</NuxtLink>
        <NuxtLink to="/questions">教材管理へ戻る →</NuxtLink>
      </nav>
    </div>
    <div v-if="saveError || Object.keys(errors).length" ref="errorSummary" tabindex="-1" class="card error" role="alert">
      <h2>入力内容を確認してください</h2>
      <p v-if="saveError">{{ saveError }}</p>
      <ul><li v-for="(message, path) in errors" :key="path"><a :href="`#${fieldId(String(path))}`">{{ message }}</a></li></ul>
    </div>
    <form novalidate :aria-busy="saving" @submit.prevent="save">
      <fieldset :disabled="!ready || saving || generating || !!pendingGenerated || !!created">
        <section id="passage-fields" aria-labelledby="passage-fields-heading">
          <h2 id="passage-fields-heading">{{ isTransformation ? 'タイトル・出典' : '本文・出典' }}</h2>
          <p v-if="part === 5" class="muted">登録後、本文をOpenAIへ送って段落ごとの日本語訳を別途作成・保存します。翻訳に失敗しても教材は登録されます。</p>
          <MaterialTextField id="field-title" v-model="draft.title" label="タイトル" :max-length="fieldLimits.title" :error="errors.title" />
          <template v-if="isTextMatching">
            <p v-if="isPartEight" class="muted">各セクション内の改行は空白に整えます。セクション数を減らすと末尾の本文と、それを正答にした指定が消えます。</p>
            <div v-if="isPartEight" class="page-links">
              <button type="button" class="button-secondary" :disabled="matchingTexts.length >= maximumSections" @click="addSection">セクションを追加</button>
              <button type="button" class="button-secondary" :disabled="matchingTexts.length <= minimumSections" @click="removeSection">末尾のセクションを削除</button>
            </div>
            <p v-if="errors.texts" id="field-texts" class="error">{{ errors.texts }}</p>
            <MaterialTextField v-for="(label, index) in matchingLabels" :id="fieldId(`texts.${index}`)" :key="label"
              :model-value="matchingTexts[index] ?? ''" @update:model-value="matchingTexts[index] = $event"
              :label="isPartEight ? `セクション${label}` : `文章${label}`" multiline :rows="7" required :max-length="isPartEight ? fieldLimits.sectionText : fieldLimits.matchingText" :error="errors[`texts.${index}`]" />
          </template>
          <MaterialTextField v-else-if="!isTransformation" id="field-text" v-model="draft.text" label="本文" multiline :rows="12" required :max-length="fieldLimits.text" :allow-overflow="part === 5" :error="articleError || errors.text"
            :hint="isPartSeven ? '空欄は [[1]] から [[6]] を順番に1回ずつ、前後を空行で区切った独立した段落にします。各空欄の前後には本文を入れてください。' : isCloze ? '空欄は半角の [[1]] から [[8]] までを順番に1回ずつ入れます。例：It was not [[1]] then that we understood.' : undefined" />
          <div v-if="articleMode" aria-live="polite">
            <p class="muted">本文：{{ articleWords }}語（空白区切りの概算）／学習用の目安：{{ articleWordGuide.min }}〜{{ articleWordGuide.max }}語。目安の範囲外でも生成できます。上限は{{ fieldLimits.text }}文字です。</p>
            <p v-if="articleNotice" class="muted">{{ articleNotice }}</p>
            <p class="muted">記事の長さや難度は原文によって異なります。内容が6問を支えられない場合は、生成できないことがあります。</p>
          </div>
          <div class="form-field">
            <label for="field-sourceType">出典種別（必須）</label>
            <select id="field-sourceType" v-model="draft.sourceType" required :aria-invalid="!!errors.sourceType" :aria-describedby="errors.sourceType ? 'sourceType-error' : undefined">
              <option v-for="(label, value) in sourceLabels" :key="value" :value="value">{{ label }}</option>
            </select>
            <p v-if="errors.sourceType" id="sourceType-error" class="error">{{ errors.sourceType }}</p>
          </div>
          <MaterialTextField id="field-sourceTitle" v-model="draft.sourceTitle" label="出典名" :max-length="fieldLimits.sourceTitle" :error="errors.sourceTitle" />
          <MaterialTextField id="field-sourceReference" v-model="draft.sourceReference" label="出典の場所（ページ・URLなど）" :max-length="fieldLimits.sourceReference" :error="errors.sourceReference" />
        </section>
        <section v-if="isPartSeven" id="paragraph-options-fields" aria-labelledby="paragraph-options-heading">
          <h2 id="paragraph-options-heading">段落候補A〜G</h2>
          <p>候補は全空欄で共通です。正答として使わない候補も1つ入力してください。</p>
          <p v-if="errors.paragraphOptions" id="field-paragraphOptions" class="error">{{ errors.paragraphOptions }}</p>
          <MaterialTextField v-for="(option, index) in paragraphOptions" :id="fieldId(`paragraphOptions.${index}.text`)" :key="option.label"
            v-model="option.text" :label="`段落候補${option.label}`" multiline :rows="5" required :max-length="fieldLimits.option" :error="errors[`paragraphOptions.${index}.text`]" />
        </section>
        <p v-if="errors.questions" id="field-questions" class="error">{{ errors.questions }}</p>
        <section v-for="(question, index) in draft.questions" :id="`question-fields-${index + 1}`" :key="`${part}-${index}`" :aria-labelledby="`question-heading-${index + 1}`" class="question-fields">
          <h2 :id="`question-heading-${index + 1}`">{{ isCloze || isPartSeven ? '空欄' : '設問' }}{{ index + 1 }}</h2>
          <template v-if="isTransformation">
            <MaterialTextField :id="fieldId(`questions.${index}.prompt`)" v-model="question.prompt" label="元の文" multiline required :max-length="fieldLimits.prompt" :error="errors[`questions.${index}.prompt`]" />
            <MaterialTextField :id="fieldId(`questions.${index}.keyWord`)" :model-value="question.keyWord ?? ''" @update:model-value="question.keyWord = $event" label="指定語" required :max-length="openClozeWordMaxLength" :error="errors[`questions.${index}.keyWord`]" />
            <MaterialTextField :id="fieldId(`questions.${index}.targetSentence`)" :model-value="question.targetSentence ?? ''" @update:model-value="question.targetSentence = $event" label="空欄付きの文" multiline required :max-length="fieldLimits.prompt" :error="errors[`questions.${index}.targetSentence`]" hint="各問の空欄を半角の [[1]] で1回だけ示します。例：I [[1]] your advice." />
          </template>
          <MaterialTextField v-if="isPartThree" :id="fieldId(`questions.${index}.wordStem`)"
            :model-value="question.wordStem ?? ''" @update:model-value="question.wordStem = $event"
            label="元の単語" required :max-length="openClozeWordMaxLength" :error="errors[`questions.${index}.wordStem`]" />
          <MaterialTextField v-if="isWritten" :id="fieldId(`questions.${index}.acceptedWords`)"
            :model-value="answerLists[index] ?? ''" @update:model-value="answerLists[index] = $event"
            :label="isTransformation ? '正答・別解' : '正答'" required :max-length="((isTransformation ? transformationAnswerMaxLength : openClozeWordMaxLength) + 2) * openClozeAcceptedWordLimit"
            :hint="index === 0 ? isTransformation ? '正答を最初に書き、別解をカンマで区切ります。例：wish I had taken, wish that I had taken' : `別解がある場合はカンマで区切ります（例：${isPartThree ? 'authorisation, authorization' : 'until, till'}）。最初の語を採点後の本文に使います。` : undefined"
            :error="errors[`questions.${index}.acceptedWords`]" />
          <template v-else>
          <MaterialTextField v-if="!isCloze && !isPartSeven" :id="fieldId(`questions.${index}.prompt`)" v-model="question.prompt" label="設問文" multiline required :max-length="fieldLimits.prompt" :error="errors[`questions.${index}.prompt`]" />
          <div v-if="!isTextMatching && !isPartSeven" class="form-field">
            <label :for="fieldId(`questions.${index}.category`)">カテゴリ（必須）</label>
            <select :id="fieldId(`questions.${index}.category`)" v-model="question.category" required :aria-invalid="!!errors[`questions.${index}.category`]" :aria-describedby="errors[`questions.${index}.category`] ? `category-error-${index}` : undefined">
              <option value="">選択してください</option>
              <option v-for="(label, value) in categoryLabels" :key="value" :value="value">{{ label }}</option>
            </select>
            <p v-if="errors[`questions.${index}.category`]" :id="`category-error-${index}`" class="error">{{ errors[`questions.${index}.category`] }}</p>
          </div>
          <div v-if="!isTextMatching && !isPartSeven" class="form-field">
            <label :for="fieldId(`questions.${index}.difficulty`)">難易度（必須）</label>
            <select :id="fieldId(`questions.${index}.difficulty`)" v-model="question.difficulty" required :aria-invalid="!!errors[`questions.${index}.difficulty`]" :aria-describedby="errors[`questions.${index}.difficulty`] ? `difficulty-error-${index}` : undefined">
              <option v-for="(label, value) in difficultyLabels" :key="value" :value="value">{{ label }}</option>
            </select>
            <p v-if="errors[`questions.${index}.difficulty`]" :id="`difficulty-error-${index}`" class="error">{{ errors[`questions.${index}.difficulty`] }}</p>
          </div>
          <p v-if="errors[`questions.${index}.options`]" :id="fieldId(`questions.${index}.options`)" class="error">{{ errors[`questions.${index}.options`] }}</p>
          <template v-if="!isTextMatching && !isPartSeven">
            <MaterialTextField v-for="(option, optionIndex) in question.options" :id="fieldId(`questions.${index}.options.${optionIndex}.text`)" :key="option.label" v-model="option.text" :label="`選択肢${option.label}`" required :max-length="fieldLimits.option" :error="errors[`questions.${index}.options.${optionIndex}.text`]" />
          </template>
          <div class="form-field">
            <label :for="fieldId(`questions.${index}.correctOptionLabel`)">正答（必須）</label>
            <select :id="fieldId(`questions.${index}.correctOptionLabel`)" v-model="question.correctOptionLabel" required :aria-invalid="!!errors[`questions.${index}.correctOptionLabel`]" :aria-describedby="errors[`questions.${index}.correctOptionLabel`] ? `correct-error-${index}` : undefined">
              <option value="">選択してください</option>
              <option v-for="label in (isPartSeven ? paragraphLabels : isPartEight ? matchingLabels : optionLabels)" :key="label" :value="label">{{ label }}</option>
            </select>
            <p v-if="errors[`questions.${index}.correctOptionLabel`]" :id="`correct-error-${index}`" class="error">{{ errors[`questions.${index}.correctOptionLabel`] }}</p>
          </div>
          </template>
          <MaterialTextField :id="fieldId(`questions.${index}.explanation`)" v-model="question.explanation" label="解説" multiline required :max-length="fieldLimits.explanation" :error="errors[`questions.${index}.explanation`]" />
          <MaterialTextField v-if="!isWritten" :id="fieldId(`questions.${index}.evidence`)" v-model="question.evidence" :label="isPartSix ? '比較の根拠' : '根拠'" multiline :required="isPartSix" :max-length="fieldLimits.evidence" :error="errors[`questions.${index}.evidence`]" />
        </section>
        <div class="submission-panel">
          <p>{{ isTransformation ? '6問すべて' : `本文と${questionCount}問` }}の入力が終わったら登録してください。</p>
          <button type="submit" :disabled="!ready || saving || generating || !!pendingGenerated || !!created">{{ saving ? '登録中…' : '教材を登録する' }}</button>
        </div>
      </fieldset>
    </form>
  </main>
</template>

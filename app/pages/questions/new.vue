<script setup lang="ts">
import type { CreatedPassage, PassagePart } from '#shared/types/materials'
import { generationTopicMaxLength, type GeneratedPassageDraft } from '#shared/types/generation'
import { categoryLabels } from '#shared/utils/learning'
import { difficultyLabels, emptyPassageInput, fieldLimits, optionLabels, sourceLabels, validatePassageInput } from '#shared/utils/passage-input'
import { isWrittenPart, openClozeAcceptedWordLimit, openClozeWordMaxLength } from '#shared/utils/open-cloze'

useHead({ title: '教材の新規登録 | C1 English Learning App' })
const part = ref<PassagePart>(5)
const drafts = reactive({ 1: emptyPassageInput(1), 2: emptyPassageInput(2), 3: emptyPassageInput(3), 5: emptyPassageInput(5) })
const writtenAnswerLists = reactive({
  2: drafts[2].questions.map(() => ''),
  3: drafts[3].questions.map(() => ''),
})
const answerLists = computed(() => writtenAnswerLists[part.value === 3 ? 3 : 2])
const draft = computed(() => drafts[part.value])
const isPartOne = computed(() => part.value === 1)
const isPartThree = computed(() => part.value === 3)
const isWritten = computed(() => isWrittenPart(part.value))
const isCloze = computed(() => part.value !== 5)
const questionCount = computed(() => draft.value.questions.length)
const ready = ref(false)
onMounted(() => { ready.value = true })
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const saveError = ref('')
const errorSummary = ref<HTMLElement | null>(null)
const successSummary = ref<HTMLElement | null>(null)
const created = ref<CreatedPassage | null>(null)
const topics = reactive({ 1: '', 2: '', 3: '', 5: '' })
const topic = computed({
  get: () => topics[part.value],
  set: value => { topics[part.value] = value },
})
const generating = ref(false)
const topicError = ref('')
const generationError = ref('')
const generationNotice = ref<HTMLElement | null>(null)
const generatedNotice = ref(false)
const pendingGenerated = ref<GeneratedPassageDraft | null>(null)
const defaultCategory = computed(() => part.value === 2 ? 'grammar' : isCloze.value ? 'vocabulary' : '')
const hasInput = computed(() => !!(draft.value.title.trim() || draft.value.text.trim() || draft.value.sourceTitle.trim()
  || (isWritten.value && answerLists.value.some(words => words.trim()))
  || draft.value.sourceReference.trim() || draft.value.sourceType !== 'custom' || draft.value.questions.some(question => question.prompt.trim()
    || question.wordStem?.trim() || question.category !== defaultCategory.value || question.difficulty !== 'medium' || question.correctOptionLabel || question.explanation.trim() || question.evidence.trim()
    || question.options.some(option => option.text.trim()))))
const fieldId = (path: string) => `field-${path.replaceAll('.', '-')}`

function changePart() {
  errors.value = {}
  saveError.value = ''
  topicError.value = ''
  generationError.value = ''
  generatedNotice.value = false
}

async function applyGenerated(result: GeneratedPassageDraft) {
  drafts[part.value] = { ...result.draft, part: part.value }
  if (part.value === 2 || part.value === 3) {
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
  generationError.value = ''
  if (!topic.value.trim() || topic.value.trim().length > generationTopicMaxLength) {
    topicError.value = `テーマを1〜${generationTopicMaxLength}文字で入力してください。`
    return
  }
  generating.value = true
  try {
    const result = await $fetch<GeneratedPassageDraft>('/api/generation/passages', {
      method: 'POST', retry: 0, timeout: 100000, body: { part: part.value, topic: topic.value.trim() },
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
        <option :value="5">Part 5 · 長文読解</option>
      </select>
      <p v-if="errors.part" id="part-error" class="error">{{ errors.part }}</p>
    </div>
    <p>本文と{{ questionCount }}問の設問をまとめて登録します。{{ isWritten ? '正答はそれぞれ英単語1語です。' : '各問の選択肢はA〜Dの4つです。' }}</p>
    <section v-if="!created" aria-labelledby="generation-heading" :aria-busy="generating">
      <h2 id="generation-heading">AIで教材の下書きを作る</h2>
      <p>テーマからC1向けの{{ isCloze ? '空欄付きの英文と8問' : '英文と6問' }}を作ります。例：都市の緑化、働き方、心理学。</p>
      <p class="muted">生成時はテーマをOpenAIへ送信し、API利用料が発生します。下書きは内容を確認してから登録してください。</p>
      <fieldset :disabled="!ready || saving || generating || !!pendingGenerated">
        <MaterialTextField id="generation-topic" v-model="topic" label="テーマ" required :max-length="generationTopicMaxLength" :error="topicError" />
        <button type="button" :disabled="!ready || saving || generating || !!pendingGenerated" @click="generate">{{ generating ? '生成中…' : 'テーマから教材を生成する' }}</button>
      </fieldset>
      <p v-if="generating" role="status">本文・{{ questionCount }}問・解説を生成しています。完了までこのままお待ちください。</p>
      <p v-if="generationError" class="error" role="alert">{{ generationError }}</p>
      <div v-if="pendingGenerated" class="archive-confirmation" role="status">
        <p>すでに入力した内容があります。生成結果で置き換えますか？</p>
        <button type="button" @click="applyGenerated(pendingGenerated)">生成結果で置き換える</button>
        <button type="button" class="button-secondary" @click="pendingGenerated = null">今の入力を残す</button>
      </div>
      <div v-if="generatedNotice" ref="generationNotice" tabindex="-1" class="card result-summary" role="status">
        <h3>生成した下書きを読み込みました</h3>
        <p>{{ isPartThree ? '空欄と元の単語・正答・解説' : isWritten ? '空欄と正答・別解・解説' : isPartOne ? '空欄と選択肢・正答・解説' : '本文・正答・解説・根拠' }}を確認し、必要な箇所を修正してから、末尾の「教材を登録する」を押してください。</p>
      </div>
    </section>
    <nav class="page-links" aria-label="入力項目へ移動">
      <a href="#passage-fields">本文・出典</a>
      <a v-for="index in questionCount" :key="index" :href="`#question-fields-${index}`">{{ isCloze ? '空欄' : '設問' }}{{ index }}</a>
    </nav>
    <div v-if="created" ref="successSummary" tabindex="-1" class="card result-summary" role="status">
      <h2>教材を登録しました</h2>
      <p>{{ created.title || 'タイトルなし' }}</p>
      <PassageTranslationControl v-if="!isCloze" :passage-id="created.id" auto-generate />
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
          <h2 id="passage-fields-heading">本文・出典</h2>
          <p v-if="!isCloze" class="muted">登録後、本文をOpenAIへ送って段落ごとの日本語訳を別途作成・保存します。翻訳に失敗しても教材は登録されます。</p>
          <MaterialTextField id="field-title" v-model="draft.title" label="タイトル" :max-length="fieldLimits.title" :error="errors.title" />
          <MaterialTextField id="field-text" v-model="draft.text" label="本文" multiline :rows="12" required :max-length="fieldLimits.text" :error="errors.text"
            :hint="isCloze ? '空欄は半角の [[1]] から [[8]] までを順番に1回ずつ入れます。例：It was not [[1]] then that we understood.' : undefined" />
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
        <p v-if="errors.questions" id="field-questions" class="error">{{ errors.questions }}</p>
        <section v-for="(question, index) in draft.questions" :id="`question-fields-${index + 1}`" :key="`${part}-${index}`" :aria-labelledby="`question-heading-${index + 1}`" class="question-fields">
          <h2 :id="`question-heading-${index + 1}`">{{ isCloze ? '空欄' : '設問' }}{{ index + 1 }}</h2>
          <MaterialTextField v-if="isPartThree" :id="fieldId(`questions.${index}.wordStem`)"
            :model-value="question.wordStem ?? ''" @update:model-value="question.wordStem = $event"
            label="元の単語" required :max-length="openClozeWordMaxLength" :error="errors[`questions.${index}.wordStem`]" />
          <MaterialTextField v-if="isWritten" :id="fieldId(`questions.${index}.acceptedWords`)"
            :model-value="answerLists[index] ?? ''" @update:model-value="answerLists[index] = $event"
            label="正答" required :max-length="(openClozeWordMaxLength + 2) * openClozeAcceptedWordLimit"
            :hint="index === 0 ? `別解がある場合はカンマで区切ります（例：${isPartThree ? 'authorisation, authorization' : 'until, till'}）。最初の語を採点後の本文に使います。` : undefined"
            :error="errors[`questions.${index}.acceptedWords`]" />
          <template v-else>
          <MaterialTextField v-if="!isCloze" :id="fieldId(`questions.${index}.prompt`)" v-model="question.prompt" label="設問文" multiline required :max-length="fieldLimits.prompt" :error="errors[`questions.${index}.prompt`]" />
          <div class="form-field">
            <label :for="fieldId(`questions.${index}.category`)">カテゴリ（必須）</label>
            <select :id="fieldId(`questions.${index}.category`)" v-model="question.category" required :aria-invalid="!!errors[`questions.${index}.category`]" :aria-describedby="errors[`questions.${index}.category`] ? `category-error-${index}` : undefined">
              <option value="">選択してください</option>
              <option v-for="(label, value) in categoryLabels" :key="value" :value="value">{{ label }}</option>
            </select>
            <p v-if="errors[`questions.${index}.category`]" :id="`category-error-${index}`" class="error">{{ errors[`questions.${index}.category`] }}</p>
          </div>
          <div class="form-field">
            <label :for="fieldId(`questions.${index}.difficulty`)">難易度（必須）</label>
            <select :id="fieldId(`questions.${index}.difficulty`)" v-model="question.difficulty" required :aria-invalid="!!errors[`questions.${index}.difficulty`]" :aria-describedby="errors[`questions.${index}.difficulty`] ? `difficulty-error-${index}` : undefined">
              <option v-for="(label, value) in difficultyLabels" :key="value" :value="value">{{ label }}</option>
            </select>
            <p v-if="errors[`questions.${index}.difficulty`]" :id="`difficulty-error-${index}`" class="error">{{ errors[`questions.${index}.difficulty`] }}</p>
          </div>
          <p v-if="errors[`questions.${index}.options`]" :id="fieldId(`questions.${index}.options`)" class="error">{{ errors[`questions.${index}.options`] }}</p>
          <MaterialTextField v-for="(option, optionIndex) in question.options" :id="fieldId(`questions.${index}.options.${optionIndex}.text`)" :key="option.label" v-model="option.text" :label="`選択肢${option.label}`" required :max-length="fieldLimits.option" :error="errors[`questions.${index}.options.${optionIndex}.text`]" />
          <div class="form-field">
            <label :for="fieldId(`questions.${index}.correctOptionLabel`)">正答（必須）</label>
            <select :id="fieldId(`questions.${index}.correctOptionLabel`)" v-model="question.correctOptionLabel" required :aria-invalid="!!errors[`questions.${index}.correctOptionLabel`]" :aria-describedby="errors[`questions.${index}.correctOptionLabel`] ? `correct-error-${index}` : undefined">
              <option value="">選択してください</option>
              <option v-for="label in optionLabels" :key="label" :value="label">{{ label }}</option>
            </select>
            <p v-if="errors[`questions.${index}.correctOptionLabel`]" :id="`correct-error-${index}`" class="error">{{ errors[`questions.${index}.correctOptionLabel`] }}</p>
          </div>
          </template>
          <MaterialTextField :id="fieldId(`questions.${index}.explanation`)" v-model="question.explanation" label="解説" multiline required :max-length="fieldLimits.explanation" :error="errors[`questions.${index}.explanation`]" />
          <MaterialTextField v-if="!isWritten" :id="fieldId(`questions.${index}.evidence`)" v-model="question.evidence" label="根拠" multiline :max-length="fieldLimits.evidence" :error="errors[`questions.${index}.evidence`]" />
        </section>
        <div class="submission-panel">
          <p>本文と{{ questionCount }}問の入力が終わったら登録してください。</p>
          <button type="submit" :disabled="!ready || saving || generating || !!pendingGenerated || !!created">{{ saving ? '登録中…' : '教材を登録する' }}</button>
        </div>
      </fieldset>
    </form>
  </main>
</template>

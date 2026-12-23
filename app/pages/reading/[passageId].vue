<script setup lang="ts">
import type { SubmissionResult } from '#shared/types/attempts'
import type { VocabularyInput } from '#shared/types/vocabulary'
import { vocabularyLimits } from '#shared/types/vocabulary'
import { syntaxMaxLength, type SyntaxInput } from '#shared/types/syntax'
import { isWrittenPart, normalizeOpenClozeWord } from '#shared/utils/open-cloze'
import { isClozePart, requiresCompletedText } from '#shared/utils/passage-input'
import { normalizeTransformationAnswer } from '#shared/utils/key-word-transformation'

definePageMeta({ key: route => route.query.review === '1' ? `${route.path}?review=1` : route.path })
const route = useRoute()
const { data: passage, status, error, refresh } = await useFetch(
  () => `/api/passages/${encodeURIComponent(String(route.params.passageId))}`,
)
const isPartOne = computed(() => passage.value?.part === 1)
const isPartThree = computed(() => passage.value?.part === 3)
const isPartSix = computed(() => passage.value?.part === 6)
const isPartEight = computed(() => passage.value?.part === 8)
const isTextMatching = computed(() => isPartSix.value || isPartEight.value)
const isPartSeven = computed(() => passage.value?.part === 7)
const paragraphChoices = computed(() => passage.value?.questions[0]?.options ?? [])
const selectedParagraphs = computed(() => Object.fromEntries(passage.value?.questions.map(question => [question.order, question.options.find(option => option.id === answers.value[question.id])?.label]) ?? []))
const hasDuplicateParagraph = computed(() => {
  const labels = Object.values(selectedParagraphs.value).filter(Boolean)
  return isPartSeven.value && new Set(labels).size !== labels.length
})
const isTransformation = computed(() => passage.value?.part === 4)
const isWritten = computed(() => isTransformation.value || isWrittenPart(passage.value?.part))
const isCloze = computed(() => isClozePart(passage.value?.part))
const isReview = computed(() => requiresCompletedText(passage.value?.part) && route.query.review === '1')
const wordStems = computed(() => Object.fromEntries(passage.value?.questions.map(question => [question.order, question.wordStem ?? null]) ?? []))
const practicePath = computed(() => `/reading/${encodeURIComponent(String(route.params.passageId))}`)
const completedReview = isReview.value
  ? await useFetch(() => `/api/passages/${encodeURIComponent(String(route.params.passageId))}/completed`, {
    getCachedData: (key, app) => app.isHydrating ? app.payload.data[key] : undefined,
  })
  : null
const paragraphTranslations = ref<string[] | null>(null)
const showParagraphTranslations = ref(false)
const answers = ref<Record<string, string>>({})
const enteredWords = ref<Record<number, string>>({})
const result = ref<SubmissionResult | null>(null)
const completedText = computed(() => result.value?.completedText ?? completedReview?.data.value?.text)
const reviewError = computed(() => completedReview?.error.value)
const paragraphs = computed(() => (completedText.value ?? passage.value?.text)?.split(/\n\s*\n/) || [])
const isSubmitting = ref(false)
const isReady = ref(false)
onMounted(() => { isReady.value = true })
const submissionError = ref('')
const summary = ref<HTMLElement | null>(null)
const answeredCount = computed(() => passage.value?.questions.filter((question) => {
  const entered = enteredWords.value[question.order]
  if (isTransformation.value) return normalizeTransformationAnswer(entered, question.keyWord) !== null
  if (isWritten.value) return normalizeOpenClozeWord(entered) !== null
  return !!answers.value[question.id]
}).length || 0)
const hasInvalidWord = computed(() => !isTransformation.value && Object.values(enteredWords.value)
  .some(word => word.trim() && normalizeOpenClozeWord(word) === null))
const canSubmit = computed(() => isReady.value && !!passage.value && answeredCount.value === passage.value.questions.length
  && passage.value.questions.length > 0 && !hasDuplicateParagraph.value && !isSubmitting.value && !result.value)
const resultsById = computed(() => Object.fromEntries(result.value?.results.map(item => [item.questionId, item]) || []))
const questionsWithResults = computed(() => passage.value?.questions.map(question => ({
  ...question, result: resultsById.value[question.id],
})) || [])

const article = ref<HTMLElement | null>(null)
const selectionToolbar = ref<HTMLElement | null>(null)
const selectionInput = ref<VocabularyInput | null>(null)
const syntaxSelection = ref<SyntaxInput | null>(null)
const syntaxInput = ref<SyntaxInput | null>(null)
const syntaxVersion = ref(0)
const lookupKind = ref<'vocabulary' | 'syntax'>('vocabulary')
const selectionError = ref('')
const lookupInput = ref<VocabularyInput | null>(null)
const lookupVersion = ref(0)
const lookupBusy = ref(false)
const showVocabulary = ref(false)
const questionPane = ref<HTMLElement | null>(null)
const vocabularyPane = ref<HTMLElement | null>(null)
let questionScroll = 0
let selectingWithPointer = false
let selectedRange: Range | null = null

function positionSelectionToolbar() {
  const toolbar = selectionToolbar.value
  if (!toolbar || !selectedRange) return
  const bounds = selectedRange.getBoundingClientRect()
  const viewportWidth = document.documentElement.clientWidth
  const viewportHeight = document.documentElement.clientHeight
  const gap = 8
  const above = bounds.top - toolbar.offsetHeight - gap
  const below = bounds.bottom + gap
  // Prefer the space above the selection and keep the toolbar within the viewport.
  const top = above >= gap ? above : below
  const inView = bounds.bottom > 0 && bounds.top < viewportHeight
  toolbar.style.setProperty('--selection-top', `${Math.max(gap, Math.min(top, viewportHeight - toolbar.offsetHeight - gap))}px`)
  toolbar.style.setProperty('--selection-left', `${Math.max(gap, Math.min(bounds.left, viewportWidth - toolbar.offsetWidth - gap))}px`)
  toolbar.toggleAttribute('data-selection-offscreen', !inView)
}
watch([selectionToolbar, selectionInput, syntaxSelection, selectionError], positionSelectionToolbar, { flush: 'post' })

function clearSelectionToolbar() {
  selectedRange = null
  selectionInput.value = null
  syntaxSelection.value = null
  selectionError.value = ''
}

function dismissSelectionToolbar() {
  if (selectionToolbar.value?.contains(document.activeElement)) {
    article.value?.focus({ preventScroll: true })
  }
  clearSelectionToolbar()
  window.getSelection()?.removeAllRanges()
}

function handleReadingPointerDown(event: PointerEvent) {
  if (!(event.target instanceof Node) || selectionToolbar.value?.contains(event.target)) return
  clearSelectionToolbar()
  selectingWithPointer = article.value?.contains(event.target) ?? false
}

function handleSelectionEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && selectedRange) dismissSelectionToolbar()
}

function captureSelection() {
  if (selectingWithPointer) return
  const selection = window.getSelection()
  if (!article.value || !selection?.rangeCount || selection.isCollapsed) {
    if (!selectionToolbar.value?.contains(document.activeElement)) clearSelectionToolbar()
    return
  }
  const range = selection.getRangeAt(0)
  if (!article.value.contains(range.startContainer) || !article.value.contains(range.endContainer)) {
    clearSelectionToolbar()
    return
  }
  selectionInput.value = null; syntaxSelection.value = null; selectionError.value = ''
  selectedRange = range.cloneRange()
  const startElement = range.startContainer.nodeType === Node.TEXT_NODE ? range.startContainer.parentElement : range.startContainer as Element
  const paragraph = startElement?.closest<HTMLElement>('p[data-paragraph]')
  if (!paragraph || !paragraph.contains(range.endContainer)) { selectionError.value = '同じ段落の英文から単語・表現や1文を選択してください。'; return }
  const selected = range.toString(), term = selected.trim().replace(/\s+/g, ' ')
  if (!term || selected.trim().length > syntaxMaxLength) { selectionError.value = `構文解説は${syntaxMaxLength}文字以内の英文を選択してください。`; return }
  const prefix = document.createRange()
  prefix.selectNodeContents(paragraph); prefix.setEnd(range.startContainer, range.startOffset)
  const startOffset = prefix.toString().length + selected.length - selected.trimStart().length
  const source = { passageId: passage.value!.id, paragraphIndex: Number(paragraph.dataset.paragraph), startOffset, endOffset: startOffset + selected.trim().length }
  if (term.length <= vocabularyLimits.term && term.split(/\s+/).length <= 10) selectionInput.value = { term, ...source }
  if (/[a-z]/i.test(selected)) syntaxSelection.value = { sentence: selected.trim(), ...source }
}
function finishPointerSelection() {
  if (!selectingWithPointer) return
  selectingWithPointer = false
  captureSelection()
}
async function openVocabulary() {
  if (!selectionInput.value || lookupBusy.value) return
  if (!showVocabulary.value) questionScroll = questionPane.value?.scrollTop || 0
  lookupInput.value = { ...selectionInput.value }; lookupVersion.value++
  lookupKind.value = 'vocabulary'
  showVocabulary.value = true
  dismissSelectionToolbar()
  await nextTick(); vocabularyPane.value?.focus()
}
async function openSyntax() {
  if (!syntaxSelection.value || lookupBusy.value) return
  if (!showVocabulary.value) questionScroll = questionPane.value?.scrollTop || 0
  syntaxInput.value = { ...syntaxSelection.value }; syntaxVersion.value++
  lookupKind.value = 'syntax'; showVocabulary.value = true
  dismissSelectionToolbar()
  await nextTick(); vocabularyPane.value?.focus()
}
async function returnToQuestions() {
  showVocabulary.value = false
  await nextTick()
  if (isReview.value) {
    article.value?.focus({ preventScroll: true })
    return
  }
  if (questionPane.value) { questionPane.value.scrollTop = questionScroll; questionPane.value.focus({ preventScroll: true }) }
}
onMounted(() => {
  document.addEventListener('selectionchange', captureSelection)
  document.addEventListener('pointerdown', handleReadingPointerDown)
  document.addEventListener('pointerup', finishPointerSelection)
  document.addEventListener('pointercancel', finishPointerSelection)
  document.addEventListener('keydown', handleSelectionEscape)
  window.addEventListener('resize', positionSelectionToolbar)
  window.addEventListener('scroll', positionSelectionToolbar, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('selectionchange', captureSelection)
  document.removeEventListener('pointerdown', handleReadingPointerDown)
  document.removeEventListener('pointerup', finishPointerSelection)
  document.removeEventListener('pointercancel', finishPointerSelection)
  document.removeEventListener('keydown', handleSelectionEscape)
  window.removeEventListener('resize', positionSelectionToolbar)
  window.removeEventListener('scroll', positionSelectionToolbar, true)
})

async function submitAnswers() {
  if (!canSubmit.value || !passage.value) return
  isSubmitting.value = true
  submissionError.value = ''
  try {
    result.value = await $fetch<SubmissionResult>('/api/attempts', {
      method: 'POST',
      retry: 0,
      body: {
        passageId: passage.value.id,
        answers: passage.value.questions.map(question => isWritten.value
          ? { questionId: question.id, enteredWord: enteredWords.value[question.order] }
          : { questionId: question.id, selectedOptionId: answers.value[question.id] }),
      },
    })
    await nextTick()
    summary.value?.focus()
  } catch (error: unknown) {
    const failure = error as { data?: { data?: { message?: string } } }
    submissionError.value = failure.data?.data?.message
      || '回答結果を確認できませんでした。通信状況を確認してから再度お試しください。'
  } finally {
    isSubmitting.value = false
  }
}

async function restartPractice() {
  if (requiresCompletedText(passage.value?.part)) {
    dismissSelectionToolbar()
    showVocabulary.value = false
    lookupInput.value = null
    syntaxInput.value = null
    lookupBusy.value = false
    paragraphTranslations.value = null
    showParagraphTranslations.value = false
  }
  result.value = null
  answers.value = {}
  enteredWords.value = {}
  submissionError.value = ''
  await refresh()
}
function focusGapQuestion(order: number) {
  const question = passage.value?.questions.find(question => question.order === order)
  if (!question) return
  const heading = document.getElementById(`question-${question.id}`)
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'nearest' })
}
useHead({ title: () => `${passage.value?.title || '読解演習'} | C1 English Learning App` })
</script>

<template>
  <main class="page reading-page" :class="{ 'transformation-page': isTransformation }">
    <NuxtLink class="back-link" :to="isCloze || isTransformation || isTextMatching || isPartSeven || isPartEight ? `/reading?part=${passage?.part}` : '/reading'">← 文章一覧</NuxtLink>
    <p v-if="status === 'pending'" role="status">教材を読み込んでいます…</p>
    <div v-else-if="error" role="alert" class="card error">
      <p v-if="error.statusCode === 404">この教材は見つからないか、現在利用できません。</p>
      <template v-else>
        <p>教材を読み込めませんでした。</p>
        <button type="button" @click="refresh()">再読み込み</button>
      </template>
    </div>
    <template v-else-if="passage">
      <p class="eyebrow">Reading and Use of English — Part {{ passage.part }}</p>
      <h1 lang="en">{{ passage.title || 'Reading passage' }}</h1>
      <p v-if="passage.sourceTitle" class="muted">{{ passage.sourceTitle }}</p>
      <div v-if="reviewError" class="card error" role="alert">
        <p>{{ reviewError.statusCode === 403 ? '全問に回答すると、正答を入れた本文を見返せます。' : '正答を入れた本文を読み込めませんでした。' }}</p>
        <NuxtLink :to="practicePath">この教材を解く →</NuxtLink>
      </div>
      <div v-else-if="result" ref="summary" tabindex="-1" class="card result-summary" role="status">
        <h2>採点結果：{{ result.totalQuestions }}問中{{ result.correctCount }}問正解</h2>
        <p>{{ isTransformation ? '回答を保存しました。各問の正答と言い換えの解説を確認できます。' : '回答を保存しました。各問題の正答・解説・根拠を確認しましょう。' }}</p>
        <button type="button" @click="restartPractice">もう一度解く</button>
        <nav class="page-links" aria-label="結果を振り返る">
          <NuxtLink to="/history">回答履歴を見る →</NuxtLink>
          <NuxtLink to="/">成績を確認する →</NuxtLink>
        </nav>
      </div>
      <div v-else-if="isReview" class="page-links">
        <NuxtLink :to="practicePath">この教材を解く →</NuxtLink>
      </div>
      <p v-else-if="isPartThree">元の単語を文脈に合う形に変え、各空欄に1語ずつ入力してください。</p>
      <p v-else-if="isTransformation" id="transformation-instructions">2つの文が同じ意味になるよう、指定語を変えずに使い、空欄に3〜6語を入力してください。短縮形は2語と数えます。</p>
      <p v-else-if="isWritten">本文中の各空欄に英単語を1語ずつ入力し、最後に8問まとめて回答してください。</p>
      <p v-else-if="isPartOne">各空欄に最も合う語句を選び、最後に8問まとめて回答してください。</p>
      <p v-else-if="isPartSix">A〜Dの4つの文章を読み比べ、各設問に合う筆者を選んでください。同じ筆者を複数回選べます。最後に4問まとめて回答します。</p>
      <p v-else-if="isPartEight">各設問の情報・意見・経験が述べられているセクションを選んでください。同じセクションを複数回選べます。最後に10問まとめて回答します。</p>
      <p v-else-if="isPartSeven">空欄の前後につながる段落をA〜Gから選び、6問まとめて回答してください。各候補は1回だけ使え、1つ余ります。</p>
      <p v-else>すべての問題を選択してから、最後にまとめて回答してください。</p>
      <div v-if="!reviewError" class="reading-layout">
        <section v-if="!isTransformation || completedText" class="passage-pane" aria-labelledby="passage-heading">
          <h2 id="passage-heading">{{ isTransformation ? '正答を入れた英文（設問順）' : completedText ? '正答を入れた本文' : '本文' }}</h2>
          <ClozePassage v-if="isCloze && !completedText" :paragraphs="paragraphs" :words="isWritten ? enteredWords : undefined"
            :stems="isPartThree ? wordStems : undefined"
            :disabled="!isReady || isSubmitting" @navigate="focusGapQuestion" @input="(order, word) => enteredWords[order] = word" />
          <template v-else>
            <PassageTranslationControl v-if="!isPartSeven" :passage-id="passage.id"
              @change="paragraphTranslations = $event.paragraphs; showParagraphTranslations = $event.visible" />
            <p class="muted">調べたい単語・表現や1文を選択してください。解説を作成する際は、選択箇所と前後の段落をOpenAIに送ります。</p>
            <article ref="article" lang="en" class="reading-text" tabindex="0" @keyup="captureSelection">
              <template v-for="(paragraph, index) in paragraphs" :key="index">
                <h3 v-if="isTextMatching">{{ isPartEight ? 'Section' : 'Text' }} {{ passage.questions[0]?.options[index]?.label }}</h3>
                <button v-if="isPartSeven && /^\[\[\d+\]\]$/.test(paragraph)" type="button" lang="ja" class="button-secondary paragraph-gap" :disabled="!isReady"
                  @click="focusGapQuestion(Number(paragraph.slice(2, -2)))">空欄{{ Number(paragraph.slice(2, -2)) }}{{ selectedParagraphs[Number(paragraph.slice(2, -2))] ? ` · ${selectedParagraphs[Number(paragraph.slice(2, -2))]}` : '' }}</button>
                <p v-else :id="`paragraph-${index}`" :data-paragraph="index">{{ paragraph }}</p>
                <p v-if="showParagraphTranslations && paragraphTranslations?.[index]" class="paragraph-translation" lang="ja">{{ paragraphTranslations[index] }}</p>
              </template>
            </article>
            <div v-if="isPartSeven" class="paragraph-candidates">
              <h2>段落候補（A〜G）</h2>
              <div v-for="option in paragraphChoices" :key="option.id" class="paragraph-candidate">
                <h3 lang="en">{{ option.label }}</h3>
                <p lang="en" class="reading-text">{{ option.text }}</p>
              </div>
            </div>
            <div v-if="selectionInput || syntaxSelection || selectionError" ref="selectionToolbar"
              class="selection-toolbar" role="group" aria-label="選択した英文の操作" @mousedown.prevent>
              <p v-if="selectionError" class="error" role="status">{{ selectionError }}</p>
              <button v-if="selectionInput" type="button" :disabled="lookupBusy" @click="openVocabulary">意味・使い方</button>
              <button v-if="syntaxSelection" type="button" :disabled="lookupBusy" @click="openSyntax">構文解説</button>
              <button type="button" class="button-secondary selection-dismiss" aria-label="選択メニューを閉じる" @click="dismissSelectionToolbar">×</button>
            </div>
          </template>
        </section>
        <div class="reading-sidebar">
        <section v-if="!isReview" v-show="!showVocabulary" ref="questionPane" class="questions-pane" aria-labelledby="questions-heading" tabindex="-1">
          <h2 id="questions-heading">設問（{{ passage.questions.length }}問）</h2>
          <form id="practice-answers" :novalidate="isWritten" :aria-busy="isSubmitting" @submit.prevent="submitAnswers">
          <ol v-if="!isWritten || isTransformation || result" class="questions" lang="en">
            <li v-for="(question, index) in questionsWithResults" :key="question.id" class="card">
              <TransformationQuestion v-if="isTransformation" v-model="enteredWords[question.order]" :order="question.order"
                :prompt="question.prompt" :key-word="question.keyWord" :target-sentence="question.targetSentence"
                :correct-answer="question.result && 'acceptedWords' in question.result ? question.result.acceptedWords[0] : undefined"
                :disabled="!isReady || isSubmitting" />
              <template v-else>
                <p v-if="!isCloze && !isPartSeven" class="question-number">Question {{ index + 1 }}</p>
                <h3 :id="`question-${question.id}`" :tabindex="isPartOne || isPartSeven ? -1 : undefined">{{ question.prompt }}</h3>
              </template>
              <fieldset v-if="!isWritten" :aria-labelledby="`question-${question.id}`" :disabled="!isReady || isSubmitting || !!result">
              <ol class="options" :class="{ 'text-matching-options': isTextMatching || isPartSeven }" :aria-label="isPartSeven ? '段落を選択' : isPartEight ? 'セクションを選択' : isPartSix ? '筆者を選択' : 'Answer options'">
                <li v-for="option in question.options" :key="option.id">
                  <label class="option-choice">
                  <input v-model="answers[question.id]" type="radio" :name="question.id" :value="option.id" required>
                  <span class="option-label">{{ option.label }}</span>
                  <span v-if="!isTextMatching && !isPartSeven">{{ option.text }}</span>
                  </label>
                </li>
              </ol>
              </fieldset>
              <div v-if="question.result" class="answer-result" lang="ja">
                <p :class="question.result.isCorrect ? 'correct' : 'error'">
                  <strong>{{ question.result.isCorrect ? '正解' : '不正解' }}</strong>
                </p>
                <template v-if="'enteredWord' in question.result">
                  <p v-if="isPartThree">元の単語：<span lang="en">{{ question.wordStem }}</span></p>
                  <p>あなたの回答：<span lang="en">{{ question.result.enteredWord }}</span></p>
                  <template v-if="isTransformation">
                    <p>正答：<span lang="en">{{ question.result.acceptedWords[0] }}</span></p>
                    <p v-if="question.result.acceptedWords.length > 1">別解：<span lang="en">{{ question.result.acceptedWords.slice(1).join(' / ') }}</span></p>
                  </template>
                  <p v-else>正答：<span lang="en">{{ question.result.acceptedWords.join(' / ') }}</span></p>
                </template>
                <template v-else>
                  <p>あなたの回答：{{ question.result.selectedOption.label }}</p>
                  <p>正答：{{ question.result.correctOption.label }} — <span lang="en">{{ question.result.correctOption.text }}</span></p>
                </template>
                <h4>{{ isTransformation ? '言い換えの解説' : '解説' }}</h4>
                <p>{{ question.result.explanation }}</p>
                <template v-if="question.result.evidence">
                  <h4>根拠</h4>
                  <blockquote lang="en">{{ question.result.evidence }}</blockquote>
                </template>
              </div>
            </li>
          </ol>
          <div v-if="!result" class="submission-panel">
            <p role="status">{{ passage.questions.length }}問中{{ answeredCount }}問{{ isWritten ? '入力済み' : '選択済み' }}</p>
            <p v-if="hasInvalidWord" id="open-cloze-hint" class="error" role="alert">空欄には英単語を1語ずつ入力してください。</p>
            <p v-if="hasDuplicateParagraph" class="error" role="alert">同じ段落を複数の空欄に使うことはできません。選択を変更してください。</p>
            <p v-if="submissionError" role="alert" class="error">{{ submissionError }}</p>
            <button type="submit" :disabled="!canSubmit">
              {{ isSubmitting ? '採点・保存中…' : `${passage.questions.length}問まとめて回答する` }}
            </button>
          </div>
          </form>
        </section>
        <section v-show="showVocabulary" ref="vocabularyPane" class="vocabulary-panel" aria-labelledby="vocabulary-heading" tabindex="-1">
          <div class="vocabulary-panel-heading"><h2 id="vocabulary-heading">{{ lookupKind === 'syntax' ? '英文の構文解説' : '単語・表現の解説' }}</h2><button type="button" class="button-secondary" @click="returnToQuestions">{{ isReview ? '本文に戻る' : '設問に戻る' }}</button></div>
          <VocabularyLookup v-if="lookupInput" v-show="lookupKind === 'vocabulary'" :key="`word-${lookupVersion}`" :input="lookupInput" auto-explain @busy="lookupBusy = $event" />
          <SyntaxLookup v-if="syntaxInput" v-show="lookupKind === 'syntax'" :key="`sentence-${syntaxVersion}`" :input="syntaxInput" auto-explain @busy="lookupBusy = $event" />
        </section>
        </div>
      </div>
    </template>
  </main>
</template>

<script setup lang="ts">
import type { SubmissionResult } from '#shared/types/attempts'

definePageMeta({ key: route => route.path })
const route = useRoute()
const { data: passage, status, error, refresh } = await useFetch(
  () => `/api/passages/${encodeURIComponent(String(route.params.passageId))}`,
)
const paragraphs = computed(() => passage.value?.text.split(/\n\s*\n/) || [])
const answers = ref<Record<string, string>>({})
const result = ref<SubmissionResult | null>(null)
const isSubmitting = ref(false)
const isReady = ref(false)
onMounted(() => { isReady.value = true })
const submissionError = ref('')
const summary = ref<HTMLElement | null>(null)
const answeredCount = computed(() => passage.value?.questions.filter(question => answers.value[question.id]).length || 0)
const canSubmit = computed(() => isReady.value && !!passage.value && answeredCount.value === passage.value.questions.length
  && passage.value.questions.length > 0 && !isSubmitting.value && !result.value)
const resultsById = computed(() => Object.fromEntries(result.value?.results.map(item => [item.questionId, item]) || []))
const questionsWithResults = computed(() => passage.value?.questions.map(question => ({
  ...question, result: resultsById.value[question.id],
})) || [])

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
        answers: passage.value.questions.map(question => ({
          questionId: question.id, selectedOptionId: answers.value[question.id],
        })),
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
  result.value = null
  answers.value = {}
  submissionError.value = ''
  await refresh()
}
useHead({ title: () => `${passage.value?.title || '読解演習'} | C1 English Learning App` })
</script>

<template>
  <main class="page reading-page">
    <NuxtLink to="/reading">← 文章一覧</NuxtLink>
    <p v-if="status === 'pending'" role="status">教材を読み込んでいます…</p>
    <div v-else-if="error" role="alert" class="card error">
      <p v-if="error.statusCode === 404">この教材は見つからないか、現在利用できません。</p>
      <template v-else>
        <p>教材を読み込めませんでした。</p>
        <button type="button" @click="refresh()">再読み込み</button>
      </template>
    </div>
    <template v-else-if="passage">
      <p class="eyebrow">Reading and Use of English — Part 5</p>
      <h1 lang="en">{{ passage.title || 'Reading passage' }}</h1>
      <p v-if="passage.sourceTitle" class="muted">{{ passage.sourceTitle }}</p>
      <div v-if="result" ref="summary" tabindex="-1" class="card result-summary" role="status">
        <h2>採点結果：{{ result.totalQuestions }}問中{{ result.correctCount }}問正解</h2>
        <p>回答を保存しました。各問題の正答・解説・根拠を確認しましょう。</p>
        <button type="button" @click="restartPractice">もう一度解く</button>
        <nav class="page-links" aria-label="結果を振り返る">
          <NuxtLink to="/history">回答履歴を見る →</NuxtLink>
          <NuxtLink to="/">成績を確認する →</NuxtLink>
        </nav>
      </div>
      <p v-else>すべての問題を選択してから、最後にまとめて回答してください。</p>
      <div class="reading-layout">
        <section aria-labelledby="passage-heading">
          <h2 id="passage-heading">本文</h2>
          <article lang="en" class="reading-text">
            <p v-for="(paragraph, index) in paragraphs" :key="index">{{ paragraph }}</p>
          </article>
        </section>
        <section aria-labelledby="questions-heading">
          <h2 id="questions-heading">設問（{{ passage.questions.length }}問）</h2>
          <form :aria-busy="isSubmitting" @submit.prevent="submitAnswers">
          <ol class="questions" lang="en">
            <li v-for="(question, index) in questionsWithResults" :key="question.id" class="card">
              <p class="question-number">Question {{ index + 1 }}</p>
              <h3 :id="`question-${question.id}`">{{ question.prompt }}</h3>
              <fieldset :aria-labelledby="`question-${question.id}`" :disabled="!isReady || isSubmitting || !!result">
              <ol class="options" aria-label="Answer options">
                <li v-for="option in question.options" :key="option.id">
                  <label class="option-choice">
                  <input v-model="answers[question.id]" type="radio" :name="question.id" :value="option.id" required>
                  <span class="option-label">{{ option.label }}</span>
                  <span>{{ option.text }}</span>
                  </label>
                </li>
              </ol>
              </fieldset>
              <div v-if="question.result" class="answer-result" lang="ja">
                <p :class="question.result.isCorrect ? 'correct' : 'error'">
                  <strong>{{ question.result.isCorrect ? '正解' : '不正解' }}</strong>
                </p>
                <p>あなたの回答：{{ question.result.selectedOption.label }}</p>
                <p>正答：{{ question.result.correctOption.label }} — <span lang="en">{{ question.result.correctOption.text }}</span></p>
                <h4>解説</h4>
                <p>{{ question.result.explanation }}</p>
                <template v-if="question.result.evidence">
                  <h4>根拠</h4>
                  <blockquote lang="en">{{ question.result.evidence }}</blockquote>
                </template>
              </div>
            </li>
          </ol>
          <div v-if="!result" class="submission-panel">
            <p role="status">{{ passage.questions.length }}問中{{ answeredCount }}問選択済み</p>
            <p v-if="submissionError" role="alert" class="error">{{ submissionError }}</p>
            <button type="submit" :disabled="!canSubmit">
              {{ isSubmitting ? '採点・保存中…' : `${passage.questions.length}問まとめて回答する` }}
            </button>
          </div>
          </form>
        </section>
      </div>
    </template>
  </main>
</template>

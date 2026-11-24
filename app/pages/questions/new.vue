<script setup lang="ts">
import type { CreatedPassage } from '#shared/types/materials'
import { categoryLabels } from '#shared/utils/learning'
import { difficultyLabels, emptyPassageInput, fieldLimits, optionLabels, sourceLabels, validatePassageInput } from '#shared/utils/passage-input'

useHead({ title: '教材の新規登録 | C1 English Learning App' })
const draft = ref(emptyPassageInput())
const ready = ref(false)
onMounted(() => { ready.value = true })
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const saveError = ref('')
const errorSummary = ref<HTMLElement | null>(null)
const successSummary = ref<HTMLElement | null>(null)
const created = ref<CreatedPassage | null>(null)
const fieldId = (path: string) => `field-${path.replaceAll('.', '-')}`

async function save() {
  if (!ready.value || saving.value || created.value) return
  saveError.value = ''
  errors.value = {}
  const validation = validatePassageInput(draft.value)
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
    <NuxtLink to="/questions">← 教材管理</NuxtLink>
    <h1>教材の新規登録</h1>
    <p>本文と6問の設問をまとめて登録します。各問の選択肢はA〜Dの4つです。</p>
    <nav class="page-links" aria-label="入力項目へ移動">
      <a href="#passage-fields">本文・出典</a>
      <a v-for="index in 6" :key="index" :href="`#question-fields-${index}`">設問{{ index }}</a>
    </nav>
    <div v-if="created" ref="successSummary" tabindex="-1" class="card result-summary" role="status">
      <h2>教材を登録しました</h2>
      <p>{{ created.title || 'タイトルなし' }}</p>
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
      <fieldset :disabled="!ready || saving || !!created">
        <section id="passage-fields" aria-labelledby="passage-fields-heading">
          <h2 id="passage-fields-heading">本文・出典</h2>
          <MaterialTextField id="field-title" v-model="draft.title" label="タイトル" :max-length="fieldLimits.title" :error="errors.title" />
          <MaterialTextField id="field-text" v-model="draft.text" label="本文" multiline :rows="12" required :max-length="fieldLimits.text" :error="errors.text" />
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
        <section v-for="(question, index) in draft.questions" :id="`question-fields-${index + 1}`" :key="index" :aria-labelledby="`question-heading-${index + 1}`" class="question-fields">
          <h2 :id="`question-heading-${index + 1}`">設問{{ index + 1 }}</h2>
          <MaterialTextField :id="fieldId(`questions.${index}.prompt`)" v-model="question.prompt" label="設問文" multiline required :max-length="fieldLimits.prompt" :error="errors[`questions.${index}.prompt`]" />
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
          <MaterialTextField :id="fieldId(`questions.${index}.explanation`)" v-model="question.explanation" label="解説" multiline required :max-length="fieldLimits.explanation" :error="errors[`questions.${index}.explanation`]" />
          <MaterialTextField :id="fieldId(`questions.${index}.evidence`)" v-model="question.evidence" label="根拠" multiline :max-length="fieldLimits.evidence" :error="errors[`questions.${index}.evidence`]" />
        </section>
        <div class="submission-panel">
          <p>本文と6問の入力が終わったら登録してください。</p>
          <button type="submit" :disabled="!ready || saving || !!created">{{ saving ? '登録中…' : '教材を登録する' }}</button>
        </div>
      </fieldset>
    </form>
  </main>
</template>

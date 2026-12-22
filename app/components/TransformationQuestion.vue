<script setup lang="ts">
import { normalizeTransformationAnswer, transformationAnswerMaxLength, transformationGap } from '#shared/utils/key-word-transformation'

const props = defineProps<{
  order: number
  prompt: string
  keyWord: string | null | undefined
  targetSentence: string | null | undefined
  correctAnswer: string | undefined
  disabled: boolean
}>()
const answer = defineModel<string>()
const blurred = ref(false)
const targetParts = computed(() => props.targetSentence?.split(transformationGap) ?? [])
const invalid = computed(() => blurred.value && !!answer.value?.trim() && !normalizeTransformationAnswer(answer.value, props.keyWord))
</script>

<template>
  <h3 lang="ja">設問{{ order }}</h3>
  <p class="transformation-sentence">{{ prompt }}</p>
  <p :id="`transformation-key-${order}`" lang="ja" class="transformation-key">指定語 <strong lang="en">{{ keyWord }}</strong></p>
  <div class="transformation-sentence">
    <span>{{ targetParts[0] }}</span>
    <strong v-if="correctAnswer">{{ correctAnswer }}</strong>
    <input v-else v-model="answer" class="transformation-input" type="text" autocomplete="off" autocapitalize="off"
      :aria-label="`設問${order}の回答`" :aria-invalid="invalid || undefined"
      :aria-describedby="`transformation-key-${order} transformation-instructions${invalid ? ` transformation-error-${order}` : ''}`"
      :maxlength="transformationAnswerMaxLength" :disabled="disabled" spellcheck="false" required @blur="blurred = true">
    <span>{{ targetParts[1] }}</span>
  </div>
  <p v-if="invalid && !correctAnswer" :id="`transformation-error-${order}`" class="error transformation-hint" lang="ja">
    指定語を変えずに使い、3〜6語で入力してください。
  </p>
</template>

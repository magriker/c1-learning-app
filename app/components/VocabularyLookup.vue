<script setup lang="ts">
import type { VocabularyDetail, VocabularyInput, VocabularyPreview } from '#shared/types/vocabulary'
import { vocabularyErrorMessage } from '#shared/utils/vocabulary'
const props = defineProps<{ input: VocabularyInput, initial?: VocabularyPreview, autoExplain?: boolean }>()
const emit = defineEmits<{ saved: [word: VocabularyDetail], busy: [value: boolean] }>()
const preview = ref<VocabularyPreview | null>(props.initial || null)
const busy = ref(false), saving = ref(false), error = ref(''), saveError = ref('')
const saved = ref(!!props.initial?.general && (!props.initial.context || !!props.initial.context.explanation))
const savedId = ref(props.initial?.savedWordId || '')
const isReady = ref(false)
const justSaved = ref(false)
watch([busy, saving], () => emit('busy', busy.value || saving.value))

async function explain() {
  if (busy.value || saving.value) return
  busy.value = true; error.value = ''; saved.value = false
  try {
    preview.value = await $fetch<VocabularyPreview>('/api/vocabulary/explain', { method: 'POST', body: props.input, retry: 0, timeout: 100000 })
  } catch (failure) { error.value = vocabularyErrorMessage(failure, '解説を取得できませんでした。もう一度お試しください。') }
  finally { busy.value = false }
}
async function save() {
  if (busy.value || saving.value || saved.value) return
  saving.value = true; saveError.value = ''
  try {
    const word = await $fetch<VocabularyDetail>('/api/vocabulary', {
      method: 'POST', retry: 0,
      body: { ...props.input, general: preview.value?.general || null, explanation: preview.value?.context?.explanation || null },
    })
    savedId.value = word.id; saved.value = true; justSaved.value = true; emit('saved', word)
  } catch (failure) { saveError.value = vocabularyErrorMessage(failure, '保存できませんでした。解説はこの画面に残っています。再度保存してください。') }
  finally { saving.value = false }
}
onMounted(() => { isReady.value = true; if (props.autoExplain) void explain() })
</script>

<template>
  <div :aria-busy="busy || saving">
    <p v-if="busy" role="status">「{{ input.term }}」を解説しています…</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <VocabularyExplanation v-if="preview" :preview="preview" />
    <template v-else>
      <h3 lang="en">{{ input.term }}</h3>
      <blockquote v-if="input.contextText" lang="en">{{ input.contextText }}</blockquote>
    </template>
    <div class="page-links vocabulary-actions">
      <button v-if="!preview?.general || (preview.context && !preview.context.explanation) || error" type="button" :disabled="!isReady || busy || saving" @click="explain">{{ error ? '解説を再試行する' : '解説を取得する' }}</button>
      <button type="button" :disabled="!isReady || busy || saving || saved" @click="save">{{ saving ? '保存中…' : saved ? '保存済み' : preview?.general ? '解説と単語を保存する' : '単語と出典だけ保存する' }}</button>
    </div>
    <p v-if="saveError" role="alert" class="error">{{ saveError }}</p>
    <p v-if="justSaved" role="status">保存しました。<NuxtLink :to="`/vocabulary/${savedId}`">単語詳細を見る →</NuxtLink></p>
  </div>
</template>

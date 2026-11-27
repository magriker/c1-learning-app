<script setup lang="ts">
import type { SyntaxInput, SyntaxPreview } from '#shared/types/syntax'
import { vocabularyErrorMessage } from '#shared/utils/vocabulary'
const props = defineProps<{ input: SyntaxInput, initial?: SyntaxPreview, autoExplain?: boolean }>()
const emit = defineEmits<{ busy: [value: boolean], saved: [preview: SyntaxPreview] }>()
const preview = ref(props.initial || null)
const loading = ref(false), saving = ref(false), ready = ref(false), error = ref(''), saveError = ref('')
const saved = ref(!!props.initial?.savedId && !!props.initial.analysis), savedId = ref(props.initial?.savedId || ''), justSaved = ref(false)
const abort = new AbortController()
let disposed = false
watch([loading, saving], () => emit('busy', loading.value || saving.value))
async function explain() {
  if (loading.value || saving.value) return
  loading.value = true; error.value = ''; justSaved.value = false
  try {
    const result = await $fetch<SyntaxPreview>('/api/syntax/explain', { method: 'POST', body: props.input, retry: 0, timeout: 100000, signal: abort.signal })
    if (!disposed) { preview.value = result; saved.value = result.analysisSaved; savedId.value = result.savedId || '' }
  } catch (failure) { if (!disposed) error.value = vocabularyErrorMessage(failure, '構文解説を取得できませんでした。再度お試しください。') }
  finally { loading.value = false }
}
async function save() {
  if (loading.value || saving.value || saved.value) return
  saving.value = true; saveError.value = ''
  try {
    const result = await $fetch<SyntaxPreview>('/api/syntax', { method: 'POST', body: { ...props.input, analysis: preview.value?.analysis || null }, retry: 0 })
    if (!disposed) { saved.value = true; savedId.value = result.savedId!; justSaved.value = true; emit('saved', result) }
  } catch (failure) { if (!disposed) saveError.value = vocabularyErrorMessage(failure, '構文解説を保存できませんでした。再度保存してください。') }
  finally { saving.value = false }
}
onMounted(() => { ready.value = true; if (props.autoExplain) void explain() })
onBeforeUnmount(() => { disposed = true; abort.abort() })
</script>

<template>
  <div>
    <p v-if="loading" role="status">文の骨格・節・修飾関係を解説しています…</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <SyntaxExplanation v-if="preview" :preview="preview" />
    <blockquote v-else lang="en">{{ input.sentence }}</blockquote>
    <div class="page-links">
      <button v-if="!preview?.analysis" type="button" :disabled="!ready || loading || saving" @click="explain">{{ error ? '構文解説を再試行する' : '構文解説を取得する' }}</button>
      <button type="button" :disabled="!ready || loading || saving || saved" @click="save">{{ saving ? '保存中…' : saved ? '保存済み' : preview?.analysis ? '構文解説を保存する' : '英文と出典だけ保存する' }}</button>
    </div>
    <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
    <p v-if="justSaved" role="status">保存しました。<NuxtLink :to="`/syntax/${savedId}`">保存した構文解説を見る →</NuxtLink></p>
  </div>
</template>

<script setup lang="ts">
import type { VocabularyDetail, VocabularyExplanationPart, VocabularyInput, VocabularyPreview } from '#shared/types/vocabulary'
import { vocabularyErrorMessage } from '#shared/utils/vocabulary'
const props = defineProps<{ input: VocabularyInput, initial?: VocabularyPreview, autoExplain?: boolean }>()
const emit = defineEmits<{ saved: [word: VocabularyDetail], busy: [value: boolean] }>()
const preview = ref<VocabularyPreview | null>(props.initial || null)
const loading = reactive({ context: false, general: false })
const errors = reactive({ context: '', general: '' })
const checkingCache = ref(false), cacheError = ref(''), saving = ref(false), saveError = ref('')
const saved = ref(!!props.initial?.general && (!props.initial.context || !!props.initial.context.explanation))
const savedId = ref(props.initial?.savedWordId || '')
const isReady = ref(false)
const justSaved = ref(false)
const busy = computed(() => checkingCache.value || loading.context || loading.general || saving.value)
const hasExplanation = computed(() => !!(preview.value?.general || preview.value?.context?.explanation))
const abort = new AbortController()
let disposed = false
watch(busy, value => emit('busy', value))

async function explainPart(part: VocabularyExplanationPart) {
  if (loading[part] || saving.value || disposed) return
  if (part === 'general' ? preview.value?.general : preview.value?.context?.explanation) return
  loading[part] = true; errors[part] = ''; saved.value = false; justSaved.value = false
  try {
    const result = await $fetch<VocabularyPreview>('/api/vocabulary/explain', {
      method: 'POST', body: { ...props.input, part }, retry: 0, timeout: 100000, signal: abort.signal,
    })
    if (disposed || !preview.value) return
    // A later response must not erase the other completed explanation.
    if (part === 'general') preview.value.general = result.general
    else preview.value.context = result.context
    preview.value.model = result.model || preview.value.model
    savedId.value = result.savedWordId || savedId.value
  } catch (failure) {
    if (!disposed) errors[part] = vocabularyErrorMessage(failure, '解説を取得できませんでした。もう一度お試しください。')
  } finally { loading[part] = false }
}

async function explain() {
  if (busy.value || disposed) return
  checkingCache.value = true; cacheError.value = ''
  try {
    preview.value = await $fetch<VocabularyPreview>('/api/vocabulary/explain', {
      method: 'POST', body: { ...props.input, part: 'cached' }, retry: 0, timeout: 15000, signal: abort.signal,
    })
    if (disposed) return
    savedId.value = preview.value.savedWordId || savedId.value
    saved.value = !!preview.value.savedWordId && !!preview.value.general && (!preview.value.context || !!preview.value.context.explanation)
  } catch (failure) {
    if (!disposed) cacheError.value = vocabularyErrorMessage(failure, '保存済みの解説を確認できませんでした。再度お試しください。')
    return
  } finally { checkingCache.value = false }
  const tasks: Promise<void>[] = []
  if (preview.value?.context && !preview.value.context.explanation) tasks.push(explainPart('context'))
  if (!preview.value?.general) tasks.push(explainPart('general'))
  await Promise.allSettled(tasks)
}
async function save() {
  if (busy.value || saved.value) return
  saving.value = true; saveError.value = ''
  try {
    const word = await $fetch<VocabularyDetail>('/api/vocabulary', {
      method: 'POST', retry: 0,
      body: { ...props.input, general: preview.value?.general || null, explanation: preview.value?.context?.explanation || null },
    })
    if (disposed) return
    savedId.value = word.id; saved.value = true; justSaved.value = true; emit('saved', word)
  } catch (failure) { if (!disposed) saveError.value = vocabularyErrorMessage(failure, '保存できませんでした。解説はこの画面に残っています。再度保存してください。') }
  finally { saving.value = false }
}
onMounted(() => { isReady.value = true; if (props.autoExplain) void explain() })
onBeforeUnmount(() => { disposed = true; abort.abort() })
</script>

<template>
  <div>
    <p v-if="checkingCache" role="status">保存済みの解説を確認しています…</p>
    <div v-if="cacheError" role="alert" class="error"><p>{{ cacheError }}</p><button type="button" :disabled="!isReady || busy" @click="explain">解説の取得を再試行する</button></div>
    <VocabularyExplanation v-if="preview" :preview="preview" :context-loading="loading.context" :general-loading="loading.general"
      :context-error="errors.context" :general-error="errors.general" :retry-disabled="!isReady || saving" @retry="explainPart" />
    <h3 v-else lang="en">{{ input.term }}</h3>
    <div class="page-links vocabulary-actions">
      <button type="button" :disabled="!isReady || busy || saved" @click="save">{{ saving ? '保存中…' : saved ? '保存済み' : hasExplanation ? '解説と単語を保存する' : '単語と出典だけ保存する' }}</button>
    </div>
    <p v-if="saveError" role="alert" class="error">{{ saveError }}</p>
    <p v-if="justSaved" role="status">保存しました。<NuxtLink :to="`/vocabulary/${savedId}`">単語詳細を見る →</NuxtLink></p>
  </div>
</template>

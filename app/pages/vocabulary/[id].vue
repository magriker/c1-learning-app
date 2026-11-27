<script setup lang="ts">
import type { VocabularyDetail, VocabularyInput, VocabularyPreview } from '#shared/types/vocabulary'
definePageMeta({ key: route => route.path })
const route = useRoute()
const { data: word, error, refresh } = await useFetch<VocabularyDetail>(() => `/api/vocabulary/${encodeURIComponent(String(route.params.id))}`, { getCachedData: (key, app) => app.isHydrating ? app.payload.data[key] : undefined })
const selectedId = ref('')
const isReady = ref(false), lookupBusy = ref(false)
onMounted(() => { isReady.value = true })
const context = computed(() => word.value?.contexts.find(item => item.id === selectedId.value) || word.value?.contexts[0] || null)
const input = computed<VocabularyInput>(() => ({ term: word.value?.term || '', ...(context.value?.passageId ? {
  passageId: context.value.passageId, paragraphIndex: context.value.paragraphIndex!, startOffset: context.value.startOffset!, endOffset: context.value.endOffset!,
} : { contextText: context.value?.text || '' }) }))
const preview = computed<VocabularyPreview>(() => ({ term: word.value!.term, general: word.value!.general, context: context.value, model: word.value!.model, savedWordId: word.value!.id }))
useHead({ title: () => `${word.value?.term || '単語詳細'} | C1 English Learning App` })
</script>

<template>
  <main class="page">
    <NuxtLink class="back-link" to="/vocabulary">← 単語帳</NuxtLink>
    <div v-if="error" role="alert"><h1>単語を表示できませんでした</h1><p>{{ error.statusCode === 404 ? '保存した単語が見つかりません。' : '通信状況を確認し、再度お試しください。' }}</p></div>
    <template v-else-if="word">
      <h1 lang="en">{{ word.term }}</h1>
      <div v-if="word.contexts.length > 1" class="form-field"><label for="word-context-picker">出会った文脈</label><select id="word-context-picker" :disabled="!isReady || lookupBusy" :value="context?.id" @change="selectedId = ($event.target as HTMLSelectElement).value"><option v-for="item in word.contexts" :key="item.id" :value="item.id">{{ item.sourceTitle || '手動登録' }}{{ item.paragraphIndex !== null ? ` · 第${item.paragraphIndex + 1}段落` : '' }} — {{ item.text.slice(0, 60) }}</option></select></div>
      <section aria-label="保存した単語の解説"><VocabularyLookup :key="`${word.id}-${context?.id || 'general'}-${word.general ? 'ready' : 'pending'}-${context?.explanation ? 'ready' : 'pending'}`" :input="input" :initial="preview" @saved="refresh()" @busy="lookupBusy = $event" /></section>
    </template>
  </main>
</template>

<script setup lang="ts">
import type { SyntaxPreview } from '#shared/types/syntax'
definePageMeta({ key: route => route.path })
const route = useRoute()
const { data: entry, error, refresh } = await useFetch<SyntaxPreview>(() => `/api/syntax/${encodeURIComponent(String(route.params.id))}`, { getCachedData: (key, app) => app.isHydrating ? app.payload.data[key] : undefined })
useHead({ title: '構文解説の詳細 | C1 English Learning App' })
</script>
<template>
  <main class="page">
    <NuxtLink class="back-link" to="/syntax">← 保存した構文解説</NuxtLink><h1>構文解説の詳細</h1>
    <div v-if="error" role="alert"><p>{{ error.statusCode === 404 ? '保存した構文解説が見つかりません。' : '構文解説を読み込めませんでした。' }}</p><button @click="refresh()">再読み込み</button></div>
    <section v-else-if="entry" aria-label="保存した英文の構文"><SyntaxLookup :key="`${entry.savedId}-${!!entry.analysis}`" :input="entry.input" :initial="entry" @saved="refresh()" /></section>
  </main>
</template>

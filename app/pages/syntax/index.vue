<script setup lang="ts">
const { data: entries, error, refresh } = await useFetch('/api/syntax', { getCachedData: (key, app) => app.isHydrating ? app.payload.data[key] : undefined })
useHead({ title: '保存した構文解説 | C1 English Learning App' })
</script>
<template>
  <main class="page">
    <NuxtLink class="back-link" to="/">← ホーム</NuxtLink><h1>保存した構文解説</h1>
    <p>読解画面で英文を1文選び、「構文を解説する」から調べて保存できます。</p>
    <NuxtLink to="/reading">文章を選んで読む →</NuxtLink>
    <div v-if="error" class="card" role="alert"><p class="error">構文解説を読み込めませんでした。</p><button @click="refresh()">再読み込み</button></div>
    <ul v-else-if="entries?.length" class="vocabulary-list"><li v-for="entry in entries" :key="entry.id"><NuxtLink :to="`/syntax/${entry.id}`" lang="en">{{ entry.sentence }}</NuxtLink><p class="muted">{{ entry.sourceTitle }} · 第{{ entry.paragraphIndex + 1 }}段落</p><p v-if="!entry.hasAnalysis">解説は未取得です。</p></li></ul>
    <p v-else>まだ保存した構文解説はありません。</p>
  </main>
</template>

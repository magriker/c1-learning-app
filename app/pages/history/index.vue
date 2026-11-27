<script setup lang="ts">
const route = useRoute()
useHead({ title: '回答履歴 | C1 English Learning App' })
const { data: history, status, error, refresh } = await useFetch(
  () => `/api/attempts?page=${encodeURIComponent(String(route.query.page ?? '1'))}`,
  { getCachedData: (key, nuxtApp) => nuxtApp.isHydrating ? nuxtApp.payload.data[key] : undefined },
)
</script>

<template>
  <main class="page">
    <NuxtLink class="back-link" to="/">← ホーム・成績</NuxtLink>
    <h1>回答履歴</h1>
    <p>1問ごとの回答を、新しい順に表示します。日時は日本時間（JST）です。</p>
    <p v-if="status === 'pending'" role="status">履歴を読み込んでいます…</p>
    <div v-else-if="error" class="card error" role="alert">
      <p>回答履歴を読み込めませんでした。</p>
      <button type="button" @click="refresh()">再読み込み</button>
      <NuxtLink to="/history">履歴の最初へ戻る</NuxtLink>
    </div>
    <template v-else-if="history">
      <p>全{{ history.totalAttempts }}件 · {{ history.page }}ページ目（1ページ{{ history.pageSize }}件）</p>
      <AttemptList v-if="history.entries.length" :entries="history.entries" />
      <div v-else class="card">
        <p>{{ history.totalAttempts === 0 ? 'まだ回答記録がありません。' : 'このページに回答記録はありません。' }}</p>
        <NuxtLink to="/reading">文章を選んで解く →</NuxtLink>
      </div>
      <nav class="page-links" aria-label="履歴のページ切り替え">
        <NuxtLink v-if="history.page > 1" :to="{ path: '/history', query: { page: history.page - 1 } }">← 前のページ</NuxtLink>
        <NuxtLink v-if="history.hasNextPage" :to="{ path: '/history', query: { page: history.page + 1 } }">次のページ →</NuxtLink>
      </nav>
    </template>
  </main>
</template>

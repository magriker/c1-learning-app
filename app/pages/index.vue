<script setup lang="ts">
import { categoryLabels, formatAccuracy } from '#shared/utils/learning'

const { data: summary, status, error, refresh } = await useFetch('/api/analytics/summary', {
  // Reuse the server payload during hydration, but fetch fresh data on later visits.
  getCachedData: (key, nuxtApp) => nuxtApp.isHydrating ? nuxtApp.payload.data[key] : undefined,
})
</script>

<template>
  <main class="welcome">
    <p class="eyebrow">Cambridge C1 Advanced</p>
    <h1>C1 English Learning App</h1>
    <p>Cambridge C1 AdvancedのReading and Use of Englishを練習できます。</p>
    <section class="practice-intro" aria-labelledby="practice-heading">
      <h2 id="practice-heading">読解演習</h2>
      <p>本文を読み、問題を解き、解説で理解を深めるための学習アプリです。</p>
      <NuxtLink class="practice-link" to="/reading">文章を選んで読む →</NuxtLink>
    </section>
    <nav class="page-links" aria-label="学習メニュー">
      <NuxtLink to="/questions">教材を管理する →</NuxtLink>
      <NuxtLink to="/history">回答履歴を見る →</NuxtLink>
      <NuxtLink to="/vocabulary">単語帳を見る →</NuxtLink>
      <NuxtLink to="/syntax">保存した構文解説を見る →</NuxtLink>
    </nav>
    <p v-if="status === 'pending'" role="status">成績を読み込んでいます…</p>
    <div v-else-if="error" class="card error" role="alert">
      <p>成績を読み込めませんでした。</p>
      <button type="button" @click="refresh()">再読み込み</button>
    </div>
    <template v-else-if="summary">
      <section aria-labelledby="overview-heading">
        <h2 id="overview-heading">全体の成績</h2>
        <dl class="stat-grid">
          <div><dt>総回答数</dt><dd data-testid="total-attempts">{{ summary.totalAttempts }}件</dd></div>
          <div><dt>正答数</dt><dd data-testid="correct-attempts">{{ summary.correctAttempts }}件</dd></div>
          <div><dt>正答率</dt><dd data-testid="overall-accuracy">{{ formatAccuracy(summary.accuracy) }}</dd></div>
        </dl>
        <p class="muted">1問への回答を1件として、解き直しも含めて集計しています。</p>
        <p v-if="summary.totalAttempts === 0">まだ回答記録がありません。文章を選んで、最初の6問を解いてみましょう。</p>
      </section>
      <section aria-labelledby="categories-heading">
        <h2 id="categories-heading">カテゴリ別の成績</h2>
        <p id="category-note" class="muted">回答数が少ないカテゴリは参考値です。正答率だけで苦手と断定せず、回答数と合わせて確認しましょう。</p>
        <div class="table-scroll">
          <table aria-describedby="category-note">
            <caption class="sr-only">回答時点のカテゴリによる成績</caption>
            <thead><tr><th scope="col">カテゴリ</th><th scope="col">回答数</th><th scope="col">正答数</th><th scope="col">正答率</th></tr></thead>
            <tbody>
              <tr v-for="category in summary.categories" :key="category.category">
                <th scope="row">{{ category.category === 'grammar' ? '文法' : categoryLabels[category.category] || category.category }}</th>
                <td>{{ category.attemptCount }}件</td><td>{{ category.correctCount }}件</td><td>{{ formatAccuracy(category.accuracy) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section aria-labelledby="recent-heading">
        <h2 id="recent-heading">最近の回答</h2>
        <p class="muted">最新5件 · 日時は日本時間（JST）</p>
        <AttemptList v-if="summary.recentAttempts.length" :entries="summary.recentAttempts" />
        <p v-else>まだ回答記録がありません。</p>
        <NuxtLink to="/history">すべての回答履歴を見る →</NuxtLink>
      </section>
    </template>
  </main>
</template>


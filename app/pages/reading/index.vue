<script setup lang="ts">
useHead({ title: '文章を選ぶ | C1 English Learning App' })
const { data: passages, status, error, refresh } = await useFetch('/api/passages')
</script>

<template>
  <main class="page">
    <NuxtLink class="back-link" to="/">← ホーム</NuxtLink>
    <p class="eyebrow">Reading and Use of English — Part 5</p>
    <h1>文章を選ぶ</h1>
    <p>読みたい文章を選んで、本文と4択問題を確認しましょう。</p>
    <p v-if="status === 'pending'" role="status">教材を読み込んでいます…</p>
    <div v-else-if="error" role="alert" class="card error">
      <p>教材一覧を読み込めませんでした。しばらくしてから再度お試しください。</p>
      <button type="button" @click="refresh()">再読み込み</button>
    </div>
    <p v-else-if="!passages?.length" class="card">現在利用できる教材はありません。</p>
    <ul v-else class="passage-list">
      <li v-for="passage in passages" :key="passage.id" class="card">
        <h2>
          <NuxtLink :to="`/reading/${passage.id}`">{{ passage.title || 'タイトルなし' }}</NuxtLink>
        </h2>
        <p>{{ passage.questionCount }}問</p>
        <p v-if="passage.sourceTitle" class="muted">{{ passage.sourceTitle }}</p>
      </li>
    </ul>
  </main>
</template>

<script setup lang="ts">
useHead({ title: '文章を選ぶ | C1 English Learning App' })
const { data: passages, status, error, refresh } = await useFetch('/api/passages')
const route = useRoute()
const part = computed(() => {
  if (route.query.part === '1') return 1
  if (route.query.part === '2') return 2
  if (route.query.part === '3') return 3
  if (route.query.part === '4') return 4
  if (route.query.part === '6') return 6
  if (route.query.part === '7') return 7
  if (route.query.part === '8') return 8
  return 5
})
const visiblePassages = computed(() => passages.value?.filter(passage => passage.part === part.value))
</script>

<template>
  <main class="page">
    <NuxtLink class="back-link" to="/">← ホーム</NuxtLink>
    <p class="eyebrow">Reading and Use of English</p>
    <h1>文章を選ぶ</h1>
    <nav class="page-links practice-part-links" aria-label="練習するパート">
      <NuxtLink to="/reading?part=1" :aria-current-value="part === 1 ? 'page' : 'false'">Part 1 · 4択穴埋め</NuxtLink>
      <NuxtLink to="/reading?part=2" :aria-current-value="part === 2 ? 'page' : 'false'">Part 2 · 1語穴埋め</NuxtLink>
      <NuxtLink to="/reading?part=3" :aria-current-value="part === 3 ? 'page' : 'false'">Part 3 · 語形変化</NuxtLink>
      <NuxtLink to="/reading?part=4" :aria-current-value="part === 4 ? 'page' : 'false'">Part 4 · 指定語で言い換え</NuxtLink>
      <NuxtLink to="/reading" :aria-current-value="part === 5 ? 'page' : 'false'">Part 5 · 長文読解</NuxtLink>
      <NuxtLink to="/reading?part=6" :aria-current-value="part === 6 ? 'page' : 'false'">Part 6 · 意見の比較</NuxtLink>
      <NuxtLink to="/reading?part=7" :aria-current-value="part === 7 ? 'page' : 'false'">Part 7 · 段落の補充</NuxtLink>
      <NuxtLink to="/reading?part=8" :aria-current-value="part === 8 ? 'page' : 'false'">Part 8 · 情報の照合</NuxtLink>
    </nav>
    <p v-if="status === 'pending'" role="status">教材を読み込んでいます…</p>
    <div v-else-if="error" role="alert" class="card error">
      <p>教材一覧を読み込めませんでした。しばらくしてから再度お試しください。</p>
      <button type="button" @click="refresh()">再読み込み</button>
    </div>
    <p v-else-if="!visiblePassages?.length" class="card">Part {{ part }}で現在利用できる教材はありません。</p>
    <ul v-else class="passage-list">
      <li v-for="passage in visiblePassages" :key="passage.id" class="card">
        <h2>
          <NuxtLink :to="`/reading/${passage.id}`">{{ passage.title || 'タイトルなし' }}</NuxtLink>
        </h2>
        <p>{{ passage.questionCount }}問</p>
        <p v-if="passage.sourceTitle" class="muted">{{ passage.sourceTitle }}</p>
      </li>
    </ul>
  </main>
</template>

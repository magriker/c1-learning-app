<script setup lang="ts">
const { data: words, status, refresh } = await useFetch('/api/vocabulary', {
  key: 'vocabulary-review-words',
  lazy: true,
  getCachedData: (key, app) => app.isHydrating ? app.payload.data[key] : undefined,
})
type ReviewCard = { id: string; term: string; meaning: string }

const queue = ref<ReviewCard[]>([])
const total = ref(0)
const revealed = ref(false)
const isReady = ref(false)
const cardHeading = ref<HTMLElement | null>(null)
const meaningHeading = ref<HTMLElement | null>(null)
const completionHeading = ref<HTMLElement | null>(null)
const current = computed(() => queue.value[0])
onMounted(() => { isReady.value = true })

watch(words, entries => {
  queue.value = (entries ?? []).filter(word => word.meaning)
  total.value = queue.value.length
  revealed.value = false
}, { immediate: true })

async function reveal() {
  revealed.value = true
  await nextTick()
  meaningHeading.value?.focus()
}

async function answer(remembered: boolean) {
  const [card, ...remaining] = queue.value
  if (!revealed.value || !card) return
  queue.value = remembered ? remaining : [...remaining, card]
  revealed.value = false
  await nextTick()
  const nextHeading = current.value ? cardHeading.value : completionHeading.value
  nextHeading?.focus()
}

useHead({ title: '単語の復習 | C1 English Learning App' })
</script>

<template>
  <main class="page vocabulary-review">
    <NuxtLink class="back-link" to="/vocabulary">← 単語帳</NuxtLink>
    <h1>単語の復習</h1>
    <p v-if="status === 'idle' || status === 'pending'" role="status">復習する単語を読み込んでいます…</p>
    <div v-else-if="status === 'error'" role="alert" class="card error">
      <p>復習する単語を読み込めませんでした。</p>
      <button type="button" :disabled="!isReady" @click="refresh()">再読み込み</button>
    </div>
    <section v-else-if="current" aria-labelledby="review-card-heading">
      <p class="muted" role="status">覚えた {{ total - queue.length }} / {{ total }} 語</p>
      <h2 id="review-card-heading" ref="cardHeading" class="review-term" lang="en" tabindex="-1">{{ current.term }}</h2>
      <button v-if="!revealed" type="button" :disabled="!isReady" @click="reveal">意味を表示</button>
      <template v-else>
        <h3 ref="meaningHeading" tabindex="-1">意味</h3>
        <p>{{ current.meaning }}</p>
        <div class="page-links">
          <button type="button" @click="answer(true)">覚えた</button>
          <button type="button" class="button-secondary" @click="answer(false)">もう一度</button>
        </div>
      </template>
    </section>
    <section v-else-if="total" aria-labelledby="review-completion-heading">
      <h2 id="review-completion-heading" ref="completionHeading" tabindex="-1">復習完了</h2>
      <p>{{ total }} 語の復習が終わりました。</p>
    </section>
    <p v-else>復習できる単語がありません。単語帳で語句とその解説を保存すると、ここに出題されます。</p>
  </main>
</template>

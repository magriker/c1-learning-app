<script setup lang="ts">
import type { VocabularyInput } from '#shared/types/vocabulary'
import { vocabularyLimits } from '#shared/types/vocabulary'
const { data: words, error, refresh } = await useFetch('/api/vocabulary', { getCachedData: (key, app) => app.isHydrating ? app.payload.data[key] : undefined })
const term = ref(''), contextText = ref(''), input = ref<VocabularyInput | null>(null), version = ref(0)
const isReady = ref(false)
const lookupBusy = ref(false)
onMounted(() => { isReady.value = true })
function lookup() { input.value = { term: term.value, contextText: contextText.value }; version.value++ }
useHead({ title: '単語帳 | C1 English Learning App' })
</script>

<template>
  <main class="page">
    <NuxtLink class="back-link" to="/">← ホーム</NuxtLink><h1>単語帳</h1>
    <p>読解中に調べた単語や表現を、文脈と一緒に見返せます。ここから直接登録することもできます。</p>
    <nav class="page-links" aria-label="単語帳の学習メニュー">
      <NuxtLink to="/vocabulary/review">復習する →</NuxtLink>
    </nav>
    <section aria-labelledby="new-word-heading">
      <h2 id="new-word-heading">単語・表現を調べる</h2>
      <form @submit.prevent="lookup">
        <fieldset :disabled="!isReady || lookupBusy">
        <div class="form-field"><label for="vocabulary-term">単語・表現（必須）</label><input id="vocabulary-term" v-model="term" required :maxlength="vocabularyLimits.term" lang="en"></div>
        <div class="form-field"><label for="vocabulary-context">その単語を含む前後の英文（任意）</label><textarea id="vocabulary-context" v-model="contextText" :maxlength="vocabularyLimits.context" rows="3" lang="en" /></div>
        <p class="muted">「解説を見る」を押すと、入力した単語・英文をOpenAIに送ります。保存は解説を確認してから選べます。</p>
        <button type="submit">解説を見る</button>
        </fieldset>
      </form>
      <VocabularyLookup v-if="input" :key="version" :input="input" auto-explain @saved="refresh()" @busy="lookupBusy = $event" />
    </section>
    <section aria-labelledby="saved-words-heading">
      <h2 id="saved-words-heading">保存した単語・表現</h2>
      <div v-if="error" role="alert"><p class="error">単語帳を読み込めませんでした。</p><button @click="refresh()">再読み込み</button></div>
      <ul v-else-if="words?.length" class="vocabulary-list"><li v-for="word in words" :key="word.id"><NuxtLink :to="`/vocabulary/${word.id}`" lang="en">{{ word.term }}</NuxtLink><p>{{ word.meaning || '解説は未取得です' }}</p><span class="muted">文脈 {{ word.contextCount }}件</span></li></ul>
      <p v-else>まだ保存した単語はありません。</p>
    </section>
  </main>
</template>

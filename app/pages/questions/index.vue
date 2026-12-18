<script setup lang="ts">
import { formatAnsweredAt } from '#shared/utils/learning'
import { sourceLabels } from '#shared/utils/passage-input'

useHead({ title: '教材管理 | C1 English Learning App' })
const { data: passages, status, error, refresh } = await useFetch('/api/management/passages', {
  getCachedData: (key, nuxtApp) => nuxtApp.isHydrating ? nuxtApp.payload.data[key] : undefined,
})
const ready = ref(false)
onMounted(() => { ready.value = true })
const archiveTarget = ref<string | null>(null)
const archiving = ref(false)
const archiveError = ref('')
const notice = ref('')

async function archive(id: string) {
  if (archiving.value || archiveTarget.value !== id) return
  archiving.value = true
  archiveError.value = ''
  notice.value = ''
  try {
    await $fetch(`/api/passages/${encodeURIComponent(id)}`, { method: 'DELETE', retry: 0 })
    passages.value = passages.value?.map(passage => passage.id === id ? { ...passage, isArchived: true } : passage)
    archiveTarget.value = null
    notice.value = '教材をアーカイブしました。回答履歴は保存されています。'
  } catch {
    archiveError.value = 'アーカイブの完了を確認できませんでした。通信状況を確認し、再度お試しください。'
  } finally {
    archiving.value = false
  }
}
</script>

<template>
  <main class="page">
    <NuxtLink class="back-link" to="/">← ホーム</NuxtLink>
    <h1>教材管理</h1>
    <nav class="page-links" aria-label="教材メニュー">
      <NuxtLink to="/questions/new">新しい教材を登録する →</NuxtLink>
      <NuxtLink to="/reading">練習する文章を選ぶ →</NuxtLink>
    </nav>
    <p v-if="notice" role="status" class="card correct">{{ notice }}</p>
    <p v-if="archiveError" role="alert" class="error">{{ archiveError }}</p>
    <p v-if="status === 'pending'" role="status">教材を読み込んでいます…</p>
    <div v-else-if="error" role="alert" class="card error">
      <p>管理用の教材一覧を読み込めませんでした。</p>
      <button type="button" @click="refresh()">再読み込み</button>
    </div>
    <p v-else-if="!passages?.length" class="card">まだ教材がありません。新しい教材を登録してください。</p>
    <ul v-else class="passage-list">
      <li v-for="passage in passages" :key="passage.id" class="card managed-passage">
        <h2>{{ passage.title || 'タイトルなし' }}</h2>
        <p>Part {{ passage.part }} · {{ passage.isArchived ? 'アーカイブ済み' : '利用可能' }} · {{ passage.questionCount }}問 · {{ sourceLabels[passage.sourceType] || passage.sourceType }}</p>
        <p class="muted">登録日時：<time :datetime="passage.createdAt">{{ formatAnsweredAt(passage.createdAt) }}</time>（JST）</p>
        <p v-if="passage.sourceTitle">出典：{{ passage.sourceTitle }}</p>
        <p v-if="passage.sourceReference">出典の場所：{{ passage.sourceReference }}</p>
        <template v-if="!passage.isArchived">
          <NuxtLink :to="`/reading/${passage.id}`">この教材を解く →</NuxtLink>
          <div v-if="archiveTarget === passage.id" class="archive-confirmation">
            <p>この教材を練習一覧から外します。回答履歴は残ります。</p>
            <button type="button" class="button-danger" :disabled="archiving" @click="archive(passage.id)">{{ archiving ? '処理中…' : 'アーカイブを確定する' }}</button>
            <button type="button" class="button-secondary" :disabled="archiving" @click="archiveTarget = null">キャンセル</button>
          </div>
          <p v-else><button type="button" class="button-secondary" :disabled="!ready || archiving" @click="archiveTarget = passage.id; archiveError = ''; notice = ''">アーカイブする</button></p>
        </template>
      </li>
    </ul>
  </main>
</template>

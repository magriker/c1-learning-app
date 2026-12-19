<script setup lang="ts">
import type { HistoryEntry } from '#shared/types/progress'
import { categoryLabels, formatAnsweredAt } from '#shared/utils/learning'

defineProps<{ entries: HistoryEntry[] }>()
</script>

<template>
  <ol class="attempt-list">
    <li v-for="entry in entries" :key="entry.id" class="history-entry">
      <p class="history-meta">
        <time :datetime="entry.answeredAt">{{ formatAnsweredAt(entry.answeredAt) }}</time>
        <strong :class="entry.isCorrect ? 'correct' : 'error'">{{ entry.isCorrect ? '正解' : '不正解' }}</strong>
      </p>
      <h3>Part {{ entry.passagePart }} · {{ entry.passageTitle || 'タイトルなし' }} · {{ entry.passagePart === 5 ? '設問' : '空欄' }}{{ entry.questionOrder }}</h3>
      <p v-if="entry.passagePart === 5" lang="en">{{ entry.prompt }}</p>
      <p v-if="entry.enteredWord">入力した回答：<strong lang="en">{{ entry.enteredWord }}</strong></p>
      <p v-else>選んだ回答：<strong>{{ entry.selectedOptionLabel }}</strong> · {{ categoryLabels[entry.categorySnapshot] || entry.categorySnapshot }}</p>
      <p v-if="entry.isArchived" class="muted">アーカイブ済みの教材</p>
      <NuxtLink v-else :to="`/reading/${entry.passageId}`">この文章を解く →</NuxtLink>
    </li>
  </ol>
</template>

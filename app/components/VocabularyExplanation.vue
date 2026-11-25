<script setup lang="ts">
import type { VocabularyPreview } from '#shared/types/vocabulary'
defineProps<{ preview: VocabularyPreview }>()
const kindLabels: Record<string, string> = { word: '単語', idiom: 'イディオム', phrasal_verb: '句動詞', collocation: 'コロケーション', other: '表現', uncertain: '文脈からは確定できません' }
</script>

<template>
  <div class="vocabulary-explanation">
    <h3 lang="en">{{ preview.term }}</h3>
    <template v-if="preview.context">
      <h4>今回の文脈</h4>
      <p v-if="preview.context.sourceTitle" class="muted">{{ preview.context.sourceTitle }} · 本文 第{{ (preview.context.paragraphIndex || 0) + 1 }}段落</p>
      <blockquote lang="en">{{ preview.context.text }}</blockquote>
      <template v-if="preview.context.explanation">
        <p class="muted">{{ kindLabels[preview.context.explanation.kind] }}</p>
        <p><strong lang="en">{{ preview.context.explanation.expression }}</strong><br>{{ preview.context.explanation.meaning }}</p>
        <p>{{ preview.context.explanation.explanation }}</p>
        <details><summary>前後の英文の日本語訳</summary><p>{{ preview.context.explanation.translation }}</p></details>
        <p v-if="preview.context.explanation.note" class="vocabulary-note">{{ preview.context.explanation.note }}</p>
      </template>
      <p v-else class="muted">この文脈の解説はまだありません。</p>
      <p v-if="preview.context.passageId">
        <span v-if="preview.context.isArchived" class="muted">出典の教材はアーカイブ済みです。</span>
        <NuxtLink v-else :to="`/reading/${preview.context.passageId}#paragraph-${preview.context.paragraphIndex}`">元の教材・段落を見る →</NuxtLink>
      </p>
    </template>
    <h4>単語・表現そのものの解説</h4>
    <template v-if="preview.general">
      <div v-for="(sense, index) in preview.general.senses" :key="index" class="vocabulary-sense">
        <h4>{{ sense.partOfSpeech }}：{{ sense.meaning }}</h4>
        <p>{{ sense.usage }}</p>
        <h5>例文</h5>
        <div v-for="(example, exampleIndex) in sense.examples" :key="exampleIndex"><p lang="en">{{ example.english }}</p><p class="muted">{{ example.japanese }}</p></div>
        <details v-if="sense.collocations.length"><summary>コロケーション・関連表現</summary>
          <div v-for="item in sense.collocations" :key="item.expression"><h5 lang="en">{{ item.expression }}</h5><p>{{ item.meaning }}</p><p lang="en">{{ item.example.english }}</p><p class="muted">{{ item.example.japanese }}</p></div>
        </details>
        <details v-if="sense.synonyms.length"><summary>類義語・ニュアンスの違い</summary>
          <div v-for="item in sense.synonyms" :key="item.word"><h5 lang="en">{{ item.word }}</h5><p>{{ item.meaning }}</p><p>{{ item.difference }}</p><p lang="en">{{ item.example.english }}</p><p class="muted">{{ item.example.japanese }}</p></div>
        </details>
      </div>
    </template>
    <p v-else class="muted">単語共通の解説はまだありません。解説を取得して保存できます。</p>
    <p class="muted">AIによる学習用の説明です。意味や使い分けに誤りが含まれる場合があります。</p>
  </div>
</template>

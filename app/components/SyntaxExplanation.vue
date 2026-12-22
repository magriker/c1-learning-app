<script setup lang="ts">
import { requiresCompletedText } from '#shared/utils/passage-input'
import type { SyntaxPreview } from '#shared/types/syntax'
defineProps<{ preview: SyntaxPreview }>()
</script>

<template>
  <div class="syntax-explanation">
    <h3>選択した英文</h3><blockquote lang="en">{{ preview.input.sentence }}</blockquote>
    <p class="muted">{{ preview.sourceTitle }} · 本文 第{{ preview.input.paragraphIndex + 1 }}段落</p>
    <template v-if="preview.analysis">
      <h3>文の骨格</h3><p>{{ preview.analysis.overview }}</p>
      <p v-if="!preview.analysis.isCompleteSentence" class="vocabulary-note">選択範囲は完全な文ではありません。確認できる範囲の構造を説明しています。</p>
      <div v-for="(clause, index) in preview.analysis.mainClauses" :key="index" class="syntax-clause">
        <h4>文の要素 {{ index + 1 }}</h4><p lang="en">{{ clause.text }}</p>
        <dl class="syntax-elements">
          <dt>主語（S）</dt><dd lang="en">{{ clause.subject || '—' }}</dd>
          <dt>動詞（V）</dt><dd lang="en">{{ clause.verb || '—' }}</dd>
          <dt>目的語（O）</dt><dd lang="en">{{ clause.object || '—' }}</dd>
          <dt>補語（C）</dt><dd lang="en">{{ clause.complement || '—' }}</dd>
        </dl><p>{{ clause.explanation }}</p>
      </div>
      <h3>節の区切り・役割</h3>
      <ul v-if="preview.analysis.clauses.length"><li v-for="(clause, index) in preview.analysis.clauses" :key="index"><strong>{{ clause.kind }}</strong><blockquote lang="en">{{ clause.text }}</blockquote><p>{{ clause.role }}</p></li></ul>
      <p v-else class="muted">取り上げる従属節はありません。</p>
      <h3>修飾関係</h3>
      <ul v-if="preview.analysis.modifiers.length"><li v-for="(modifier, index) in preview.analysis.modifiers" :key="index"><p><span lang="en">{{ modifier.text }}</span> → <span lang="en">{{ modifier.modifies }}</span></p><p>{{ modifier.explanation }}</p></li></ul>
      <p v-else class="muted">追加の説明が必要な修飾関係はありません。</p>
      <h3 v-if="preview.analysis.points.length">構文のポイント</h3>
      <div v-for="(point, index) in preview.analysis.points" :key="index"><h4>{{ point.name }}</h4><p>{{ point.explanation }}</p></div>
      <h3>同じ構文の例文</h3>
      <div v-for="(example, index) in preview.analysis.examples" :key="index"><p lang="en">{{ example.english }}</p><p>{{ example.japanese }}</p><p class="muted">{{ example.explanation }}</p></div>
      <p v-if="preview.analysis.note" class="vocabulary-note">{{ preview.analysis.note }}</p>
      <p class="muted">AIによる学習用の解説です。構造の解釈に誤りが含まれる場合があります。</p>
    </template>
    <p v-else>構文解説はまだありません。</p>
    <p v-if="preview.isArchived" class="muted">出典の教材はアーカイブ済みです。</p>
    <NuxtLink v-else :to="`/reading/${preview.input.passageId}${requiresCompletedText(preview.passagePart) ? '?review=1' : ''}#paragraph-${preview.input.paragraphIndex}`">元の教材・段落を見る →</NuxtLink>
  </div>
</template>

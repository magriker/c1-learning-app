<script setup lang="ts">
import { clozeMarker } from '#shared/utils/passage-input'
import { normalizeOpenClozeWord, openClozeWordMaxLength } from '#shared/utils/open-cloze'

const props = defineProps<{ paragraphs: string[]; words?: Record<number, string>; stems?: Record<number, string | null>; disabled?: boolean }>()
const emit = defineEmits<{ navigate: [number]; input: [number, string] }>()
const segments = computed(() => props.paragraphs.map(paragraph => paragraph.split(clozeMarker)))

function invalidWord(word?: string) {
  return !!word?.trim() && normalizeOpenClozeWord(word) === null
}
</script>

<template>
  <article lang="en" class="reading-text">
    <p v-for="(paragraph, index) in segments" :key="index">
      <template v-for="(segment, position) in paragraph" :key="position">
        <span v-if="position % 2 && words" class="cloze-input">
          <span aria-hidden="true">{{ segment }}</span>
          <span v-if="stems?.[Number(segment)]" class="cloze-stem" aria-hidden="true">{{ stems[Number(segment)] }}</span>
          <input type="text" form="practice-answers" lang="ja"
            :aria-label="stems?.[Number(segment)] ? `空欄${segment}の回答（元の単語：${stems[Number(segment)]}）` : `空欄${segment}の回答`"
            :aria-invalid="invalidWord(words[Number(segment)])" :aria-describedby="invalidWord(words[Number(segment)]) ? 'open-cloze-hint' : undefined"
            :value="words[Number(segment)] ?? ''" :disabled="disabled" :maxlength="openClozeWordMaxLength"
            autocomplete="off" autocapitalize="off" :spellcheck="false" required
            @input="emit('input', Number(segment), ($event.target as HTMLInputElement).value)">
        </span>
        <button v-else-if="position % 2" type="button" lang="ja" class="button-secondary cloze-gap"
          :aria-label="`空欄${segment}の設問へ移動`" @click="emit('navigate', Number(segment))">[{{ segment }}]</button>
        <template v-else>{{ segment }}</template>
      </template>
    </p>
  </article>
</template>

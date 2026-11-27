<script setup lang="ts">
import type { PassageTranslations } from '#shared/types/translations'
import { vocabularyErrorMessage } from '#shared/utils/vocabulary'

const props = defineProps<{ passageId: string, autoGenerate?: boolean }>()
const emit = defineEmits<{ change: [state: { paragraphs: string[] | null, visible: boolean }] }>()
const paragraphs = ref<string[] | null>(null), visible = ref(false)
const loading = ref(true), generating = ref(false), error = ref('')
function notify() { emit('change', { paragraphs: paragraphs.value, visible: visible.value }) }
async function load() {
  loading.value = true; error.value = ''
  try {
    const saved = await $fetch<PassageTranslations>(`/api/passages/${encodeURIComponent(props.passageId)}/translations`, { retry: 0 })
    paragraphs.value = saved.paragraphs; notify()
  } catch (failure) { error.value = vocabularyErrorMessage(failure, '日本語訳を読み込めませんでした。') }
  finally { loading.value = false }
}
async function generate() {
  if (generating.value) return
  generating.value = true; error.value = ''
  try {
    const saved = await $fetch<PassageTranslations>(`/api/passages/${encodeURIComponent(props.passageId)}/translations`, { method: 'POST', retry: 0, timeout: 100000 })
    paragraphs.value = saved.paragraphs; notify()
  } catch (failure) { error.value = vocabularyErrorMessage(failure, '日本語訳を作成できませんでした。教材はそのまま利用できます。') }
  finally { generating.value = false; loading.value = false }
}
function toggle() { visible.value = !visible.value; notify() }
onMounted(() => { if (props.autoGenerate) void generate(); else void load() })
</script>

<template>
  <div class="passage-translation-control" :aria-busy="loading || generating">
    <p v-if="generating" role="status">段落ごとの日本語訳を作成・保存しています。読解は先に始められます。</p>
    <p v-else-if="loading" role="status">保存済みの日本語訳を確認しています…</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <template v-if="!loading && !generating">
      <template v-if="paragraphs">
        <p v-if="autoGenerate" role="status">段落ごとの日本語訳を保存しました。読解画面で確認できます。</p>
        <button v-else type="button" class="button-secondary" :aria-expanded="visible" @click="toggle">{{ visible ? '日本語訳を隠す' : '日本語訳を表示' }}</button>
      </template>
      <template v-else>
        <p class="muted">段落訳の作成時は本文だけをOpenAIに送り、API利用料が発生します。一度保存すれば再利用できます。</p>
        <button v-if="error" type="button" class="button-secondary" @click="load">保存済みの訳を再確認する</button>
        <button type="button" class="button-secondary" @click="generate">{{ error ? '日本語訳の作成を再試行する' : '日本語訳を作成する' }}</button>
      </template>
    </template>
  </div>
</template>

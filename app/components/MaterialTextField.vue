<script setup lang="ts">
const model = defineModel<string>({ required: true })
const props = defineProps<{ id: string, label: string, required?: boolean, multiline?: boolean, rows?: number, maxLength: number, allowOverflow?: boolean, error?: string, hint?: string }>()
const description = computed(() => [
  props.hint && `${props.id}-hint`,
  props.error && `${props.id}-error`,
].filter(Boolean).join(' ') || undefined)
</script>

<template>
  <div class="form-field">
    <label :for="id">{{ label }}<span class="muted">{{ required ? '（必須）' : '（任意）' }}</span></label>
    <p v-if="hint" :id="`${id}-hint`" class="muted">{{ hint }}</p>
    <textarea v-if="multiline" :id="id" v-model="model" :rows="rows || 3" :maxlength="allowOverflow ? undefined : maxLength" :required="required"
      :aria-invalid="!!error" :aria-describedby="description" />
    <input v-else :id="id" v-model="model" type="text" :maxlength="maxLength" :required="required"
      :aria-invalid="!!error" :aria-describedby="description">
    <p v-if="error" :id="`${id}-error`" class="error">{{ error }}</p>
  </div>
</template>

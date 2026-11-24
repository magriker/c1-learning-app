<script setup lang="ts">
const model = defineModel<string>({ required: true })
defineProps<{ id: string, label: string, required?: boolean, multiline?: boolean, rows?: number, maxLength: number, error?: string }>()
</script>

<template>
  <div class="form-field">
    <label :for="id">{{ label }}<span class="muted">{{ required ? '（必須）' : '（任意）' }}</span></label>
    <textarea v-if="multiline" :id="id" v-model="model" :rows="rows || 3" :maxlength="maxLength" :required="required"
      :aria-invalid="!!error" :aria-describedby="error ? `${id}-error` : undefined" />
    <input v-else :id="id" v-model="model" type="text" :maxlength="maxLength" :required="required"
      :aria-invalid="!!error" :aria-describedby="error ? `${id}-error` : undefined">
    <p v-if="error" :id="`${id}-error`" class="error">{{ error }}</p>
  </div>
</template>

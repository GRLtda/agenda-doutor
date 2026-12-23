<script setup>
/** Texto longo com o visual do FormInput: cresce com o conteúdo e nunca é redimensionado à mão. */
import { nextTick, onMounted, ref, useId, watch } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: '' },
  placeholder: { type: String, default: '' },
  rows: { type: Number, default: 3 },
  maxlength: { type: Number, default: undefined },
  disabled: { type: Boolean, default: false },
  error: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])
const id = useId()
const field = ref(null)

function resize() {
  if (!field.value) return
  field.value.style.height = 'auto'
  // Cresce até 240px; depois disso rola dentro do campo.
  field.value.style.height = `${Math.min(field.value.scrollHeight + 2, 240)}px`
}
watch(() => props.modelValue, () => nextTick(resize))
onMounted(resize)
</script>

<template>
  <div class="app-textarea">
    <label v-if="label" :for="id">{{ label }}</label>
    <textarea
      :id="id"
      ref="field"
      class="ds-control"
      :class="{ 'has-error': !!error }"
      :value="modelValue"
      :rows="rows"
      :placeholder="placeholder"
      :maxlength="maxlength"
      :disabled="disabled"
      :aria-invalid="error ? 'true' : undefined"
      @input="emit('update:modelValue', $event.target.value)"
    />
    <span v-if="error" class="error-message" role="alert">{{ error }}</span>
  </div>
</template>

<style scoped>
.app-textarea { display: flex; flex-direction: column; gap: 0.5rem; }
label { font-size: 0.875rem; font-weight: 500; color: var(--ds-slate-700); }
textarea { width: 100%; padding: 0.75rem 1rem; font: inherit; line-height: 1.5; resize: none; overflow-y: auto; }
.error-message { font-size: 0.8125rem; color: var(--ds-red-600); }
</style>

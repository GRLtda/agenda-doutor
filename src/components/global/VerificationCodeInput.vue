<script setup>
import { nextTick, ref, useId, watch } from 'vue'
import FormInput from './FormInput.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: 'Código de verificação' },
  name: { type: String, default: 'verification-code' },
  error: { type: String, default: '' },
  required: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'input'])
const id = useId()
const digits = ref(Array(6).fill(''))
const fields = ref([])
const normalize = value => String(value ?? '').replace(/\D/g, '').slice(0, 6)

watch(() => props.modelValue, value => {
  const clean = normalize(value)
  // Preserve empty positions while the parent echoes our partial value.
  if (clean !== digits.value.join('')) digits.value = Array.from({ length: 6 }, (_, i) => clean[i] || '')
}, { immediate: true })

function publish() {
  const value = digits.value.join('')
  emit('update:modelValue', value)
  emit('input', value)
}
function focus(index) {
  nextTick(() => {
    const input = fields.value[Math.max(0, Math.min(index, 5))]?.inputRef
    input?.focus()
    input?.select()
  })
}
function insert(value, index) {
  if (props.disabled) return
  const clean = normalize(value)
  if (clean.length > 1) {
    const start = clean.length === 6 ? 0 : index
    for (let i = 0; i < clean.length && start + i < 6; i++) digits.value[start + i] = clean[i]
    publish()
    focus(Math.min(start + clean.length, 5))
  } else if (!value || clean) {
    digits.value[index] = clean
    publish()
    if (clean) focus(index + 1)
  }
  // Restore the DOM even when removing invalid characters produces the same model value.
  const input = fields.value[index]?.inputRef
  if (input) input.value = digits.value[index]
}
function paste(event, index) {
  event.preventDefault()
  const value = event.clipboardData?.getData('text') || event.clipboardData?.getData('text/plain') || ''
  if (normalize(value)) insert(value, index)
}
function keydown(event, index) {
  if (props.disabled) return
  if (event.key === 'Backspace') {
    event.preventDefault()
    const target = digits.value[index] ? index : Math.max(0, index - 1)
    digits.value[target] = ''
    publish()
    focus(target)
  } else if (event.key === 'Delete') {
    event.preventDefault()
    digits.value[index] = ''
    publish()
  } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    event.preventDefault()
    focus(event.key === 'Home' ? 0 : event.key === 'End' ? 5 : index + (event.key === 'ArrowLeft' ? -1 : 1))
  }
}

defineExpose({ focus: () => focus(0) })
</script>

<template>
  <div class="verification-code-input" :class="{ 'has-error': !!error }" role="group" :aria-labelledby="`${id}-label`" :aria-describedby="error ? `${id}-error` : undefined">
    <label :id="`${id}-label`" :for="`${id}-0`" class="code-label">
      {{ label }}<span v-if="required" class="code-required" aria-hidden="true"> *</span>
    </label>
    <div class="code-digits">
      <FormInput
        v-for="(_, index) in digits"
        :key="index"
        :ref="el => fields[index] = el"
        :model-value="digits[index]"
        :name="index ? `${name}-${index + 1}` : name"
        :autocomplete="index === 0 ? 'one-time-code' : 'off'"
        :disabled="disabled"
        :input-attrs="{
          id: `${id}-${index}`, inputmode: 'numeric', pattern: '[0-9]*', maxlength: 6,
          'aria-label': `${label}: dígito ${index + 1} de 6`,
          'aria-invalid': error ? 'true' : undefined,
          'aria-describedby': error ? `${id}-error` : undefined,
          required, autocapitalize: 'off', spellcheck: false,
        }"
        @input="insert($event.target.value, index)"
        @keydown="keydown($event, index)"
        @paste="paste($event, index)"
        @focusin="$event.target.select()"
      />
    </div>
    <p v-if="error" :id="`${id}-error`" class="code-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.verification-code-input { margin-bottom: var(--ds-space-5, 20px); text-align: left; }
.code-label { display: block; margin-bottom: var(--ds-space-2, 8px); font-size: .875rem; font-weight: 500; }
.code-required, .code-error { color: var(--ds-text-danger, #dc2626); }
.code-digits { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--ds-space-2, 8px); width: 100%; max-width: 23rem; }
.code-digits :deep(.form-group) { min-width: 0; margin: 0; }
.code-digits :deep(.form-input) {
  box-sizing: border-box; min-width: 0; min-height: 44px; aspect-ratio: 1;
  padding: 0; text-align: center; font-size: 1.375rem; font-weight: 600;
  font-variant-numeric: tabular-nums; border-radius: var(--ds-radius-md, 12px);
  color: var(--ds-text, #0f172a); background: var(--ds-surface, var(--branco, #fff));
  border-color: var(--ds-border-control, #e5e7eb);
}
.code-digits :deep(.form-input:focus) { border-color: var(--ds-border-focus, #0057ff); }
.verification-code-input.has-error :deep(.form-input) { border-color: var(--ds-border-danger, #ef4444); }
.code-error { font-size: .8125rem; line-height: 1.5; margin: var(--ds-space-2, 8px) 0 0; }
@media (prefers-reduced-motion: reduce) { .code-digits :deep(.form-input) { transition: none; } }
</style>

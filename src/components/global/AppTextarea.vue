<script setup>
// Textarea do Design System: visual do FormInput (.ds-control), sem resize e com altura automática
// até `maxRows`. Documentação: docs/Design System/formularios.md#apptextarea
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: '' },
  placeholder: { type: String, default: '' },
  rows: { type: Number, default: 3 },
  maxRows: { type: Number, default: 10 },
  maxlength: { type: Number, default: null },
  disabled: { type: Boolean, default: false },
  error: { type: String, default: '' },
  // Sem borda/fundo próprios: para campos dentro de outra caixa (ex.: barra de digitação do chat).
  bare: { type: Boolean, default: false },
  ariaLabel: { type: String, default: '' },
  inputAttrs: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['update:modelValue', 'keydown', 'paste', 'focus', 'blur'])
const el = ref(null)
const id = useId()

function resize() {
  const node = el.value
  if (!node) return
  const style = getComputedStyle(node)
  const line = parseFloat(style.lineHeight) || 20
  const extra = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
  node.style.height = 'auto'
  const max = line * props.maxRows + extra
  const next = Math.min(node.scrollHeight + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth), max)
  node.style.height = `${Math.max(next, line * props.rows + extra)}px`
  node.style.overflowY = node.scrollHeight + 2 > max ? 'auto' : 'hidden'
}

function onInput(event) {
  emit('update:modelValue', event.target.value)
  resize()
}

watch(() => props.modelValue, () => nextTick(resize))
// A largura muda (coluna abre/fecha, janela redimensiona): recalcula a altura.
let observer = null
let lastWidth = 0
onMounted(() => {
  resize()
  if (typeof ResizeObserver === 'undefined' || !el.value) return
  observer = new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width
    if (Math.abs(width - lastWidth) < 1) return
    lastWidth = width
    resize()
  })
  observer.observe(el.value)
})
onBeforeUnmount(() => observer?.disconnect())
defineExpose({ focus: () => el.value?.focus(), el, resize })
</script>

<template>
  <div class="app-textarea" :class="{ 'is-bare': bare }">
    <label v-if="label" :for="id" class="app-textarea__label">{{ label }}</label>
    <textarea
      :id="id"
      ref="el"
      class="app-textarea__field"
      :class="{ 'ds-control': !bare, 'has-error': !!error }"
      :value="modelValue"
      :rows="rows"
      :placeholder="placeholder"
      :maxlength="maxlength || undefined"
      :disabled="disabled"
      :aria-label="ariaLabel || label || placeholder"
      :aria-invalid="!!error || undefined"
      :aria-describedby="error ? `${id}-error` : undefined"
      v-bind="inputAttrs"
      @input="onInput"
      @keydown="emit('keydown', $event)"
      @paste="emit('paste', $event)"
      @focus="emit('focus', $event)"
      @blur="emit('blur', $event)"
    />
    <p v-if="error" :id="`${id}-error`" class="app-textarea__error error-message" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.app-textarea { display: flex; flex-direction: column; gap: 0.5rem; width: 100%; min-width: 0; }
.app-textarea__label { font-size: 0.875rem; font-weight: 500; color: var(--ds-slate-700); }
.app-textarea__field {
  width: 100%;
  resize: none;
  font: inherit;
  font-size: var(--ds-font-md);
  line-height: 1.5;
  padding: 0.75rem 1rem;
  overflow-y: hidden;
}
.app-textarea.is-bare .app-textarea__field {
  border: 0;
  background: transparent;
  box-shadow: none;
  padding: 10px 0;
  color: var(--ds-text);
  outline: none;
}
.app-textarea.is-bare .app-textarea__field::placeholder { color: var(--ds-control-placeholder); }
.app-textarea__error { margin: 0; font-size: 0.8125rem; color: var(--ds-red-600); }
</style>

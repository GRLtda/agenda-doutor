<script setup>
// Textarea do Design System: visual do FormInput (.ds-control), sem resize e com altura automática
// até `maxRows`. Documentação: docs/Design System/formularios.md#apptextarea
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: '' },
  placeholder: { type: String, default: '' },
  rows: { type: Number, default: 1 },
  maxRows: { type: Number, default: 6 },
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
const id = `ta-${Math.random().toString(36).slice(2, 9)}`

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
      :class="{ 'ds-control': !bare, 'is-error': !!error }"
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
    <p v-if="error" :id="`${id}-error`" class="app-textarea__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.app-textarea { display: flex; flex-direction: column; gap: var(--ds-space-1); width: 100%; min-width: 0; }
.app-textarea__label { font-size: var(--ds-font-base); font-weight: 600; color: var(--ds-text-secondary); }
.app-textarea__field {
  width: 100%;
  resize: none;
  font: inherit;
  font-size: var(--ds-font-md);
  line-height: 1.45;
  padding: 10px var(--ds-control-padding-x, 12px);
  overflow-y: hidden;
}
.is-bare .app-textarea__field {
  border: 0;
  background: transparent;
  box-shadow: none;
  padding: 10px 0;
  color: var(--ds-text);
  outline: none;
}
.is-bare .app-textarea__field::placeholder { color: var(--ds-control-placeholder); }
.app-textarea__error { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
</style>

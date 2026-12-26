<script setup>
import { ref } from 'vue'
import { Search, X } from 'lucide-vue-next'

/**
 * Campo de busca padrão do sistema. Substitui as buscas escritas à mão em cada tela.
 * Visual vindo de `.ds-control` (controls.css): mesma borda, raio, altura, hover e foco de
 * FormInput e dos selects, então fica alinhado com eles na mesma linha de filtros.
 */
const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: 'Buscar' },
  ariaLabel: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  clearable: { type: Boolean, default: true },
  autofocus: { type: Boolean, default: false },
  name: { type: String, default: undefined },
  inputAttrs: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['update:modelValue', 'clear', 'enter'])

const inputRef = ref(null)
defineExpose({ focus: () => inputRef.value?.focus(), inputRef })

function clear() {
  emit('update:modelValue', '')
  emit('clear')
  inputRef.value?.focus()
}
</script>

<template>
  <div class="app-search ds-control" :class="{ 'is-disabled': disabled }">
    <Search :size="18" class="app-search__icon" aria-hidden="true" />
    <input
      ref="inputRef"
      type="search"
      class="app-search__input"
      :name="name"
      :value="modelValue"
      :placeholder="placeholder"
      :aria-label="ariaLabel || placeholder"
      :disabled="disabled"
      :autofocus="autofocus"
      autocomplete="off"
      @input="emit('update:modelValue', $event.target.value)"
      @keydown.enter="emit('enter', $event.target.value)"
      v-bind="inputAttrs"
    />
    <button
      v-if="clearable && modelValue && !disabled"
      type="button"
      class="app-search__clear"
      aria-label="Limpar busca"
      @click="clear"
    >
      <X :size="14" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
.app-search {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  width: 100%;
  padding: 0 var(--ds-space-2) 0 var(--ds-control-padding-x);
  cursor: text;
}
.app-search__icon {
  flex-shrink: 0;
  color: var(--ds-control-icon);
  transition: color var(--ds-duration-base) ease;
}
.app-search:focus-within .app-search__icon {
  color: var(--ds-border-focus);
}
.app-search__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.95rem; /* igual ao texto dos selects ao lado */
}
@media (max-width: 768px) {
  .app-search__input {
    font-size: 1rem; /* 16px evita o zoom do iOS */
  }
  /* Mesmo desenho, com 40px para o dedo. */
  .app-search__clear::after {
    content: '';
    position: absolute;
    inset: -7px;
  }
}
.app-search__input::placeholder {
  color: var(--ds-control-placeholder);
}
.app-search__input::-webkit-search-cancel-button,
.app-search__input::-webkit-search-decoration {
  -webkit-appearance: none;
  appearance: none;
}
.app-search__clear {
  position: relative;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: var(--ds-radius-xs);
  background: var(--ds-surface-muted);
  color: var(--ds-text-muted);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) ease, color var(--ds-duration-fast) ease;
}
.app-search__clear:hover {
  background: var(--ds-border);
  color: var(--ds-text);
}
.app-search__clear:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: 1px;
}
</style>

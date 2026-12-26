<script setup>
// Lupa que abre a busca no lugar e recolhe vazia. A tecla / leva até ela.
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
defineProps({ title: { type: String, default: 'Buscar paciente' }, label: { type: String, default: 'Buscar paciente por nome, CPF, telefone ou e-mail' }, placeholder: { type: String, default: 'Nome ou telefone' } })
const text = defineModel({ type: String, default: '' })
const open = ref(Boolean(text.value))
const field = ref(null)
async function focus() { open.value = true; await nextTick(); field.value?.focus() }
function leave({ currentTarget, relatedTarget }) { if (!text.value && !currentTarget.contains(relatedTarget)) open.value = false }
function escape({ target }) { text.value = ''; target.blur() }
function shortcut(event) {
  if (event.key !== '/' || event.target.closest?.('input, textarea, select, [contenteditable]')) return
  event.preventDefault()
  focus()
}
onMounted(() => document.addEventListener('keydown', shortcut))
onUnmounted(() => document.removeEventListener('keydown', shortcut))
</script>

<template>
  <AppButton v-if="!open" size="sm" variant="outline" class="opener" :title="`${title} ( / )`" :aria-label="title" @click="focus"><AnimatedIcon name="search" :size="16" /></AppButton>
  <div v-else class="search" @focusout="leave" @keydown.esc="escape">
    <AppSearchInput ref="field" v-model="text" :aria-label="label" :placeholder="placeholder" />
  </div>
</template>

<style scoped>
.search { flex-shrink: 0; width: 240px; animation: open var(--ds-duration-base) var(--ds-ease-out); }
.search :deep(.app-search) { height: var(--ds-control-height-sm); min-height: 0; padding-inline: var(--ds-space-3); }
.search:focus-within :deep(.app-search__icon) { color: var(--azul-principal); }
.opener { flex-shrink: 0; width: var(--ds-control-height-sm); padding: 0; }
@keyframes open { from { width: 32px; opacity: .4; } }
@media (max-width: 768px) {
  .search { flex: 1; width: auto; min-width: 0; }
  .search :deep(.app-search) { height: var(--ds-control-height-md); }
  .opener { width: var(--ds-control-height-md); height: var(--ds-control-height-md); }
  .search :deep(input) { font-size: 16px; } /* abaixo disso o iPhone dá zoom ao focar */
}
@media (prefers-reduced-motion: reduce) { .search { animation: none; } }
</style>

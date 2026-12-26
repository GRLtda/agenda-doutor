<script setup>
// O que está filtrado agora, embaixo do topo da tela. Tocar tira aquele filtro; "Limpar" tira todos.
import { X } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
defineProps({ items: { type: Array, required: true } }) // { key, label, before? }; before: "ou"/"e" entre duas tags
defineEmits(['remove', 'clear'])
</script>

<template>
  <div class="applied-filters" role="group" aria-label="Filtros em uso">
    <span v-for="{ key, label, before } in items" :key="key">
      {{ before }}
      <AppButton size="sm" variant="outline" :aria-label="`Tirar o filtro ${label}`" @click="$emit('remove', key)">{{ label }}<X :size="14" aria-hidden="true" /></AppButton>
    </span>
    <AppButton v-if="items.length > 1" size="sm" variant="outline" @click="$emit('clear')">Limpar</AppButton>
  </div>
</template>

<style scoped>
.applied-filters, span { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ds-space-2); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
span { flex-wrap: nowrap; }
@media (max-width: 768px) { .app-button { height: var(--ds-control-height-md); } }
</style>

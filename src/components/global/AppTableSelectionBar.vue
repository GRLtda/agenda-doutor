<script setup>
// Barra de seleção das tabelas: aparece quando há linhas marcadas. É usada pelo AppTableList
// (props selection-*), mas pode ser usada sozinha. Documentação: docs/componentes-compartilhados.md
import { computed } from 'vue'
import { X } from 'lucide-vue-next'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'

const props = defineProps({
  // Quantidade de itens selecionados.
  count: { type: Number, default: 0 },
  // Nome do item no texto da contagem: "1 modelo selecionado", "3 modelos selecionados".
  itemSingular: { type: String, default: 'item' },
  itemPlural: { type: String, default: 'itens' },
  // Nome feminino: "3 automações selecionadas".
  feminine: { type: Boolean, default: false },
  // No celular tira o nome do item ("2 selecionadas") e deixa o X com o tamanho do dedo.
  shortCount: { type: Boolean, default: false },
  // Onde a barra fica: 'floating' (padrão: cápsula solta sobre a tela, centralizada no rodapé da
  // janela, fora da tabela), 'top' (sobre as linhas), 'bottom' (entre as linhas e a paginação)
  // ou 'inline' (sem posição própria, você encaixa onde quiser).
  position: {
    type: String,
    default: 'floating',
    validator: (value) => ['top', 'bottom', 'floating', 'inline'].includes(value),
  },
  showCount: { type: Boolean, default: true },
  showClear: { type: Boolean, default: true },
  // Texto do botão que abre o menu (slot `actions`).
  actionsLabel: { type: String, default: 'Ações' },
  menuWidth: { type: String, default: '220px' },
})
defineEmits(['clear'])

const itemName = computed(() => (props.count === 1 ? props.itemSingular : props.itemPlural))
const selectedWord = computed(() => `selecionad${props.feminine ? 'a' : 'o'}${props.count === 1 ? '' : 's'}`)
const countText = computed(() => `${props.count} ${itemName.value} ${selectedWord.value}`)
</script>

<template>
  <!-- A cápsula flutuante vai para o <body> para não ficar presa ao overflow nem ao transform
       da tabela, de modal ou de gaveta; assim ela fica fixa no centro, no rodapé da janela. -->
  <Teleport to="body" :disabled="position !== 'floating'">
  <div class="selection-bar" :class="[`is-${position}`, { 'is-short': shortCount }]" role="region" :aria-label="`Ações para ${countText}`">
    <div class="selection-info">
      <span v-if="showCount" class="selection-count" aria-live="polite">
        <span class="selection-badge" aria-hidden="true">{{ count }}</span><span><span class="selection-item">{{ itemName + ' ' }}</span>{{ selectedWord }}</span>
      </span>
      <button v-if="showClear" type="button" class="selection-clear" @click="$emit('clear')">
        <X :size="14" aria-hidden="true" />Limpar seleção
      </button>
    </div>
    <div v-if="$slots.buttons || $slots.actions" class="selection-actions">
      <!-- Botões soltos ao lado do menu (ex.: <AppButton size="sm">Exportar</AppButton>). -->
      <slot name="buttons" />
      <!-- Itens do menu de ações; use .dropdown-item (e .delete para exclusão). Recebe { close }. -->
      <AppDropdownActions v-if="$slots.actions" :label="actionsLabel" label-variant="primary" :menu-width="menuWidth">
        <template #default="{ close }"><slot name="actions" :close="close" /></template>
      </AppDropdownActions>
    </div>
  </div>
  </Teleport>
</template>

<style scoped>
.selection-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-3);
  flex-shrink: 0;
  padding: var(--ds-space-2) var(--ds-space-5);
  background: var(--ds-surface-brand);
  color: var(--ds-text);
  font-size: 0.875rem;
}
.is-top { border-bottom: 1px solid var(--ds-border); }
.is-bottom { border-top: 1px solid var(--ds-border); }
.is-floating {
  position: fixed;
  left: 50%;
  bottom: calc(var(--ds-space-6) + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  /* Acima dos modais de configuração (6000) e do perfil (6200); abaixo de gavetas (7000+), menus e confirmações. */
  z-index: 6500;
  max-width: calc(100vw - var(--ds-space-8));
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-full);
  background: var(--ds-surface);
  box-shadow: var(--ds-shadow-xl);
  padding: var(--ds-space-2) var(--ds-space-2) var(--ds-space-2) var(--ds-space-3);
  gap: var(--ds-space-5);
  animation: selection-float-in var(--ds-duration-base) var(--ds-ease-out) both;
}
.is-floating .selection-info { flex-wrap: nowrap; }
@keyframes selection-float-in {
  from { opacity: 0; transform: translate(-50%, 12px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}
/* No celular fica logo acima da barra de vidro. */
:global(body.has-tab-bar .selection-bar.is-floating) { bottom: calc(var(--lia-toolbar-offset, 5rem) + 10px); }
@media (prefers-reduced-motion: reduce) { .is-floating { animation: none; } }
.selection-info { display: flex; align-items: center; gap: var(--ds-space-3); min-width: 0; flex-wrap: wrap; }
.selection-count { display: inline-flex; align-items: center; gap: var(--ds-space-2); font-weight: 600; white-space: nowrap; }
.selection-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 var(--ds-space-2);
  border-radius: var(--ds-radius-full);
  background: var(--ds-brand-75);
  color: var(--azul-principal);
  font-size: 0.8125rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.selection-clear {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  padding: var(--ds-space-1) var(--ds-space-2);
  border-radius: var(--ds-radius-xs);
  color: var(--ds-text-muted);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) ease, color var(--ds-duration-fast) ease;
}
.selection-clear:hover { background: var(--ds-surface-muted); color: var(--ds-text); }
.selection-clear:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.selection-actions { display: flex; align-items: center; gap: var(--ds-space-2); flex-shrink: 0; }
@media (max-width: 768px) {
  .selection-bar { padding: var(--ds-space-2) var(--ds-space-4); }
  .selection-clear { font-size: 0; gap: 0; }
  .selection-clear :deep(svg) { width: 16px; height: 16px; }
  .is-short .selection-item { display: none; }
  .is-short .selection-info { gap: var(--ds-space-1); }
  .is-short .selection-clear { flex: none; justify-content: center; width: 40px; height: 40px; padding: 0; }
}
</style>

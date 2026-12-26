<script setup lang="ts">
// Botão Filtrar do funil: quem precisa de uma ação da clínica, com a quantidade. Caixinha no computador, gaveta no celular.
// Com um filtro em uso, o botão mostra qual é e o X ao lado tira.
import { computed, ref } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'
import { useMedia } from '@/features/chat/useMedia'
import { FILTERS } from '../funnel'
import type { FunnelFilter } from '../funnel'

const props = defineProps<{ counts: Record<FunnelFilter, number> }>()
const selected = defineModel<FunnelFilter | ''>({ required: true })
const open = ref(false)
const isPhone = useMedia('(max-width: 768px)')
const options = computed(() => [{ key: '' as const, label: 'Todos', count: undefined }, ...FILTERS.map(item => ({ ...item, count: props.counts[item.key] }))])
const label = computed(() => FILTERS.find(({ key }) => key === selected.value)?.label)
function choose(key: FunnelFilter | '') { selected.value = key; open.value = false }
</script>

<template>
  <div class="filter" :class="{ 'is-on': label }">
    <PopoverRoot v-model:open="open">
      <PopoverTrigger as-child>
        <AppButton size="sm" variant="outline" class="trigger" :aria-label="label ? `Filtro: ${label}` : 'Filtrar'"><AnimatedIcon name="filter" :size="16" /><span class="label">{{ label || 'Filtrar' }}</span></AppButton>
      </PopoverTrigger>
      <Teleport v-if="isPhone && open" to="body">
        <BottomSheet title="Filtrar" @close="open = false">
          <div class="options is-sheet">
            <button v-for="option in options" :key="option.key" type="button" :aria-pressed="selected === option.key" @click="choose(option.key)"><span>{{ option.label }}</span><small v-if="option.count !== undefined">{{ option.count }}</small></button>
          </div>
        </BottomSheet>
      </Teleport>
      <PopoverPortal v-else-if="!isPhone">
        <!-- O visual fica na caixa interna: a raiz do PopoverContent não recebe o CSS com escopo. -->
        <PopoverContent align="end" :side-offset="8" :collision-padding="12" style="z-index: 1200; outline: none" aria-label="Filtrar o funil">
          <div class="options">
            <button v-for="option in options" :key="option.key" type="button" :aria-pressed="selected === option.key" @click="choose(option.key)"><span>{{ option.label }}</span><small v-if="option.count !== undefined">{{ option.count }}</small></button>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
    <AppButton v-if="label" size="sm" variant="outline" class="clear" aria-label="Tirar o filtro" @click="selected = ''"><AnimatedIcon name="cancel" :size="16" /></AppButton>
  </div>
</template>

<style scoped>
.filter { display: flex; flex-shrink: 0; align-items: center; gap: 4px; }
.is-on .trigger { border-color: var(--azul-principal); background: var(--ds-surface-brand); color: var(--azul-principal); }
.clear { width: var(--ds-control-height-sm); padding: 0; }
.options { width: 220px; padding: 6px; border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); font-family: var(--fonte-principal); font-size: var(--ds-font-base); color: var(--ds-text); animation: menu-in var(--ds-duration-fast) var(--ds-ease-out); }
@keyframes menu-in { from { opacity: 0; transform: translateY(-4px) scale(.98); } }
.options.is-sheet { width: auto; padding: 0; border: 0; box-shadow: none; animation: none; }
.options button { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 40px; padding: 6px 10px; border: 0; border-radius: 10px; background: none; font: inherit; text-align: left; color: inherit; cursor: pointer; }
.options.is-sheet button { min-height: 48px; }
.options button:hover { background: var(--ds-surface-subtle); }
.options button:focus-visible { outline: 2px solid var(--ds-border-focus); }
.options button[aria-pressed='true'] { background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.options small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
@media (max-width: 768px) {
  .trigger, .clear { height: var(--ds-control-height-md); }
  .trigger { min-width: var(--ds-control-height-md); padding: 0 10px; }
  .clear { width: var(--ds-control-height-md); }
  /* Só o ícone; com filtro em uso, só o nome dele. */
  .filter:not(.is-on) .label, .is-on .trigger svg { display: none; }
}
@media (prefers-reduced-motion: reduce) { .options { animation: none; } }
</style>

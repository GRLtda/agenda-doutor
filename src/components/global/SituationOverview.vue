<script setup>
// Topo das listas: total, barra colorida e um número por situação, que filtra a lista ao clicar. Usado em Pacientes, nas listas da clínica e nas contas.
// Espaço opcional "value" ({ value }): escreve o número de outro jeito, como dinheiro, em letra menor.
import { computed } from 'vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'

const props = defineProps({
  items: { type: Array, required: true }, // { key, label, short, color }
  counts: { type: Object, default: null }, // null: carregando; sem o número da situação, mostra um traço
  nouns: { type: Array, required: true }, // ['paciente', 'pacientes']
  label: { type: String, required: true },
})
const selected = defineModel({ type: String, default: '' })
const isKnown = computed(() => props.items.every(({ key }) => props.counts?.[key] !== undefined))
const total = computed(() => props.items.reduce((sum, { key }) => sum + (props.counts?.[key] || 0), 0))
const toggle = key => { selected.value = selected.value === key ? '' : key }
</script>

<template>
  <section class="overview" :class="{ 'is-short': items.length < 4, 'is-money': $slots.value }" :aria-label="label">
    <div class="numbers">
      <p v-if="counts" class="total"><strong><slot v-if="isKnown" name="value" :value="total">{{ total }}</slot><template v-else>–</template></strong> {{ total === 1 ? nouns[0] : nouns[1] }}</p>
      <p v-else class="total"><AppSkeleton width="72px" height="48px" /><AppSkeleton width="80px" height="16px" /></p>
      <div v-if="counts" class="bar" aria-hidden="true"><i v-for="item in items" :key="item.key" :class="{ 'is-off': selected && selected !== item.key }" :style="{ flexGrow: counts[item.key] || 0, background: item.color }" /></div>
      <AppSkeleton v-else height="10px" border-radius="99px" />
    </div>
    <div class="groups" :style="{ '--columns': items.length }">
      <button v-for="item in items" :key="item.key" type="button" :style="{ '--tone': item.color }" :aria-pressed="selected === item.key" @click="toggle(item.key)">
        <AppSkeleton v-if="!counts" width="34px" height="24px" /><strong v-else><slot v-if="counts[item.key] !== undefined" name="value" :value="counts[item.key]">{{ counts[item.key] }}</slot><template v-else>–</template></strong>
        <span><i /><em class="full">{{ item.label }}</em><em class="short">{{ item.short }}</em></span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.overview { display: grid; grid-template-columns: minmax(240px, 1fr) minmax(0, 2.2fr); gap: var(--ds-space-2); padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.numbers { display: flex; flex-direction: column; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); }
.total { display: flex; align-items: baseline; gap: var(--ds-space-2); margin: 0; font-size: var(--ds-font-md); color: var(--ds-text-muted); }
.total strong { font-size: 3rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.bar { display: flex; gap: 3px; height: 10px; border-radius: 99px; overflow: hidden; background: var(--ds-surface-muted); }
.bar i { flex-basis: 0; border-radius: 3px; transition: flex-grow var(--ds-duration-base) ease, opacity var(--ds-duration-base) ease; }
.bar .is-off { opacity: .25; }
.groups { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: var(--ds-space-2); }
button { display: flex; flex-direction: column; justify-content: center; gap: 6px; min-width: 0; padding: var(--ds-space-3) var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); font: inherit; text-align: left; color: var(--ds-text); cursor: pointer; transition: border-color var(--ds-duration-base) ease, background-color var(--ds-duration-base) ease; }
button:hover { border-color: var(--ds-border-control-hover); }
button[aria-pressed='true'] { border-color: var(--tone); background: color-mix(in srgb, var(--tone) 7%, var(--ds-surface)); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
button strong { font-size: 1.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; }
button span { display: flex; align-items: baseline; gap: 6px; font-size: var(--ds-font-sm); line-height: 1.3; color: var(--ds-text-muted); }
button span i { flex-shrink: 0; width: 8px; height: 8px; border-radius: 50%; background: var(--tone); }
/* Mesma letra da legenda do Resumo: número forte, nome leve. */
em { font-style: normal; font-weight: 400; }
.is-money .total { display: grid; gap: 4px; font-size: var(--ds-font-sm); }
.is-money .total strong { font-size: 2.25rem; }
.is-money button strong { font-size: 1.375rem; }
.short { display: none; }
@media (max-width: 1180px) {
  .overview:not(.is-short) { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 768px) {
  .overview.is-short { grid-template-columns: minmax(0, 1fr); }
  .groups { gap: 6px; }
  .numbers { gap: 10px; padding: var(--ds-space-2); }
  .total strong { font-size: 2.25rem; }
  .full { display: none; }
  .short { display: inline; }
  button { padding: 10px var(--ds-space-2); }
  /* A bolinha sobe para o lado do número: o nome fica com a largura toda do quadro. */
  button { position: relative; gap: 4px; }
  button span { font-size: var(--ds-font-xs); white-space: nowrap; }
  button span i { position: absolute; top: 12px; right: 8px; }
}
@media (max-width: 768px) {
  .is-money .groups { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .is-money .full { display: inline; }
  .is-money .short { display: none; }
  .is-money button { padding: 10px var(--ds-space-3); }
}
@media (max-width: 350px) { .groups { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .bar i, button { transition: none; } }
</style>

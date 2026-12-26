<script setup>
// Para onde vai o preço: barra e valores de custo, comissão e o que sobra. Usado no procedimento aberto e na prévia da janela.
// O espaço padrão recebe o botão que aparece quando falta o custo.
import { computed } from 'vue'
import { formatCatalogPrice, procedureMoney } from '@/utils/procedureCatalog'

const props = defineProps({ procedure: { type: Object, required: true } })
const cents = value => formatCatalogPrice(value / 100)
const money = computed(() => procedureMoney(props.procedure))
const isLoss = computed(() => money.value.profit < 0)
const parts = computed(() => {
  const { cost, costUnit, commission, profit, margin, dependsOnQuantity } = money.value
  const isPercent = props.procedure.professionalCommissionType === 'PERCENT'
  return [
    { key: 'cost', label: 'Custo', value: cost ? cents(cost) : 'Não informado', hint: dependsOnQuantity && cost ? costUnit || 'por atendimento' : '', size: cost },
    commission && { key: 'commission', label: 'Comissão', value: cents(commission), hint: isPercent ? `${Number(props.procedure.professionalCommissionValue).toLocaleString('pt-BR')}% do preço` : dependsOnQuantity ? 'por atendimento' : '', size: commission },
    profit !== null && { key: isLoss.value ? 'loss' : 'profit', label: isLoss.value ? 'Prejuízo' : 'Sobra', value: cents(Math.abs(profit)), hint: isLoss.value ? 'custa mais do que cobra' : `${margin}% do preço`, size: Math.max(0, profit) },
  ].filter(Boolean)
})
</script>

<template>
  <section class="procedure-split" aria-label="Para onde vai o preço">
    <div v-if="money.profit !== null" class="bar" aria-hidden="true"><i v-for="part in parts.filter(({ size }) => size)" :key="part.key" :class="`is-${part.key}`" :style="{ flexGrow: part.size }" /></div>
    <dl v-if="money.cost || money.commission">
      <div v-for="part in parts" :key="part.key" :class="`is-${part.key}`"><dt><i />{{ part.label }}</dt><dd>{{ part.value }}</dd><small v-if="part.hint">{{ part.hint }}</small></div>
    </dl>
    <div v-if="!money.cost" class="ask">
      <p>Sem o custo, não dá para saber quanto sobra.</p>
      <slot />
    </div>
    <p v-else-if="money.dependsOnQuantity">Quanto sobra depende da quantidade usada em cada atendimento.</p>
  </section>
</template>

<style scoped>
.procedure-split { display: grid; gap: var(--ds-space-4); font-size: var(--ds-font-base); color: var(--ds-text); }
dl, dd, p { margin: 0; }
p { line-height: 1.5; color: var(--ds-text-muted); }
.bar { display: flex; gap: 3px; height: 10px; border-radius: 99px; overflow: hidden; }
.bar i { flex-basis: 0; border-radius: 3px; background: var(--tone); }
.is-cost { --tone: var(--ds-orange-500); }
.is-commission { --tone: var(--ds-violet-500); }
.is-profit { --tone: var(--ds-emerald-500); }
.is-loss { --tone: var(--ds-red-600); }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: var(--ds-space-3); }
dt { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dt i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--tone); }
dd { font-size: var(--ds-font-md); font-weight: 600; font-variant-numeric: tabular-nums; }
.is-profit dd { color: var(--ds-emerald-600); }
.is-loss dd { color: var(--ds-red-600); }
small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.ask { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); }
</style>

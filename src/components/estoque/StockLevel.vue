<script setup>
// Quanto tem perto do mínimo: o risco no meio da barra é o mínimo, então metade cheia quer dizer "no limite".
// Sem mínimo cadastrado não há com o que comparar, e a barra não aparece.
import { computed } from 'vue'
import { PRODUCT_SITUATIONS } from '@/utils/stock'
const props = defineProps({ product: { type: Object, required: true }, big: Boolean })
const color = computed(() => PRODUCT_SITUATIONS.find(({ key }) => key === props.product.situation)?.color)
const width = computed(() => `${Math.min(100, props.product.balance / props.product.quantidadeMinima * 50)}%`)
</script>

<template>
  <span v-if="product.quantidadeMinima > 0" class="stock-level" :class="{ big }" aria-hidden="true"><i :style="{ width, background: color }" /><b /></span>
</template>

<style scoped>
.stock-level { position: relative; display: block; width: 100%; height: 6px; border-radius: 99px; background: var(--ds-surface-muted); }
i { display: block; height: 100%; border-radius: inherit; transition: width var(--ds-duration-base) ease; }
b { position: absolute; top: -2px; bottom: -2px; left: calc(50% - 1px); width: 2px; border-radius: 1px; background: var(--ds-slate-500); }
.big { height: 10px; }
.big b { top: -3px; bottom: -3px; }
@media (prefers-reduced-motion: reduce) { i { transition: none; } }
</style>

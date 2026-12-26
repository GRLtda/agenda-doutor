<script setup>
// Valor em dinheiro com os algarismos alinhados: o número manda, o "R$" e os centavos ficam menores. O tamanho vem da letra de quem usa.
import { computed } from 'vue'
import { centsParts } from '@/utils/cents'
const props = defineProps({ cents: { type: Number, default: 0 } })
const parts = computed(() => centsParts(props.cents))
</script>

<template>
  <span class="money">{{ parts.sign }}<small>R$&nbsp;</small>{{ parts.number }}<small v-if="parts.decimals">{{ parts.decimals }}</small></span>
</template>

<style scoped>
.money { white-space: nowrap; font-variant-numeric: tabular-nums; }
small { font-size: .62em; font-weight: 500; letter-spacing: 0; }
</style>

<script setup>
// EstoqueBadgeStatus.vue — Badge colorido para status de lote
const props = defineProps({
  status: {
    type: String,
    required: false,
    default: null,
  },
})

const statusConfig = {
  ATIVO:      { label: 'Ativo',       class: 'badge--ativo' },
  VENCIDO:    { label: 'Vencido',     class: 'badge--vencido' },
  ZERADO:     { label: 'Zerado',      class: 'badge--zerado' },
  DESCARTADO: { label: 'Descartado', class: 'badge--descartado' },
}

const config = props.status ? (statusConfig[props.status] ?? { label: props.status, class: 'badge--default' }) : null
</script>

<template>
  <span v-if="config" class="badge" :class="config.class">{{ config.label }}</span>
</template>

<style scoped>
.badge {
  display: inline-flex;
  align-items: center;
  padding: 0.2rem 0.65rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}

.badge--ativo {
  background-color: var(--ds-green-100);
  color: var(--ds-green-700);
}

.badge--vencido {
  background-color: var(--ds-red-100);
  color: var(--ds-red-700);
}

.badge--zerado {
  background-color: var(--ds-slate-100);
  color: var(--ds-slate-500);
}

.badge--descartado {
  background-color: var(--ds-orange-100);
  color: var(--ds-orange-700);
}

.badge--default {
  background-color: var(--ds-slate-100);
  color: var(--ds-slate-700);
}
</style>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  status: {
    type: String,
    default: 'OPEN',
  },
})

const statusMap = {
  OPEN: { label: 'Aberta', className: 'badge--open' },
  PARTIAL: { label: 'Parcial', className: 'badge--partial' },
  PAID: { label: 'Paga', className: 'badge--paid' },
  OVERDUE: { label: 'Atrasada', className: 'badge--overdue' },
  CANCELED: { label: 'Cancelada', className: 'badge--canceled' },
}

const normalized = computed(() => statusMap[props.status] || statusMap.OPEN)
</script>

<template>
  <span class="finance-status-badge" :class="normalized.className">
    {{ normalized.label }}
  </span>
</template>

<style scoped>
.finance-status-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  padding: 0 0.55rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}

.badge--open {
  color: var(--azul-principal);
  background: var(--ds-brand-100);
}

.badge--partial {
  color: var(--ds-amber-700);
  background: var(--ds-amber-100);
}

.badge--paid {
  color: var(--ds-emerald-700);
  background: var(--ds-emerald-100);
}

.badge--overdue {
  color: var(--ds-red-600);
  background: var(--ds-red-100);
}

.badge--canceled {
  color: var(--ds-slate-500);
  background: var(--ds-slate-100);
}
</style>

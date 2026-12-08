<script setup>
// EstoqueMovimentacaoTipo.vue — Badge para tipo de movimentação
const props = defineProps({
  tipo: {
    type: String,
    required: false,
    default: null,
  },
})

const tipoConfig = {
  ENTRADA:               { label: 'Entrada',        icon: '↑', class: 'tipo--entrada' },
  SAIDA_USO:             { label: 'Saída — Uso',    icon: '↓', class: 'tipo--saida-uso' },
  SAIDA_ADMINISTRATIVA:  { label: 'Saída — Adm.',   icon: '↓', class: 'tipo--saida-adm' },
  COMPENSACAO:           { label: 'Compensação',    icon: '↔', class: 'tipo--compensacao' },
}

const config = props.tipo ? (tipoConfig[props.tipo] ?? { label: props.tipo, icon: '·', class: 'tipo--default' }) : null
</script>

<template>
  <span v-if="config" class="tipo-badge" :class="config.class">
    <span class="tipo-icon">{{ config.icon }}</span>
    {{ config.label }}
  </span>
</template>

<style scoped>
.tipo-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.65rem;
  border-radius: 0.4rem;
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}

.tipo-icon {
  font-size: 0.9rem;
  line-height: 1;
}

.tipo--entrada {
  background-color: var(--ds-green-100);
  color: var(--ds-green-700);
}

.tipo--saida-uso {
  background-color: var(--ds-violet-100);
  color: var(--ds-violet-700);
}

.tipo--saida-adm {
  background-color: var(--ds-orange-100);
  color: var(--ds-orange-700);
}

.tipo--compensacao {
  background-color: var(--ds-sky-100);
  color: var(--ds-sky-700);
}

.tipo--default {
  background-color: var(--ds-slate-100);
  color: var(--ds-slate-700);
}
</style>

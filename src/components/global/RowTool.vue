<script setup>
// Botão só de ícone no fim de uma linha de lista: editar, excluir. O nome é lido pelo leitor de tela. Documentação: docs/componentes-compartilhados.md#rowtool
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
defineProps({ icon: { type: String, required: true }, label: { type: String, required: true } })
</script>

<template>
  <button type="button" class="row-tool" :title="label" :aria-label="label"><AnimatedIcon :name="icon" :size="16" /></button>
</template>

<style scoped>
.row-tool { display: grid; flex: none; place-items: center; width: 40px; height: 40px; margin: -4px 0; border: 0; border-radius: var(--ds-radius-control); background: none; color: var(--ds-text-muted); cursor: pointer; }
.row-tool:hover { background: var(--ds-surface-muted); color: var(--ds-text); }
.row-tool:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
</style>

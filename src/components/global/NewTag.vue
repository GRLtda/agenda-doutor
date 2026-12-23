<script setup lang="ts">
// Tag "Novo" ao lado de um item de menu ou aba. Quando aparece e some: docs/avisos-funcionalidades.md
</script>

<template>
  <span class="new-tag">Novo</span>
</template>

<style scoped>
.new-tag {
  flex-shrink: 0;
  display: inline-block;
  padding: 0.2rem 0.45rem;
  border-radius: var(--ds-radius-full);
  background: var(--azul-principal);
  color: var(--branco);
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1.1;
  white-space: nowrap;
}
</style>

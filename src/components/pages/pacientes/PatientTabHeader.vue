<script setup>
// Cabeçalho de cada aba dos detalhes do paciente: ícone ao lado do título e um subtítulo
// curto explicando a tela. Ações da aba (botões) entram no slot "actions", à direita.
// Documentação: docs/detalhes-paciente.md#cabeçalho-das-abas
defineProps({
  icon: { type: [Object, Function], required: true },
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  iconSize: { type: Number, default: 20 },
  // Tag do título: a aba usa h3; o cabeçalho de uma coluna interna pode trocar por h4.
  titleTag: { type: String, default: 'h3' },
})
</script>

<template>
  <header class="tab-header">
    <div class="tab-header-main">
      <component :is="icon" class="tab-header-icon" :size="iconSize" aria-hidden="true" />
      <div class="tab-header-text">
        <component :is="titleTag" class="tab-header-title">{{ title }}</component>
        <p v-if="subtitle" class="tab-header-subtitle">{{ subtitle }}</p>
      </div>
    </div>
    <div v-if="$slots.actions" class="tab-header-actions"><slot name="actions" /></div>
  </header>
</template>

<style scoped>
.tab-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
  margin: 0 0 0.5rem;
}
.tab-header-main {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  min-width: 0;
  flex: 1 1 14rem;
}
/* Mesma altura de linha do título, para o ícone ficar centrado nele e não no bloco todo. */
.tab-header-icon {
  flex-shrink: 0;
  margin-top: 0.125rem;
  color: var(--azul-principal);
}
.tab-header-text {
  min-width: 0;
}
.tab-header-title {
  margin: 0;
  font-size: 1rem;
  line-height: 1.5rem;
  font-weight: 600;
  color: var(--preto);
}
.tab-header-subtitle {
  margin: 0.125rem 0 0;
  font-size: 0.8125rem;
  line-height: 1.4;
  color: var(--ds-slate-500);
}
.tab-header-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-left: auto;
}
</style>

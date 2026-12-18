<script setup>
// Cartão da aba Segurança do perfil: ícone, título + selo, descrição, ações e corpo.
// Contorno e raio iguais aos do `content-card` das outras abas do perfil (ver docs/security-modal.md).
defineProps({
  icon: { type: [Object, Function], required: true },
  title: { type: String, required: true },
  titleId: { type: String, default: '' },
  description: { type: String, default: '' },
  // Ícone no tom da marca (proteção ativa) ou neutro.
  active: { type: Boolean, default: true },
})
</script>

<template>
  <section class="security-card" :aria-labelledby="titleId || undefined">
    <div v-if="$slots.top" class="sc-top"><slot name="top" /></div>
    <header class="sc-head">
      <span class="sc-tile" :class="{ 'is-active': active }" aria-hidden="true"><component :is="icon" :size="22" /></span>
      <div class="sc-text">
        <div class="sc-title-row">
          <h2 :id="titleId || undefined" class="sc-title">{{ title }}</h2>
          <slot name="badge" />
        </div>
        <p v-if="description || $slots.description" class="sc-desc"><slot name="description">{{ description }}</slot></p>
      </div>
      <div v-if="$slots.actions" class="sc-actions"><slot name="actions" /></div>
    </header>
    <div v-if="$slots.default" class="sc-body"><slot /></div>
  </section>
</template>

<style scoped>
.security-card {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-5);
  padding: 1.5rem;
  /* Mesmo contorno do `content-card` das outras abas (Informações pessoais): 1px, --ds-border, raio 12px */
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface);
}
.sc-top { display: flex; }
.sc-head { display: flex; align-items: flex-start; gap: var(--ds-space-4); flex-wrap: wrap; }
.sc-tile {
  display: grid;
  flex: none;
  place-content: center;
  width: 48px;
  height: 48px;
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-muted);
  color: var(--ds-text-muted);
}
.sc-tile.is-active { background: var(--ds-surface-brand); color: var(--azul-principal); }
.sc-text { display: flex; flex: 1 1 300px; flex-direction: column; gap: 6px; min-width: 0; }
.sc-title-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sc-title { margin: 0; color: var(--ds-text); font-size: 1.125rem; font-weight: 700; line-height: 1.3; }
.sc-desc { margin: 0; max-width: 560px; color: var(--ds-text-secondary); font-size: var(--ds-font-base); line-height: 1.55; }
.sc-actions { display: flex; align-items: center; gap: var(--ds-space-2); flex-wrap: wrap; }
.sc-body { display: flex; flex-direction: column; gap: var(--ds-space-3); }
/* Celular: cartão compacto, ícone e título lado a lado, ações em largura total */
@media (max-width: 768px) {
  .security-card { gap: var(--ds-space-4); padding: 18px 16px; }
  .sc-head { gap: var(--ds-space-3); }
  .sc-tile { width: 40px; height: 40px; }
  .sc-text { flex-basis: calc(100% - 56px); }
  .sc-title { font-size: var(--ds-font-md); }
  .sc-actions { width: 100%; }
  .sc-actions :deep(.app-button) { flex: 1; min-height: 44px; }
}
</style>

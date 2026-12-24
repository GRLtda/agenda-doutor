<script setup lang="ts">
/**
 * Marca e versão do sistema: abre a página de novidades em outra aba e mostra a bolinha azul
 * enquanto houver versão que a pessoa não abriu. Ver docs/avisos-funcionalidades.md.
 */
import { computed } from 'vue'
import { BRAND_MARK } from '@/utils/brand'
import { NOVIDADES_URL, useNovidadesStore } from '@/stores/novidades'

withDefaults(defineProps<{ collapsed?: boolean }>(), { collapsed: false })

const novidades = useNovidadesStore()
const label = computed(() => (novidades.temNova
  ? `Nova atualização: ver as novidades da versão ${novidades.versao}`
  : `Versão ${novidades.versao}: ver as novidades`))
</script>

<template>
  <a
    :href="NOVIDADES_URL"
    target="_blank"
    rel="noopener"
    class="brand-version"
    :aria-label="`${label} (abre em outra aba)`"
    :title="label"
    @click="novidades.abrir()"
  >
    <span class="brand-mark">
      <img :src="BRAND_MARK" alt="" class="branding-logo" />
      <span v-if="novidades.temNova && collapsed" class="version-dot on-mark" />
    </span>
    <span v-show="!collapsed" class="branding-info">
      <span class="brand-name">Agenda Doutor</span>
      <span class="version-text">v{{ novidades.versao }}<span v-if="novidades.temNova && !collapsed" class="version-dot" /></span>
    </span>
  </a>
</template>

<style scoped>
.brand-version {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: inherit;
  text-decoration: none;
}
.brand-version:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: -2px;
  border-radius: var(--ds-radius-sm);
}
.brand-mark {
  position: relative;
  display: flex;
  flex: none;
}
.branding-logo {
  height: 24px;
  width: auto;
}
.branding-info {
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.brand-name {
  font-weight: 700;
  color: var(--ds-slate-700);
  font-size: 0.85rem;
  line-height: 1.1;
  letter-spacing: -0.01em;
}
.version-text {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.65rem;
  color: var(--ds-slate-400);
  font-weight: 500;
}
.brand-version:hover .version-text {
  color: var(--azul-principal);
}
.version-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: var(--ds-radius-full);
  background: var(--azul-principal);
}
.version-dot.on-mark {
  position: absolute;
  top: -3px;
  right: -4px;
  box-shadow: 0 0 0 2px var(--ds-surface);
}
</style>

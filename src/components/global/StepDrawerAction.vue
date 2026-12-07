<script setup>
// Botão do meio do rodapé do StepDrawer (slot "footer-middle"). No máximo 2 por sidebar.
// Web: ícone + nome. Celular: 1 botão = ícone + nome curto; 2 botões = só ícone.
// Contrato: docs/sidebar-etapas.md
import { computed } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import AppButton from '@/components/global/AppButton.vue'

const props = defineProps({
  icon: { type: [Object, Function], default: null },
  // Nome completo. Também é o nome lido pelo leitor de tela quando só o ícone aparece.
  label: { type: String, required: true },
  // Nome curto para o celular, quando é o único botão do meio.
  shortLabel: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const isMobile = useMediaQuery('(max-width: 768px)')
const size = computed(() => (isMobile.value ? 'lg' : 'md'))
</script>

<template>
  <AppButton
    class="sd-action"
    :class="{ 'has-short': !!shortLabel }"
    variant="outline"
    :size="size"
    :disabled="disabled"
    :aria-label="label"
  >
    <component :is="icon" v-if="icon" :size="16" aria-hidden="true" />
    <span class="sd-action-long">{{ label }}</span>
    <span v-if="shortLabel" class="sd-action-short" aria-hidden="true">{{ shortLabel }}</span>
  </AppButton>
</template>

<style scoped>
.sd-action-short { display: none; }

@media (max-width: 768px) {
  .sd-action.has-short .sd-action-long { display: none; }
  .sd-action.has-short .sd-action-short { display: inline; }
  /* Com 2 botões no meio não cabe texto: só o ícone (o nome fica no aria-label). */
  .sd-action:not(:only-child) { width: 44px; padding: 0; }
  .sd-action:not(:only-child) .sd-action-long,
  .sd-action:not(:only-child) .sd-action-short { display: none; }
}
</style>

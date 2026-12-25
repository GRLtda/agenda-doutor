<script setup>
// Moldura da agenda de hoje: título, atualizar, carregando, vazio e falha. O conteúdo vem no slot.
import { ref } from 'vue'
import { CalendarCheck, RefreshCw } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'

const props = defineProps({ empty: Boolean, loading: Boolean, first: Boolean, failed: Boolean })
const emit = defineEmits(['refresh'])

// Resposta rápida também dá uma volta inteira: o giro só para no fim da volta, com a busca concluída.
const spinning = ref(false)
function refresh() {
  spinning.value = true
  emit('refresh')
}
function endTurn() {
  if (!props.loading) spinning.value = false
}
</script>

<template>
  <section class="panel" aria-labelledby="today-title">
    <header>
      <h2 id="today-title">Agenda de hoje</h2>
      <slot name="tools" />
      <button type="button" class="refresh" title="Atualizar" aria-label="Atualizar" :disabled="loading" @click="refresh">
        <RefreshCw :size="16" :class="{ 'is-spinning': spinning }" @animationiteration="endTurn" />
      </button>
    </header>
    <div v-if="first || (loading && empty)" class="loading" aria-busy="true">
      <div v-for="n in 6" :key="n" class="loading-row">
        <span><AppSkeleton width="46px" height="16px" /><AppSkeleton width="54px" height="10px" /></span>
        <AppSkeleton width="4px" height="34px" />
        <span class="grow"><AppSkeleton :width="n % 2 ? '45%' : '58%'" height="14px" /><AppSkeleton width="32%" height="10px" /></span>
        <AppSkeleton width="96px" height="32px" border-radius="8px" />
      </div>
    </div>
    <div v-else-if="empty" class="empty">
      <CalendarCheck :size="28" />
      <template v-if="failed"><strong>Não deu para carregar a agenda</strong><AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></template>
      <template v-else><strong>Nenhum atendimento hoje</strong><span>Os horários marcados para hoje aparecem aqui.</span></template>
    </div>
    <slot v-else />
  </section>
</template>

<style scoped>
.panel { min-width: 0; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
header { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ds-space-2); min-height: 40px; padding: 0 var(--ds-space-1) var(--ds-space-2) var(--ds-space-2); }
h2 { margin-right: auto; font-size: var(--ds-font-base); font-weight: 600; color: var(--ds-text); }
.refresh { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: var(--ds-radius-sm); background: none; color: var(--ds-text-muted); cursor: pointer; }
.refresh:hover { background: var(--ds-surface-muted); color: var(--ds-text); }
.refresh:focus-visible { outline: 2px solid var(--ds-border-focus); }
.refresh:disabled { cursor: default; }
.is-spinning { color: var(--azul-principal); animation: turn .8s ease-in-out infinite; }
@keyframes turn { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .is-spinning { animation-timing-function: steps(1); } }
.loading { display: grid; gap: 6px; }
.loading-row { display: flex; align-items: center; gap: var(--ds-space-3); height: 62px; padding: 0 var(--ds-space-3) 0 var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.loading-row > span { display: flex; flex-direction: column; gap: 6px; width: 60px; }
.loading-row > .grow { flex: 1; min-width: 0; }
.empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-2); min-height: 200px; font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
.empty strong { font-size: var(--ds-font-base); font-weight: 600; color: var(--ds-text); }
</style>

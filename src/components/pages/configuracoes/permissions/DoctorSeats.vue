<script setup lang="ts">
/**
 * Vagas de médico do plano, no cabeçalho da equipe: quantas estão em uso (com
 * barra de progresso) e quantas restam. O proprietário sempre ocupa uma.
 * Ver docs/equipe.md#vagas-de-médico.
 */
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import { openSupportChat } from '@/utils/onboardingErrors'

export interface PlanLimits { includedDoctors: number; currentDoctors: number; pendingInvites: number; availableSlots: number }
const props = defineProps<{ limits: PlanLimits }>()

const total = computed(() => props.limits.includedDoctors)
const used = computed(() => props.limits.currentDoctors + props.limits.pendingInvites + 1)
const free = computed(() => props.limits.availableSlots)
const percent = computed(() => Math.min(100, Math.round((used.value / total.value) * 100)))
const status = computed(() => {
  if (free.value > 0) return free.value === 1 ? '1 vaga disponível' : `${free.value} vagas disponíveis`
  return 'Sem vagas disponíveis'
})
const detail = computed(() => {
  const invites = props.limits.pendingInvites
  return `Conta o proprietário${invites ? ` e ${invites === 1 ? '1 convite pendente' : `${invites} convites pendentes`}` : ''}`
})
const askSupport = () => openSupportChat('Olá! Quero aumentar a quantidade de médicos do meu plano.')
</script>

<template>
  <section class="seats" :class="{ 'is-full': free <= 0 }" aria-label="Vagas de médico do plano">
    <div class="seats__info">
      <p class="seats__top"><strong>{{ used }} de {{ total }} {{ total === 1 ? 'médico' : 'médicos' }} do plano em uso</strong><span class="seats__status">{{ status }}</span></p>
      <div class="seats__bar" role="progressbar" aria-label="Médicos do plano em uso" :aria-valuenow="used" aria-valuemin="0" :aria-valuemax="total"><span :style="{ width: `${percent}%` }"></span></div>
      <p class="seats__detail">{{ detail }}</p>
    </div>
    <AppButton v-if="free <= 0" size="sm" variant="outline" @click="askSupport"><AnimatedIcon name="chat" :size="16" /> Falar com o suporte</AppButton>
  </section>
</template>

<style scoped>
.seats { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ds-space-3); }
.seats__info { display: flex; flex-direction: column; gap: var(--ds-space-1); flex: 1; min-width: min(100%, 300px); }
.seats p { margin: 0; }
.seats__top { display: flex; justify-content: space-between; gap: var(--ds-space-3); font-size: 0.8125rem; }
.seats__top strong { font-weight: 600; color: var(--ds-text); }
.seats__status { color: var(--ds-success-text); font-weight: 600; white-space: nowrap; }
.seats__bar { height: 6px; border-radius: var(--ds-radius-full); background: var(--ds-border); overflow: hidden; }
.seats__bar span { display: block; height: 100%; border-radius: inherit; background: var(--azul-principal); }
.seats__detail { font-size: 0.75rem; color: var(--ds-text-muted); }
.is-full .seats__status { color: var(--ds-warning-text); }
.is-full .seats__bar span { background: var(--ds-warning-solid); }
</style>

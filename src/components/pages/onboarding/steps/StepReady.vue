<script setup>
import { computed } from 'vue'
import { ArrowLeft, ArrowRight, Building2, Check, Loader2 } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'

// Etapa 3: "Tudo pronto" antes de escolher o plano. Resume o que foi salvo.
// Documentação: docs/onboarding-visual.md
defineProps({ preparing: { type: Boolean, default: false } })
const emit = defineEmits(['continue', 'back'])
const authStore = useAuthStore()

const clinic = computed(() => authStore.user?.clinic || {})
const address = computed(() => {
  const a = clinic.value.address || {}
  return [[a.street, a.number].filter(Boolean).join(', '), a.district, [a.city, a.state].filter(Boolean).join(' - ')].filter(Boolean).join(' · ')
})
const hoursLine = computed(() => {
  const days = clinic.value.workingHours || []
  return days.length ? `${days.length} ${days.length === 1 ? 'dia aberto' : 'dias abertos'} por semana` : ''
})
</script>

<template>
  <div class="ready">
    <div class="ob-ok-ring" aria-hidden="true">
      <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
    </div>

    <div class="ob-rise ob-d2 copy">
      <h1 class="ob-h1">
        Tudo
        <span class="ob-acc">pronto!<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span>
      </h1>
      <p class="ob-sub center">A clínica já tem o básico configurado. Agora é só escolher o plano e começar a agendar.</p>
    </div>

    <div class="card ob-rise ob-d3">
      <div class="card-av">
        <img v-if="clinic.logoUrl" :src="clinic.logoUrl" alt="" />
        <Building2 v-else :size="26" aria-hidden="true" />
      </div>
      <div class="card-t">
        <strong>{{ clinic.name }}</strong>
        <span v-if="address">{{ address }}</span>
        <span v-if="hoursLine" class="hours">{{ hoursLine }}</span>
      </div>
    </div>

    <ul class="checks">
      <li v-for="(item, i) in ['Dados da clínica salvos', 'Horário de funcionamento definido', 'Falta só escolher o plano']" :key="item" class="chk" :style="{ animationDelay: 0.5 + i * 0.25 + 's' }">
        <i><Check :size="15" aria-hidden="true" /></i><span>{{ item }}</span>
      </li>
    </ul>

    <div class="actions ob-rise ob-d5">
      <button type="button" class="ob-cta" :class="{ 'is-busy': preparing }" :disabled="preparing" @click="emit('continue')">
        <template v-if="preparing"><Loader2 :size="20" class="ob-spin" aria-hidden="true" /><span>Preparando os planos...</span></template>
        <template v-else><span>Escolher meu plano</span><span class="ob-cta-arrow"><ArrowRight :size="20" aria-hidden="true" /></span></template>
      </button>
      <button type="button" class="ob-ghost" :disabled="preparing" @click="emit('back')"><ArrowLeft :size="16" aria-hidden="true" />Revisar os horários</button>
    </div>
  </div>
</template>

<style scoped>
.ready { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 20px; }
.copy { display: flex; flex-direction: column; gap: 12px; align-items: center; }
.center { text-align: center; }
.card { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border: 1px solid var(--ds-border); border-radius: 18px; background: var(--branco); box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08); width: 100%; text-align: left; }
.card-av { width: 56px; height: 56px; border-radius: 50%; background: var(--ds-indigo-50); color: var(--azul-principal); display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none; }
.card-av img { width: 100%; height: 100%; object-fit: cover; }
.card-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.card-t strong { font-size: 17px; overflow-wrap: anywhere; }
.card-t span { font-size: 13px; color: var(--ds-slate-500); }
.card-t .hours { color: var(--azul-principal); font-weight: 600; }
.checks { list-style: none; margin: 0; padding: 0 6px; display: flex; flex-direction: column; gap: 12px; width: 100%; text-align: left; }
.chk { display: flex; align-items: center; gap: 12px; font-size: 15px; font-weight: 500; opacity: 0; animation: ob-rise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) forwards; }
.chk i { width: 26px; height: 26px; border-radius: 50%; background: var(--ds-emerald-100); color: var(--ds-emerald-600); display: flex; align-items: center; justify-content: center; flex: none; }
.actions { display: flex; flex-direction: column; gap: 8px; width: 100%; margin-top: 6px; }
</style>

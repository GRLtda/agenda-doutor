<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { AlertCircle, ArrowLeft, ArrowRight, Copy, Loader2 } from 'lucide-vue-next'
import OnboardingNotice from '@/components/pages/onboarding/OnboardingNotice.vue'
import { describeOnboardingError, openSupportChat } from '@/utils/onboardingErrors'
import { useRetryCountdown } from '@/composables/useRetryCountdown'
import { weekDays, getWeeklyHours } from '@/utils/workingHours'
import WorkingHoursFields from '@/components/shared/WorkingHoursFields.vue'
import { useClinicStore } from '@/stores/clinic'
import { useAuthStore } from '@/stores/auth'

// Etapa 2 do onboarding: horário de funcionamento. Os campos são compartilhados
// com Configurações (WorkingHoursFields). Documentação: docs/onboarding-visual.md
const emit = defineEmits(['success', 'back'])
const clinicStore = useClinicStore()
const authStore = useAuthStore()

const toMinutes = (time) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function buildDefaults() {
  const saved = authStore.user?.clinic?.workingHours
  if (Array.isArray(saved) && saved.length) {
    return weekDays.map((day) => {
      const found = saved.find((d) => d.day === day)
      return found
        ? { day, startTime: found.startTime || '09:00', endTime: found.endTime || '18:00', isOpen: true }
        : { day, startTime: '09:00', endTime: '18:00', isOpen: false }
    })
  }
  return weekDays.map((day) => ({
    day,
    startTime: '09:00',
    endTime: '18:00',
    isOpen: !['Sábado', 'Domingo'].includes(day),
  }))
}

const workingHours = ref(buildDefaults())
const saving = ref(false)
const notice = ref(null) // contrato: src/utils/onboardingErrors.js
const { retryAfter, start: startCountdown } = useRetryCountdown()
const hoursError = ref(null)
const root = ref(null)

const totalOpenDays = computed(() => workingHours.value.filter((d) => d.isOpen).length)
const totalWeeklyHours = computed(() => getWeeklyHours(workingHours.value))

const presets = [
  { label: 'Seg a Sex · 09h às 18h', days: 5, start: '09:00', end: '18:00' },
  { label: 'Seg a Sáb · 08h às 17h', days: 6, start: '08:00', end: '17:00' },
  { label: 'Todos os dias · 08h às 20h', days: 7, start: '08:00', end: '20:00' },
]
function applyPreset(p) {
  hoursError.value = null
  workingHours.value = weekDays.map((day, i) => ({ day, startTime: p.start, endTime: p.end, isOpen: i < p.days }))
}
function copyFirst() {
  const first = workingHours.value.find((d) => d.isOpen)
  if (!first) return
  workingHours.value = workingHours.value.map((d) => (d.isOpen ? { ...d, startTime: first.startTime, endTime: first.endTime } : d))
}

// Qualquer edição limpa o erro de validação (regra de formulários do AGENTS.md).
watch(workingHours, () => { hoursError.value = null }, { deep: true })

function validate() {
  const open = workingHours.value.filter((d) => d.isOpen)
  if (!open.length) {
    hoursError.value = 'Abra pelo menos um dia da semana para a clínica receber agendamentos.'
    return false
  }
  const bad = open.find((d) => toMinutes(d.endTime) <= toMinutes(d.startTime))
  if (bad) {
    hoursError.value = `Em ${bad.day}, o horário de fechamento precisa ser depois da abertura. Ajuste os horários para continuar.`
    return false
  }
  return true
}

function onNoticeAction(action) {
  if (action === 'retry') return handleSaveHours()
  if (action === 'support') return openSupportChat()
  if (action === 'login') return authStore.logout?.()
}

async function handleSaveHours() {
  if (saving.value) return
  notice.value = null
  if (!validate()) return
  saving.value = true
  const openDays = workingHours.value.filter((d) => d.isOpen)
  const { success, error } = await clinicStore.updateClinicDetails({ workingHours: openDays })
  saving.value = false
  if (success) {
    emit('success')
    return
  }
  const described = describeOnboardingError('hours', error)
  // Erro de horário vindo da API vai para o próprio formulário.
  if (described.fields?.workingHours) {
    hoursError.value = described.fields.workingHours
    return
  }
  notice.value = described
  startCountdown(described.wait)
  await nextTick()
  root.value?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: 'nearest' })
}
</script>

<template>
  <div ref="root" class="ob-step">
    <header class="ob-rise ob-d1 hd">
      <h1 class="ob-h1">
        Horário de
        <span class="ob-acc">funcionamento<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span>
      </h1>
      <p class="ob-sub">Defina os dias e horários em que a clínica estará aberta para atendimentos.</p>
    </header>

    <OnboardingNotice v-if="notice" :notice="notice" :busy="saving" :retry-after="retryAfter" @action="onNoticeAction" />

    <form novalidate class="form" aria-label="Horário de funcionamento" @submit.prevent="handleSaveHours">
      <div class="chips ob-rise ob-d2">
        <button v-for="p in presets" :key="p.label" type="button" class="chip" @click="applyPreset(p)">{{ p.label }}</button>
      </div>

      <div class="ob-rise ob-d2"><WorkingHoursFields v-model="workingHours" /></div>

      <button type="button" class="ob-ghost copy ob-rise ob-d3" :disabled="!totalOpenDays" @click="copyFirst">
        <Copy :size="15" aria-hidden="true" />Copiar o primeiro horário para os outros dias abertos
      </button>

      <div class="summary ob-rise ob-d3">
        <div><span>Dias abertos</span><strong>{{ totalOpenDays }} / 7</strong></div>
        <div><span>Total de horas / semana</span><strong>{{ totalWeeklyHours.toFixed(1).replace('.', ',') }}h</strong></div>
      </div>

      <div v-if="hoursError" class="field-err" role="alert"><AlertCircle :size="14" aria-hidden="true" /><span>{{ hoursError }}</span></div>

      <div class="actions ob-rise ob-d4">
        <button type="submit" class="ob-cta" :class="{ 'is-busy': saving }" :disabled="saving">
          <template v-if="saving"><Loader2 :size="20" class="ob-spin" aria-hidden="true" /><span>Salvando...</span></template>
          <template v-else><span>Salvar e Continuar</span><span class="ob-cta-arrow"><ArrowRight :size="20" aria-hidden="true" /></span></template>
        </button>
        <button type="button" class="ob-ghost" :disabled="saving" @click="emit('back')">
          <ArrowLeft :size="16" aria-hidden="true" />Voltar aos dados da clínica
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.ob-step { display: flex; flex-direction: column; gap: 22px; }
.hd { display: flex; flex-direction: column; gap: 12px; }
.form { display: flex; flex-direction: column; gap: 18px; }
.chips { display: flex; gap: 8px; flex-wrap: wrap; }
.chip {
  min-height: 38px; padding: 0 14px; border: 1px solid var(--ds-brand-100); border-radius: 9999px; background: var(--ds-brand-50); color: var(--azul-principal);
  font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; transition: background-color 0.2s, transform 0.15s;
}
.chip:hover { background: var(--ds-indigo-100); }
.chip:active { transform: scale(0.96); }
.chip:focus-visible { outline: 3px solid rgba(59, 130, 246, 0.5); outline-offset: 2px; }
.copy { align-self: flex-start; padding: 0 4px; color: var(--azul-principal); }
.copy:disabled { opacity: 0.5; cursor: not-allowed; }
.summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.summary > div { display: flex; flex-direction: column; gap: 2px; padding: 14px 16px; border-radius: 16px; background: var(--ds-indigo-50); border: 1px solid var(--ds-brand-100); }
.summary span { font-size: 13px; color: var(--ds-slate-500); }
.summary strong { font-size: 24px; letter-spacing: -0.01em; color: var(--azul-principal); }
.field-err { display: flex; gap: 6px; align-items: flex-start; color: var(--ds-red-600); font-size: 13px; line-height: 1.35; animation: ob-fade-down 0.25s ease both; }
.field-err svg { flex: none; margin-top: 1px; }
.actions { display: flex; flex-direction: column; gap: 6px; }
@media (max-width: 420px) { .summary { grid-template-columns: 1fr; } }
</style>

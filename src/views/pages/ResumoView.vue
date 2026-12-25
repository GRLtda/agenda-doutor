<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Plus } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import MobileHomeActions from '@/components/layout/MobileHomeActions.vue'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import BarRow from '@/components/pages/resumo/BarRow.vue'
import ClinicNumbers from '@/components/pages/resumo/ClinicNumbers.vue'
import NextDays from '@/components/pages/resumo/NextDays.vue'
import SidePanel from '@/components/pages/resumo/SidePanel.vue'
import TodayAction from '@/components/pages/resumo/TodayAction.vue'
import TodayList from '@/components/pages/resumo/TodayList.vue'
import TodayPanel from '@/components/pages/resumo/TodayPanel.vue'
import RetrospectiveBanner from '@/features/retrospective/components/RetrospectiveBanner.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { useAgendaLive } from '@/composables/useAgendaLive'
import { useAppointmentsStore } from '@/stores/appointments'
import { useAuthStore } from '@/stores/auth'
import { useDashboardStore } from '@/stores/dashboard'
import { apiMessage } from '@/utils/apiError'
import { APPOINTMENT_STATUSES, statusOf } from '@/utils/appointmentStatus'
import { formatTime } from '@/utils/format'
import { greeting, summarizeDay, timeUntil } from '@/utils/todaySummary'

// Cada bloco aparece só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
const isPhone = useMediaQuery('(max-width: 768px)')
const router = useRouter()
const toast = useToast()
const dashboardStore = useDashboardStore()
const appointmentsStore = useAppointmentsStore()
const { summary } = storeToRefs(dashboardStore)
const { todayAppointments, isTodayLoading } = storeToRefs(appointmentsStore)
const { user } = storeToRefs(useAuthStore())

const canSeeDay = computed(() => can('atendimentos.view'))

// Sem o aviso, uma falha aparecia como um painel zerado.
async function loadSummary() {
  await dashboardStore.fetchDashboardStats()
  if (dashboardStore.error) toast.error(dashboardStore.error)
}
const nextDays = ref(null)
const loaded = ref(false)
async function load() {
  await Promise.all([loadSummary(), canSeeDay.value && appointmentsStore.fetchTodayAppointments(), nextDays.value?.load()])
  loaded.value = true
}

const now = ref(new Date())
let clock
onMounted(() => {
  void load()
  clock = setInterval(() => { now.value = new Date() }, 30000)
})
onUnmounted(() => clearInterval(clock))

// --- Cabeçalho ---
const firstName = computed(() => user.value?.name?.trim().split(/\s+/)[0] || '')
const title = computed(() => (firstName.value ? `${greeting(now.value)}, ${firstName.value}` : greeting(now.value)))
const today = computed(() => {
  const text = format(now.value, "EEEE, d 'de' MMMM", { locale: ptBR })
  return text.charAt(0).toUpperCase() + text.slice(1)
})
const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const opening = computed(() => {
  const hours = user.value?.clinic?.workingHours
  if (!Array.isArray(hours)) return null
  const config = hours.find(({ day }) => day === DAYS[now.value.getDay()])
  if (!config || config.isOpen === false) return { text: 'Clínica fechada', tone: 'closed' }
  const end = config.endTime || '18:00'
  const [hour, minute] = end.split(':').map(Number)
  const minutes = Math.floor((new Date(now.value).setHours(hour, minute, 0, 0) - now.value) / 60000)
  if (minutes <= 0) return { text: 'Clínica fechada', tone: 'closed' }
  if (minutes > 120) return { text: `Aberta até ${end}`, tone: 'open' }
  const h = Math.floor(minutes / 60)
  return { text: h ? `Fecha em ${h}h e ${minutes % 60}min` : `Fecha em ${minutes}min`, tone: 'soon' }
})

// --- O dia ---
const day = computed(() => summarizeDay(todayAppointments.value, now.value))
const segments = computed(() => APPOINTMENT_STATUSES
  .map(status => ({ ...status, count: day.value.list.filter(item => item.status === status.key).length }))
  .filter(({ count }) => count))
const focus = computed(() => day.value.current || day.value.next)
const focusTitle = computed(() => (day.value.current ? 'Em atendimento agora' : `Próximo, ${timeUntil(focus.value.startTime, now.value)}`))
// Skeleton só na primeira vez; ao atualizar, os dados ficam na tela e quem gira é o botão.
const isFirstLoad = computed(() => !loaded.value && !todayAppointments.value.length)
// A busca do dia avisa a falha, mas devolve lista vazia: o total do painel mostra que não está vazio.
const dayFailed = computed(() => !isTodayLoading.value && !day.value.list.length && summary.value.stats.appointmentsToday > 0)

const pendingIds = ref(new Set())
async function confirm(appointment) {
  const id = appointment._id
  if (pendingIds.value.has(id)) return
  pendingIds.value.add(id)
  appointmentsStore.updateLocalStatus(id, 'Confirmado')
  const { success, error } = await appointmentsStore.updateAppointmentStatus(id, 'Confirmado', { refetch: false })
  if (!success) {
    appointmentsStore.updateLocalStatus(id, 'Agendado')
    toast.error(apiMessage(error, 'Não foi possível confirmar. Tente novamente.'))
  }
  pendingIds.value.delete(id)
}
// Alguém da equipe mudou a agenda: os números se acertam sozinhos.
useAgendaLive(async () => {
  void dashboardStore.refreshDashboardStats()
  if (!canSeeDay.value) return
  void nextDays.value?.load()
  const fresh = await appointmentsStore.peekToday()
  if (fresh?.isCurrent() && !pendingIds.value.size) appointmentsStore.showToday(fresh.list)
  else return fresh === null
}, { busy: () => pendingIds.value.size > 0 })
const attend = appointment => router.push({ name: 'atendimento-em-andamento', params: { appointmentId: appointment._id, patientId: appointment.patient._id } })
const open = appointment => router.push({ name: 'atendimentos', query: { appointment: appointment._id } })

const expanded = ref(false)
const isCreating = ref(false)
useCreateFromQuery(() => { isCreating.value = true }, () => can('atendimentos.create'))
function closeCreate() {
  isCreating.value = false
  void load()
}

// --- Pendências e clínica ---
// "Tiago Reis +3": quem é o primeiro já ajuda a decidir.
function people(items) {
  const name = items[0]?.patient?.name?.trim().split(/\s+/).slice(0, 2).join(' ') || 'Sem nome'
  return items.length > 1 ? `${name} +${items.length - 1}` : name
}
// As linhas ficam sempre no lugar; zerada, a linha diz que está em dia. A barra mostra a fatia do total.
const attention = computed(() => {
  const { pendingAnamnesis: pending = 0, expiringAnamnesis: expiring = 0 } = summary.value.stats
  const { late, toConfirm, list } = day.value
  const anamneses = { name: 'anamneses-list', query: { status: 'Pendente' } }
  return [
    { key: 'late', title: 'Atrasados', value: late.length, detail: late.length ? people(late) : 'Ninguém atrasado', parts: [{ count: late.length, color: 'var(--ds-red-500)' }], total: list.length, to: { name: 'atendimentos' }, show: canSeeDay.value },
    { key: 'confirm', title: 'Sem confirmação', value: toConfirm.length, detail: toConfirm.length ? people(toConfirm) : 'Tudo confirmado', parts: [{ count: toConfirm.length, color: 'var(--ds-blue-500)' }], total: list.length, to: { name: 'atendimentos' }, show: canSeeDay.value },
    { key: 'anamneses', title: 'Anamneses', value: pending, detail: expiring ? `${expiring} ${expiring === 1 ? 'vence' : 'vencem'} em 2 dias` : pending ? 'Esperando resposta' : 'Nenhuma pendente', parts: [{ count: expiring, color: 'var(--ds-red-500)' }, { count: pending - expiring, color: 'var(--ds-amber-500)' }].filter(({ count }) => count > 0), total: pending, to: anamneses, show: can('anamneses.view') },
  ].filter(({ show }) => show)
})
const birthdays = computed(() => (can('pacientes.view') && summary.value.stats.birthdaysMonth) || 0)
// Para quem não vê a agenda do dia.
const clinicLinks = computed(() => (can('pacientes.view') ? [
  { key: 'patients', label: 'Pacientes', value: summary.value.stats.totalPatients, to: { name: 'pacientes' } },
  { key: 'birthdays', label: 'Aniversários no mês', value: summary.value.stats.birthdaysMonth, to: { name: 'aniversariantes' } },
] : []))

</script>

<template>
  <div class="resumo-dashboard" :aria-busy="isFirstLoad">
    <header class="page-header">
      <div>
        <h1 class="title">{{ title }}</h1>
        <p class="subtitle">
          {{ today }}
          <span v-if="opening" class="opening" :class="`is-${opening.tone}`">{{ opening.text }}</span>
        </p>
      </div>
      <AppButton v-if="can('atendimentos.create')" class="in-tab-bar" variant="primary" @click="isCreating = true"><Plus :size="18" /> Novo agendamento</AppButton>
      <MobileHomeActions v-if="isPhone" />
    </header>

    <!-- Retrospectiva anual (só para o dono, quando publicada) -->
    <RetrospectiveBanner />

    <section v-if="canSeeDay" class="day" aria-label="O dia de hoje">
      <div v-if="isFirstLoad" class="day-numbers">
        <p class="day-total"><AppSkeleton width="64px" height="48px" /><AppSkeleton width="130px" height="16px" /></p>
        <div class="day-bar"><AppSkeleton height="10px" border-radius="99px" /></div>
        <div class="day-legend"><AppSkeleton v-for="n in 4" :key="n" width="92px" height="14px" /></div>
      </div>
      <div v-else class="day-numbers">
        <p class="day-total"><strong>{{ day.list.length || summary.stats.appointmentsToday }}</strong> {{ day.list.length === 1 ? 'atendimento hoje' : 'atendimentos hoje' }}</p>
        <div class="day-bar" aria-hidden="true"><i v-for="item in segments" :key="item.key" :style="{ flexGrow: item.count, background: item.color }" /></div>
        <ul class="day-legend">
          <li v-for="item in segments" :key="item.key"><i :style="{ background: item.color }" /><strong>{{ item.count }}</strong> {{ item.label }}</li>
          <li v-if="!segments.length">O dia está livre por enquanto.</li>
        </ul>
      </div>
      <div v-if="isFirstLoad" class="focus is-loading">
        <AppSkeleton width="130px" height="14px" /><AppSkeleton width="60%" height="22px" /><AppSkeleton width="75%" height="14px" /><AppSkeleton height="32px" border-radius="8px" />
      </div>
      <div v-else-if="focus" class="focus" :style="{ '--status-color': statusOf(focus.status).color }">
        <span class="focus-title"><i />{{ focusTitle }}</span>
        <button type="button" class="focus-name" @click="open(focus)">{{ focus.patient?.name || 'Sem nome' }}</button>
        <span class="focus-time"><strong>{{ formatTime(focus.startTime) }}</strong> até {{ formatTime(focus.endTime) }}<template v-if="focus.doctor?.name">, {{ focus.doctor.name }}</template></span>
        <TodayAction class="focus-action" :appointment="focus" :pending="pendingIds.has(focus._id)" @confirm="confirm" @attend="attend" />
      </div>
    </section>

    <div class="columns" :class="{ 'is-single': !canSeeDay, 'is-expanded': expanded }">
      <TodayPanel v-if="canSeeDay" :empty="!day.list.length" :loading="isTodayLoading" :first="isFirstLoad" :failed="dayFailed" @refresh="load">
        <TodayList v-model:expanded="expanded" :appointments="day.list" :pending-ids="pendingIds" @open="open" @confirm="confirm" @attend="attend" />
      </TodayPanel>
      <aside v-if="attention.length || clinicLinks.length" class="side">
        <SidePanel v-if="attention.length" class="grow" title="Para resolver">
          <BarRow v-for="{ key, show, ...row } in attention" :key="key" v-bind="row" :quiet="!row.value" :loading="isFirstLoad" />
        </SidePanel>
        <NextDays v-if="canSeeDay" ref="nextDays" class="grow">
          <template #tools>
            <router-link v-if="birthdays" class="birthdays" :to="{ name: 'aniversariantes' }">{{ birthdays }} {{ birthdays === 1 ? 'aniversário' : 'aniversários' }} no mês</router-link>
          </template>
        </NextDays>
        <SidePanel v-else-if="clinicLinks.length" title="Sua clínica"><ClinicNumbers :items="clinicLinks" :loading="isFirstLoad" /></SidePanel>
      </aside>
    </div>

    <CreateAppointmentModal v-if="isCreating" @close="closeCreate" />
  </div>
</template>

<style scoped>
/* Painéis cinza sobre fundo branco, como em Atendimentos. */
:global(.app-layout .main-content:has(.resumo-dashboard)) { background-color: var(--ds-surface); }

.resumo-dashboard { display: flex; flex-direction: column; gap: var(--ds-space-4); font-family: var(--fonte-principal); color: var(--ds-text); }

.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); margin-bottom: var(--ds-space-2); }
.title { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.subtitle { display: flex; flex-wrap: wrap; align-items: center; gap: 2px var(--ds-space-3); font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.opening { --dot: var(--ds-green-500); display: inline-flex; align-items: center; gap: 6px; }
.opening::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--dot); }
.opening.is-soon { --dot: var(--ds-amber-500); }
.opening.is-closed { --dot: var(--ds-slate-400); }

/* O dia num relance: quantos, em que pé está e quem é a vez. */
.day { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: var(--ds-space-2); padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.day > :only-child { grid-column: 1 / -1; }
.day-numbers { display: flex; flex-direction: column; justify-content: center; padding: var(--ds-space-4); }
.day-total { display: flex; align-items: baseline; gap: var(--ds-space-2); font-size: var(--ds-font-md); color: var(--ds-text-muted); }
.day-total strong { font-size: 3rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.day-bar { display: flex; gap: 3px; height: 10px; margin: var(--ds-space-4) 0 var(--ds-space-3); border-radius: 99px; overflow: hidden; background: var(--ds-surface-muted); }
.day-bar i { flex-basis: 0; border-radius: 3px; transition: flex-grow var(--ds-duration-slow, 300ms) ease; }
.day-legend { display: flex; flex-wrap: wrap; gap: 6px var(--ds-space-4); margin: 0; padding: 0; list-style: none; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.day-legend li { display: inline-flex; align-items: center; gap: 6px; }
.day-legend i { width: 8px; height: 8px; border-radius: 50%; }
.day-legend strong { font-weight: 600; color: var(--ds-text); }

.focus { display: flex; flex-direction: column; align-items: flex-start; padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.focus.is-loading { gap: 10px; }
.focus-title { display: inline-flex; align-items: center; gap: 6px; font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-muted); }
.focus-title i { width: 8px; height: 8px; border-radius: 50%; background: var(--status-color); }
.focus-name { max-width: 100%; margin-top: var(--ds-space-2); padding: 0; border: 0; background: none; font: inherit; font-size: var(--ds-font-xl); font-weight: 600; letter-spacing: -0.01em; line-height: 1.25; text-align: left; color: var(--ds-text); cursor: pointer; }
.focus-name:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; border-radius: 4px; }
.focus-time { margin-top: 2px; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.focus-time strong { font-weight: 600; color: var(--status-color); }
.focus-action { width: 100%; margin-top: var(--ds-space-3); }

.columns { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: var(--ds-space-4); }
.columns.is-expanded { align-items: start; } /* dia todo aberto: a lateral não estica junto */
.columns.is-single { grid-template-columns: minmax(0, 720px); }
.side { display: flex; flex-direction: column; gap: var(--ds-space-4); min-width: 0; }
.side .grow { flex: 1; }
.birthdays { font-size: var(--ds-font-sm); text-decoration: none; color: var(--ds-text-muted); }
.birthdays:hover { text-decoration: underline; color: var(--ds-text); }
.birthdays:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; border-radius: 4px; }

@media (max-width: 1180px) {
  .day, .columns { grid-template-columns: minmax(0, 1fr) 300px; }
}
@media (max-width: 1024px) {
  .columns { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 768px) {
  .page-header { align-items: flex-start; gap: var(--ds-space-2); }
  .day { grid-template-columns: minmax(0, 1fr); }
  .day-numbers { padding: var(--ds-space-3); }
}
@media (prefers-reduced-motion: reduce) {
  .day-bar i { transition: none; }
}
</style>

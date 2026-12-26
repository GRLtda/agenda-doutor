<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useElementVisibility, useMediaQuery } from '@vueuse/core'
import { UserPlus } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'
import AppointmentDetailsModal from '@/components/pages/dashboard/AppointmentDetailsModal.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import PatientContacts from '@/components/pages/pacientes/PatientContacts.vue'
import PatientFilter from '@/components/pages/pacientes/PatientFilter.vue'
import PatientPeek from '@/components/pages/pacientes/PatientPeek.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientsOverview from '@/components/pages/pacientes/PatientsOverview.vue'
import { getAppointmentById } from '@/api/appointments'
import { getAllPatients } from '@/api/patients'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { usePatientsStore } from '@/stores/patients'
import { SITUATIONS } from '@/utils/patientSituation'
import patientsEmpty from '@/assets/illustrations/patients-empty.svg?raw'

const LIMIT = 30
const patientsStore = usePatientsStore()
const { can } = usePermissions()
const toast = useToast()
const showProfessional = computed(() => patientsStore.professionalCount > 1)
const isPhone = useMediaQuery('(max-width: 768px)')
const isDetailsOpen = ref(false)
const appointmentError = ref('')
const appointmentPatient = ref(null)
const selectedAppointment = ref(null)
const createData = ref(null)
const isCreateOpen = ref(false)
const loadingAppointmentId = ref(null)
let appointmentRequest = 0
async function openAppointment(patient) {
  const id = patient.nextAppointment?._id
  if (!id) { toast.error('Atualize a lista para carregar o agendamento.'); return }
  if (isPhone.value) selectedId.value = '' // a gaveta dá lugar ao detalhe
  const request = ++appointmentRequest
  loadingAppointmentId.value = id
  appointmentPatient.value = patient
  selectedAppointment.value = null
  appointmentError.value = ''
  isDetailsOpen.value = true
  try {
    const { data } = await getAppointmentById(id)
    if (request !== appointmentRequest) return
    selectedAppointment.value = { originalEvent: data, start: data.startTime, end: data.endTime, title: data.patient?.name || patient.name }
  } catch { if (request === appointmentRequest) appointmentError.value = 'Não foi possível carregar o agendamento.' }
  finally { if (request === appointmentRequest) loadingAppointmentId.value = null }
}
function openCreate(patient) {
  if (isPhone.value) selectedId.value = ''
  ++appointmentRequest
  loadingAppointmentId.value = null
  selectedAppointment.value = null
  isDetailsOpen.value = false
  createData.value = { patient }
  isCreateOpen.value = true
}
function editAppointment(data) {
  const appointment = data?.originalEvent || data || selectedAppointment.value?.originalEvent
  createData.value = { ...appointment, _mode: 'rebook' }
  selectedAppointment.value = null
  isDetailsOpen.value = false
  isCreateOpen.value = true
}
function createReturn() {
  const appointment = selectedAppointment.value.originalEvent
  createData.value = { patient: appointment.patient, doctor: appointment.doctor, _mode: 'reschedule' }
  selectedAppointment.value = null
  isDetailsOpen.value = false
  isCreateOpen.value = true
}
function closeDetails() { ++appointmentRequest; isDetailsOpen.value = false; loadingAppointmentId.value = null; selectedAppointment.value = null; afterChange() }
const search = ref('')
const professional = ref('')
const situation = ref('')
const hasFilters = computed(() => Boolean(search.value.trim() || professional.value || situation.value))
const listTitle = computed(() => SITUATIONS.find(({ key }) => key === situation.value)?.label || 'Todos os pacientes')
const filters = () => ({ search: search.value.trim() || undefined, professional: professional.value || undefined, ...SITUATIONS.find(({ key }) => key === situation.value)?.filters })
watch(showProfessional, visible => { if (!visible) professional.value = '' })
let debounce = null
watch(search, () => { clearTimeout(debounce); debounce = setTimeout(() => load(), 300) })
watch([professional, situation], () => load())

// A lista cresce ao descer. `mode`: 'new' troca a lista, 'more' junta a próxima parte, 'quiet' atualiza no lugar.
const patients = ref([])
const loadingMode = ref('new')
const failed = ref(false)
const isLoading = computed(() => patientsStore.isLoading && loadingMode.value === 'new')
const hasMore = computed(() => patients.value.length < patientsStore.pagination.total)
const panel = ref(null)
async function load(mode = 'new') {
  clearTimeout(debounce)
  loadingMode.value = mode
  failed.value = false
  if (mode === 'new') {
    selectedId.value = ''
    if (panel.value?.getBoundingClientRect().top < 0) panel.value.scrollIntoView({ block: 'start' })
  }
  const loaded = patients.value.length
  const [page, limit] = mode === 'quiet' ? [1, Math.min(100, Math.max(LIMIT, loaded))] : [mode === 'more' ? Math.floor(loaded / LIMIT) + 1 : 1, LIMIT]
  const { success, stale } = await patientsStore.fetchAllPatients(page, limit, filters())
  if (stale) return
  if (!success) { failed.value = true; if (mode === 'new') patients.value = []; return }
  const known = new Set(mode === 'more' ? patients.value.map(({ _id }) => _id) : [])
  patients.value = [...(mode === 'more' ? patients.value : []), ...patientsStore.allPatients.filter(({ _id }) => !known.has(_id))]
}
const end = ref(null)
const endVisible = useElementVisibility(end, { rootMargin: '0px 0px 400px 0px' })
watch([endVisible, () => patientsStore.isLoading], ([visible, busy]) => { if (visible && !busy && hasMore.value && !failed.value) load('more') })

const counts = ref(null)
async function loadCounts() {
  try {
    const totals = await Promise.all(SITUATIONS.map(({ filters: only }) => getAllPatients({ ...only, page: 1, limit: 1 })))
    counts.value = Object.fromEntries(SITUATIONS.map(({ key }, i) => [key, totals[i].data.total]))
  } catch { counts.value ??= null }
}

// Contatos: no computador o primeiro já vem aberto ao lado; no celular a gaveta só abre no toque.
const selectedId = ref('')
const selected = computed(() => patients.value.find(({ _id }) => _id === selectedId.value) || (isPhone.value ? null : patients.value[0]) || null)
onMounted(() => { load(); loadCounts() })
onUnmounted(() => { clearTimeout(debounce); ++appointmentRequest })
function afterChange() { load('quiet'); loadCounts() }
async function handleDelete(id) {
  if (!confirm('Excluir este paciente? Os atendimentos futuros dele serão cancelados. Esta ação não pode ser desfeita.')) return
  const { success, cancelledAppointments } = await patientsStore.deletePatient(id)
  if (success) {
    selectedId.value = ''
    afterChange()
    toast.success('Paciente excluído com sucesso!')
    if (cancelledAppointments) toast.info(cancelledAppointments === 1 ? '1 atendimento futuro foi cancelado.' : `${cancelledAppointments} atendimentos futuros foram cancelados.`)
  } else toast.error(patientsStore.error || 'Não foi possível excluir o paciente.')
}
</script>

<template>
  <div class="patients-page">
    <header class="page-header">
      <div>
        <h1 class="title">Pacientes</h1>
        <p class="subtitle">Veja quem vale a pena chamar de volta.</p>
      </div>
      <AppButton v-if="can('pacientes.create')" class="in-tab-bar" variant="primary" to="/pacientes/novo"><UserPlus :size="18" /> Adicionar paciente</AppButton>
    </header>

    <PatientsOverview v-model="situation" :counts="counts" />

    <div class="columns" >
      <section ref="panel" class="panel" :aria-label="listTitle" :aria-busy="isLoading">
        <div class="tools">
          <h2>{{ listTitle }}</h2>
          <AppButton v-if="situation" class="clear-group" size="sm" variant="outline" @click="situation = ''">Limpar</AppButton>
          <PatientSearch v-model="search" />
          <PatientFilter v-if="showProfessional" v-model="professional" :doctors="patientsStore.professionalOptions" />
        </div>
        <div class="box">
        <div v-if="failed && !patients.length" class="state" role="alert"><p>{{ patientsStore.error }}</p><AppButton variant="outline" @click="load()">Tentar de novo</AppButton></div>
        <div v-else-if="!isLoading && !patients.length" class="state">
          <AppEmptyState title="Nenhum paciente aqui" :text="hasFilters ? 'Mude a busca ou tire o filtro para ver todos.' : 'Os pacientes cadastrados na clínica aparecem aqui.'">
            <template #illustration><div class="illustration" aria-hidden="true" v-html="patientsEmpty" /></template>
          </AppEmptyState>
        </div>
        <PatientContacts v-else :patients="patients" :loading="isLoading" :selected-id="selected?._id" @select="selectedId = $event._id" @open="$router.push(`/pacientes/${$event._id}`)" />
        </div>
        <div v-if="patients.length && !isLoading" ref="end" class="end">
          <AppButton v-if="failed" size="sm" variant="outline" @click="load('more')">Não carregou. Tentar de novo</AppButton>
          <AppSkeleton v-else-if="hasMore" width="140px" height="14px" />
          <template v-else>{{ patients.length }} {{ patients.length === 1 ? 'paciente' : 'pacientes' }}</template>
        </div>
      </section>
      <aside v-if="!isPhone" class="side">
        <div v-if="isLoading" class="side-loading"><AppSkeleton width="56px" height="56px" border-radius="50%" /><AppSkeleton width="60%" height="20px" /><AppSkeleton width="45%" height="12px" /><AppSkeleton height="60px" border-radius="12px" /><AppSkeleton height="40px" border-radius="8px" /></div>
        <PatientPeek v-else-if="selected" :key="selected._id" :patient="selected" :loading="!!loadingAppointmentId" @view="openAppointment" @schedule="openCreate" @delete="handleDelete" />
        <p v-else class="side-empty">Escolha um paciente para ver aqui.</p>
      </aside>
    </div>

    <BottomSheet v-if="isPhone && selected" @close="selectedId = ''">
      <PatientPeek :patient="selected" :loading="!!loadingAppointmentId" @view="openAppointment" @schedule="openCreate" @delete="handleDelete" />
    </BottomSheet>
    <AppointmentDetailsModal v-if="isDetailsOpen" :event="selectedAppointment" :loading="!!loadingAppointmentId" :error="appointmentError" :total-count="1" @retry="openAppointment(appointmentPatient)" @close="closeDetails" @edit="editAppointment" @reschedule="editAppointment()" @return="createReturn" />
    <CreateAppointmentModal v-if="isCreateOpen" :initial-data="createData" @close="isCreateOpen = false" @saved="afterChange" />
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.patients-page)) { background-color: var(--ds-surface); }
.patients-page { display: flex; flex-direction: column; gap: var(--ds-space-4); font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); margin-bottom: var(--ds-space-2); }
.title { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.subtitle { font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.columns { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: var(--ds-space-4); }
.panel { min-width: 0; scroll-margin-top: 0; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.tools { display: flex; min-height: 48px; align-items: center; gap: var(--ds-space-2); padding: 0 0 var(--ds-space-2) var(--ds-space-2); }
.tools h2 { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-base); font-weight: 600; }
.tools > * { margin-bottom: 0; }
/* A busca é a primeira linha do próprio cartão da lista. */
.box { overflow: clip; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.state { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-8, 2rem) var(--ds-space-4); }
.illustration { width: 180px; max-width: 100%; }
.illustration :deep(svg) { width: 100%; height: auto; }
.end { display: grid; place-items: center; min-height: 44px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.side-loading { display: grid; gap: var(--ds-space-3); }
.side-empty { margin: 0; padding: var(--ds-space-6) 0; font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
.side { position: sticky; top: 0; padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); }
@media (min-width: 1025px) { .columns { grid-template-columns: minmax(0, 1fr) 340px; } }
/* No celular, a busca aberta fica com a linha: o título sai e o filtro vira só o ícone. */
@media (max-width: 640px) {
  .tools:has(.search) { padding-left: 0; }
  .tools:has(.search) > :is(h2, .clear-group), .tools:has(.search) :deep(.filter :is(.label, .clear)) { display: none; }
  .tools:has(.search) :deep(.filter .trigger) { width: var(--ds-control-height-md); padding: 0; }
}
</style>

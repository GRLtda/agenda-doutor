<script setup>
import { nextTick, onMounted, ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { ArrowLeft, CalendarPlus } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import PatientAddressFields from '@/components/pages/pacientes/PatientAddressFields.vue'
import PatientDraft from '@/components/pages/pacientes/PatientDraft.vue'
import PatientExtraFields from '@/components/pages/pacientes/PatientExtraFields.vue'
import PatientMainFields from '@/components/pages/pacientes/PatientMainFields.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { usePatientForm } from '@/composables/usePatientForm'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'

const router = useRouter()
const toast = useToast()
const { can } = usePermissions()
const { patient, errors, check, twins, isSaving, save } = usePatientForm()

const sections = [
  { title: 'Quem é o paciente', hint: 'Só isso já basta para cadastrar.', fields: ['name', 'phone', 'gender'] },
  { title: 'Mais sobre ele', hint: 'Opcional. Dá para completar depois na ficha.', fields: ['birthDate', 'cpf', 'email', 'referralSource'] },
  { title: 'Endereço', hint: 'Opcional. Comece pelo CEP.', fields: [] },
]

const page = ref(null)
const main = ref([]) // dentro do v-for a ref vira lista
// No celular o teclado abriria sozinho por cima da tela.
const hasKeyboard = useMediaQuery('(min-width: 1025px) and (pointer: fine)')
onMounted(() => { if (hasKeyboard.value) main.value[0]?.focus() })
async function goTo(field) {
  await nextTick()
  const box = page.value.querySelector(`[data-field="${field}"]`)
  box?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  box?.querySelector('.phone-input, input')?.focus({ preventScroll: true })
}
const created = ref(null)
const isScheduling = ref(false)
const action = ref('')
async function submit(then = 'open') {
  const wrong = check()
  if (wrong) return goTo(wrong)
  action.value = then
  const { success, data, error, fieldErrors } = await save()
  if (success) {
    toast.success('Paciente cadastrado!')
    created.value = data
    if (then === 'schedule') isScheduling.value = true
    else openPatient()
    return
  }
  const known = Object.keys(fieldErrors || {}).find(field => sections.some(({ fields }) => fields.includes(field)))
  toast.error([...new Set(Object.values(fieldErrors || {}).filter(Boolean))].join('\n') || error || 'Não deu para cadastrar. Tente de novo.')
  if (known) goTo(known)
}
// Troca a página no histórico: voltar da ficha não reabre o formulário já enviado.
const openPatient = () => router.replace(created.value?._id ? `/pacientes/${created.value._id}` : '/pacientes')
</script>

<template>
  <form ref="page" class="create-patient takes-bottom" novalidate @submit.prevent="submit()">
    <header class="page-header">
      <AppButton variant="outline" class="back" title="Voltar" aria-label="Voltar" @click="router.go(-1)"><ArrowLeft :size="18" /></AppButton>
      <div>
        <h1 class="title">Novo paciente</h1>
        <p class="subtitle">Nome, telefone e gênero já bastam. O resto dá para completar depois.</p>
      </div>
    </header>

    <div class="columns">
      <div class="panels">
        <PatientPanel v-for="(item, index) in sections" :key="item.title" :title="item.title" :hint="item.hint">
          <PatientMainFields v-if="index === 0" ref="main" :model-value="patient" :errors="errors" :twins="twins" />
          <PatientExtraFields v-else-if="index === 1" :model-value="patient" :errors="errors" />
          <PatientAddressFields v-else :model-value="patient.address" />
        </PatientPanel>
      </div>
      <aside class="side"><PatientDraft :patient="patient" /></aside>
    </div>

    <footer class="actions">
      <AppButton v-if="can('atendimentos.create')" type="button" variant="outline" :disabled="isSaving" :loading="isSaving && action === 'schedule'" @click="submit('schedule')"><CalendarPlus :size="18" />Cadastrar e agendar</AppButton>
      <AppButton type="submit" variant="primary" :disabled="isSaving" :loading="isSaving && action === 'open'">Cadastrar</AppButton>
    </footer>

    <CreateAppointmentModal v-if="isScheduling" :initial-data="{ patient: created }" @close="openPatient" />
  </form>
</template>

<style scoped>
:global(.app-layout .main-content:has(.create-patient)) { background-color: var(--ds-surface); }
.create-patient { display: flex; flex-direction: column; gap: var(--ds-space-4); max-width: 1080px; margin: 0 auto -1.5rem; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; gap: var(--ds-space-3); margin-bottom: var(--ds-space-2); }
.back { flex-shrink: 0; width: var(--ds-control-height-md); padding: 0; }
.title { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.subtitle { font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.columns { display: grid; grid-template-columns: minmax(0, 1fr) 300px; align-items: start; gap: var(--ds-space-4); }
.panels { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--ds-space-4); }
.side { position: sticky; top: 0; padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); }
/* Sempre à mão, sem precisar descer até o fim. */
.actions { position: sticky; z-index: 5; bottom: -1.5rem; display: flex; justify-content: flex-end; gap: var(--ds-space-2); margin: 0 -4px; padding: var(--ds-space-3) 4px 1.5rem; background: linear-gradient(to top, var(--ds-surface) 80%, transparent); }

@media (max-width: 1024px) {
  .columns { grid-template-columns: minmax(0, 1fr); }
  .side { display: none; }
}
@media (max-width: 768px) {
  .actions { padding-bottom: max(var(--ds-space-3), env(safe-area-inset-bottom, 0px)); }
  .actions > * { flex: 1; padding-inline: var(--ds-space-2); }
}
</style>

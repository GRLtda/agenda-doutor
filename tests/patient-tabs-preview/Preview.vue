<script setup>
import { ref } from 'vue'
import { ClipboardList, FileText, History, Stethoscope, MessageSquare, Receipt, Syringe, FileSignature, Folder, Plus, RefreshCw } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import PatientTabHeader from '@/components/pages/pacientes/PatientTabHeader.vue'
import AssignConsentTermModal from '@/components/pages/pacientes/modals/AssignConsentTermModal.vue'
import AssignAnamnesisModal from '@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'
import PatientConsentTermsTab from '@/components/pages/pacientes/PatientConsentTermsTab.vue'
import PatientAnamnesesTable from '@/components/pages/pacientes/PatientAnamnesesTable.vue'
import PatientMediaGallery from '@/views/pages/pacientes/components/PatientMediaGallery.vue'

// Mesmos textos de PatientDetailView e das abas. Mantenha em sincronia ao mudar um subtítulo.
const tabs = [
  { value: 'details', label: 'Detalhes', icon: ClipboardList, title: 'Detalhes do paciente', subtitle: 'Dados pessoais, endereço e atendimentos recentes.' },
  { value: 'anamneses', label: 'Anamneses', icon: FileText, title: 'Anamneses', subtitle: 'Fichas respondidas, pendentes e expiradas do paciente.' },
  { value: 'history', label: 'Histórico', icon: History, title: 'Histórico de Atendimentos', subtitle: 'Atendimentos anteriores deste paciente.' },
  { value: 'procedures', label: 'Procedimentos', icon: Stethoscope, title: 'Procedimentos Realizados', subtitle: 'Procedimentos registrados para o paciente e seus valores.', action: 'Adicionar Procedimento' },
  { value: 'notes', label: 'Anotações', icon: MessageSquare, title: 'Anotações', subtitle: 'Registre e consulte observações sobre o paciente.' },
  { value: 'budgets', label: 'Orçamentos', icon: Receipt, title: 'Orçamentos', subtitle: 'Propostas de valores para o paciente e o andamento de cada uma.', action: 'Criar Orçamento', small: true },
  { value: 'facial-planning', label: 'Planejamento Facial', icon: Syringe, title: 'Planejamento Facial', subtitle: 'Marque no rosto onde cada procedimento será aplicado.' },
  { value: 'termos', label: 'Termos', icon: FileSignature, title: 'Termos de Consentimento', subtitle: 'Termos enviados ao paciente e se já foram assinados.', action: 'Enviar Termo', small: true },
  { value: 'media', label: 'Galeria', icon: Folder },
]
const anamnesesEmpty = new URLSearchParams(window.location.search).get('vazio') === '1'
const showExpired = ref(false)
// ?modal=termo | anamnese abre o painel real de aplicar (com a API simulada).
const modal = ref(new URLSearchParams(window.location.search).get('modal'))
const anamnesesAnswered = [
  { _id: 'a1', updatedAt: '2026-11-10T12:00:00Z', template: { name: 'Anamnese geral' } },
  { _id: 'a2', updatedAt: '2026-09-02T12:00:00Z', template: { name: 'Anamnese de harmonização facial' } },
]
const anamnesesPending = [{ _id: 'a3', patientAccessToken: 'tok', patientAccessTokenExpires: '2026-12-20T12:00:00Z', template: { name: 'Anamnese de retorno' } }]
const anamnesesExpired = [{ _id: 'a4', patientAccessTokenExpires: '2026-08-01T12:00:00Z', template: { name: 'Anamnese antiga' } }]
const active = ref(new URLSearchParams(window.location.search).get('aba') || 'media')
const current = () => tabs.find((tab) => tab.value === active.value)
</script>

<template>
  <div class="shell">
    <AssignConsentTermModal v-if="modal === 'termo'" patient-id="p1" @close="modal = null" />
    <AssignAnamnesisModal v-if="modal === 'anamnese'" patient-id="p1" @close="modal = null" />
    <aside class="tabs">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        class="tab"
        :class="{ active: active === tab.value }"
        @click="active = tab.value"
      >
        <component :is="tab.icon" :size="18" /><span>{{ tab.label }}</span>
      </button>
    </aside>
    <div class="card">
      <PatientMediaGallery v-if="active === 'media'" patient-id="p1" />
      <!-- Mesma estrutura de PatientDetailView para a aba do planejador (que usa height: 100%). -->
      <div v-else-if="active === 'facial-planning'" class="unified-card-content">
        <div class="card-section full-width-section facial-tab">
          <PatientTabHeader :icon="current().icon" :title="current().title" :subtitle="current().subtitle" />
          <div class="facial-tab-body"><div class="facial-planning-stub">planejador (height: 100%)</div></div>
        </div>
      </div>
      <!-- Termos: a aba real, com a API de termos simulada (consent-api.js). -->
      <div v-else-if="active === 'termos'" class="card-section">
        <PatientConsentTermsTab patient-id="p1" />
      </div>
      <!-- Anamneses: cabeçalho e tabela como em PatientDetailView, com dados fixos. -->
      <div v-else-if="active === 'anamneses'" class="card-section">
        <PatientTabHeader :icon="current().icon" :title="current().title" :subtitle="current().subtitle">
          <template #actions>
            <AppButton variant="default" size="sm" @click="showExpired = !showExpired">
              {{ showExpired ? 'Ocultar' : 'Mostrar' }} expiradas ({{ anamnesesExpired.length }})
            </AppButton>
            <AppButton variant="default" size="sm" aria-label="Recarregar anamneses"><RefreshCw :size="16" /></AppButton>
            <AppButton variant="primary" size="sm"><Plus :size="16" />Aplicar Anamnese</AppButton>
          </template>
        </PatientTabHeader>
        <PatientAnamnesesTable
          :answered="anamnesesEmpty ? [] : anamnesesAnswered"
          :pending="anamnesesEmpty ? [] : anamnesesPending"
          :expired="anamnesesEmpty ? [] : anamnesesExpired"
          :show-expired="showExpired"
          :get-name="(item) => item.template.name"
        />
      </div>
      <div v-else class="card-section">
        <PatientTabHeader :icon="current().icon" :title="current().title" :subtitle="current().subtitle">
          <template v-if="current().action" #actions>
            <AppButton variant="primary" :size="current().small ? 'sm' : 'md'"><Plus :size="16" />{{ current().action }}</AppButton>
          </template>
        </PatientTabHeader>
        <p class="note">(conteúdo da aba)</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shell { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 0.5rem; padding: 1rem; background: var(--ds-slate-50); min-height: 100vh; align-items: start; }
.tabs { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.5rem; background: var(--branco); border: 1px solid var(--ds-slate-200); border-radius: 1rem; }
.tab { display: flex; align-items: center; gap: 0.75rem; min-height: 42px; padding: 0.625rem 0.75rem; border: 1px solid transparent; border-radius: 0.625rem; background: transparent; color: var(--ds-slate-600); font-size: 0.875rem; font-weight: 600; text-align: left; cursor: pointer; }
.tab.active { background: var(--ds-slate-100); border-color: var(--ds-brand-100); color: var(--azul-principal); }
.unified-card-content { height: 100%; }
.full-width-section { height: 100%; box-sizing: border-box; }
.facial-tab { display: flex; flex-direction: column; }
.facial-tab-body { flex: 1 1 0; min-height: 0; }
.facial-planning-stub { height: 100%; min-height: 0; background: var(--ds-slate-100); border: 1px dashed var(--ds-slate-400); border-radius: 12px; display: grid; place-items: center; color: var(--ds-slate-500); }
.card { height: calc(100vh - 220px); background: var(--branco); border: 1px solid var(--ds-slate-200); border-radius: 1rem; min-height: 620px; overflow-y: auto; }
.card-section { padding: 1.3rem; }
.note { color: var(--ds-slate-400); font-size: 0.875rem; }
@media (max-width: 768px) {
  .shell { grid-template-columns: minmax(0, 1fr); padding: 0.5rem; }
  .tabs { flex-direction: row; overflow-x: auto; }
  .tab { flex: 0 0 auto; white-space: nowrap; min-height: 38px; }
  .card-section { padding: 0; }
}
</style>

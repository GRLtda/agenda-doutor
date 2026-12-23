<script setup>
// Tabela de anamneses do paciente (respondidas, pendentes e, sob demanda, expiradas).
// Sem seleção em lote: a aba não tem ações em massa. Documentação: docs/detalhes-paciente.md
import { computed } from 'vue'
import { usePermissions } from '@/composables/usePermissions'
import { CheckCircle2, ClipboardPlus, Clock, Copy, Eye, FileDown, Loader2, Clipboard, AlertTriangle } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import PatientRecordsTable from '@/components/pages/pacientes/PatientRecordsTable.vue'
import PatientStatusBadge from '@/components/pages/pacientes/PatientStatusBadge.vue'

const props = defineProps({
  answered: { type: Array, default: () => [] },
  pending: { type: Array, default: () => [] },
  expired: { type: Array, default: () => [] },
  showExpired: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  // Id da anamnese que está gerando PDF (bloqueia as demais ações de PDF).
  generatingPdfId: { type: String, default: null },
  // Devolve o nome do modelo; vem da tela porque depende do formato dos dados da API.
  getName: { type: Function, required: true },
})
const emit = defineEmits(['view', 'download-pdf', 'copy-link', 'assign'])
const { can } = usePermissions()

const columns = [
  { key: 'name', label: 'Anamnese', skeletonWidth: '9rem' },
  { key: 'status', label: 'Situação', skeletonWidth: '5.5rem' },
  { key: 'date', label: 'Data', hideOnMobile: true, skeletonWidth: '9rem' },
]

// Uma lista só, com o tipo de cada linha: respondidas, pendentes e (se pedido) expiradas.
const rows = computed(() => [
  ...props.answered.map((item) => ({ _id: item._id, kind: 'answered', item })),
  ...props.pending.map((item) => ({ _id: item._id, kind: 'pending', item })),
  ...(props.showExpired ? props.expired.map((item) => ({ _id: item._id, kind: 'expired', item })) : []),
])

const badges = {
  answered: { tone: 'success', icon: CheckCircle2, label: 'Respondida' },
  pending: { tone: 'warning', icon: Clock, label: 'Pendente' },
  expired: { tone: 'neutral', icon: AlertTriangle, label: 'Expirada' },
}

// Data curta (dd/mm/aaaa), como na tabela de Termos; aceita data ISO com ou sem horário.
function formatDate(value) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('pt-BR')
}

// A situação (selo) já diz "respondida"; pendente e expirada ganham o prefixo para a data não ficar ambígua.
function dateText(row) {
  if (row.kind === 'answered') return formatDate(row.item.updatedAt)
  if (row.kind === 'pending') return `Vence em ${formatDate(row.item.patientAccessTokenExpires)}`
  return `Expirou em ${formatDate(row.item.patientAccessTokenExpires)}`
}

// Expiradas não têm ação: não mostram o menu de três pontos.
const hasActions = (row) => row.kind === 'answered' || (row.kind === 'pending' && can('anamneses.edit'))
const isViewable = (row) => row.kind === 'answered'
</script>

<template>
  <PatientRecordsTable
    :items="rows"
    :loading="loading"
    loading-label="Carregando anamneses"
    :columns="columns"
    caption="Anamneses do paciente"
    empty-title="Nenhuma anamnese aplicada"
    :empty-text="can('anamneses.edit') ? 'Aplique um modelo de anamnese para gerar um link de resposta para o paciente.' : 'As anamneses do paciente aparecerão aqui.'"
    :empty-icon="ClipboardPlus"
    :row-has-actions="hasActions"
    :row-clickable="isViewable"
    @row-click="(row) => emit('view', row.item)"
  >
    <template #cell-name="{ item }">
      <span class="anamnesis-name" :class="{ muted: item.kind === 'expired' }">{{ getName(item.item) }}</span>
    </template>
    <template #cell-status="{ item }">
      <PatientStatusBadge :tone="badges[item.kind].tone" :icon="badges[item.kind].icon">{{ badges[item.kind].label }}</PatientStatusBadge>
    </template>
    <template #cell-date="{ item }"><span class="date-text">{{ dateText(item) }}</span></template>

    <template #row-actions="{ item, close }">
      <template v-if="item.kind === 'answered'">
        <button type="button" class="dropdown-item" @click="close(); emit('view', item.item)">
          <Eye :size="14" />Ver respostas
        </button>
        <button
          type="button"
          class="dropdown-item"
          :disabled="generatingPdfId !== null"
          @click="close(); emit('download-pdf', item.item)"
        >
          <Loader2 v-if="generatingPdfId === item._id" :size="14" class="spinning" />
          <FileDown v-else :size="14" />
          {{ generatingPdfId === item._id ? 'Gerando PDF...' : 'Baixar PDF' }}
        </button>
      </template>
      <button
        v-else-if="item.kind === 'pending' && can('anamneses.edit')"
        type="button"
        class="dropdown-item"
        @click="close(); emit('copy-link', item.item.patientAccessToken)"
      >
        <Copy :size="14" />Copiar link de resposta
      </button>
    </template>

    <template v-if="can('anamneses.edit')" #empty-action>
      <AppButton variant="primary" @click="emit('assign')">
        <Clipboard :size="16" />
        Aplicar Anamnese
      </AppButton>
    </template>
  </PatientRecordsTable>
</template>

<style scoped>
.anamnesis-name { font-weight: 600; color: var(--preto); }
.anamnesis-name.muted { color: var(--ds-slate-500); font-weight: 500; }
.date-text { color: var(--cinza-texto); }
.spinning { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>

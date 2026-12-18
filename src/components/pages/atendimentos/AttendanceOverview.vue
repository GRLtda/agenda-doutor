<script setup>
// Visão geral do atendimento: tudo o que o médico precisa ao abrir, sem rolagem
// em telas desktop. Dados vêm de GET /appointments/:id/attendance (campo summary).
// Documentação: docs/atendimento.md#visão-geral
import { computed } from 'vue'
import { usePermissions } from '@/composables/usePermissions'
import { Calendar, Check, ExternalLink, Plus, Send } from 'lucide-vue-next'
import PatientPhoneDisplay from '@/components/global/PatientPhoneDisplay.vue'
import AppButton from '@/components/global/AppButton.vue'
import PatientNoteCard from '@/components/pages/pacientes/PatientNoteCard.vue'
import { galleryImageCandidates } from '@/utils/galleryImage'

const props = defineProps({
  patient: { type: Object, required: true },
  appointment: { type: Object, required: true },
  summary: { type: Object, default: null },
  record: { type: Object, default: null },
  pendingAnamneses: { type: Array, default: () => [] },
  answeredAnamneses: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['navigate', 'open-profile', 'apply-anamnesis', 'open-anamnesis', 'open-notes'])

// Cada bloco só existe no DOM com a permissão correspondente (docs/permissoes.md).
const { can } = usePermissions()
const showNotes = computed(() => can('pacientes.view'))
const showLast = computed(() => can('prontuarios.view'))
const showLastPhotos = computed(() => can('prontuarios.anexos'))
const showAnamneses = computed(() => can('anamneses.view'))
const showLeftColumn = computed(() => Boolean(props.appointment.notes) || showNotes.value)
const showRightColumn = computed(() => true)
// Quantas colunas existem de fato; o grid se ajusta para não deixar buraco.
const columnCount = computed(() => [showLeftColumn.value, showLast.value, showRightColumn.value].filter(Boolean).length)

const DAY = 24 * 60 * 60 * 1000
const dateFmt = (value) => (value ? new Date(value).toLocaleDateString('pt-BR') : '')
const monthYear = (value) => (value ? new Date(value).toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' }) : '—')

function ageFrom(birthDate) {
  if (!birthDate) return null
  const birth = new Date(birthDate)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--
  return age
}

function formatCpf(value) {
  const digits = String(value || '').replace(/\D/g, '')
  if (digits.length !== 11) return value || ''
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

// Notas são markdown: na visão geral mostramos só o texto.
function plainText(markdown) {
  return String(markdown || '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const identityLine = computed(() => {
  const parts = []
  if (props.patient.gender) parts.push(props.patient.gender)
  const age = ageFrom(props.patient.birthDate)
  if (age !== null) parts.push(`${age} anos (${dateFmt(props.patient.birthDate)})`)
  return parts.join(' · ') || 'Dados pessoais não informados'
})

const stats = computed(() => props.summary?.stats || { completedCount: 0, noShowCount: 0 })
const notes = computed(() => (props.summary?.notes || []).filter((note) => plainText(note.content)))
const last = computed(() => props.summary?.lastAppointment || null)

const lastDaysAgo = computed(() => {
  if (!last.value?.startTime) return ''
  const days = Math.max(0, Math.round((Date.now() - new Date(last.value.startTime).getTime()) / DAY))
  if (days === 0) return 'hoje'
  if (days === 1) return 'ontem'
  return `há ${days} dias`
})

const lastPhotos = computed(() => (last.value?.photos || [])
  .map((photo) => ({ _id: photo._id, src: galleryImageCandidates(photo, 'thumb')[0] || '', tag: photo.metadata?.tags?.[0] || photo.metadata?.description || 'Foto' }))
  .filter((photo) => photo.src))

const hasRecordText = computed(() => plainText(String(props.record?.content || '').replace(/<[^>]*>/g, ' ')).length > 0)
const procedureCount = computed(() => props.record?.procedures?.length || 0)
const photoCount = computed(() => props.record?.attachments?.length || 0)

const allSteps = computed(() => [
  {
    id: 'record',
    permission: 'prontuarios.view',
    label: 'Prontuário',
    done: hasRecordText.value,
    detail: hasRecordText.value ? 'Anotações registradas' : 'Ainda sem anotações nesta consulta',
    action: hasRecordText.value ? 'Abrir' : 'Escrever',
  },
  {
    id: 'procedures',
    permission: 'atendimentos.finalizar',
    label: 'Procedimentos',
    done: procedureCount.value > 0,
    detail: procedureCount.value ? `${procedureCount.value} registrado${procedureCount.value > 1 ? 's' : ''}` : 'Nenhum procedimento registrado',
    action: procedureCount.value ? 'Ver' : 'Adicionar',
  },
  {
    id: 'images',
    permission: 'prontuarios.anexos',
    label: 'Fotos',
    done: photoCount.value > 0,
    detail: photoCount.value ? `${photoCount.value} nesta consulta` : 'Nenhuma foto nesta consulta',
    action: photoCount.value ? 'Ver' : 'Adicionar',
  },
  {
    id: 'anamnesis',
    permission: 'anamneses.view',
    label: 'Anamneses',
    done: props.pendingAnamneses.length === 0,
    detail: props.pendingAnamneses.length
      ? `${props.pendingAnamneses.length} aguardando resposta`
      : props.answeredAnamneses.length ? 'Nenhuma pendente' : 'Nenhuma aplicada',
    action: props.pendingAnamneses.length && !props.disabled && can('anamneses.edit') ? 'Responder' : null,
  },
])
const steps = computed(() => allSteps.value.filter((step) => can(step.permission)))
const doneCount = computed(() => steps.value.filter((step) => step.done).length)

const anamneses = computed(() => [
  ...props.pendingAnamneses.map((item) => ({ item, pending: true, date: item.createdAt })),
  ...props.answeredAnamneses.map((item) => ({ item, pending: false, date: item.updatedAt })),
])

function anamnesisName(anamnesis) {
  return anamnesis?.template?.name || anamnesis?.templateName || anamnesis?.template?.title || 'Anamnese sem título'
}

function runStep(step) {
  if (step.id === 'anamnesis') {
    const first = props.pendingAnamneses[0]
    if (first) emit('open-anamnesis', first, true)
    return
  }
  emit('navigate', step.id)
}
</script>

<template>
  <div class="overview">
    <section class="ov-card patient-strip" aria-label="Dados do paciente">
      <div class="strip-identity">
        <div class="strip-avatar" aria-hidden="true">{{ patient.name?.charAt(0) || 'P' }}</div>
        <div class="strip-name">
          <strong>{{ patient.name }}</strong>
          <span>{{ identityLine }}</span>
        </div>
      </div>
      <div class="strip-divider" aria-hidden="true"></div>
      <dl class="strip-contacts">
        <div>
          <dt>Telefone</dt>
          <dd><PatientPhoneDisplay v-if="patient.phone" :phone="patient.phone" :show-flag="false" :country-code="patient.countryCode" /><span v-else>Não informado</span></dd>
        </div>
        <div>
          <dt>E-mail</dt>
          <dd class="truncate" :title="patient.email">{{ patient.email || 'Não informado' }}</dd>
        </div>
        <div>
          <dt>CPF</dt>
          <dd class="tabular">{{ patient.cpf ? formatCpf(patient.cpf) : 'Não informado' }}</dd>
        </div>
      </dl>
      <div class="strip-divider" aria-hidden="true"></div>
      <dl class="strip-stats">
        <div><dt>Paciente desde</dt><dd class="tabular">{{ monthYear(patient.createdAt) }}</dd></div>
        <div><dt>Consultas</dt><dd class="tabular">{{ stats.completedCount }} realizada{{ stats.completedCount === 1 ? '' : 's' }}</dd></div>
        <div><dt>Faltas</dt><dd class="tabular" :class="{ 'is-warn': stats.noShowCount > 0 }">{{ stats.noShowCount }}</dd></div>
      </dl>
      <AppButton v-if="can('pacientes.view')" variant="outline" size="sm" class="ov-profile-btn" @click="emit('open-profile')">Ver perfil<ExternalLink :size="14" aria-hidden="true" /></AppButton>
    </section>

    <div class="ov-grid" :class="{ 'ov-grid--two': columnCount === 2 }">
      <div v-if="showLeftColumn" class="ov-column">
        <section v-if="appointment.notes" class="ov-card observation">
          <h2><Calendar :size="16" aria-hidden="true" />Observação do atendimento</h2>
          <p>{{ appointment.notes }}</p>
          <span v-if="appointment.createdAt">Registrada no agendamento em {{ dateFmt(appointment.createdAt) }}</span>
        </section>

        <section v-if="showNotes" class="ov-card ov-fill">
          <header class="ov-card-header">
            <h2>Notas do paciente<span v-if="notes.length" class="count-pill">{{ summary?.hasMoreNotes ? `${notes.length}+` : notes.length }}</span></h2>
            <AppButton v-if="notes.length || can('pacientes.edit')" variant="outline" size="sm" @click="emit('open-notes')">
              <Plus v-if="!notes.length" :size="14" aria-hidden="true" />{{ notes.length ? 'Ver todas' : 'Adicionar nota' }}
            </AppButton>
          </header>
          <div class="ov-scroll notes-list">
            <PatientNoteCard v-for="note in notes" :key="note._id" :note="note" readonly :max-lines="4" />
            <p v-if="!notes.length" class="ov-empty">{{ can('pacientes.edit') ? 'Nenhuma nota sobre este paciente. Use as notas para lembretes que valem para todas as consultas.' : 'Nenhuma nota sobre este paciente.' }}</p>
          </div>
        </section>
      </div>

      <section v-if="showLast" class="ov-card ov-fill">
        <header class="ov-card-header">
          <h2>Última consulta</h2>
          <AppButton v-if="last" variant="ghost" size="sm" @click="emit('open-profile')">Ver histórico completo</AppButton>
        </header>
        <template v-if="last">
          <div class="last-facts">
            <div><span>Data</span><strong class="tabular">{{ dateFmt(last.startTime) }}</strong><span>{{ lastDaysAgo }}</span></div>
            <div><span>Tipo</span><strong>{{ last.type || 'Consulta' }}</strong><span>{{ last.isReturn ? 'Retorno' : 'Realizada' }}</span></div>
            <div>
              <span>Duração</span>
              <strong class="tabular">{{ last.durationMinutes ? `${last.durationMinutes} min` : 'Não medida' }}</strong>
              <span>{{ last.scheduledMinutes ? `previsto ${last.scheduledMinutes} min` : '' }}</span>
            </div>
          </div>
          <div v-if="last.procedures?.length" class="last-block">
            <span class="block-label">Procedimentos realizados</span>
            <div v-for="(procedure, index) in last.procedures" :key="index" class="procedure-row">
              <span>{{ procedure.name }}</span>
              <span class="tabular procedure-qty">{{ procedure.quantity }}{{ procedure.unitType ? ` ${procedure.unitType}` : '' }}</span>
            </div>
          </div>
          <div class="last-block ov-grow">
            <span class="block-label">Anotações do prontuário</span>
            <p v-if="last.recordExcerpt" class="excerpt">{{ last.recordExcerpt }}</p>
            <p v-else class="ov-empty">Nenhuma anotação foi escrita nesta consulta.</p>
          </div>
          <div v-if="showLastPhotos && lastPhotos.length" class="last-block">
            <div class="block-head">
              <span class="block-label">Fotos da última consulta · {{ last.photoCount }}</span>
              <AppButton variant="ghost" size="sm" @click="emit('navigate', 'images')">Fotos de hoje</AppButton>
            </div>
            <div class="photo-row">
              <img v-for="photo in lastPhotos" :key="photo._id" :src="photo.src" :alt="photo.tag" loading="lazy" decoding="async" />
            </div>
          </div>
        </template>
        <p v-else class="ov-empty ov-pad">Esta é a primeira consulta realizada deste paciente na clínica.</p>
      </section>

      <div class="ov-column">
        <section class="ov-card">
          <header class="ov-card-header">
            <h2>Esta consulta</h2>
            <span class="muted">{{ doneCount }} de {{ steps.length }} concluídas</span>
          </header>
          <ul class="steps">
            <li v-for="step in steps" :key="step.id">
              <span v-if="step.done" class="step-dot is-done" aria-label="Concluída"><Check :size="11" stroke-width="3" /></span>
              <span v-else class="step-dot is-pending" aria-label="Pendente"></span>
              <div class="step-text"><strong>{{ step.label }}</strong><span>{{ step.detail }}</span></div>
              <AppButton v-if="step.action" variant="ghost" size="sm" @click="runStep(step)">{{ step.action }}</AppButton>
            </li>
          </ul>
        </section>

        <section v-if="showAnamneses" class="ov-card ov-fill">
          <header class="ov-card-header">
            <h2>Anamneses</h2>
            <AppButton v-if="!disabled && can('anamneses.edit')" variant="outline" size="sm" @click="emit('apply-anamnesis')"><Send :size="14" aria-hidden="true" />Aplicar</AppButton>
          </header>
          <ul class="ov-scroll anamnesis-list">
            <li v-for="entry in anamneses" :key="entry.item._id">
              <div class="step-text">
                <strong>{{ anamnesisName(entry.item) }}</strong>
                <span>{{ entry.pending ? 'Enviada' : 'Respondida' }} em {{ dateFmt(entry.date) }}</span>
              </div>
              <AppButton v-if="entry.pending && !disabled && can('anamneses.edit')" variant="warning" size="sm" @click="emit('open-anamnesis', entry.item, true)">Responder</AppButton>
              <span v-else-if="entry.pending" class="status-pill">Pendente</span>
              <AppButton v-else variant="ghost" size="sm" @click="emit('open-anamnesis', entry.item, false)">Ver respostas</AppButton>
            </li>
            <li v-if="!anamneses.length" class="ov-empty">Nenhuma anamnese aplicada a este paciente.</li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overview {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--ds-slate-900);
  font-size: 14px;
}
.tabular { font-variant-numeric: tabular-nums; }
.truncate { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.muted { font-size: 13px; color: var(--ds-slate-500); }

.ov-card {
  background: var(--branco);
  border: 1px solid var(--ds-border);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.ov-fill { flex: 1; }
.ov-grow { flex: 1; min-height: 0; }
.ov-pad { padding: 16px 18px; }
.ov-scroll { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.ov-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--ds-border-subtle);
  flex-shrink: 0;
}
.ov-card-header h2 { margin: 0; font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
.ov-empty { margin: 0; color: var(--ds-slate-500); font-size: 13px; line-height: 1.5; }


/* Faixa do paciente */
.patient-strip { flex-direction: row; align-items: center; gap: 20px; padding: 16px 20px; flex-shrink: 0; }
.strip-identity { display: flex; align-items: center; gap: 14px; min-width: 0; flex: 0 0 auto; max-width: 340px; }
.strip-avatar {
  width: 52px; height: 52px; border-radius: 999px; background: var(--ds-indigo-50); color: var(--azul-principal); font-weight: 600; font-size: 20px;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.strip-name { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.strip-name strong { font-size: 17px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.strip-name span { font-size: 13px; color: var(--ds-slate-500); white-space: nowrap; }
.strip-divider { width: 1px; align-self: stretch; background: var(--ds-border-subtle); }
.strip-contacts, .strip-stats { margin: 0; display: flex; gap: 28px; min-width: 0; }
.strip-contacts { flex: 1 1 auto; min-width: 280px; display: grid; grid-template-columns: auto minmax(60px, 1fr) auto; gap: 20px; }
.strip-contacts dd, .strip-contacts dt { white-space: nowrap; }
.strip-stats { gap: 20px; }
.strip-contacts > div, .strip-stats > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.strip-stats { flex-shrink: 0; }
dt { font-size: 12px; color: var(--ds-slate-500); }
dd { margin: 0; font-weight: 500; }
.strip-stats dd { font-weight: 600; }
dd.is-warn { color: var(--ds-amber-700); }

/* Grade de 3 colunas */
.ov-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 16px;
}
@media (min-width: 1280px) {
  .ov-grid--two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
}
.ov-column { display: flex; flex-direction: column; gap: 16px; min-height: 0; }

.observation { background: var(--ds-indigo-50); border-color: var(--ds-brand-200); padding: 16px 18px; gap: 8px; flex-shrink: 0; }
.observation h2 { margin: 0; font-size: 14px; font-weight: 600; color: var(--ds-brand-700); display: flex; align-items: center; gap: 8px; }
.observation p { margin: 0; line-height: 1.55; white-space: pre-line; }
.observation span { font-size: 12px; color: var(--ds-brand-400); }

.count-pill { font-size: 12px; font-weight: 600; color: var(--ds-amber-800); background: var(--ds-amber-100); border-radius: 999px; padding: 1px 8px; }
.notes-list { padding: 14px; display: flex; flex-direction: column; gap: 10px; }

.last-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-bottom: 1px solid var(--ds-border-subtle); flex-shrink: 0; }
.last-facts > div { padding: 12px 18px; display: flex; flex-direction: column; gap: 2px; }
.last-facts > div + div { border-left: 1px solid var(--ds-border-subtle); }
.last-facts span { font-size: 12px; color: var(--ds-slate-500); }
.last-facts strong { font-weight: 600; }
.last-block { padding: 14px 18px; display: flex; flex-direction: column; gap: 8px; border-bottom: 1px solid var(--ds-border-subtle); }
.last-block:last-child { border-bottom: none; }
.block-label { font-size: 12px; font-weight: 600; color: var(--ds-slate-500); }
.block-head { display: flex; justify-content: space-between; align-items: center; }
.procedure-row { display: flex; justify-content: space-between; gap: 12px; color: var(--ds-slate-700); font-weight: 500; }
.excerpt { margin: 0; color: var(--ds-slate-700); line-height: 1.55; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; }
.photo-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.photo-row img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; border-radius: 8px; background: var(--ds-surface-muted); }

.steps, .anamnesis-list { list-style: none; margin: 0; padding: 0 18px; }
.steps li, .anamnesis-list li { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--ds-surface-muted); }
.steps li:last-child, .anamnesis-list li:last-child { border-bottom: none; }
.anamnesis-list li.ov-empty { display: block; padding: 14px 0; }
.step-dot { width: 18px; height: 18px; border-radius: 999px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; box-sizing: border-box; }
.step-dot.is-done { background: var(--ds-emerald-500); color: var(--branco); }
.step-dot.is-pending { border: 2px solid var(--ds-amber-500); }
.step-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.step-text strong { font-weight: 500; color: var(--ds-slate-900); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.step-text span { font-size: 12px; color: var(--ds-slate-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.status-pill { font-size: 12px; font-weight: 600; color: var(--ds-amber-700); background: var(--ds-amber-50); padding: 3px 10px; border-radius: 999px; flex-shrink: 0; }

/* Telas menores: as colunas empilham e a página rola. */
@media (max-width: 1279px) {
  .overview { flex: none; }
  .patient-strip { flex-wrap: wrap; }
  .strip-divider { display: none; }
  .strip-contacts { flex-basis: 100%; order: 3; row-gap: 10px; min-width: 0; }
  .strip-stats { order: 4; }
  .ov-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .ov-grid > .ov-card { grid-column: span 2; grid-row: 2; }
  .ov-fill { min-height: 240px; }
}
@media (max-width: 768px) {
  .patient-strip { gap: 14px; padding: 14px 16px; }
  .strip-contacts, .strip-stats { gap: 18px; }
  .strip-contacts { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .ov-profile-btn { order: 5; width: 100%; }
  .ov-grid { grid-template-columns: minmax(0, 1fr); }
  .ov-grid > .ov-card { grid-column: auto; grid-row: auto; }
  .last-facts > div { padding: 10px 12px; }
}
.procedure-qty { white-space: nowrap; flex-shrink: 0; }
</style>

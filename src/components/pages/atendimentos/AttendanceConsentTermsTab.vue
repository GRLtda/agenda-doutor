<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { usePermissions } from '@/composables/usePermissions'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { getConsentTermOptions, renewConsentTermLink } from '@/api/consent-terms'
import { buildTermRow, buildTermSuggestion } from '@/utils/attendanceTabs'
import { parseApiError } from '@/utils/apiError'
import { useToast } from 'vue-toastification'
import { FileSignature, Plus, Copy, Eye, Download, RefreshCw, Tablet, MessageCircle, Link2, CheckCircle2, Sparkles } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AssignConsentTermModal from '@/components/pages/pacientes/modals/AssignConsentTermModal.vue'
import ViewConsentTermModal from '@/components/pages/pacientes/modals/ViewConsentTermModal.vue'
import ConsentSignOverlay from '@/components/pages/pacientes/modals/ConsentSignOverlay.vue'

// Aba Termos do atendimento. Regras de exibição em utils/attendanceTabs.js;
// documentação em docs/atendimento.md#aba-termos.
const props = defineProps({
  patientId: { type: String, required: true },
  appointmentId: { type: String, required: true },
  disabled: { type: Boolean, default: false },
})

// Aplicar, assinar aqui, copiar e renovar link exigem termos.edit (docs/permissoes.md).
const { can } = usePermissions()
const canManage = computed(() => !props.disabled && can('termos.edit'))

const store = useConsentTermsStore()
const toast = useToast()

// Relógio de 1 minuto: um link pode vencer com a aba aberta.
const now = ref(Date.now())
let clock = null
onMounted(() => { clock = setInterval(() => { now.value = Date.now() }, 60000) })
onBeforeUnmount(() => clearInterval(clock))

const rows = computed(() => store.appointmentTerms.map((t) => buildTermRow(t, now.value)))
const isLoading = computed(() => store.isLoading && !rows.value.length)

const options = ref([])
async function loadOptions() {
  try {
    const { data } = await getConsentTermOptions(props.patientId, props.appointmentId)
    options.value = data?.templates || []
  } catch {
    // Sem as opções o aviso de sugeridos não aparece; a lista de termos segue normal.
    options.value = []
  }
}
const suggestion = computed(() => buildTermSuggestion(options.value, rows.value))

function refresh({ keep = true } = {}) {
  store.fetchTermsForAppointment(props.appointmentId, { keep })
  loadOptions()
}
watch(() => props.appointmentId, (id) => { if (id) refresh({ keep: false }) }, { immediate: true })

const subtitle = computed(() => {
  if (!rows.value.length) return 'Nenhum termo aplicado ainda'
  const signed = rows.value.filter((r) => r.state === 'signed').length
  const waiting = rows.value.filter((r) => r.state === 'opened' || r.state === 'waiting').length
  return `${signed} de ${rows.value.length} ${rows.value.length === 1 ? 'assinado' : 'assinados'} · ${waiting} aguardando a paciente`
})

// Cores das etapas do andamento (tokens do Design System; vencido fica cinza).
const doneColor = (row) => (row.state === 'expired' ? 'var(--ds-slate-300)' : 'var(--ds-emerald-500)')
function lineColor(row, index) {
  const next = row.steps[index + 1]
  return next?.done ? doneColor(row) : 'var(--ds-slate-200)'
}
function dotStyle(row, step) {
  return step.done ? { background: doneColor(row) } : null
}

// ─── Ações ─────────────────────────────────────────────────────────────────────
const assignOpen = ref(false)
const assignTemplateId = ref(null)
const viewingTermId = ref(null)
const signingToken = ref(null)
const renewingId = ref(null)

function openAssign(templateId = null) {
  assignTemplateId.value = templateId
  assignOpen.value = true
}
function closeAssign() {
  assignOpen.value = false
  refresh()
}

async function copyLink(row) {
  const link = `${window.location.origin}/termo/${row.token}`
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(link)
    } else {
      const area = document.createElement('textarea')
      area.value = link
      area.style.position = 'fixed'
      area.style.left = '-9999px'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(area)
      if (!ok) throw new Error('copy')
    }
    toast.info('Link copiado.')
  } catch {
    toast.error('Não foi possível copiar o link. Abra "Assinar aqui" ou gere um novo link.')
  }
}

function onSigned() {
  signingToken.value = null
  toast.success('Termo assinado.')
  refresh()
}

async function renewLink(row) {
  renewingId.value = row.id
  try {
    const { data } = await renewConsentTermLink(props.patientId, row.id)
    const until = data?.expiresAt ? new Date(data.expiresAt).toLocaleDateString('pt-BR') : null
    toast.success(until ? `Novo link gerado. Vale até ${until}.` : 'Novo link gerado.')
    refresh()
  } catch (error) {
    const e = parseApiError(error)
    toast.error(e.message || 'Não foi possível gerar o novo link. Tente de novo.')
    if (e.code === 'CONSENT_TERM_ALREADY_SIGNED' || e.code === 'CONSENT_TERM_NOT_FOUND') refresh()
  } finally {
    renewingId.value = null
  }
}

function downloadPdf(row) {
  store.downloadPdf(props.patientId, row.id, row.name)
}
</script>

<template>
  <div class="ct">
    <div class="ct-head">
      <div class="ct-head-text">
        <h1>Termos de consentimento</h1>
        <p>{{ subtitle }}</p>
      </div>
      <div v-if="canManage" class="ct-actions">
        <AppButton variant="primary" @click="openAssign()"><Plus :size="16" />Aplicar termo</AppButton>
      </div>
    </div>

    <div v-if="suggestion && !isLoading" class="ct-suggest" :class="suggestion.kind === 'covered' ? 'is-covered' : 'is-missing'">
      <template v-if="suggestion.kind === 'covered'">
        <CheckCircle2 :size="18" class="ct-suggest-icon" />
        <span class="ct-suggest-text">{{ suggestion.text }}</span>
      </template>
      <template v-else>
        <Sparkles :size="18" class="ct-suggest-icon" />
        <span class="ct-suggest-text"><strong>{{ suggestion.title }}</strong> {{ suggestion.text }}</span>
        <AppButton v-if="canManage" variant="outline" size="sm" @click="openAssign(suggestion.templateId)">Aplicar</AppButton>
      </template>
    </div>

    <div v-if="isLoading" class="ct-loading" aria-label="Carregando termos"><span class="ct-spinner"></span></div>

    <template v-else-if="rows.length">
      <!-- Tabela (computador) -->
      <div class="ct-table">
        <div class="ct-grid ct-thead">
          <span>Termo</span><span>Como assina</span><span>Andamento</span><span>Validade</span><span class="ta-right">Ações</span>
        </div>
        <div v-for="t in rows" :key="t.id" class="ct-grid ct-row">
          <span class="ct-name-cell">
            <span class="ct-icon" :class="`is-${t.state}`"><FileSignature :size="18" /></span>
            <span class="ct-name-text"><strong>{{ t.name }}</strong><span class="ct-pill" :class="`is-${t.state}`">{{ t.status }}</span></span>
          </span>
          <span class="ct-channel">
            <Tablet v-if="t.channelKind === 'device'" :size="15" />
            <MessageCircle v-else-if="t.channelKind === 'whatsapp'" :size="15" />
            <Link2 v-else :size="15" />
            {{ t.channel }}
          </span>
          <span class="ct-steps">
            <span v-for="(e, i) in t.steps" :key="e.id" class="ct-step">
              <span class="ct-step-body">
                <span class="ct-step-head"><span class="ct-dot" :class="{ 'is-done': e.done }" :style="dotStyle(t, e)"></span><span class="ct-step-label" :class="{ 'is-done': e.done }">{{ e.label }}</span></span>
                <span class="ct-step-time">{{ e.time }}</span>
              </span>
              <span v-if="i < t.steps.length - 1" class="ct-line" :style="{ background: lineColor(t, i) }"></span>
            </span>
          </span>
          <span class="ct-valid" :class="{ 'is-expired': t.state === 'expired' }">{{ t.valid }}</span>
          <span class="ct-row-actions">
            <template v-if="t.state === 'opened' || t.state === 'waiting'">
              <AppButton v-if="canManage" variant="outline" size="sm" :disabled="!t.token" @click="copyLink(t)"><Copy :size="14" />Copiar link</AppButton>
              <AppButton v-if="canManage" variant="secondary" size="sm" :disabled="!t.token" @click="signingToken = t.token"><Tablet :size="14" />Assinar aqui</AppButton>
            </template>
            <template v-else-if="t.state === 'signed'">
              <AppButton variant="outline" size="sm" @click="viewingTermId = t.id"><Eye :size="14" />Ver assinado</AppButton>
              <AppButton variant="outline" size="sm" aria-label="Baixar PDF" title="Baixar PDF" @click="downloadPdf(t)"><Download :size="14" /></AppButton>
            </template>
            <AppButton v-else-if="canManage" variant="secondary" size="sm" :disabled="renewingId === t.id" @click="renewLink(t)">
              <RefreshCw :size="14" :class="{ 'ct-spin': renewingId === t.id }" />{{ renewingId === t.id ? 'Gerando…' : 'Gerar novo link' }}
            </AppButton>
          </span>
        </div>
      </div>

      <!-- Cartões (celular) -->
      <div class="ct-cards">
        <div v-for="t in rows" :key="t.id" class="ct-card">
          <div class="ct-card-top">
            <span class="ct-icon" :class="`is-${t.state}`"><FileSignature :size="18" /></span>
            <span class="ct-card-name"><strong>{{ t.name }}</strong><span>{{ t.channel }} · {{ t.valid }}</span></span>
            <span class="ct-pill" :class="`is-${t.state}`">{{ t.status }}</span>
          </div>
          <div class="ct-steps is-compact">
            <span v-for="(e, i) in t.steps" :key="e.id" class="ct-step">
              <span class="ct-step-body">
                <span class="ct-step-head"><span class="ct-dot" :class="{ 'is-done': e.done }" :style="dotStyle(t, e)"></span><span class="ct-step-label" :class="{ 'is-done': e.done }">{{ e.label }}</span></span>
                <span class="ct-step-time">{{ e.time }}</span>
              </span>
              <span v-if="i < t.steps.length - 1" class="ct-line" :style="{ background: lineColor(t, i) }"></span>
            </span>
          </div>
          <div v-if="canManage && (t.state === 'opened' || t.state === 'waiting')" class="ct-card-actions" :class="{ 'is-single': !canManage }">
            <AppButton v-if="canManage" class="ct-block" variant="outline" :disabled="!t.token" @click="copyLink(t)"><Copy :size="15" />Copiar link</AppButton>
            <AppButton v-if="canManage" class="ct-block" variant="secondary" :disabled="!t.token" @click="signingToken = t.token"><Tablet :size="15" />Assinar aqui</AppButton>
          </div>
          <div v-else-if="t.state === 'signed'" class="ct-card-actions">
            <AppButton class="ct-block" variant="outline" @click="viewingTermId = t.id"><Eye :size="15" />Ver termo assinado</AppButton>
            <AppButton class="ct-block" variant="outline" @click="downloadPdf(t)"><Download :size="15" />Baixar PDF</AppButton>
          </div>
          <AppButton v-else-if="canManage" class="ct-block" variant="secondary" :disabled="renewingId === t.id" @click="renewLink(t)">
            <RefreshCw :size="15" :class="{ 'ct-spin': renewingId === t.id }" />{{ renewingId === t.id ? 'Gerando…' : 'Gerar novo link' }}
          </AppButton>
        </div>
      </div>
    </template>

    <div v-else class="ct-empty">
      <span class="ct-empty-icon"><FileSignature :size="26" /></span>
      <strong>Nenhum termo neste atendimento</strong>
      <p>{{ canManage ? 'Aplique o termo antes do procedimento. A paciente pode assinar neste aparelho, pelo WhatsApp ou por um link.' : 'Os termos aplicados neste atendimento aparecerão aqui.' }}</p>
      <AppButton v-if="canManage" variant="primary" @click="openAssign()"><Plus :size="16" />Aplicar termo</AppButton>
    </div>

    <AssignConsentTermModal
      v-if="assignOpen"
      :patient-id="patientId"
      :appointment-id="appointmentId"
      :initial-template-id="assignTemplateId"
      @close="closeAssign"
    />
    <ViewConsentTermModal v-if="viewingTermId" :patient-id="patientId" :term-id="viewingTermId" @close="viewingTermId = null" />
    <ConsentSignOverlay v-if="signingToken" :token="signingToken" @signed="onSigned" @close="signingToken = null" />
  </div>
</template>

<style scoped>
.ct { display: flex; flex-direction: column; gap: 16px; width: 100%; color: var(--ds-slate-900); font-size: 14px; animation: ct-in 240ms ease-out both; }
@keyframes ct-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

.ct-head { display: flex; gap: 12px; align-items: flex-end; justify-content: space-between; }
.ct-head-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ct-head h1 { margin: 0; font-size: 20px; font-weight: 600; color: var(--ds-slate-900); }
.ct-head p { margin: 0; color: var(--ds-slate-500); }
.ct-actions { display: flex; gap: 8px; }


.ct-suggest { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; }
.ct-suggest.is-covered { background: var(--ds-green-50); border: 1px solid var(--ds-green-200); color: var(--ds-green-900); }
.ct-suggest.is-missing { background: var(--ds-brand-50); border: 1px solid var(--ds-brand-100); color: var(--ds-blue-900); }
.ct-suggest-icon { flex-shrink: 0; }
.is-covered .ct-suggest-icon { color: var(--ds-emerald-700); }
.is-missing .ct-suggest-icon { color: var(--azul-principal); }
.ct-suggest-text { flex: 1; min-width: 0; line-height: 1.45; }
.ct-suggest-text strong { font-weight: 600; }

.ct-loading { display: flex; justify-content: center; padding: 48px 0; }
.ct-spinner { width: 28px; height: 28px; border: 3px solid var(--azul-principal); border-bottom-color: transparent; border-radius: 50%; animation: ct-rot 1s linear infinite; }
.ct-spin { animation: ct-rot 1s linear infinite; }
@keyframes ct-rot { to { transform: rotate(360deg); } }

.ct-table { border: 1px solid var(--ds-border); border-radius: 14px; background: var(--branco); overflow: hidden; }
.ct-grid { display: grid; grid-template-columns: minmax(0, 2fr) 140px minmax(0, 1.8fr) 130px 250px; gap: 12px; }
.ct-thead { padding: 10px 16px; background: var(--ds-surface-subtle); border-bottom: 1px solid var(--ds-border-subtle); font-size: 12px; font-weight: 600; color: var(--ds-slate-500); }
.ta-right { text-align: right; }
.ct-row { align-items: center; padding: 14px 16px; border-top: 1px solid var(--ds-border-subtle); }
.ct-name-cell { display: flex; align-items: center; gap: 12px; min-width: 0; }
.ct-icon { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ct-name-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ct-name-text strong { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ct-pill { align-self: flex-start; font-size: 12px; font-weight: 600; border-radius: 999px; padding: 2px 8px; white-space: nowrap; }
.is-signed.ct-pill, .is-signed.ct-icon { background: var(--ds-emerald-50); color: var(--ds-emerald-700); }
.is-opened.ct-pill, .is-opened.ct-icon { background: var(--ds-indigo-50); color: var(--ds-brand-700); }
.is-waiting.ct-pill, .is-waiting.ct-icon { background: var(--ds-amber-50); color: var(--ds-amber-700); }
.is-expired.ct-pill, .is-expired.ct-icon { background: var(--ds-slate-100); color: var(--ds-slate-500); }
.ct-channel { display: flex; align-items: center; gap: 6px; color: var(--ds-slate-700); font-size: 13px; }
.ct-channel svg { color: var(--ds-slate-500); flex-shrink: 0; }

.ct-steps { display: flex; align-items: center; min-width: 0; }
.ct-step { display: flex; align-items: center; flex: 1; min-width: 0; }
.ct-step:last-child { flex: 0 0 auto; }
.ct-step-body { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-width: 0; }
.ct-step-head { display: flex; align-items: center; gap: 6px; }
.ct-dot { width: 10px; height: 10px; border-radius: 999px; flex-shrink: 0; box-sizing: border-box; border: 2px solid var(--ds-slate-300); background: var(--branco); }
.ct-dot.is-done { border: none; }
.ct-step-label { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--ds-slate-400); }
.ct-step-label.is-done { color: var(--ds-slate-900); font-weight: 500; }
.ct-step-time { font-size: 12px; color: var(--ds-slate-400); padding-left: 16px; font-variant-numeric: tabular-nums; }
.ct-line { flex: 1; height: 2px; min-width: 12px; margin: 0 8px 14px; border-radius: 2px; }
.ct-valid { font-size: 13px; color: var(--ds-slate-500); }
.ct-valid.is-expired { color: var(--ds-red-700); }

.ct-row-actions { display: flex; justify-content: flex-end; gap: 6px; }

.ct-cards { display: none; flex-direction: column; gap: 10px; }
.ct-card { border: 1px solid var(--ds-border); border-radius: 14px; background: var(--branco); padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.ct-card-top { display: flex; align-items: flex-start; gap: 10px; }
.ct-card-name { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ct-card-name strong { font-weight: 600; }
.ct-card-name span { font-size: 12px; color: var(--ds-slate-500); }
.ct-steps.is-compact .ct-step-body { gap: 2px; }
.ct-steps.is-compact .ct-step-head { gap: 5px; }
.ct-steps.is-compact .ct-step-time { font-size: 11px; padding-left: 15px; }
.ct-block { width: 100%; }
.ct-card-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.ct-card-actions.is-single { grid-template-columns: 1fr; }

.ct-empty { border: 1px dashed var(--ds-slate-200); border-radius: 16px; background: var(--branco); padding: 48px 24px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; }
.ct-empty-icon { width: 56px; height: 56px; border-radius: 16px; background: var(--ds-indigo-50); color: var(--azul-principal); display: flex; align-items: center; justify-content: center; }
.ct-empty strong { font-size: 16px; font-weight: 600; }
.ct-empty p { margin: 0; max-width: 420px; color: var(--ds-slate-500); line-height: 1.55; }

@media (max-width: 1180px) {
  .ct-grid { grid-template-columns: minmax(0, 1.6fr) 120px minmax(0, 1.8fr) 120px 240px; gap: 10px; }
}

@media (max-width: 960px) {
  .ct-table { display: none; }
  .ct-cards { display: flex; }
}

@media (max-width: 768px) {
  .ct-head { flex-direction: column; align-items: stretch; }
  .ct-actions { flex-direction: column-reverse; }
}

@media (prefers-reduced-motion: reduce) {
  .ct, .ct-spin, .ct-spinner { animation: none; }
}
</style>

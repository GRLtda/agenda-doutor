<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { getConsentTermOptions, renewConsentTermLink } from '@/api/consent-terms'
import { buildTermRow, buildTermSuggestion } from '@/utils/attendanceTabs'
import { parseApiError } from '@/utils/apiError'
import { useToast } from 'vue-toastification'
import { FileSignature, Plus, Copy, Eye, Download, RefreshCw, Tablet, MessageCircle, Link2, CheckCircle2, Sparkles } from 'lucide-vue-next'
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

const STEP_COLOR = { expired: '#cbd5e1' }
function lineColor(row, index) {
  const next = row.steps[index + 1]
  return next?.done ? (STEP_COLOR[row.state] || '#10b981') : '#e6eaf0'
}
function dotStyle(row, step) {
  return step.done ? { background: STEP_COLOR[row.state] || '#10b981' } : null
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
      <div v-if="!disabled" class="ct-actions">
        <button type="button" class="ct-btn ct-btn-primary" @click="openAssign()"><Plus :size="16" />Aplicar termo</button>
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
        <button v-if="!disabled" type="button" class="ct-suggest-btn" @click="openAssign(suggestion.templateId)">Aplicar</button>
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
              <button type="button" class="ct-mini ct-mini-outline" :disabled="!t.token" @click="copyLink(t)"><Copy :size="14" />Copiar link</button>
              <button v-if="!disabled" type="button" class="ct-mini ct-mini-soft" :disabled="!t.token" @click="signingToken = t.token"><Tablet :size="14" />Assinar aqui</button>
            </template>
            <template v-else-if="t.state === 'signed'">
              <button type="button" class="ct-mini ct-mini-outline" @click="viewingTermId = t.id"><Eye :size="14" />Ver assinado</button>
              <button type="button" class="ct-mini ct-mini-outline ct-mini-icon" aria-label="Baixar PDF" title="Baixar PDF" @click="downloadPdf(t)"><Download :size="14" /></button>
            </template>
            <button v-else-if="!disabled" type="button" class="ct-mini ct-mini-soft" :disabled="renewingId === t.id" @click="renewLink(t)">
              <RefreshCw :size="14" :class="{ 'ct-spin': renewingId === t.id }" />{{ renewingId === t.id ? 'Gerando…' : 'Gerar novo link' }}
            </button>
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
          <div v-if="t.state === 'opened' || t.state === 'waiting'" class="ct-card-actions" :class="{ 'is-single': disabled }">
            <button type="button" class="ct-btn ct-btn-outline" :disabled="!t.token" @click="copyLink(t)"><Copy :size="15" />Copiar link</button>
            <button v-if="!disabled" type="button" class="ct-btn ct-btn-soft" :disabled="!t.token" @click="signingToken = t.token"><Tablet :size="15" />Assinar aqui</button>
          </div>
          <div v-else-if="t.state === 'signed'" class="ct-card-actions">
            <button type="button" class="ct-btn ct-btn-outline" @click="viewingTermId = t.id"><Eye :size="15" />Ver termo assinado</button>
            <button type="button" class="ct-btn ct-btn-outline" @click="downloadPdf(t)"><Download :size="15" />Baixar PDF</button>
          </div>
          <button v-else-if="!disabled" type="button" class="ct-btn ct-btn-soft" :disabled="renewingId === t.id" @click="renewLink(t)">
            <RefreshCw :size="15" :class="{ 'ct-spin': renewingId === t.id }" />{{ renewingId === t.id ? 'Gerando…' : 'Gerar novo link' }}
          </button>
        </div>
      </div>
    </template>

    <div v-else class="ct-empty">
      <span class="ct-empty-icon"><FileSignature :size="26" /></span>
      <strong>Nenhum termo neste atendimento</strong>
      <p>Aplique o termo antes do procedimento. A paciente pode assinar neste aparelho, pelo WhatsApp ou por um link.</p>
      <button v-if="!disabled" type="button" class="ct-btn ct-btn-primary" @click="openAssign()"><Plus :size="16" />Aplicar termo</button>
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
.ct { display: flex; flex-direction: column; gap: 16px; max-width: 1120px; width: 100%; margin: 0 auto; color: #0f172a; font-size: 14px; animation: ct-in 240ms ease-out both; }
@keyframes ct-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

.ct-head { display: flex; gap: 12px; align-items: flex-end; justify-content: space-between; }
.ct-head-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ct-head h1 { margin: 0; font-size: 20px; font-weight: 600; color: #0f172a; }
.ct-head p { margin: 0; color: #64748b; }
.ct-actions { display: flex; gap: 8px; }

.ct-btn { height: 40px; padding: 0 14px; border-radius: 10px; font: inherit; font-size: 14px; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap; }
.ct-btn:disabled, .ct-mini:disabled { opacity: 0.6; cursor: default; }
.ct-btn-primary { padding: 0 16px; gap: 8px; border: none; background: linear-gradient(180deg, #1a6bff, #0057ff); color: #fff; font-weight: 600; }
.ct-btn-outline { border: 1px solid #e5e7eb; background: #fff; color: #334155; font-weight: 500; }
.ct-btn-soft { border: none; background: #eef2ff; color: #0046cc; font-weight: 600; }
.ct-btn-outline:hover:not(:disabled), .ct-mini-outline:hover:not(:disabled) { background: #f3f5f8; }
.ct-btn-soft:hover:not(:disabled), .ct-mini-soft:hover:not(:disabled) { background: #e0e7ff; }
button:focus-visible { outline: 2px solid #0057ff; outline-offset: 2px; }

.ct-suggest { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; }
.ct-suggest.is-covered { background: #f0fdf4; border: 1px solid #bbf7d0; color: #14532d; }
.ct-suggest.is-missing { background: #f5f8ff; border: 1px solid #dbe6ff; color: #1e3a8a; }
.ct-suggest-icon { flex-shrink: 0; }
.is-covered .ct-suggest-icon { color: #047857; }
.is-missing .ct-suggest-icon { color: #0057ff; }
.ct-suggest-text { flex: 1; min-width: 0; line-height: 1.45; }
.ct-suggest-text strong { font-weight: 600; }
.ct-suggest-btn { height: 32px; padding: 0 12px; border: 1px solid #c7d7fe; border-radius: 8px; background: #fff; color: #0046cc; font: inherit; font-weight: 600; font-size: 13px; cursor: pointer; white-space: nowrap; }
.ct-suggest-btn:hover { background: #f3f5f8; }

.ct-loading { display: flex; justify-content: center; padding: 48px 0; }
.ct-spinner { width: 28px; height: 28px; border: 3px solid #0057ff; border-bottom-color: transparent; border-radius: 50%; animation: ct-rot 1s linear infinite; }
.ct-spin { animation: ct-rot 1s linear infinite; }
@keyframes ct-rot { to { transform: rotate(360deg); } }

.ct-table { border: 1px solid #e6eaf0; border-radius: 14px; background: #fff; overflow: hidden; }
.ct-grid { display: grid; grid-template-columns: minmax(0, 2fr) 140px minmax(0, 1.8fr) 130px 250px; gap: 12px; }
.ct-thead { padding: 10px 16px; background: #f9fafc; border-bottom: 1px solid #eef1f5; font-size: 12px; font-weight: 600; color: #64748b; }
.ta-right { text-align: right; }
.ct-row { align-items: center; padding: 14px 16px; border-top: 1px solid #eef1f5; }
.ct-name-cell { display: flex; align-items: center; gap: 12px; min-width: 0; }
.ct-icon { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ct-name-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ct-name-text strong { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ct-pill { align-self: flex-start; font-size: 12px; font-weight: 600; border-radius: 999px; padding: 2px 8px; white-space: nowrap; }
.is-signed.ct-pill, .is-signed.ct-icon { background: #ecfdf5; color: #047857; }
.is-opened.ct-pill, .is-opened.ct-icon { background: #eef2ff; color: #0046cc; }
.is-waiting.ct-pill, .is-waiting.ct-icon { background: #fffbeb; color: #b45309; }
.is-expired.ct-pill, .is-expired.ct-icon { background: #f1f5f9; color: #64748b; }
.ct-channel { display: flex; align-items: center; gap: 6px; color: #334155; font-size: 13px; }
.ct-channel svg { color: #64748b; flex-shrink: 0; }

.ct-steps { display: flex; align-items: center; min-width: 0; }
.ct-step { display: flex; align-items: center; flex: 1; min-width: 0; }
.ct-step:last-child { flex: 0 0 auto; }
.ct-step-body { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-width: 0; }
.ct-step-head { display: flex; align-items: center; gap: 6px; }
.ct-dot { width: 10px; height: 10px; border-radius: 999px; flex-shrink: 0; box-sizing: border-box; border: 2px solid #cbd5e1; background: #fff; }
.ct-dot.is-done { border: none; }
.ct-step-label { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #94a3b8; }
.ct-step-label.is-done { color: #0f172a; font-weight: 500; }
.ct-step-time { font-size: 12px; color: #94a3b8; padding-left: 16px; font-variant-numeric: tabular-nums; }
.ct-line { flex: 1; height: 2px; min-width: 12px; margin: 0 8px 14px; border-radius: 2px; }
.ct-valid { font-size: 13px; color: #64748b; }
.ct-valid.is-expired { color: #b91c1c; }

.ct-row-actions { display: flex; justify-content: flex-end; gap: 6px; }
.ct-mini { height: 34px; padding: 0 10px; border-radius: 8px; font: inherit; font-size: 13px; display: flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap; }
.ct-mini-outline { border: 1px solid #e5e7eb; background: #fff; color: #334155; font-weight: 500; }
.ct-mini-soft { border: none; background: #eef2ff; color: #0046cc; font-weight: 600; }
.ct-mini-icon { width: 34px; padding: 0; justify-content: center; }

.ct-cards { display: none; flex-direction: column; gap: 10px; }
.ct-card { border: 1px solid #e6eaf0; border-radius: 14px; background: #fff; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.ct-card-top { display: flex; align-items: flex-start; gap: 10px; }
.ct-card-name { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ct-card-name strong { font-weight: 600; }
.ct-card-name span { font-size: 12px; color: #64748b; }
.ct-steps.is-compact .ct-step-body { gap: 2px; }
.ct-steps.is-compact .ct-step-head { gap: 5px; }
.ct-steps.is-compact .ct-step-time { font-size: 11px; padding-left: 15px; }
.ct-card-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.ct-card-actions.is-single { grid-template-columns: 1fr; }

.ct-empty { border: 1px dashed #d8dee8; border-radius: 16px; background: #fff; padding: 48px 24px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; }
.ct-empty-icon { width: 56px; height: 56px; border-radius: 16px; background: #eef2ff; color: #0057ff; display: flex; align-items: center; justify-content: center; }
.ct-empty strong { font-size: 16px; font-weight: 600; }
.ct-empty p { margin: 0; max-width: 420px; color: #64748b; line-height: 1.55; }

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

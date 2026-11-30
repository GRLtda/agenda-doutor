<script setup>
// "Aplicar termo de consentimento", fiel à página "Aplicar termo" do artefato
// "Atendimento do médico — Redesenho". Contrato de erros CONSENT_* da API.
// Documentação: docs/atendimento.md#aplicar-termo
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertCircle, Check, ChevronDown, Copy, Eye, FileSignature, FileText, Link2,
  LoaderCircle, MessageCircle, Plus, RotateCcw, Search, Send, Tablet, X,
} from 'lucide-vue-next'
import SideDrawer from '@/components/global/SideDrawer.vue'
import ConsentSignOverlay from './ConsentSignOverlay.vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { useCrmStore } from '@/stores/crm'
import { getConsentTermOptions, getConsentTermStatus, previewConsentTerm } from '@/api/consent-terms'
import { describeConsentApplyError } from '@/utils/attendanceErrors'
import { parseApiError } from '@/utils/apiError'

const props = defineProps({
  patientId: { type: String, required: true },
  appointmentId: { type: String, default: null },
  // Modelo já marcado ao abrir (ex.: o "Aplicar" do aviso de sugeridos na aba Termos).
  initialTemplateId: { type: String, default: null },
})
const emit = defineEmits(['close', 'applied'])

const route = useRoute()
const router = useRouter()
const consentTermsStore = useConsentTermsStore()
const crmStore = useCrmStore()

// ─── Opções ──────────────────────────────────────────────────────────────────
const loading = ref(true)
const loadError = ref('')
const templates = ref([])
const patient = ref({ name: '', phone: null })
const procedureNames = ref([])
const search = ref('')
const selectedId = ref(null)

const subtitle = computed(() => {
  const parts = [patient.value.name, procedureNames.value.join(', ')].filter(Boolean)
  return parts.join(' · ')
})
const hasTemplates = computed(() => templates.value.length > 0)
const filtered = computed(() => {
  const q = search.value.trim().toLocaleLowerCase('pt-BR')
  if (!q) return templates.value
  return templates.value.filter((t) => t.name.toLocaleLowerCase('pt-BR').includes(q))
})
const selected = computed(() => templates.value.find((t) => t._id === selectedId.value) || null)

const dateBR = (value) => (value ? new Date(value).toLocaleDateString('pt-BR') : '')
const timeBR = (value) => (value ? new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—')
function templateMeta(t) {
  if (t.signed) return t.lastSignedAt ? `Assinado em ${dateBR(t.lastSignedAt)}` : 'Já assinado por esta paciente'
  return t.updatedAt ? `Atualizado em ${dateBR(t.updatedAt)}` : ''
}

async function loadOptions() {
  loading.value = true
  loadError.value = ''
  try {
    const [{ data }] = await Promise.all([
      getConsentTermOptions(props.patientId, props.appointmentId),
      crmStore.getInitialStatus({ showToast: false }).catch(() => {}),
    ])
    templates.value = data.templates || []
    patient.value = data.patient || { name: '', phone: null }
    procedureNames.value = data.procedureNames || []
    if (!templates.value.some((t) => t._id === selectedId.value)) {
      const initial = templates.value.find((t) => t._id === props.initialTemplateId)
      selectedId.value = (initial || templates.value.find((t) => t.suggested) || null)?._id || null
    }
  } catch (error) {
    const e = parseApiError(error)
    loadError.value = e.offline
      ? 'A conexão caiu e os modelos não chegaram. Confira a internet e tente de novo.'
      : e.message || 'O servidor não respondeu a tempo. Tente de novo em alguns segundos.'
  } finally {
    loading.value = false
  }
}

// ─── Pré-visualização ────────────────────────────────────────────────────────
const previewOpen = ref(false)
const previews = ref({})
const previewState = ref('idle') // idle | loading | error
const previewText = computed(() => {
  const raw = previews.value[selectedId.value]
  if (!raw) return ''
  const plain = raw.replace(/[#*_>`~-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return plain.length > 420 ? `${plain.slice(0, 420)}…` : plain
})
async function loadPreview() {
  const id = selectedId.value
  if (!id || previews.value[id]) return
  previewState.value = 'loading'
  try {
    const { data } = await previewConsentTerm(props.patientId, id)
    previews.value = { ...previews.value, [id]: data.renderedContent || '' }
    previewState.value = 'idle'
  } catch {
    previewState.value = 'error'
  }
}
function onPreviewToggle(event) {
  previewOpen.value = event.target.open
  if (previewOpen.value) loadPreview()
}
watch(selectedId, () => {
  templateError.value = ''
  if (previewOpen.value) loadPreview()
})

// ─── Canal ───────────────────────────────────────────────────────────────────
const channel = ref('device')
const channelError = ref('')
const whatsappConnected = computed(() => crmStore.status === 'connected')
const whatsappBlockReason = computed(() => {
  if (!whatsappConnected.value) return 'off'
  if (!patient.value.phone) return 'no-phone'
  return ''
})
const channels = computed(() => [
  { id: 'device', label: 'Neste aparelho', hint: 'Assina agora, na sua frente', icon: Tablet, disabled: false },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    hint: whatsappBlockReason.value === 'off' ? 'Não conectado' : whatsappBlockReason.value === 'no-phone' ? 'Sem celular no cadastro' : patient.value.phone,
    icon: MessageCircle,
    disabled: !!whatsappBlockReason.value,
  },
  { id: 'link', label: 'Só o link', hint: 'Copie e envie por onde quiser', icon: Link2, disabled: false },
])
watch(whatsappBlockReason, (reason) => { if (reason && channel.value === 'whatsapp') channel.value = 'device' })
watch(channel, () => { channelError.value = '' })
function pickChannel(c) { if (!c.disabled) channel.value = c.id }

function goToConsentTermSettings() {
  emit('close')
  router.push({ path: route.path, query: { ...route.query, settings: '1', tab: 'termos', returnTo: route.fullPath } })
}
function goToWhatsappSettings() {
  emit('close')
  // Sair do atendimento só o minimiza: o tempo e o prontuário continuam.
  router.push({ name: 'marketing-conexao' })
}

// ─── Envio ───────────────────────────────────────────────────────────────────
const submitting = ref(false)
const templateError = ref('')
const submitError = ref('')
const submitLabel = computed(() => {
  if (submitError.value) return 'Tentar de novo'
  return { device: 'Abrir para assinar', whatsapp: 'Enviar pelo WhatsApp', link: 'Gerar link' }[channel.value]
})

const term = ref(null)

async function submit() {
  if (submitting.value) return
  if (!selectedId.value) {
    templateError.value = 'Escolha o modelo que a paciente vai assinar.'
    return
  }
  submitting.value = true
  submitError.value = ''
  const payload = { templateId: selectedId.value, channel: channel.value }
  if (props.appointmentId) payload.appointmentId = props.appointmentId
  const result = await consentTermsStore.assignTermToPatient(props.patientId, payload)
  submitting.value = false
  if (!result.success) {
    const err = describeConsentApplyError(result.cause)
    if (err.field === 'template') {
      templateError.value = err.message
      loadOptions()
    } else if (err.field === 'channel') {
      channelError.value = err.message
      if (err.code === 'CONSENT_WHATSAPP_OFF') crmStore.getInitialStatus({ showToast: false }).catch(() => {})
    } else {
      submitError.value = err.message
    }
    return
  }
  term.value = { ...result.data, templateName: selected.value?.name || '' }
  status.value = null
  emit('applied', result.data)
  startPolling()
  if (channel.value === 'device') openOnDevice()
}

// ─── Acompanhamento ──────────────────────────────────────────────────────────
const status = ref(null)
let pollTimer = null
let pollAttempt = 0
const isSigned = computed(() => status.value?.status === 'Assinado')

async function pollStatus() {
  if (!term.value) return
  try {
    const { data } = await getConsentTermStatus(props.patientId, term.value._id)
    status.value = data
    pollAttempt = 0
  } catch {
    pollAttempt += 1
  }
  if (isSigned.value) return
  // 4s enquanto a tela está aberta; se falhar, espaça até 30s.
  pollTimer = window.setTimeout(pollStatus, Math.min(30000, 4000 * 2 ** pollAttempt))
}
function startPolling() {
  stopPolling()
  pollAttempt = 0
  pollStatus()
}
function stopPolling() {
  window.clearTimeout(pollTimer)
  pollTimer = null
}

const deviceOpen = ref(false)
function openOnDevice() { if (term.value?.patientAccessToken) deviceOpen.value = true }
function onDeviceSigned() {
  status.value = { ...(status.value || {}), status: 'Assinado', signedAt: new Date().toISOString() }
  stopPolling()
  pollStatus()
}

const doneChannel = computed(() => term.value?.deliveryChannel || channel.value)
const doneTitle = computed(() => {
  if (isSigned.value) return 'Termo assinado'
  return { device: 'Termo pronto para assinar', whatsapp: `Termo enviado para ${firstName.value}`, link: 'Link de assinatura criado' }[doneChannel.value]
})
const firstName = computed(() => (patient.value.name || 'a paciente').split(' ')[0])
const doneText = computed(() => {
  if (isSigned.value) return `${firstName.value} assinou às ${timeBR(status.value.signedAt)}. O termo já está em Termos, na ficha da paciente.`
  return {
    device: 'Abra o termo em tela cheia e entregue o aparelho. Ela confere os dados, assina com o dedo e tira foto do documento.',
    whatsapp: 'Ela recebeu a mensagem no WhatsApp com o link. Você vê aqui quando ela abrir e assinar.',
    link: 'Copie o link e envie para a paciente. Você vê aqui quando ela abrir e assinar.',
  }[doneChannel.value]
})
const validUntil = computed(() => dateBR(status.value?.expiresAt || term.value?.patientAccessTokenExpires))
const signLink = computed(() => term.value?.signLink || (term.value ? `${window.location.origin}/termo/${term.value.patientAccessToken}` : ''))
const signLinkLabel = computed(() => signLink.value.replace(/^https?:\/\//, ''))

const timeline = computed(() => {
  const s = status.value || {}
  const first = doneChannel.value === 'whatsapp'
    ? s.notificationError
      ? { label: `Não foi enviado pelo WhatsApp: ${s.notificationError}`, time: '', state: 'error' }
      : s.notifiedAt
        ? { label: 'Enviado pelo WhatsApp', time: timeBR(s.notifiedAt), state: 'ok' }
        : { label: 'Enviando pelo WhatsApp…', time: '', state: 'pending' }
    : { label: 'Link criado', time: timeBR(s.createdAt || term.value?.createdAt), state: 'ok' }
  return [
    first,
    { label: 'Aberto pela paciente', time: s.openedAt ? timeBR(s.openedAt) : '—', state: s.openedAt ? 'ok' : 'idle' },
    { label: 'Assinado', time: s.signedAt ? timeBR(s.signedAt) : '—', state: s.signedAt ? 'ok' : 'idle' },
  ]
})

const copied = ref(false)
let copiedTimer = null
async function copyLink() {
  if (!signLink.value) return
  try {
    await navigator.clipboard.writeText(signLink.value)
  } catch {
    const area = document.createElement('textarea')
    area.value = signLink.value
    area.style.position = 'fixed'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    document.execCommand('copy')
    document.body.removeChild(area)
  }
  copied.value = true
  window.clearTimeout(copiedTimer)
  copiedTimer = window.setTimeout(() => { copied.value = false }, 1800)
}

function applyAnother() {
  stopPolling()
  term.value = null
  status.value = null
  selectedId.value = null
  submitError.value = ''
  copied.value = false
  loadOptions()
}

onMounted(loadOptions)
onBeforeUnmount(() => {
  stopPolling()
  window.clearTimeout(copiedTimer)
})
</script>

<template>
  <SideDrawer size="lg" body-class="at-body" @close="$emit('close')">
    <template #header="{ close }">
      <header class="at-header">
        <span class="at-header-icon" aria-hidden="true"><FileSignature :size="20" /></span>
        <div class="at-header-text">
          <h2>{{ term ? 'Termo aplicado' : 'Aplicar termo de consentimento' }}</h2>
          <p v-if="subtitle">{{ subtitle }}</p>
        </div>
        <button type="button" class="at-close" aria-label="Fechar" @click="close"><X :size="18" /></button>
      </header>
    </template>

    <div class="at-content">
      <!-- ===== ESCOLHER ===== -->
      <template v-if="!term">
        <div v-if="loading" class="at-skeleton" aria-busy="true" aria-label="Carregando modelos">
          <span v-for="n in 4" :key="n" class="at-skeleton-row"></span>
        </div>

        <div v-else-if="loadError" class="at-alert is-red" role="alert">
          <AlertCircle :size="16" aria-hidden="true" />
          <span><strong>Não foi possível carregar os modelos.</strong> {{ loadError }}</span>
          <button type="button" class="at-alert-btn" @click="loadOptions"><RotateCcw :size="14" />Tentar de novo</button>
        </div>

        <div v-else-if="!hasTemplates" class="at-empty at-in">
          <span class="at-empty-icon" aria-hidden="true"><FileText :size="22" /></span>
          <strong>Nenhum modelo de termo ainda</strong>
          <p>Crie o primeiro modelo nas configurações. Ele fica disponível para todos os atendimentos da clínica.</p>
          <button type="button" class="at-btn at-btn-primary" @click="goToConsentTermSettings"><Plus :size="16" />Criar modelo de termo</button>
        </div>

        <template v-else>
          <section class="at-section">
            <div class="at-section-head">
              <div>
                <h3>Modelo do termo</h3>
                <p>Os sugeridos combinam com os procedimentos deste atendimento.</p>
              </div>
              <button type="button" class="at-link" @click="goToConsentTermSettings"><Plus :size="14" />Novo modelo</button>
            </div>
            <label class="at-search">
              <Search :size="16" aria-hidden="true" />
              <input v-model="search" type="search" placeholder="Buscar modelo" aria-label="Buscar modelo" />
            </label>

            <div role="radiogroup" aria-label="Modelo do termo" class="at-list" :class="{ 'has-error': templateError }">
              <button
                v-for="t in filtered"
                :key="t._id"
                type="button"
                role="radio"
                :aria-checked="t._id === selectedId"
                class="at-option"
                :class="{ 'is-on': t._id === selectedId }"
                @click="selectedId = t._id"
              >
                <span class="at-radio" aria-hidden="true"><span></span></span>
                <span class="at-option-text">
                  <span class="at-option-title">
                    <span class="at-option-name">{{ t.name }}</span>
                    <span v-if="t.suggested" class="at-pill is-blue">Sugerido</span>
                    <span v-if="t.signed" class="at-pill is-green">Já assinado</span>
                  </span>
                  <span v-if="templateMeta(t)" class="at-option-meta">{{ templateMeta(t) }}</span>
                </span>
              </button>
              <p v-if="filtered.length === 0" class="at-muted at-pad">Nenhum modelo com “{{ search }}”.</p>
            </div>
            <p v-if="templateError" role="alert" class="at-field-error"><AlertCircle :size="14" />{{ templateError }}</p>

            <details v-if="selected" class="at-preview" @toggle="onPreviewToggle">
              <summary><Eye :size="16" aria-hidden="true" />Pré-visualizar “{{ selected.name }}”<ChevronDown :size="16" class="at-preview-chevron" aria-hidden="true" /></summary>
              <div class="at-preview-body">
                <p v-if="previewState === 'loading' && !previewText" class="at-muted"><LoaderCircle :size="14" class="at-spin" /> Carregando…</p>
                <p v-else-if="previewState === 'error' && !previewText" class="at-muted">Não foi possível carregar a pré-visualização. <button type="button" class="at-link" @click="loadPreview">Tentar de novo</button></p>
                <template v-else>
                  <p>{{ previewText }}</p>
                  <p class="at-muted">Nome, CPF e data entram automaticamente.</p>
                </template>
              </div>
            </details>
          </section>

          <section class="at-section">
            <div>
              <h3>Como a paciente vai assinar</h3>
              <p class="at-muted">Durante a consulta, o mais rápido é assinar neste aparelho.</p>
            </div>
            <div role="radiogroup" aria-label="Forma de assinatura" class="at-channels">
              <button
                v-for="c in channels"
                :key="c.id"
                type="button"
                role="radio"
                :aria-checked="c.id === channel"
                :aria-disabled="c.disabled"
                class="at-channel"
                :class="{ 'is-on': c.id === channel, 'is-disabled': c.disabled }"
                @click="pickChannel(c)"
              >
                <span class="at-channel-icon"><component :is="c.icon" :size="18" aria-hidden="true" /></span>
                <span class="at-channel-label">{{ c.label }}</span>
                <span class="at-channel-hint">{{ c.hint }}</span>
              </button>
            </div>
            <div v-if="whatsappBlockReason === 'off'" class="at-note">
              <MessageCircle :size="16" aria-hidden="true" />
              <span>O WhatsApp da clínica não está conectado, então não dá para enviar por lá agora.</span>
              <button type="button" class="at-link is-strong" @click="goToWhatsappSettings">Conectar WhatsApp</button>
            </div>
            <p v-if="channelError" role="alert" class="at-field-error"><AlertCircle :size="14" />{{ channelError }}</p>
          </section>
        </template>
      </template>

      <!-- ===== PRONTO ===== -->
      <template v-else>
        <div class="at-done-head">
          <span class="at-done-check" :class="{ 'is-signed': isSigned }" aria-hidden="true"><Check :size="28" :stroke-width="3" /></span>
          <h3>{{ doneTitle }}</h3>
          <p>{{ doneText }}</p>
        </div>

        <div v-if="doneChannel === 'device' && !isSigned" class="at-device at-in">
          <div class="at-device-main">
            <button type="button" class="at-btn at-btn-primary at-btn-lg" @click="openOnDevice"><Tablet :size="18" />Abrir termo em tela cheia</button>
            <p class="at-muted">Entregue o aparelho à paciente. Ao terminar, a tela volta para o atendimento sozinha.</p>
          </div>
          <div v-if="term.signQr" class="at-qr">
            <img :src="term.signQr" alt="QR code do link de assinatura" width="120" height="120" />
            <span>Ou escaneie no celular dela</span>
          </div>
        </div>

        <div class="at-linkbox at-in">
          <span class="at-label">Link de assinatura</span>
          <div class="at-linkrow">
            <div class="at-linkfield"><Link2 :size="16" aria-hidden="true" /><span>{{ signLinkLabel }}</span></div>
            <button type="button" class="at-copy" :class="{ 'is-copied': copied }" @click="copyLink">
              <Check v-if="copied" :size="16" :stroke-width="3" /><Copy v-else :size="16" />{{ copied ? 'Copiado' : 'Copiar' }}
            </button>
          </div>
          <span class="at-hint">Válido até {{ validUntil }}. Também fica em Termos, na ficha da paciente.</span>
        </div>

        <section class="at-track at-in" aria-live="polite">
          <div class="at-track-head">
            <strong>{{ term.templateName }}</strong>
            <span class="at-pill" :class="isSigned ? 'is-green' : 'is-amber'">{{ isSigned ? 'Assinado' : 'Aguardando assinatura' }}</span>
          </div>
          <div v-for="(e, i) in timeline" :key="i" class="at-track-row" :class="`is-${e.state}`">
            <span class="at-track-dot" aria-hidden="true">
              <Check v-if="e.state === 'ok'" :size="12" :stroke-width="3" />
              <AlertCircle v-else-if="e.state === 'error'" :size="12" :stroke-width="3" />
              <LoaderCircle v-else-if="e.state === 'pending'" :size="12" class="at-spin" />
            </span>
            <span class="at-track-label">{{ e.label }}</span>
            <span class="at-track-time">{{ e.time }}</span>
          </div>
          <p v-if="!isSigned" class="at-track-foot">Pode seguir com o atendimento. O item “Termo” da visão geral fica verde quando ela assinar.</p>
        </section>
      </template>
    </div>

    <template #footer="{ close }">
      <footer class="at-footer">
        <div v-if="submitError" role="alert" class="at-alert is-red">
          <AlertCircle :size="16" aria-hidden="true" />
          <span><strong>Não foi possível gerar o link.</strong> {{ submitError }}</span>
        </div>
        <div class="at-footer-row">
          <template v-if="!term">
            <button type="button" class="at-btn at-btn-muted" @click="close">Cancelar</button>
            <span class="at-spacer"></span>
            <button
              v-if="hasTemplates"
              type="button"
              class="at-btn at-btn-primary"
              :class="{ 'is-blocked': !selectedId }"
              :aria-disabled="!selectedId || submitting"
              @click="submit"
            >
              <LoaderCircle v-if="submitting" :size="16" class="at-spin" />
              <Tablet v-else-if="channel === 'device'" :size="16" />
              <Send v-else :size="16" />
              {{ submitting ? 'Aplicando…' : submitLabel }}
            </button>
          </template>
          <template v-else>
            <button type="button" class="at-btn at-btn-outline" @click="applyAnother"><Plus :size="16" /><span class="at-label-long">Aplicar outro termo</span><span class="at-label-short">Outro termo</span></button>
            <span class="at-spacer"></span>
            <button type="button" class="at-btn at-btn-primary" @click="close">{{ appointmentId ? 'Voltar ao atendimento' : 'Concluir' }}</button>
          </template>
        </div>
      </footer>
    </template>
  </SideDrawer>

  <ConsentSignOverlay
    v-if="deviceOpen && term"
    :token="term.patientAccessToken"
    @signed="onDeviceSigned"
    @close="deviceOpen = false"
  />
</template>

<style scoped>
:global(.drawer-body.at-body) { padding: 0; gap: 0; }

.at-header { padding: 20px 24px 16px; display: flex; align-items: flex-start; gap: 16px; border-bottom: 1px solid #eef1f5; color: #0f172a; }
.at-header-icon { width: 40px; height: 40px; border-radius: 10px; background: #eef2ff; color: #0057ff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.at-header-text { flex: 1; min-width: 0; }
.at-header-text h2 { margin: 0; font-size: 20px; font-weight: 600; }
.at-header-text p { margin: 4px 0 0; color: #64748b; font-size: 14px; }
.at-close { width: 36px; height: 36px; border: none; border-radius: 8px; background: #f3f4f6; color: #334155; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
.at-close:hover { background: #e5e7eb; }

.at-content { padding: 20px 24px 24px; display: flex; flex-direction: column; gap: 24px; color: #0f172a; font-size: 14px; }
.at-section { display: flex; flex-direction: column; gap: 12px; }
.at-section h3 { margin: 0; font-size: 15px; font-weight: 600; }
.at-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.at-section-head p, .at-muted { margin: 2px 0 0; color: #64748b; font-size: 13px; }
.at-pad { padding: 8px 2px; }
.at-link { border: none; background: none; color: #0057ff; font: 500 13px/1.2 inherit; cursor: pointer; padding: 0; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.at-link.is-strong { font-weight: 600; }
.at-link:hover { text-decoration: underline; }

.at-search { height: 40px; border: 1px solid #e5e7eb; border-radius: 10px; display: flex; align-items: center; gap: 8px; padding: 0 12px; color: #94a3b8; transition: border-color 150ms ease, box-shadow 150ms ease; }
.at-search:focus-within { border-color: #0057ff; box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.15); }
.at-search input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; font: inherit; color: #0f172a; }
.at-search input::placeholder { color: #94a3b8; }

.at-list { display: flex; flex-direction: column; gap: 8px; border-radius: 14px; }
.at-list.has-error { outline: 1px solid #ef4444; outline-offset: 4px; }
.at-option { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border-radius: 12px; cursor: pointer; font: inherit; text-align: left; border: 1px solid #e6eaf0; background: #fff; transition: border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease; }
.at-option:hover { border-color: #c7d2e1; }
.at-option.is-on { border-color: #0057ff; background: #f5f8ff; box-shadow: inset 0 0 0 1px #0057ff; }
.at-radio { width: 18px; height: 18px; border-radius: 999px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; box-sizing: border-box; border: 2px solid #cbd5e1; transition: border-color 150ms ease; }
.at-radio span { width: 8px; height: 8px; border-radius: 999px; background: #0057ff; transform: scale(0); transition: transform 150ms ease; }
.is-on .at-radio { border-color: #0057ff; }
.is-on .at-radio span { transform: scale(1); }
.at-option-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.at-option-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.at-option-name { font-weight: 600; color: #0f172a; }
.at-option-meta { font-size: 13px; color: #64748b; }
.at-pill { font-size: 12px; font-weight: 600; border-radius: 999px; padding: 2px 8px; white-space: nowrap; }
.at-pill.is-blue { color: #0046cc; background: #eef2ff; }
.at-pill.is-green { color: #047857; background: #ecfdf5; }
.at-pill.is-amber { color: #b45309; background: #fffbeb; }
.at-field-error { margin: -4px 0 0; color: #b91c1c; font-size: 13px; display: flex; align-items: center; gap: 6px; }

.at-preview { border: 1px solid #e6eaf0; border-radius: 12px; background: #f8fafc; }
.at-preview summary { cursor: pointer; padding: 12px 16px; display: flex; align-items: center; gap: 8px; font-weight: 500; color: #334155; list-style: none; }
.at-preview summary::-webkit-details-marker { display: none; }
.at-preview-chevron { margin-left: auto; color: #94a3b8; transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1); }
.at-preview[open] .at-preview-chevron { transform: rotate(180deg); }
.at-preview-body { padding: 0 16px 16px; color: #334155; line-height: 1.55; font-size: 13px; display: flex; flex-direction: column; gap: 8px; }
.at-preview-body p { margin: 0; }

.at-channels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.at-channel { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 12px; border-radius: 12px; text-align: left; font: inherit; cursor: pointer; border: 1px solid #e6eaf0; background: #fff; transition: border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease; }
.at-channel:hover:not(.is-disabled) { border-color: #c7d2e1; }
.at-channel.is-on { border-color: #0057ff; background: #f5f8ff; box-shadow: inset 0 0 0 1px #0057ff; }
.at-channel.is-disabled { cursor: not-allowed; border-style: dashed; border-color: #e2e8f0; background: #f8fafc; }
.at-channel-icon { width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; margin-bottom: 4px; background: #f1f5f9; color: #475569; transition: background-color 150ms ease, color 150ms ease; }
.at-channel.is-on .at-channel-icon { background: #0057ff; color: #fff; }
.at-channel.is-disabled .at-channel-icon { color: #cbd5e1; }
.at-channel-label { font-weight: 600; color: #0f172a; }
.at-channel.is-disabled .at-channel-label { color: #94a3b8; }
.at-channel-hint { font-size: 12px; color: #64748b; line-height: 1.35; overflow-wrap: anywhere; }
.at-note { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; background: #f8fafc; border: 1px solid #e6eaf0; color: #475569; font-size: 13px; }
.at-note > span { flex: 1; }

.at-empty { border: 1px dashed #cbd5e1; border-radius: 12px; padding: 32px 24px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
.at-empty strong { font-size: 15px; font-weight: 600; }
.at-empty p { margin: 0; color: #64748b; max-width: 360px; }
.at-empty .at-btn { margin-top: 8px; }
.at-empty-icon { width: 44px; height: 44px; border-radius: 999px; background: #f1f5f9; color: #64748b; display: flex; align-items: center; justify-content: center; }

.at-skeleton { display: flex; flex-direction: column; gap: 8px; }
.at-skeleton-row { height: 64px; border-radius: 12px; background: linear-gradient(90deg, #f1f5f9, #f8fafc, #f1f5f9); background-size: 200% 100%; animation: at-shimmer 1.2s linear infinite; }

.at-done-head { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 8px 0 4px; }
.at-done-head h3 { margin: 8px 0 0; font-size: 18px; font-weight: 600; animation: at-in 260ms ease-out both; }
.at-done-head p { margin: 0; color: #64748b; max-width: 420px; animation: at-in 260ms ease-out both; }
.at-done-check { width: 56px; height: 56px; border-radius: 999px; background: #10b981; color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 8px #ecfdf5; animation: at-pop 420ms cubic-bezier(0.16, 1, 0.3, 1) both; }

.at-device { display: grid; grid-template-columns: minmax(0, 1fr) 148px; gap: 16px; align-items: center; border: 1px solid #e6eaf0; border-radius: 12px; padding: 16px; }
.at-device-main { display: flex; flex-direction: column; gap: 10px; }
.at-qr { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
.at-qr img { width: 120px; height: 120px; border-radius: 10px; border: 1px solid #e5e7eb; image-rendering: pixelated; }
.at-qr span { font-size: 12px; color: #64748b; }

.at-linkbox { display: flex; flex-direction: column; gap: 8px; }
.at-label { font-size: 13px; font-weight: 500; color: #334155; }
.at-linkrow { display: flex; gap: 8px; }
.at-linkfield { flex: 1; min-width: 0; height: 44px; border: 1px solid #e5e7eb; border-radius: 10px; background: #f8fafc; display: flex; align-items: center; gap: 8px; padding: 0 12px; color: #334155; }
.at-linkfield svg { color: #64748b; flex-shrink: 0; }
.at-linkfield span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.at-copy { height: 44px; padding: 0 14px; border-radius: 10px; font: 600 14px/1 inherit; display: flex; align-items: center; gap: 6px; cursor: pointer; border: 1px solid #e5e7eb; background: #fff; color: #334155; transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease; }
.at-copy.is-copied { border-color: #a7f3d0; background: #ecfdf5; color: #047857; }
.at-hint { font-size: 12px; color: #64748b; }

.at-track { border: 1px solid #e6eaf0; border-radius: 12px; }
.at-track-head { padding: 12px 16px; border-bottom: 1px solid #eef1f5; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.at-track-head strong { font-size: 14px; font-weight: 600; }
.at-track-row { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 16px; color: #94a3b8; }
.at-track-dot { width: 20px; height: 20px; border-radius: 999px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border: 2px solid #e2e8f0; color: #fff; transition: background-color 200ms ease, border-color 200ms ease; }
.at-track-row.is-ok { color: #0f172a; }
.at-track-row.is-ok .at-track-dot { background: #10b981; border-color: #10b981; animation: at-pop 320ms cubic-bezier(0.16, 1, 0.3, 1); }
.at-track-row.is-error { color: #b91c1c; }
.at-track-row.is-error .at-track-dot { background: #ef4444; border-color: #ef4444; }
.at-track-row.is-pending { color: #334155; }
.at-track-row.is-pending .at-track-dot { border-color: #c7d7fe; color: #0057ff; }
.at-track-time { font-size: 13px; color: #94a3b8; font-variant-numeric: tabular-nums; }
.at-track-foot { margin: 0; padding: 10px 16px 14px; color: #64748b; font-size: 13px; border-top: 1px solid #eef1f5; }

.at-footer { width: 100%; border-top: 1px solid #eef1f5; padding: 16px 24px; display: flex; flex-direction: column; gap: 12px; background: #fff; }
.at-footer-row { display: flex; align-items: center; gap: 8px; }
.at-spacer { flex: 1; }
.at-label-short { display: none; }
.at-alert { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: 12px; font-size: 13px; line-height: 1.45; animation: at-in 200ms ease-out; }
.at-alert > svg { flex-shrink: 0; margin-top: 1px; }
.at-alert > span { flex: 1; }
.at-alert.is-red { background: #fef2f2; border: 1px solid #fecaca; color: #7f1d1d; }
.at-alert.is-red > svg { color: #dc2626; }
.at-alert-btn { flex-shrink: 0; align-self: center; height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid #fecaca; background: #fff; color: #b91c1c; font: 600 13px/1 inherit; cursor: pointer; display: flex; align-items: center; gap: 6px; }

.at-btn { height: 44px; padding: 0 16px; border-radius: 10px; font: 500 14px/1 inherit; display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; border: none; transition: filter 150ms ease, background-color 150ms ease, transform 100ms ease; }
.at-btn:active { transform: translateY(1px); }
.at-btn-lg { height: 48px; font-size: 15px; border-radius: 12px; }
.at-btn-muted { background: #f3f4f6; color: #334155; }
.at-btn-muted:hover { background: #e5e7eb; }
.at-btn-outline { border: 1px solid #e5e7eb; background: #fff; color: #334155; }
.at-btn-outline:hover { background: #f8fafc; }
.at-btn-primary { padding: 0 20px; background: linear-gradient(180deg, #1a6bff, #0057ff); color: #fff; font-weight: 600; }
.at-btn-primary:hover { filter: brightness(1.05); }
.at-btn-primary.is-blocked { background: #93b4ff; }

.at-spin { animation: at-spin 900ms linear infinite; }
.at-in { animation: at-in 260ms ease-out both; }
@keyframes at-in { from { opacity: 0; transform: translate3d(0, 6px, 0); } to { opacity: 1; transform: none; } }
@keyframes at-pop { 0% { transform: scale(0.6); opacity: 0; } 60% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); } }
@keyframes at-spin { to { transform: rotate(360deg); } }
@keyframes at-shimmer { to { background-position: -200% 0; } }

@media (max-width: 640px) {
  .at-channels { grid-template-columns: 1fr; }
  .at-channel { flex-direction: row; align-items: center; gap: 12px; }
  .at-channel-icon { margin-bottom: 0; }
  .at-channel-hint { margin-left: auto; text-align: right; }
  .at-device { grid-template-columns: 1fr; }
  .at-section-head { flex-direction: column; align-items: flex-start; }
  .at-footer { padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); }
  .at-spacer { display: none; }
  .at-footer-row .at-btn-primary { flex: 1; min-width: 0; }
  .at-label-long { display: none; }
  .at-label-short { display: inline; }
}
@media (prefers-reduced-motion: reduce) {
  .at-in, .at-done-check, .at-done-head h3, .at-done-head p, .at-alert, .at-track-row.is-ok .at-track-dot { animation: none; }
  .at-spin, .at-skeleton-row { animation: none; }
}
</style>

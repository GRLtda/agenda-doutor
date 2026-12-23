<script setup>
// "Aplicar termo de consentimento", fiel à página "Aplicar termo" do artefato
// "Atendimento do médico — Redesenho". Contrato de erros CONSENT_* da API.
// Documentação: docs/atendimento.md#aplicar-termo
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertCircle, Check, ChevronDown, Eye, FileText, Link2,
  LoaderCircle, MessageCircle, Plus, RotateCcw, Send, Tablet,
} from 'lucide-vue-next'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppButton from '@/components/global/AppButton.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepSuccess from '@/components/global/StepSuccess.vue'
import StepLinkCard from '@/components/global/StepLinkCard.vue'
import ConsentSignOverlay from './ConsentSignOverlay.vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { useCrmStore } from '@/stores/crm'
import { usePermissions } from '@/composables/usePermissions'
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
const { can } = usePermissions()
const canSendWhatsapp = computed(() => can('marketing.enviar'))
const canManageConnection = computed(() => can('marketing.conexao'))
const canManageTemplates = computed(() => can('configuracoes.modelos'))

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
      canSendWhatsapp.value ? crmStore.getInitialStatus({ showToast: false }).catch(() => {}) : Promise.resolve(),
    ])
    templates.value = data.templates || []
    patient.value = data.patient || { name: '', phone: null }
    procedureNames.value = data.procedureNames || []
    applyDefaultChannel()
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
// WhatsApp é o padrão: vem marcado sempre que a clínica está conectada e a paciente tem
// celular. Se não der, cai em "Neste aparelho". Se a pessoa escolher um canal, não mexemos mais.
const channel = ref(can('marketing.enviar') ? 'whatsapp' : 'device')
const channelTouched = ref(false)
const channelError = ref('')
const whatsappConnected = computed(() => canSendWhatsapp.value && crmStore.status === 'connected')
const whatsappBlockReason = computed(() => {
  if (!whatsappConnected.value) return 'off'
  if (!patient.value.phone) return 'no-phone'
  return ''
})
const channels = computed(() => [
  ...(!canSendWhatsapp.value ? [] : [{
    id: 'whatsapp',
    label: 'WhatsApp',
    hint: whatsappBlockReason.value === 'off' ? 'Não conectado' : whatsappBlockReason.value === 'no-phone' ? 'Sem celular no cadastro' : patient.value.phone,
    icon: MessageCircle,
    disabled: !!whatsappBlockReason.value,
  }]),
  { id: 'device', label: 'Neste aparelho', hint: 'Assina agora, na sua frente', icon: Tablet, disabled: false },
  { id: 'link', label: 'Só o link', hint: 'Copie e envie por onde quiser', icon: Link2, disabled: false },
])
function applyDefaultChannel() {
  if (channelTouched.value) {
    if (whatsappBlockReason.value && channel.value === 'whatsapp') channel.value = 'device'
    return
  }
  channel.value = whatsappBlockReason.value || !canSendWhatsapp.value ? 'device' : 'whatsapp'
}
watch(whatsappBlockReason, applyDefaultChannel)
watch(channel, () => { channelError.value = '' })
function pickChannel(c) { if (!c.disabled) { channel.value = c.id; channelTouched.value = true } }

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
  <StepDrawer
    size="lg"
    :title="term ? 'Termo aplicado' : 'Aplicar termo de consentimento'"
    :subtitle="subtitle"
    :cancel-label="term ? (appointmentId ? 'Voltar ao atendimento' : 'Concluir') : 'Cancelar'"
    :hide-finish="!term && !hasTemplates"
    :finish-label="term ? 'Aplicar outro termo' : submitting ? 'Aplicando…' : submitLabel"
    :finish-icon="term ? Plus : channel === 'device' ? Tablet : Send"
    error-title="Não foi possível gerar o link."
    retry-label="Tentar de novo"
    :loading="submitting"
    :success="!!term"
    :error="term ? '' : submitError"
    @finish="term ? applyAnother() : submit()"
    @close="$emit('close')"
  >

    <div class="at-content">
      <!-- ===== ESCOLHER ===== -->
      <template v-if="!term">
        <div v-if="loading" class="at-skeleton" aria-busy="true" aria-label="Carregando modelos">
          <span v-for="n in 4" :key="n" class="at-skeleton-row"></span>
        </div>

        <div v-else-if="loadError" class="at-alert is-red" role="alert">
          <AlertCircle :size="16" aria-hidden="true" />
          <span><strong>Não foi possível carregar os modelos.</strong> {{ loadError }}</span>
          <AppButton size="sm" variant="outline" @click="loadOptions"><RotateCcw :size="14" />Tentar de novo</AppButton>
        </div>

        <div v-else-if="!hasTemplates" class="at-empty at-in">
          <span class="at-empty-icon" aria-hidden="true"><FileText :size="22" /></span>
          <strong>Nenhum modelo de termo ainda</strong>
          <p>{{ canManageTemplates ? 'Crie o primeiro modelo nas configurações. Ele fica disponível para todos os atendimentos da clínica.' : 'Peça a quem gerencia os modelos da clínica para criar o primeiro.' }}</p>
          <AppButton v-if="canManageTemplates" variant="primary" @click="goToConsentTermSettings"><Plus :size="16" />Criar modelo de termo</AppButton>
        </div>

        <template v-else>
          <section class="at-section">
            <div class="at-section-head">
              <div>
                <h3>Modelo do termo</h3>
                <p>Os sugeridos combinam com os procedimentos deste atendimento.</p>
              </div>
              <AppButton v-if="canManageTemplates" variant="outline" size="sm" @click="goToConsentTermSettings"><Plus :size="14" />Novo modelo</AppButton>
            </div>
            <AppSearchInput v-model="search" placeholder="Buscar modelo" aria-label="Buscar modelo" />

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
                <p v-else-if="previewState === 'error' && !previewText" class="at-muted">Não foi possível carregar a pré-visualização. <AppButton size="sm" variant="ghost" @click="loadPreview">Tentar de novo</AppButton></p>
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
              <p class="at-muted">{{ canSendWhatsapp ? 'O mais prático é enviar pelo WhatsApp. Se ela estiver aí com você, pode assinar neste aparelho.' : 'Se ela estiver aí com você, pode assinar neste aparelho. Ou copie o link.' }}</p>
            </div>
            <div role="radiogroup" aria-label="Forma de assinatura" class="at-channels" :style="{ '--at-cols': channels.length }">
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
            <div v-if="canSendWhatsapp && whatsappBlockReason === 'off'" class="at-note">
              <MessageCircle :size="16" aria-hidden="true" />
              <span>O WhatsApp da clínica não está conectado, então não dá para enviar por lá agora.</span>
              <AppButton v-if="canManageConnection" size="sm" variant="outline" @click="goToWhatsappSettings">Conectar WhatsApp</AppButton>
            </div>
            <p v-if="channelError" role="alert" class="at-field-error"><AlertCircle :size="14" />{{ channelError }}</p>
          </section>
        </template>
      </template>

      <!-- ===== PRONTO ===== -->
      <template v-else>
        <StepSuccess :title="doneTitle" :text="doneText" label="Termo aplicado com sucesso" />

        <div v-if="doneChannel === 'device' && !isSigned" class="at-device at-in">
          <div class="at-device-main">
            <AppButton variant="primary" size="lg" @click="openOnDevice"><Tablet :size="18" />Abrir termo em tela cheia</AppButton>
            <p class="at-muted">Entregue o aparelho à paciente. Ao terminar, a tela volta para o atendimento sozinha.</p>
          </div>
          <div v-if="term.signQr" class="at-qr">
            <img :src="term.signQr" alt="QR code do link de assinatura" width="120" height="120" />
            <span>Ou escaneie no celular dela</span>
          </div>
        </div>

        <StepLinkCard
          class="at-in"
          label="Link de assinatura"
          input-label="Link de assinatura do termo"
          :link="signLink"
          :copied="copied"
          :hint="`Válido até ${validUntil}. Também fica em Termos, na ficha da paciente.`"
          @copy="copyLink"
        />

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

  </StepDrawer>

  <ConsentSignOverlay
    v-if="deviceOpen && term"
    :token="term.patientAccessToken"
    @signed="onDeviceSigned"
    @close="deviceOpen = false"
  />
</template>

<style scoped>

.at-content { display: flex; flex-direction: column; gap: 24px; color: var(--ds-slate-900); font-size: 14px; }
.at-section { display: flex; flex-direction: column; gap: 12px; }
.at-section h3 { margin: 0; font-size: 15px; font-weight: 600; }
.at-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.at-section-head p, .at-muted { margin: 2px 0 0; color: var(--ds-slate-500); font-size: 13px; }
.at-pad { padding: 8px 2px; }

.at-list { display: flex; flex-direction: column; gap: 8px; border-radius: 14px; }
.at-list.has-error { outline: 1px solid var(--ds-red-500); outline-offset: 4px; }
.at-option { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border-radius: 12px; cursor: pointer; font: inherit; text-align: left; border: 1px solid var(--ds-border); background: var(--branco); transition: border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease; }
.at-option:hover { border-color: var(--ds-slate-300); }
.at-option.is-on { border-color: var(--azul-principal); background: var(--ds-brand-50); box-shadow: inset 0 0 0 1px var(--azul-principal); }
.at-radio { width: 18px; height: 18px; border-radius: 999px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; box-sizing: border-box; border: 2px solid var(--ds-slate-300); transition: border-color 150ms ease; }
.at-radio span { width: 8px; height: 8px; border-radius: 999px; background: var(--azul-principal); transform: scale(0); transition: transform 150ms ease; }
.is-on .at-radio { border-color: var(--azul-principal); }
.is-on .at-radio span { transform: scale(1); }
.at-option-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.at-option-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.at-option-name { font-weight: 600; color: var(--ds-slate-900); }
.at-option-meta { font-size: 13px; color: var(--ds-slate-500); }
.at-pill { font-size: 12px; font-weight: 600; border-radius: 999px; padding: 2px 8px; white-space: nowrap; }
.at-pill.is-blue { color: var(--ds-brand-700); background: var(--ds-indigo-50); }
.at-pill.is-green { color: var(--ds-emerald-700); background: var(--ds-emerald-50); }
.at-pill.is-amber { color: var(--ds-amber-700); background: var(--ds-amber-50); }
.at-field-error { margin: -4px 0 0; color: var(--ds-red-700); font-size: 13px; display: flex; align-items: center; gap: 6px; }

.at-preview { border: 1px solid var(--ds-border); border-radius: 12px; background: var(--ds-slate-50); }
.at-preview summary { cursor: pointer; padding: 12px 16px; display: flex; align-items: center; gap: 8px; font-weight: 500; color: var(--ds-slate-700); list-style: none; }
.at-preview summary::-webkit-details-marker { display: none; }
.at-preview-chevron { margin-left: auto; color: var(--ds-slate-400); transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1); }
.at-preview[open] .at-preview-chevron { transform: rotate(180deg); }
.at-preview-body { padding: 0 16px 16px; color: var(--ds-slate-700); line-height: 1.55; font-size: 13px; display: flex; flex-direction: column; gap: 8px; }
.at-preview-body p { margin: 0; }

.at-channels { display: grid; grid-template-columns: repeat(var(--at-cols, 3), minmax(0, 1fr)); gap: 8px; }
.at-channel { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 12px; border-radius: 12px; text-align: left; font: inherit; cursor: pointer; border: 1px solid var(--ds-border); background: var(--branco); transition: border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease; }
.at-channel:hover:not(.is-disabled) { border-color: var(--ds-slate-300); }
.at-channel.is-on { border-color: var(--azul-principal); background: var(--ds-brand-50); box-shadow: inset 0 0 0 1px var(--azul-principal); }
.at-channel.is-disabled { cursor: not-allowed; border-style: dashed; border-color: var(--ds-slate-200); background: var(--ds-slate-50); }
.at-channel-icon { width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; margin-bottom: 4px; background: var(--ds-slate-100); color: var(--ds-slate-600); transition: background-color 150ms ease, color 150ms ease; }
.at-channel.is-on .at-channel-icon { background: var(--azul-principal); color: var(--branco); }
.at-channel.is-disabled .at-channel-icon { color: var(--ds-slate-300); }
.at-channel-label { font-weight: 600; color: var(--ds-slate-900); }
.at-channel.is-disabled .at-channel-label { color: var(--ds-slate-400); }
.at-channel-hint { font-size: 12px; color: var(--ds-slate-500); line-height: 1.35; overflow-wrap: anywhere; }
.at-note { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; background: var(--ds-slate-50); border: 1px solid var(--ds-border); color: var(--ds-slate-600); font-size: 13px; }
.at-note > span { flex: 1; }

.at-empty { border: 1px dashed var(--ds-slate-300); border-radius: 12px; padding: 32px 24px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
.at-empty strong { font-size: 15px; font-weight: 600; }
.at-empty p { margin: 0; color: var(--ds-slate-500); max-width: 360px; }
.at-empty-icon { width: 44px; height: 44px; border-radius: 999px; background: var(--ds-slate-100); color: var(--ds-slate-500); display: flex; align-items: center; justify-content: center; }

.at-skeleton { display: flex; flex-direction: column; gap: 8px; }
.at-skeleton-row { height: 64px; border-radius: 12px; background: linear-gradient(90deg, var(--ds-slate-100), var(--ds-slate-50), var(--ds-slate-100)); background-size: 200% 100%; animation: at-shimmer 1.2s linear infinite; }

.at-device { display: grid; grid-template-columns: minmax(0, 1fr) 148px; gap: 16px; align-items: center; border: 1px solid var(--ds-border); border-radius: 12px; padding: 16px; }
.at-device-main { display: flex; flex-direction: column; gap: 10px; }
.at-qr { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
.at-qr img { width: 120px; height: 120px; border-radius: 10px; border: 1px solid var(--ds-slate-200); image-rendering: pixelated; }
.at-qr span { font-size: 12px; color: var(--ds-slate-500); }

.at-track { border: 1px solid var(--ds-border); border-radius: 12px; }
.at-track-head { padding: 12px 16px; border-bottom: 1px solid var(--ds-border-subtle); display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.at-track-head strong { font-size: 14px; font-weight: 600; }
.at-track-row { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 16px; color: var(--ds-slate-400); }
.at-track-dot { width: 20px; height: 20px; border-radius: 999px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border: 2px solid var(--ds-slate-200); color: var(--branco); transition: background-color 200ms ease, border-color 200ms ease; }
.at-track-row.is-ok { color: var(--ds-slate-900); }
.at-track-row.is-ok .at-track-dot { background: var(--ds-emerald-500); border-color: var(--ds-emerald-500); animation: at-pop 320ms cubic-bezier(0.16, 1, 0.3, 1); }
.at-track-row.is-error { color: var(--ds-red-700); }
.at-track-row.is-error .at-track-dot { background: var(--ds-red-500); border-color: var(--ds-red-500); }
.at-track-row.is-pending { color: var(--ds-slate-700); }
.at-track-row.is-pending .at-track-dot { border-color: var(--ds-brand-200); color: var(--azul-principal); }
.at-track-time { font-size: 13px; color: var(--ds-slate-400); font-variant-numeric: tabular-nums; }
.at-track-foot { margin: 0; padding: 10px 16px 14px; color: var(--ds-slate-500); font-size: 13px; border-top: 1px solid var(--ds-border-subtle); }

.at-alert { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: 12px; font-size: 13px; line-height: 1.45; animation: at-in 200ms ease-out; }
.at-alert > svg { flex-shrink: 0; margin-top: 1px; }
.at-alert > span { flex: 1; }
.at-alert.is-red { background: var(--ds-red-50); border: 1px solid var(--ds-red-200); color: var(--ds-red-900); }
.at-alert.is-red > svg { color: var(--ds-red-600); }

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
}
@media (prefers-reduced-motion: reduce) {
  .at-in, .at-alert, .at-track-row.is-ok .at-track-dot { animation: none; }
  .at-spin, .at-skeleton-row { animation: none; }
}
</style>

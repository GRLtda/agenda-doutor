<script setup>
// "Aplicar termo de consentimento": escolher o modelo, como vai assinar e acompanhar até a assinatura.
// Abre na ficha e dentro do atendimento (appointmentId): só lá o texto fala em atendimento. Contrato de erros CONSENT_* da API.
// Documentação: docs/atendimento.md#aplicar-termo
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import StatusPill from '@/components/global/StatusPill.vue'
import AppButton from '@/components/global/AppButton.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import { stepIcon } from '@/components/global/stepIcon'
import StepSuccess from '@/components/global/StepSuccess.vue'
import StepLinkCard from '@/components/global/StepLinkCard.vue'
import ConsentSignOverlay from './ConsentSignOverlay.vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { useCrmStore } from '@/stores/crm'
import { usePermissions } from '@/composables/usePermissions'
import { getConsentTermOptions, getConsentTermStatus, previewConsentTerm } from '@/api/consent-terms'
import { describeConsentApplyError } from '@/utils/attendanceErrors'
import { parseApiError } from '@/utils/apiError'
import { phoneLabel } from '@/utils/patientSituation'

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
const selectedId = ref(null)

const subtitle = computed(() => {
  const parts = [patient.value.name, procedureNames.value.join(', ')].filter(Boolean)
  return parts.join(' · ')
})
const hasTemplates = computed(() => templates.value.length > 0)
const options = computed(() => templates.value.map((t) => ({ value: t._id, label: t.name, detail: templateMeta(t), suggested: t.suggested, signed: t.signed })))
const selected = computed(() => templates.value.find((t) => t._id === selectedId.value) || null)

const dateBR = (value) => (value ? new Date(value).toLocaleDateString('pt-BR') : '')
const timeBR = (value) => (value ? new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—')
function templateMeta(t) {
  if (t.signed) return t.lastSignedAt ? `Assinado em ${dateBR(t.lastSignedAt)}` : 'Já assinado'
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
// WhatsApp é o padrão: vem marcado sempre que a clínica está conectada e o paciente tem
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
    hint: whatsappBlockReason.value === 'off' ? 'Não conectado' : whatsappBlockReason.value === 'no-phone' ? 'Sem celular no cadastro' : phoneLabel(patient.value),
    icon: 'chat',
    disabled: !!whatsappBlockReason.value,
  }]),
  { id: 'device', label: 'Neste aparelho', hint: 'Assina agora, na sua frente', icon: 'smartphone', disabled: false },
  { id: 'link', label: 'Só o link', hint: 'Copie e envie por onde quiser', icon: 'link', disabled: false },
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
const channelOptions = computed(() => channels.value.map(({ id, hint, ...c }) => ({ ...c, value: id, detail: hint })))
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
    templateError.value = 'Escolha o modelo que o paciente vai assinar.'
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
const firstName = computed(() => (patient.value.name || 'o paciente').split(' ')[0])
const doneText = computed(() => {
  if (isSigned.value) return `${firstName.value} assinou às ${timeBR(status.value.signedAt)}. O termo já está em Termos, na ficha do paciente.`
  return {
    device: 'Abra o termo em tela cheia e entregue o aparelho. Quem assina confere os dados, assina com o dedo e tira foto do documento.',
    whatsapp: 'O link vai por mensagem no WhatsApp. Você vê aqui quando for aberto e assinado.',
    link: 'Copie o link e envie para o paciente. Você vê aqui quando for aberto e assinado.',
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
    { label: 'Aberto pelo paciente', time: s.openedAt ? timeBR(s.openedAt) : '—', state: s.openedAt ? 'ok' : 'idle' },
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
    :finish-icon="stepIcon(term ? 'add' : { device: 'smartphone', whatsapp: 'send', link: 'link' }[channel])"
    error-title="Não foi possível gerar o link."
    retry-label="Tentar de novo"
    :loading="submitting"
    :success="!!term"
    :error="term ? '' : submitError"
    @finish="term ? applyAnother() : submit()"
    @close="$emit('close')"
  >

    <!-- Escolher -->
    <template v-if="!term">
      <div v-if="!loading && !loadError && !hasTemplates" class="empty">
        <strong>Nenhum modelo de termo ainda</strong>
        <p>{{ canManageTemplates ? 'Crie o primeiro em Configurações. Ele fica pronto para usar com todos os pacientes.' : 'Peça a quem cuida dos modelos da clínica para criar o primeiro.' }}</p>
        <AppButton v-if="canManageTemplates" variant="primary" @click="goToConsentTermSettings"><AnimatedIcon name="add" :size="16" />Criar modelo de termo</AppButton>
      </div>

      <template v-else>
        <PatientPanel title="Modelo" flush>
          <template #actions><AppButton v-if="canManageTemplates && hasTemplates" variant="outline" size="sm" @click="goToConsentTermSettings"><AnimatedIcon name="add" :size="16" />Novo modelo</AppButton></template>
          <ChoiceList
            v-model="selectedId"
            :options="options"
            label="Modelo do termo"
            placeholder="Buscar modelo"
            :loading="loading"
            :failure="loadError"
            :error="templateError"
            @retry="loadOptions"
          >
            <template #after="{ option }">
              <span v-if="option.suggested || option.signed" class="tags">
                <StatusPill v-if="option.suggested">Sugerido</StatusPill>
                <StatusPill v-if="option.signed" tone="success">Já assinado</StatusPill>
              </span>
            </template>
          </ChoiceList>
          <details v-if="selected" class="preview" @toggle="onPreviewToggle">
            <summary><AnimatedIcon name="view" :size="18" /><span>Ler o termo antes de aplicar</span><AnimatedIcon class="chevron" name="down" :size="18" /></summary>
            <div>
              <AppSkeleton v-if="previewState === 'loading' && !previewText" height="60px" />
              <p v-else-if="previewState === 'error' && !previewText" class="muted">O texto não carregou. <AppButton size="sm" variant="outline" @click="loadPreview">Tentar de novo</AppButton></p>
              <template v-else><p>{{ previewText }}</p><p class="muted">Nome, CPF e data entram sozinhos.</p></template>
            </div>
          </details>
        </PatientPanel>

        <PatientPanel v-if="!loading && !loadError" title="Como vai assinar" flush>
          <ChoiceList :model-value="channel" :options="channelOptions" label="Forma de assinatura" :search-from="99" :error="channelError" @update:model-value="pickChannel({ id: $event })">
            <template #before="{ option }"><AnimatedIcon class="channel-icon" :name="option.icon" :size="20" /></template>
          </ChoiceList>
          <div v-if="canSendWhatsapp && whatsappBlockReason === 'off' && canManageConnection" class="note">
            <span>Para enviar daqui, ligue o WhatsApp da clínica.</span>
            <AppButton size="sm" variant="outline" @click="goToWhatsappSettings">Conectar WhatsApp</AppButton>
          </div>
        </PatientPanel>
      </template>
    </template>

    <!-- Pronto -->
    <template v-else>
      <StepSuccess :title="doneTitle" :text="doneText" label="Termo aplicado com sucesso" />

      <div v-if="doneChannel === 'device' && !isSigned" class="device">
        <div>
          <AppButton variant="primary" size="lg" @click="openOnDevice"><AnimatedIcon name="smartphone" :size="18" />Abrir termo em tela cheia</AppButton>
          <p class="muted">{{ appointmentId ? 'Ao terminar, a tela volta sozinha para o atendimento.' : 'Ao terminar, a tela volta sozinha para cá.' }}</p>
        </div>
        <figure v-if="term.signQr">
          <img :src="term.signQr" alt="QR code do link de assinatura" width="112" height="112" />
          <figcaption>Ou abra em outro celular</figcaption>
        </figure>
      </div>

      <StepLinkCard
        label="Link de assinatura"
        input-label="Link de assinatura do termo"
        :link="signLink"
        :copied="copied"
        :hint="`Vale até ${validUntil}. Também fica em Termos, na ficha do paciente.`"
        @copy="copyLink"
      />

      <PatientPanel title="Acompanhamento" flush aria-live="polite">
        <template #actions><StatusPill class="track-status" :tone="isSigned ? 'success' : 'warning'">{{ isSigned ? 'Assinado' : 'Aguardando assinatura' }}</StatusPill></template>
        <p class="track-name">{{ term.templateName }}</p>
        <ol class="track">
          <li v-for="(e, i) in timeline" :key="i" :class="`is-${e.state}`">
            <AnimatedIcon :name="e.state === 'ok' ? 'tickCircle' : e.state === 'error' ? 'alert' : 'clock'" :size="18" />
            <span>{{ e.label }}</span><time>{{ e.time }}</time>
          </li>
        </ol>
        <p v-if="!isSigned && appointmentId" class="track-foot">Pode seguir com o atendimento. O item “Termo” da visão geral fica verde depois da assinatura.</p>
      </PatientPanel>
    </template>
  </StepDrawer>

  <ConsentSignOverlay
    v-if="deviceOpen && term"
    :token="term.patientAccessToken"
    @signed="onDeviceSigned"
    @close="deviceOpen = false"
  />
</template>

<style scoped>
p { margin: 0; line-height: 1.5; }
.muted { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.empty { display: grid; justify-items: center; gap: var(--ds-space-2); padding: var(--ds-space-12) var(--ds-space-4); text-align: center; }
.empty strong { font-size: var(--ds-font-lg); font-weight: 600; }
.empty p { max-width: 340px; margin-bottom: var(--ds-space-3); color: var(--ds-text-muted); }
.tags { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--ds-space-1); }
.channel-icon { flex-shrink: 0; color: var(--ds-text-secondary); }
.is-on .channel-icon { color: var(--azul-principal); }

.preview { border-top: 1px solid var(--ds-border); }
summary { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 48px; padding: 0 var(--ds-space-4); font-weight: 500; list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
summary span { flex: 1; }
summary:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.chevron { color: var(--ds-text-muted); transition: rotate var(--ds-duration-base) ease; }
.preview[open] .chevron { rotate: 180deg; }
.preview > div { display: grid; gap: var(--ds-space-3); padding: 0 var(--ds-space-4) var(--ds-space-4); overflow-wrap: anywhere; }

.note { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-2); padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }

.device { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-6); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); }
.device > div { display: grid; justify-items: start; gap: var(--ds-space-2); }
figure { display: grid; justify-items: center; gap: var(--ds-space-1); margin: 0; font-size: var(--ds-font-xs); text-align: center; color: var(--ds-text-muted); }

.track-status { margin-right: var(--ds-space-1); }
.track-name { padding: var(--ds-space-3) var(--ds-space-4); font-weight: 600; }
.track { margin: 0; padding: 0 var(--ds-space-4) var(--ds-space-2); list-style: none; }
.track li { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 40px; }
.track span { flex: 1; min-width: 0; }
.track svg { flex-shrink: 0; }
time { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.is-ok svg { color: var(--ds-emerald-600); }
.is-error { color: var(--ds-text-danger); }
.is-idle, .is-pending { color: var(--ds-text-muted); }
.track-foot { padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
@media (max-width: 640px) {
  .device { flex-direction: column; align-items: stretch; text-align: center; }
  .device > div { justify-items: stretch; }
  .tags { flex-direction: column; align-items: flex-end; }
}
@media (prefers-reduced-motion: reduce) { .chevron { transition: none; } }
</style>

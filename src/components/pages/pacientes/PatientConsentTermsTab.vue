<script setup>
// Termos da ficha: a lista de um lado e, do outro, o termo aberto com a assinatura. Regras: docs/detalhes-paciente.md
import { computed, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import CopyLinkButton from '@/components/global/CopyLinkButton.vue'
import AssignConsentTermModal from './modals/AssignConsentTermModal.vue'
import PatientPanel from './PatientPanel.vue'
import PatientSplit from './PatientSplit.vue'
import PatientSplitRow from './PatientSplitRow.vue'
import PatientStatusBadge from './PatientStatusBadge.vue'
import { renewConsentTermLink } from '@/api/consent-terms'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { useCrmStore } from '@/stores/crm'
import { apiMessage } from '@/utils/apiError'
import { deviceName, termHtml, termKind } from '@/utils/consentTerm'
import { formatDate, formatDateTime } from '@/utils/format'

const props = defineProps({ patientId: { type: String, default: '' }, patientName: { type: String, default: '' }, loading: Boolean })
const emit = defineEmits(['ask'])
const { can } = usePermissions()
const store = useConsentTermsStore()
const crm = useCrmStore()
const toast = useToast()

// ---- Lista ----
const KINDS = {
  signed: { tone: 'success', label: 'Assinado', date: term => `Em ${formatDate(term.signature?.signedAt || term.updatedAt)}` },
  pending: { tone: 'warning', label: 'Pendente', date: term => `Vence em ${formatDate(term.patientAccessTokenExpires)}` },
  expired: { tone: 'neutral', label: 'Expirado', date: term => `Venceu em ${formatDate(term.patientAccessTokenExpires)}` },
}
const state = ref('waiting') // waiting | ready | failed
async function load() {
  const { patientId } = props
  if (!patientId) return
  state.value = 'waiting'
  const result = await store.fetchTermsForPatient(patientId)
  if (patientId === props.patientId) state.value = result?.success === false ? 'failed' : 'ready'
}
watch(() => props.patientId, load, { immediate: true })
if (props.patientId && can('marketing.enviar')) crm.getInitialStatus({ showToast: false })

const terms = computed(() => (state.value === 'ready' ? store.patientTerms : []).map(term => ({ ...term, kind: termKind(term), name: term.template?.name || 'Termo' })))
// Expirados ficam recolhidos no fim, como nas anamneses.
const showExpired = ref(false)
const expired = computed(() => terms.value.filter(({ kind }) => kind === 'expired'))
const live = computed(() => terms.value.filter(({ kind }) => kind !== 'expired'))
const isExpanded = computed(() => showExpired.value || !live.value.length)
const shown = computed(() => (isExpanded.value ? [...live.value, ...expired.value] : live.value))

const selected = ref(null) // null: ninguém escolheu ainda
const split = ref(null)
const current = computed(() => terms.value.find(({ _id }) => _id === selected.value) || shown.value[0])
function pick(id) { selected.value = id; split.value?.toTop() }

// Ver se já assinou: as setas correm até a lista chegar.
const arrows = ref(null)
const isReloading = ref(false)
async function reload() {
  if (isReloading.value) return
  isReloading.value = true
  const spin = setInterval(() => arrows.value?.play(), 100)
  try { await store.fetchTermsForPatient(props.patientId, { keepList: true }) } finally { clearInterval(spin); isReloading.value = false }
}

// ---- Aberto ----
const html = computed(() => termHtml(current.value?.renderedContent))
const link = computed(() => (current.value?.patientAccessToken ? `${window.location.origin}/termo/${current.value.patientAccessToken}` : ''))
const waitingFor = computed(() => {
  const { kind, openedAt, notificationError, patientAccessTokenExpires } = current.value
  if (kind === 'expired') return `O link venceu em ${formatDate(patientAccessTokenExpires)} e o paciente não assinou.`
  if (openedAt) return `O paciente abriu em ${formatDateTime(openedAt)} e ainda não assinou.`
  if (notificationError) return `${notificationError} Copie o link e mande por fora.`
  return `Esperando o paciente assinar. O link vale até ${formatDate(patientAccessTokenExpires)}.`
})
const signature = computed(() => (current.value?.kind === 'signed' ? current.value.signature : null))
const isPicture = computed(() => /^(https?:|data:image)/.test(signature.value?.imageData || ''))
const proof = computed(() => signature.value && [
  ['Assinado em', formatDateTime(signature.value.signedAt, '')],
  ['Aparelho', deviceName(signature.value.userAgent)],
  ['Endereço IP', signature.value.ipAddress],
  ['Confirmou', [signature.value.acceptedTerms && 'Leu e aceitou', signature.value.identityConfirmation && 'é o paciente'].filter(Boolean).join(', ')],
].filter(([, value]) => value))

// ---- Ações ----
const firstName = computed(() => props.patientName.trim().split(' ')[0] || 'O paciente')
const busy = ref('') // resend | send | pdf
async function run(name, action) {
  if (busy.value) return null
  busy.value = name
  try { return await action() } finally { busy.value = '' }
}
async function canNotify() {
  if (!can('marketing.enviar')) return false
  if (crm.status !== 'connected') await crm.getInitialStatus({ showToast: false })
  return crm.status === 'connected'
}
async function askResend(term) {
  const notify = await run('resend', canNotify)
  if (notify === null) return
  emit('ask', {
    title: 'Deseja enviar de novo?',
    description: notify ? `${firstName.value} recebe um link novo pelo WhatsApp e tem mais 30 dias para assinar.` : 'O link novo vale por 30 dias. A mensagem não sai sozinha agora: depois é só copiar o link e mandar.',
    confirmLabel: 'Sim', cancelLabel: 'Não', variant: 'primary', run: () => resend(term, notify),
  })
}
const resend = (term, notify) => run('resend', async () => {
  try {
    await renewConsentTermLink(props.patientId, term._id, notify ? { channel: 'whatsapp' } : {})
  } catch (error) { return toast.error(apiMessage(error, 'O termo não foi enviado. Confira sua conexão e tente de novo.')) }
  selected.value = term._id
  await store.fetchTermsForPatient(props.patientId, { keepList: true })
  toast.success(notify ? 'Pronto! O link vai pelo WhatsApp do paciente.' : 'Link novo pronto. Agora é só copiar e mandar.')
})
async function askSend(term) {
  const notify = await run('send', canNotify)
  if (notify === null) return
  if (!notify) return toast.warning('O WhatsApp da clínica não está conectado. Confira em Marketing > Conexão.')
  emit('ask', {
    title: 'Deseja enviar o termo assinado?', description: `${firstName.value} recebe o PDF pelo WhatsApp.`,
    confirmLabel: 'Sim', cancelLabel: 'Não', variant: 'primary', run: () => run('send', () => store.sendPdfToPatient(props.patientId, term._id)),
  })
}
const download = term => run('pdf', () => store.downloadPdf(props.patientId, term._id, term.name))

const isAssigning = ref(false)
async function onApplied(term) {
  await store.fetchTermsForPatient(props.patientId, { keepList: true }) // a resposta da criação vem sem o nome do modelo
  if (term?._id) selected.value = term._id
}
</script>

<template>
  <AssignConsentTermModal v-if="isAssigning" :patient-id="patientId" @applied="onApplied" @close="isAssigning = false" />

  <PatientPanel v-if="state === 'failed' || (state === 'ready' && !terms.length)" class="is-alone" title="Termos" flush>
    <div class="note">
      <template v-if="state === 'failed'">
        <strong>Os termos não carregaram</strong>
        <p>Confira sua conexão e tente de novo.</p>
        <AppButton size="sm" variant="outline" @click="load"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton>
      </template>
      <template v-else>
        <strong>Nenhum termo enviado</strong>
        <p>{{ can('termos.edit') ? 'Escolha um modelo e o paciente assina pelo celular ou aqui na clínica.' : 'Os termos do paciente aparecem aqui.' }}</p>
        <AppButton v-if="can('termos.edit')" size="sm" variant="primary" @click="isAssigning = true"><AnimatedIcon name="add" :size="16" />Enviar termo</AppButton>
      </template>
    </div>
  </PatientPanel>

  <PatientSplit v-else ref="split" :is-open="Boolean(selected && current)" back="Todos os termos" :aria-busy="state === 'waiting'" @back="selected = null">
    <template #list>
      <PatientPanel title="Termos" flush>
        <template v-if="state === 'ready'" #actions>
          <span class="tools">
            <AppButton class="reload" size="sm" variant="outline" :disabled="isReloading" title="Ver se já assinou" aria-label="Ver se já assinou" @click="reload"><AnimatedIcon ref="arrows" click-only name="refresh" :size="16" /></AppButton>
            <AppButton v-if="can('termos.edit')" size="sm" variant="outline" @click="isAssigning = true"><AnimatedIcon name="add" :size="16" />Novo</AppButton>
          </span>
        </template>
        <ul v-if="state === 'waiting'" aria-hidden="true"><li v-for="n in 3" :key="n" class="waiting"><AppSkeleton width="62%" height="14px" /><AppSkeleton width="38%" height="12px" /></li></ul>
        <ul v-else>
          <li v-for="term in shown" :key="term._id"><PatientSplitRow :title="term.name" :detail="KINDS[term.kind].date(term)" :is-current="current._id === term._id" @click="pick(term._id)"><PatientStatusBadge :tone="KINDS[term.kind].tone">{{ KINDS[term.kind].label }}</PatientStatusBadge></PatientSplitRow></li>
          <li v-if="expired.length && live.length"><button type="button" class="more" :aria-expanded="isExpanded" @click="showExpired = !showExpired">{{ showExpired ? 'Esconder' : 'Ver' }} {{ expired.length }} {{ expired.length === 1 ? 'expirado' : 'expirados' }}</button></li>
        </ul>
      </PatientPanel>
    </template>

    <PatientPanel v-if="state === 'waiting'" title="Termo" flush>
      <div class="paper" aria-hidden="true"><AppSkeleton v-for="n in 9" :key="n" class="line" :width="n % 4 === 0 ? '58%' : '100%'" height="13px" /></div>
    </PatientPanel>
    <PatientPanel v-else :key="current._id" :title="current.name" flush>
      <template v-if="signature" #actions><AppButton size="sm" variant="outline" :loading="busy === 'pdf'" :disabled="Boolean(busy)" @click="download(current)"><AnimatedIcon name="download" :size="16" />PDF</AppButton></template>
      <div class="reader ds-enter" tabindex="0" role="region" :aria-label="current.name">
        <div v-if="signature" class="answer is-good">
          <p>Assinado em {{ formatDateTime(signature.signedAt) }}.</p>
          <AppButton v-if="can('termos.edit') && can('marketing.enviar')" size="sm" variant="outline" :loading="busy === 'send'" :disabled="Boolean(busy)" @click="askSend(current)"><AnimatedIcon name="send" :size="16" />Enviar ao paciente</AppButton>
        </div>
        <div v-else class="answer" :class="{ 'is-warning': current.kind === 'expired' || current.notificationError }">
          <p>{{ waitingFor }}</p>
          <span v-if="can('termos.edit')" class="tools">
            <CopyLinkButton v-if="current.kind === 'pending' && link" :link="link" />
            <AppButton size="sm" :variant="current.kind === 'expired' ? 'primary' : 'outline'" :loading="busy === 'resend'" :disabled="Boolean(busy)" @click="askResend(current)"><AnimatedIcon name="send" :size="16" />Enviar de novo</AppButton>
          </span>
        </div>

        <!-- eslint-disable-next-line vue/no-v-html -- termHtml limpa o conteúdo -->
        <div class="paper" v-html="html" />

        <figure v-if="signature">
          <img v-if="isPicture" :src="signature.imageData" alt="Assinatura do paciente">
          <span v-else class="typed">{{ signature.imageData }}</span>
          <figcaption>{{ patientName }}</figcaption>
        </figure>
        <dl v-if="proof" class="facts"><div v-for="[label, value] in proof" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div></dl>
      </div>
    </PatientPanel>
  </PatientSplit>
</template>

<style scoped>
.is-alone { flex: 1; }
ul, dl, dd, p, figure { margin: 0; padding: 0; list-style: none; }
li + li { border-top: 1px solid var(--ds-border); }
.tools { display: flex; flex: none; align-items: center; gap: 6px; }
.tools .reload { width: var(--ds-control-height-sm); padding: 0; }
.tools .reload:disabled { opacity: 1; }
.more { width: 100%; min-height: 44px; padding: 0 var(--ds-space-4); border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; text-align: left; color: var(--ds-text-muted); cursor: pointer; }
.more:hover { color: var(--azul-principal); }
.more:focus-visible, .reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.waiting { display: grid; align-content: center; gap: 8px; min-height: 62px; padding: 10px var(--ds-space-4); }
.line + .line { margin-top: 12px; }

.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.answer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-2) var(--ds-space-3); min-height: 56px; padding: 10px var(--ds-space-4); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface-subtle); font-size: var(--ds-font-base); line-height: 1.45; }
.answer p { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
.answer.is-good { background: var(--ds-emerald-50); color: var(--ds-emerald-700); }
.answer.is-warning { background: var(--ds-amber-50); color: var(--ds-amber-700); }

/* O texto do termo, com medida boa de leitura. */
.paper { max-width: 720px; padding: var(--ds-space-4); overflow-wrap: anywhere; font-size: var(--ds-font-base); line-height: 1.6; color: var(--ds-text-secondary); }
.paper :deep(:is(p, ul, ol, table, blockquote)) { margin: 0 0 10px; }
.paper :deep(:is(h1, h2, h3, h4)) { margin: 18px 0 6px; font-size: var(--ds-font-md); font-weight: 600; line-height: 1.35; color: var(--ds-text); }
.paper :deep(> :first-child) { margin-top: 0; }
.paper :deep(ul) { padding-left: 20px; list-style: disc; }
.paper :deep(ol) { padding-left: 20px; list-style: decimal; }
.paper :deep(:is(strong, b)) { font-weight: 600; color: var(--ds-text); }
.paper :deep(:is(em, i)) { font-style: italic; }

figure { display: grid; justify-items: center; padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
figure img { max-width: 240px; height: 84px; object-fit: contain; }
.typed { display: grid; place-items: center; min-height: 84px; font-size: 24px; font-style: italic; }
figcaption { min-width: 240px; padding-top: 8px; border-top: 1px solid var(--ds-border-strong, var(--ds-border)); font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: var(--ds-space-3); padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
dt { margin-bottom: 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dd { overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 500; font-variant-numeric: tabular-nums; }

.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-6, 32px) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
@container (max-width: 620px) {
  .reader { flex: none; overflow: visible; }
  .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

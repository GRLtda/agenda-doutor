<script setup>
// Termo aberto: a situação em cima, o texto e, assinado, a assinatura com as provas. Usado na ficha e na lista da clínica.
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import CopyLinkButton from '@/components/global/CopyLinkButton.vue'
import { deviceName, termHtml } from '@/utils/consentTerm'
import { formatDate, formatDateTime } from '@/utils/format'
const props = defineProps({
  term: { type: Object, required: true }, // o termo da API com { kind }: signed, pending ou expired
  label: { type: String, default: 'Termo' },
  patientName: { type: String, default: '' },
  link: { type: String, default: '' }, // vazio: sem o botão de copiar
  canEdit: Boolean,
  canSend: Boolean, // mandar o assinado pelo WhatsApp
  isQuiet: Boolean, // a tela já tem um botão principal: enviar de novo fica branco
  busy: { type: String, default: '' }, // resend, send ou pdf
})
defineEmits(['resend', 'send'])
const html = computed(() => termHtml(props.term.renderedContent))
const waitingFor = computed(() => {
  const { kind, openedAt, notificationError, patientAccessTokenExpires } = props.term
  if (kind === 'expired') return `O link venceu em ${formatDate(patientAccessTokenExpires)} e o paciente não assinou.`
  if (openedAt) return `O paciente abriu em ${formatDateTime(openedAt)} e ainda não assinou.`
  if (notificationError) return `${notificationError}${props.link ? ' Copie o link e mande por fora.' : ''}`
  return `Esperando o paciente assinar. O link vale até ${formatDate(patientAccessTokenExpires)}.`
})
const signature = computed(() => (props.term.kind === 'signed' ? props.term.signature : null))
const isPicture = computed(() => /^(https?:|data:image)/.test(signature.value?.imageData || ''))
const proof = computed(() => signature.value && [
  ['Assinado em', formatDateTime(signature.value.signedAt, '')],
  ['Aparelho', deviceName(signature.value.userAgent)],
  ['Endereço IP', signature.value.ipAddress],
  ['Confirmou', [signature.value.acceptedTerms && 'Leu e aceitou', signature.value.identityConfirmation && 'é o paciente'].filter(Boolean).join(', ')],
].filter(([, value]) => value))
</script>

<template>
  <div class="reader ds-enter" tabindex="0" role="region" :aria-label="label">
    <div v-if="signature" class="answer is-good">
      <p>Assinado em {{ formatDateTime(signature.signedAt) }}.</p>
      <AppButton v-if="canSend" size="sm" variant="outline" :loading="busy === 'send'" :disabled="Boolean(busy)" @click="$emit('send')"><AnimatedIcon name="send" :size="16" />Enviar ao paciente</AppButton>
    </div>
    <div v-else class="answer" :class="{ 'is-warning': term.kind === 'expired' || term.notificationError }">
      <p>{{ waitingFor }}</p>
      <span v-if="canEdit || (link && term.kind === 'pending')" class="tools">
        <CopyLinkButton v-if="term.kind === 'pending' && link" :link="link" />
        <AppButton v-if="canEdit" size="sm" :variant="term.kind === 'expired' && !isQuiet ? 'primary' : 'outline'" :loading="busy === 'resend'" :disabled="Boolean(busy)" @click="$emit('resend')"><AnimatedIcon name="send" :size="16" />Enviar de novo</AppButton>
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
</template>

<style scoped>
dl, dd, p, figure { margin: 0; padding: 0; }
.tools { display: flex; flex: none; align-items: center; gap: 6px; }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.answer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-2) var(--ds-space-3); min-height: 56px; padding: 10px var(--ds-space-4); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface-subtle); font-size: var(--ds-font-base); line-height: 1.45; }
.answer p { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
.answer.is-good { background: var(--ds-emerald-50); color: var(--ds-emerald-700); }
.answer.is-warning { background: var(--ds-amber-50); color: var(--ds-amber-700); }

/* Texto, assinatura e provas numa coluna só, com medida boa de leitura. */
.paper, figure, .facts { max-width: 720px; margin-inline: auto; }
.paper { padding: var(--ds-space-4); overflow-wrap: anywhere; font-size: var(--ds-font-base); line-height: 1.6; color: var(--ds-text-secondary); }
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
@container (max-width: 620px) {
  .reader { flex: none; overflow: visible; }
  .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

<script setup>
// Número conectado: de quem é, desde quando e o último envio, que prova que está saindo mensagem.
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useTimestamp } from '@vueuse/core'
import { listMessageLogs } from '@/api/crm'
import AppButton from '@/components/global/AppButton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { usePermissions } from '@/composables/usePermissions'
import { dayLabel, timeHM } from '@/features/chat/chatFormat'
import { initials } from '@/utils/patientSituation'
import { logSituation } from '../messageLog'

const props = defineProps({ account: { type: Object, required: true }, phone: { type: String, required: true } })
const { can } = usePermissions()
const router = useRouter()

const failedPhoto = ref(false)
watch(() => props.account.profileImage, () => { failedPhoto.value = false })
const name = computed(() => props.account.username || props.account.name || 'Conta conectada')
const kind = computed(() => ({ true: 'Conta comercial', false: 'Conta pessoal' })[props.account.instance?.isBusiness] || 'Não informado pelo WhatsApp')

const now = useTimestamp({ interval: 60_000 })
const linkedAt = computed(() => { const date = new Date(props.account.linkedAt || NaN); return date.getTime() <= now.value ? date : null })
const linkedSince = computed(() => (linkedAt.value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(linkedAt.value) : 'Data não informada'))
const linkedAge = computed(() => {
  if (!linkedAt.value) return ''
  const minutes = Math.floor((now.value - linkedAt.value) / 60_000)
  if (minutes < 1) return 'Agora'
  const [amount, one, many] = minutes < 60 ? [minutes, 'minuto', 'minutos'] : minutes < 1440 ? [Math.floor(minutes / 60), 'hora', 'horas'] : [Math.floor(minutes / 1440), 'dia', 'dias']
  return `Há ${amount} ${amount === 1 ? one : many}`
})

const last = ref(null)
onMounted(async () => {
  if (!can('marketing.view')) return
  try { last.value = (await listMessageLogs({ limit: 1 })).data.logs[0] || null } catch { /* sem o último envio a tela continua completa */ }
})
</script>

<template>
  <PatientPanel class="connection-account" title="Número conectado" flush>
    <template v-if="last" #actions><AppButton size="sm" variant="outline" @click="router.push({ name: 'marketing-logs' })">Ver histórico</AppButton></template>
    <div class="who">
      <span class="avatar"><img v-if="account.profileImage && !failedPhoto" :src="account.profileImage" :alt="`Foto de ${name}`" referrerpolicy="no-referrer" @error="failedPhoto = true" /><b v-else class="avatar-initials">{{ initials(name) }}</b></span>
      <div><strong>{{ name }}</strong><p class="phone">{{ phone }}</p></div>
    </div>
    <dl>
      <div v-if="last"><dt>Última mensagem</dt><dd class="last"><i :style="{ background: logSituation(last).color }" />{{ logSituation(last).word }}<small>{{ dayLabel(last.createdAt) }}, {{ timeHM(last.createdAt) }}</small></dd></div>
      <div><dt>Conectado</dt><dd><span v-if="linkedAge" class="linked-age">{{ linkedAge }}</span><small class="linked-date">{{ linkedSince }}</small></dd></div>
      <div><dt>Tipo de conta</dt><dd class="account-type">{{ kind }}</dd></div>
      <div v-if="account.bio"><dt>Recado</dt><dd class="account-bio">{{ account.bio }}</dd></div>
    </dl>
  </PatientPanel>
</template>

<style scoped>
.who { display: flex; align-items: center; gap: var(--ds-space-4); padding: var(--ds-space-5) var(--ds-space-4); }
.avatar { display: grid; flex: none; place-items: center; overflow: hidden; width: 64px; height: 64px; border-radius: 50%; background: var(--ds-surface-brand); color: var(--azul-principal); }
.avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initials { font-size: 1.25rem; font-weight: 600; }
.who div { min-width: 0; }
.who strong { display: block; overflow-wrap: anywhere; font-size: 1.25rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.phone { margin: 4px 0 0; font-size: var(--ds-font-md); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
dl, dd { margin: 0; }
dl { font-size: var(--ds-font-base); }
dl > div { display: grid; grid-template-columns: 140px minmax(0, 1fr); align-items: center; gap: var(--ds-space-3); min-height: 48px; padding: 10px var(--ds-space-4); border-top: 1px solid var(--ds-border); box-sizing: border-box; }
dt { color: var(--ds-text-muted); }
dd { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px var(--ds-space-2); font-weight: 500; }
dd small { font-size: var(--ds-font-sm); font-weight: 400; color: var(--ds-text-muted); }
.last i { align-self: center; width: 8px; height: 8px; border-radius: 50%; }
.account-bio { display: block; font-weight: 400; line-height: 1.5; white-space: pre-line; overflow-wrap: anywhere; }
@media (max-width: 768px) { dl > div { grid-template-columns: 116px minmax(0, 1fr); } }
</style>

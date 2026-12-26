<script setup>
// Marketing → Conexão: responde se o WhatsApp da clínica está funcionando e o que fazer quando não está. Docs: docs/conexao-whatsapp.md
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import ConnectionAccount from '@/features/marketing/components/ConnectionAccount.vue'
import ConnectionPairing from '@/features/marketing/components/ConnectionPairing.vue'
import MarketingPage from '@/features/marketing/components/MarketingPage.vue'
import RefreshButton from '@/features/marketing/components/RefreshButton.vue'
import { useCrmStore } from '@/stores/crm'
import { usePermissions } from '@/composables/usePermissions'

const crm = useCrmStore()
// Status, QR Code, código de pareamento e desconexão exigem marketing.conexao (a API barra tudo).
const { can } = usePermissions()
const checking = ref(true)
const refreshing = ref(false)
const busy = computed(() => refreshing.value || crm.isLoading)
const connected = computed(() => crm.status === 'connected')
watch(connected, isConnected => { if (isConnected) crm.clearPairing() }) // o código usado não volta numa próxima vez
const pairing = computed(() => ['creating_qr', 'initializing', 'qrcode_pending', 'qrcode'].includes(crm.status))

const account = computed(() => crm.connections[0] || {})
const phone = computed(() => {
  const number = String(account.value.number || '').split('@')[0].split(':')[0]
  if (!/^\d{8,15}$/.test(number)) return 'Número não informado'
  return /^55\d{10,11}$/.test(number) ? `+55 (${number.slice(2, 4)}) ${number.slice(4, -4)}-${number.slice(-4)}` : `+${number}`
})

// A resposta da tela: uma palavra, uma cor e o que isso quer dizer para a clínica.
const answer = computed(() => {
  if (connected.value) return { title: 'Está funcionando', color: 'var(--ds-emerald-500)', text: account.value.number ? `As mensagens da clínica saem por ${phone.value}.` : 'As mensagens da clínica saem por este WhatsApp.' }
  if (crm.status === 'reconnecting') return { title: 'Voltando sozinho', color: 'var(--ds-amber-500)', text: 'A conexão caiu e está voltando. Não é preciso ler o QR Code de novo: as mensagens automáticas esperam e saem quando o WhatsApp voltar. Se demorar, confira se o celular da clínica está com internet.' }
  if (crm.status === 'api_error') return { title: 'Não deu para verificar', color: 'var(--ds-amber-500)', text: crm.connectionError || 'Isso não quer dizer que o WhatsApp caiu. Tente de novo em instantes.', isError: true }
  if (pairing.value) return { title: 'Falta conectar', color: 'var(--ds-blue-500)', text: 'Termine no celular da clínica. Esta tela avisa quando der certo.' }
  return { title: 'Não está conectado', color: 'var(--ds-red-500)', text: 'Nenhuma mensagem sai até você conectar o número da clínica.' }
})

let mounted = true
async function refresh() {
  if (!can('marketing.conexao')) { checking.value = false; return }
  refreshing.value = true
  try { await crm.getInitialStatus({ showToast: false }) } finally {
    checking.value = refreshing.value = false
    if (mounted) crm.watchStatus()
  }
}
onMounted(refresh)
onUnmounted(() => { mounted = false; crm.unwatchStatus() })

const isAsking = ref(false)
async function disconnect() { await crm.logoutConnection(); isAsking.value = false }
</script>

<template>
  <MarketingPage v-if="can('marketing.conexao')" class="whatsapp-connection" title="Conexão" subtitle="O WhatsApp que manda as mensagens da clínica.">
    <template #actions><RefreshButton label="Verificar de novo" :run="refresh" /></template>

    <section v-if="checking" class="answer skeleton-state" aria-label="Verificando a conexão" aria-busy="true"><div class="card"><AppSkeleton width="260px" height="36px" /><AppSkeleton height="10px" border-radius="99px" /><AppSkeleton width="min(320px, 80%)" height="16px" /></div></section>
    <section v-else class="answer" :role="answer.isError ? 'alert' : undefined">
      <div class="card">
        <h2 class="status" role="status">{{ answer.title }}</h2>
        <i class="bar" :style="{ background: answer.color }" />
        <div class="line">
          <p>{{ answer.text }}</p>
          <AppButton v-if="answer.isError" size="sm" variant="outline" :disabled="busy" @click="refresh">Tentar de novo</AppButton>
          <AppButton v-else-if="connected || crm.status === 'reconnecting'" size="sm" variant="outline" :disabled="busy" @click="isAsking = true">Desconectar</AppButton>
        </div>
      </div>
    </section>

    <div v-if="checking" class="columns" aria-hidden="true"><PatientPanel v-for="n in 2" :key="n" title=""><div class="ghost"><AppSkeleton v-for="line in 5" :key="line" :width="`${84 - (line % 3) * 16}%`" height="16px" /></div></PatientPanel></div>
    <div v-else-if="connected" class="columns">
      <ConnectionAccount :account="account" :phone="phone" />
      <PatientPanel class="privacy" title="Bom saber" flush>
        <ul>
          <li><h3>Sobre suas mensagens</h3><p>Esta tela não exibe suas conversas. A integração recebe e armazena mensagens e processa seu conteúdo para os envios e as automações da clínica.</p></li>
          <li><h3>Sem espelhamento do celular</h3><p>A conexão não mostra a tela do seu aparelho nem o que acontece em outros aplicativos.</p></li>
          <li><h3>Dá para sair pelo celular também</h3><p>No WhatsApp, abra Aparelhos conectados. Se remover por lá, as mensagens da clínica param de sair.</p></li>
        </ul>
      </PatientPanel>
    </div>
    <template v-else-if="pairing || crm.status === 'disconnected'">
      <div class="columns"><ConnectionPairing :pairing="pairing" :busy="busy" /></div>
      <p class="fine">Depois de conectar, a integração recebe e armazena mensagens e processa seu conteúdo para os envios e as automações da clínica.</p>
    </template>

    <AppConfirmDialog v-model="isAsking" title="Desconectar o WhatsApp?" description="Nenhuma mensagem da clínica sai até conectar de novo, com um novo QR Code." confirm-label="Desconectar" :loading="crm.isLoading" @confirm="disconnect" />
  </MarketingPage>
</template>

<style scoped>
.answer { padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.card { display: grid; gap: var(--ds-space-3); padding: var(--ds-space-5); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.status { font-size: 2.25rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; }
.bar { display: block; height: 10px; border-radius: 99px; transition: background-color var(--ds-duration-slow) ease; }
.line { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); min-height: 32px; }
p { max-width: 720px; margin: 0; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
.line > :last-child:not(p) { flex: none; }
.columns { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(300px, 1fr); gap: var(--ds-space-4); }
.ghost { display: grid; gap: var(--ds-space-5); }
ul { margin: 0; padding: 0; list-style: none; }
li { padding: var(--ds-space-4); }
li + li { border-top: 1px solid var(--ds-border); }
h3 { margin-bottom: 2px; font-size: var(--ds-font-base); font-weight: 600; }
.fine { font-size: var(--ds-font-sm); }
@container (max-width: 760px) { .columns { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 768px) {
  .answer { padding: 0; background: none; }
  .card { padding: var(--ds-space-4); }
  .status { font-size: 1.75rem; }
  .line { flex-direction: column; align-items: flex-start; }
  .line :deep(.app-button) { height: var(--ds-control-height-md); }
}
</style>

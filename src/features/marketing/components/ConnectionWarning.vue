<script setup>
// Aviso de que o WhatsApp da clínica não está conectado: sem ele, nenhuma mensagem sai. Só para quem pode ver a conexão.
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useIntervalFn } from '@vueuse/core'
import { checkWhatsAppStatus } from '@/api/crm'
import AppButton from '@/components/global/AppButton.vue'
import { usePermissions } from '@/composables/usePermissions'
import { connectionStatusOf } from '@/stores/crm'

const { can } = usePermissions()
const router = useRouter()
const status = ref('') // vazio: ainda não se sabe, então não avisa
const text = computed(() => {
  if (!status.value || status.value === 'connected') return ''
  if (status.value === 'reconnecting') return 'A conexão caiu e está voltando. As mensagens esperam e saem sozinhas.'
  if (status.value === 'disconnected') return 'O WhatsApp da clínica está desconectado. Nada sai até você conectar.'
  return 'Falta terminar de conectar o WhatsApp da clínica. Nada sai até lá.' // QR Code ou código esperando
})
// Só pergunta a situação: não busca QR Code nem mexe na tela de Conexão.
async function check() {
  try { status.value = connectionStatusOf((await checkWhatsAppStatus()).data) } catch (error) { status.value = error.response?.status === 404 ? 'disconnected' : '' }
}
onMounted(() => { if (can('marketing.conexao')) check() })
useIntervalFn(() => { if (text.value && !document.hidden) check() }, 30_000)
</script>

<template>
  <p v-if="text" class="connection-warning" role="status">
    <span>{{ text }}</span>
    <AppButton v-if="status !== 'reconnecting'" size="sm" variant="outline" class="connect" @click="router.push({ name: 'marketing-conexao' })">Conectar</AppButton>
  </p>
</template>

<style scoped>
.connection-warning { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); min-height: 48px; margin: 0; padding: var(--ds-space-2) var(--ds-space-2) var(--ds-space-2) var(--ds-space-4); border: 1px solid var(--ds-warning-border); border-radius: var(--ds-radius-md); background: var(--ds-warning-bg); box-sizing: border-box; font-size: var(--ds-font-base); color: var(--ds-warning-text); }
.connect { flex: none; }
@media (max-width: 768px) { .connect { height: var(--ds-control-height-md); } }
</style>

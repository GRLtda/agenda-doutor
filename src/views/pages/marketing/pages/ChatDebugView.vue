<script setup>
// Marketing → Chat → Depuração: o que acontece por trás da sincronização do WhatsApp.
// Só para quem tem `chat.debug` (dono). Docs: docs/chat-whatsapp-debug.md
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Activity, ArrowLeft, LayoutDashboard, MessageSquare, RefreshCw, Users } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppTabs from '@/components/global/AppTabs.vue'
import Switch from '@/components/global/Switch.vue'
import ChatEmpty from '@/features/chat/components/ChatEmpty.vue'
import ChatDebugContacts from '@/features/chat/debug/components/ChatDebugContacts.vue'
import ChatDebugMessages from '@/features/chat/debug/components/ChatDebugMessages.vue'
import ChatDebugOverview from '@/features/chat/debug/components/ChatDebugOverview.vue'
import ChatDebugTimeline from '@/features/chat/debug/components/ChatDebugTimeline.vue'
import { useChatStore } from '@/stores/chat'

const chat = useChatStore()
const route = useRoute()
const router = useRouter()

const TABS = [
  { value: 'geral', label: 'Visão geral', icon: LayoutDashboard },
  { value: 'linha', label: 'Linha do tempo', icon: Activity },
  { value: 'contatos', label: 'Contatos', icon: Users },
  { value: 'mensagens', label: 'Mensagens', icon: MessageSquare },
]
const tab = computed({
  get: () => (TABS.some(item => item.value === route.query.aba) ? route.query.aba : 'geral'),
  set: value => router.replace({ query: { ...route.query, aba: value } }),
})
const live = ref(true)
const current = ref(null)
const ready = ref(false)
// Filtro por contato, vindo da aba Contatos ("Ver rastros").
const contact = ref({ id: '', label: '' })

onMounted(async () => {
  await chat.init()
  ready.value = true
})
const allowed = computed(() => chat.can('chat.debug'))
const COMPONENTS = { geral: ChatDebugOverview, linha: ChatDebugTimeline, contatos: ChatDebugContacts, mensagens: ChatDebugMessages }
const view = computed(() => COMPONENTS[tab.value])
const viewProps = computed(() => ({
  live: live.value,
  ...(tab.value === 'linha' ? { contactId: contact.value.id, contactLabel: contact.value.label } : {}),
}))

function showTraces({ id, label }) {
  contact.value = { id, label }
  tab.value = 'linha'
}
</script>

<template>
  <div class="dbg">
    <header class="dbg__head">
      <div>
        <router-link class="dbg__back" :to="{ name: 'marketing-chat' }"><ArrowLeft :size="14" aria-hidden="true" />Voltar ao chat</router-link>
        <h1>Depuração do chat</h1>
        <p>Veja o que acontece por trás da sincronização do WhatsApp: eventos que chegam, contatos, mensagens e falhas.</p>
      </div>
      <div v-if="allowed" class="dbg__actions">
        <Switch v-model="live" label="Atualização ao vivo" />
        <AppButton variant="outline" @click="current?.refresh?.()"><RefreshCw :size="15" aria-hidden="true" />Atualizar</AppButton>
      </div>
    </header>

    <div v-if="!ready" class="dbg__state" aria-busy="true">Abrindo a depuração…</div>
    <div v-else-if="chat.denied || !allowed" class="dbg__state">
      <ChatEmpty
        title="Depuração indisponível"
        text="Só o dono da clínica abre esta tela, e ela precisa estar ativa neste ambiente. Peça ao responsável para acessar ou ao suporte para ativar."
        illustration="select"
      >
        <AppButton variant="outline" :to="{ name: 'marketing-chat' }">Voltar ao chat</AppButton>
      </ChatEmpty>
    </div>

    <template v-else>
      <AppTabs v-model="tab" :items="TABS" />
      <KeepAlive>
        <component
          :is="view"
          :key="tab"
          ref="current"
          v-bind="viewProps"
          @show-traces="showTraces"
          @clear-contact="contact = { id: '', label: '' }"
        />
      </KeepAlive>
    </template>
  </div>
</template>

<style scoped>
.dbg { display: flex; flex-direction: column; gap: var(--ds-space-4); min-width: 0; }
.dbg__head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--ds-space-4); flex-wrap: wrap; }
.dbg__back { display: inline-flex; align-items: center; gap: 4px; margin-bottom: var(--ds-space-2); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-secondary); text-decoration: none; }
.dbg__back:hover { color: var(--azul-principal); }
.dbg h1 { margin: 0; font-size: var(--ds-font-xl); font-weight: 700; color: var(--ds-text); }
.dbg__head p { margin: 4px 0 0; max-width: 640px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); line-height: 1.5; }
.dbg__actions { display: flex; align-items: center; gap: var(--ds-space-4); flex-wrap: wrap; }
.dbg__state { min-height: 320px; display: flex; align-items: center; justify-content: center; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
@media (max-width: 640px) { .dbg__actions { width: 100%; justify-content: space-between; } }
</style>

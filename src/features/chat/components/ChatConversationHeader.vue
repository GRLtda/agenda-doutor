<script setup>
// Cabeçalho da conversa: contato, atalhos do paciente (agendar, vincular) e menu. Responsável, assumir,
// transferir e finalizar só existem no modo equipe. Ações aparecem só para quem tem a permissão.
import { computed } from 'vue'
import { Archive, ArchiveRestore, ArrowLeft, Bell, BellOff, CalendarPlus, CheckCircle2, Link2, Maximize2, PanelRight, Pin, PinOff, RotateCcw, UserCheck, UserMinus, UserRound, Users, X } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import ChatAvatar from './ChatAvatar.vue'
import { contactName } from '../chatFormat'
import { useMedia } from '../useMedia'

const props = defineProps({
  conversation: { type: Object, required: true },
  meId: { type: String, default: null },
  can: { type: Function, required: true },
  busy: { type: String, default: '' },
  showBack: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
  panelOpen: { type: Boolean, default: false },
  showPanelToggle: { type: Boolean, default: true },
  teamMode: { type: Boolean, default: false },
  canSchedule: { type: Boolean, default: false },
  typingName: { type: String, default: '' },
})
const emit = defineEmits(['schedule', 'link-patient', 'back', 'action', 'transfer', 'toggle-panel', 'flags', 'expand', 'close'])

const c = computed(() => props.conversation)
const name = computed(() => contactName(c.value.contact))
const assignee = computed(() => c.value.assignedTo)
const mine = computed(() => assignee.value?.id === props.meId)
const closed = computed(() => ['resolved', 'archived'].includes(c.value.status))
const narrow = useMedia('(max-width: 1100px)')
const small = computed(() => props.compact || narrow.value)
const patient = computed(() => c.value.contact?.patient || null)
const owner = computed(() => (assignee.value ? (mine.value ? 'Você está atendendo' : `Com ${assignee.value.name}`) : 'Sem responsável'))
</script>

<template>
  <header class="chat-head" :class="{ 'is-compact': compact }">
    <button v-if="showBack" type="button" class="chat-head__icon" aria-label="Voltar para a lista de conversas" @click="emit('back')">
      <ArrowLeft :size="20" aria-hidden="true" />
    </button>
    <button type="button" class="chat-head__who" :aria-label="`Dados de ${name}`" @click="emit('toggle-panel')">
      <ChatAvatar :name="name" :photo-url="c.contact?.photoUrl" :size="compact ? 36 : 40" />
      <span class="chat-head__text">
        <span class="chat-head__name">{{ name }}</span>
        <span class="chat-head__sub">
          <span v-if="typingName" class="is-typing">{{ typingName }} está digitando…</span>
          <span v-else>{{ c.contact?.phoneFormatted || c.contact?.phone }}</span>
          <template v-if="teamMode && !compact">
            <span aria-hidden="true">·</span>
            <span :class="{ 'is-none': !assignee }">{{ owner }}</span>
          </template>
        </span>
      </span>
    </button>

    <div class="chat-head__actions">
      <template v-if="!compact">
        <button v-if="patient && canSchedule" type="button" class="chat-head__pill" :aria-label="`Agendar para ${patient.name || name}`" @click="emit('schedule')"><CalendarPlus :size="16" aria-hidden="true" /><span v-if="!small">Agendar</span></button>
        <button v-else-if="!patient && can('chat.assign')" type="button" class="chat-head__pill" aria-label="Vincular a um paciente" @click="emit('link-patient')"><Link2 :size="16" aria-hidden="true" /><span v-if="!small">Vincular paciente</span></button>
      </template>
      <template v-if="teamMode && !small">
        <AppButton v-if="!assignee && can('chat.assign') && !closed" size="sm" variant="primary" :loading="busy === 'assume'" @click="emit('action', 'assume')">
          <UserCheck :size="16" aria-hidden="true" /> Assumir
        </AppButton>
        <AppButton v-if="can('chat.transfer') || (mine && can('chat.assign'))" size="sm" variant="outline" @click="emit('transfer')">
          <Users :size="16" aria-hidden="true" /> Transferir
        </AppButton>
        <AppButton v-if="!closed && can('chat.assign')" size="sm" variant="outline" :loading="busy === 'resolve'" @click="emit('action', 'resolve')">
          <CheckCircle2 :size="16" aria-hidden="true" /> Finalizar
        </AppButton>
        <AppButton v-else-if="closed && can('chat.assign')" size="sm" variant="outline" :loading="busy === 'reopen'" @click="emit('action', 'reopen')">
          <RotateCcw :size="16" aria-hidden="true" /> Reabrir
        </AppButton>
      </template>
      <button v-if="compact" type="button" class="chat-head__icon" aria-label="Abrir em tela cheia" title="Abrir em tela cheia" @click="emit('expand')">
        <Maximize2 :size="18" aria-hidden="true" />
      </button>
      <AppDropdownActions menu-width="220px">
        <template #default="{ close }">
          <RouterLink v-if="patient" class="dropdown-item" :to="`/pacientes/${patient.id}`" @click="close()"><UserRound :size="14" />Abrir ficha do paciente</RouterLink>
          <button v-if="compact && patient && canSchedule" type="button" class="dropdown-item" @click="close(); emit('schedule')"><CalendarPlus :size="14" />Agendar</button>
          <button v-if="compact && !patient && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('link-patient')"><Link2 :size="14" />Vincular paciente</button>
          <template v-if="teamMode">
          <button v-if="small && !assignee && can('chat.assign') && !closed" type="button" class="dropdown-item" @click="close(); emit('action', 'assume')"><UserCheck :size="14" />Assumir</button>
          <button v-if="small && (can('chat.transfer') || (mine && can('chat.assign')))" type="button" class="dropdown-item" @click="close(); emit('transfer')"><Users :size="14" />Transferir</button>
          <button v-if="mine && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('action', 'release')"><UserMinus :size="14" />Liberar conversa</button>
          <button v-if="small && !closed && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('action', 'resolve')"><CheckCircle2 :size="14" />Finalizar</button>
          <button v-if="small && closed && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('action', 'reopen')"><RotateCcw :size="14" />Reabrir</button>
          </template>
          <button type="button" class="dropdown-item" @click="close(); emit('flags', { pinned: !c.pinned })">
            <component :is="c.pinned ? PinOff : Pin" :size="14" />{{ c.pinned ? 'Desafixar' : 'Fixar no topo' }}
          </button>
          <button type="button" class="dropdown-item" @click="close(); emit('flags', { muted: !c.muted })">
            <component :is="c.muted ? Bell : BellOff" :size="14" />{{ c.muted ? 'Voltar a notificar' : 'Silenciar' }}
          </button>
          <button v-if="c.status !== 'archived' && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('flags', { status: 'archived' })"><Archive :size="14" />Arquivar</button>
          <button v-else-if="c.status === 'archived' && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('flags', { status: 'open' })"><ArchiveRestore :size="14" />Desarquivar</button>
        </template>
      </AppDropdownActions>
      <button v-if="showPanelToggle && !compact" type="button" class="chat-head__icon" :class="{ 'is-on': panelOpen }" :aria-pressed="panelOpen" aria-label="Dados do cliente" title="Dados do cliente" @click="emit('toggle-panel')">
        <PanelRight :size="18" aria-hidden="true" />
      </button>
      <button v-if="compact" type="button" class="chat-head__icon chat-head__close" aria-label="Fechar conversas" @click="emit('close')">
        <X :size="20" aria-hidden="true" />
      </button>
    </div>
  </header>
</template>

<style scoped>
.chat-head { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 60px; padding: var(--ds-space-2) var(--ds-space-4); background: var(--ds-chat-bar); }
.chat-head.is-compact { min-height: 56px; padding: var(--ds-space-2) var(--ds-space-2) var(--ds-space-2) var(--ds-space-1); }
.chat-head__who { flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--ds-space-3); padding: 4px; border: 0; border-radius: var(--ds-radius-md); background: transparent; text-align: left; font: inherit; color: var(--ds-text); cursor: pointer; }
.chat-head__who:focus-visible { outline: 2px solid var(--ds-border-focus); }
.chat-head__text { min-width: 0; display: flex; flex-direction: column; }
.chat-head__name { font-size: var(--ds-font-md); font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-head__sub { display: flex; gap: var(--ds-space-1); font-size: var(--ds-font-xs); color: var(--ds-text-muted); white-space: nowrap; overflow: hidden; }
.chat-head__sub .is-typing { color: var(--ds-chat-accent-text); font-weight: 600; }
.chat-head__sub .is-none { color: var(--ds-warning-text); font-weight: 600; }
.chat-head__pill { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 40px; height: 36px; padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-full); background: var(--ds-surface); color: var(--ds-text); font: inherit; font-size: var(--ds-font-sm); font-weight: 600; white-space: nowrap; cursor: pointer; }
.chat-head__pill:hover { background: var(--ds-surface-subtle); }
.chat-head__pill:focus-visible { outline: 2px solid var(--ds-border-focus); }
.chat-head__actions { display: flex; align-items: center; gap: var(--ds-space-2); flex-shrink: 0; }
.chat-head__actions :deep(.app-button) { gap: 6px; }
.chat-head__icon { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; flex-shrink: 0; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.chat-head__icon:hover, .chat-head__icon.is-on { background: var(--ds-surface); color: var(--ds-text); }
.chat-head__icon:focus-visible { outline: 2px solid var(--ds-border-focus); }
/* No computador o próprio balão fecha; no celular a janela cobre o balão. */
.chat-head__close { display: none; }
@media (max-width: 768px) {
  .chat-head.is-compact .chat-head__actions { gap: 0; }
  .chat-head__close { display: inline-flex; }
}
</style>

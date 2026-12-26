<script setup>
// Cabeçalho da conversa: contato, atalhos do paciente (agendar, vincular) e menu. Responsável, assumir,
// transferir e finalizar só existem no modo equipe. Ações aparecem só para quem tem a permissão.
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import ChatAvatar from './ChatAvatar.vue'
import { contactName, contactSituation } from '../chatFormat'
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
// Na equipe importa com quem está; o celular continua nos dados do cliente.
const detail = computed(() => (props.teamMode && !props.compact ? owner.value : c.value.contact?.phoneFormatted || c.value.contact?.phone))
const situation = computed(() => contactSituation(c.value.contact))
const assignee = computed(() => c.value.assignedTo)
const mine = computed(() => assignee.value?.id === props.meId)
const closed = computed(() => ['resolved', 'archived'].includes(c.value.status))
const narrow = useMedia('(max-width: 1100px)')
const tight = useMedia('(max-width: 1500px)') // com o painel do cliente aberto sobra pouco para os nomes dos botões
const small = computed(() => props.compact || narrow.value || (props.panelOpen && tight.value))
const patient = computed(() => c.value.contact?.patient || null)
const owner = computed(() => (assignee.value ? (mine.value ? 'Com você' : `Com ${assignee.value.name}`) : 'Sem responsável'))
</script>

<template>
  <header class="chat-head" :class="{ 'is-compact': compact }">
    <button v-if="showBack" type="button" class="chat-head__back" aria-label="Voltar para a lista de conversas" @click="emit('back')"><AnimatedIcon name="back" :size="22" /></button>
    <button type="button" class="chat-head__who" :aria-label="`Dados de ${name}`" @click="emit('toggle-panel')">
      <ChatAvatar :name="name" :photo-url="c.contact?.photoUrl" :size="36" :color="situation.color" />
      <span class="chat-head__text">
        <strong>{{ name }}</strong>
        <small v-if="typingName" class="is-typing">{{ typingName }} está digitando…</small>
        <small v-else>
          <i :style="{ background: situation.color }" />{{ situation.label }}<template v-if="detail"> · {{ detail }}</template>
        </small>
      </span>
    </button>

    <div class="chat-head__actions">
      <template v-if="!compact">
        <AppButton v-if="patient && canSchedule" :class="{ 'chat-head__square': small }" size="sm" variant="outline" :aria-label="`Agendar para ${patient.name || name}`" @click="emit('schedule')"><AnimatedIcon name="schedule" :size="16" /><span v-if="!small">Agendar</span></AppButton>
        <AppButton v-else-if="!patient && can('chat.assign')" :class="{ 'chat-head__square': small }" size="sm" variant="outline" aria-label="Vincular a um paciente" @click="emit('link-patient')"><AnimatedIcon name="link" :size="16" /><span v-if="!small">Vincular paciente</span></AppButton>
      </template>
      <template v-if="teamMode && !small">
        <AppButton v-if="!assignee && can('chat.assign') && !closed" size="sm" variant="outline" :loading="busy === 'assume'" @click="emit('action', 'assume')"><AnimatedIcon name="assume" :size="16" />Assumir</AppButton>
        <AppButton v-if="can('chat.transfer') || (mine && can('chat.assign'))" size="sm" variant="outline" @click="emit('transfer')"><AnimatedIcon name="transfer" :size="16" />Transferir</AppButton>
        <AppButton v-if="!closed && can('chat.assign')" size="sm" variant="outline" :loading="busy === 'resolve'" @click="emit('action', 'resolve')"><AnimatedIcon name="tickCircle" :size="16" />Finalizar</AppButton>
        <AppButton v-else-if="closed && can('chat.assign')" size="sm" variant="outline" :loading="busy === 'reopen'" @click="emit('action', 'reopen')"><AnimatedIcon name="refresh" :size="16" />Reabrir</AppButton>
      </template>
      <AppButton v-if="compact" class="chat-head__square" size="sm" variant="outline" aria-label="Abrir em tela cheia" title="Abrir em tela cheia" @click="emit('expand')"><AnimatedIcon name="expand" :size="16" /></AppButton>
      <AppDropdownActions boxed menu-width="220px">
        <template #icon><AnimatedIcon name="more" :size="18" /></template>
        <template #default="{ close }">
          <RouterLink v-if="patient" class="dropdown-item" :to="`/pacientes/${patient.id}`" @click="close()"><AnimatedIcon name="user" :size="16" />Abrir ficha do paciente</RouterLink>
          <button v-if="compact && patient && canSchedule" type="button" class="dropdown-item" @click="close(); emit('schedule')"><AnimatedIcon name="schedule" :size="16" />Agendar</button>
          <button v-if="compact && !patient && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('link-patient')"><AnimatedIcon name="link" :size="16" />Vincular paciente</button>
          <template v-if="teamMode">
          <button v-if="small && !assignee && can('chat.assign') && !closed" type="button" class="dropdown-item" @click="close(); emit('action', 'assume')"><AnimatedIcon name="assume" :size="16" />Assumir</button>
          <button v-if="small && (can('chat.transfer') || (mine && can('chat.assign')))" type="button" class="dropdown-item" @click="close(); emit('transfer')"><AnimatedIcon name="transfer" :size="16" />Transferir</button>
          <button v-if="mine && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('action', 'release')"><AnimatedIcon name="release" :size="16" />Liberar conversa</button>
          <button v-if="small && !closed && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('action', 'resolve')"><AnimatedIcon name="tickCircle" :size="16" />Finalizar</button>
          <button v-if="small && closed && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('action', 'reopen')"><AnimatedIcon name="refresh" :size="16" />Reabrir</button>
          </template>
          <button type="button" class="dropdown-item" @click="close(); emit('flags', { pinned: !c.pinned })"><AnimatedIcon :name="c.pinned ? 'unpin' : 'pin'" :size="16" />{{ c.pinned ? 'Desafixar' : 'Fixar no topo' }}</button>
          <button type="button" class="dropdown-item" @click="close(); emit('flags', { muted: !c.muted })"><AnimatedIcon :name="c.muted ? 'bell' : 'bellOff'" :size="16" />{{ c.muted ? 'Voltar a notificar' : 'Silenciar' }}</button>
          <button v-if="c.status !== 'archived' && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('flags', { status: 'archived' })"><AnimatedIcon name="archive" :size="16" />Arquivar</button>
          <button v-if="c.status === 'archived' && can('chat.assign')" type="button" class="dropdown-item" @click="close(); emit('flags', { status: 'open' })"><AnimatedIcon name="unarchive" :size="16" />Desarquivar</button>
        </template>
      </AppDropdownActions>
      <AppButton v-if="showPanelToggle && !compact" class="chat-head__square" :class="{ 'is-on': panelOpen }" size="sm" variant="outline" :aria-pressed="panelOpen" aria-label="Dados do cliente" title="Dados do cliente" @click="emit('toggle-panel')"><AnimatedIcon name="sidePanel" :size="16" /></AppButton>
      <AppButton v-if="compact" class="chat-head__square chat-head__close" size="sm" variant="outline" aria-label="Fechar conversas" @click="emit('close')"><AnimatedIcon name="cancel" :size="16" /></AppButton>
    </div>
  </header>
</template>

<style scoped>
.chat-head { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); height: 48px; padding: 0 0 var(--ds-space-2) var(--ds-space-1); }
.chat-head.is-compact { height: 56px; padding: 0 var(--ds-space-2); }
.chat-head__back { display: grid; flex: none; place-items: center; width: 40px; height: 40px; padding: 0; border: 0; border-radius: var(--ds-radius-control); background: none; color: var(--ds-text); cursor: pointer; }
.chat-head__who { display: flex; flex: 1; align-items: center; gap: 10px; min-width: 0; padding: 2px 4px; border: 0; border-radius: var(--ds-radius-control); background: none; font: inherit; text-align: left; color: var(--ds-text); cursor: pointer; }
.chat-head__who:hover strong { color: var(--azul-principal); }
:is(.chat-head__back, .chat-head__who):focus-visible { outline: 2px solid var(--ds-border-focus); }
.chat-head__text { display: flex; flex-direction: column; min-width: 0; }
.chat-head__text > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-head__text strong { font-size: var(--ds-font-base); font-weight: 600; line-height: 1.3; }
.chat-head__text small { font-size: var(--ds-font-xs); font-variant-numeric: tabular-nums; line-height: 1.35; color: var(--ds-text-muted); }
.chat-head__text i { display: inline-block; width: 7px; height: 7px; margin-right: 5px; border-radius: 50%; }
.chat-head__text .is-typing { font-weight: 500; color: var(--ds-chat-accent-text); }
.chat-head__actions { display: flex; flex-shrink: 0; align-items: center; gap: var(--ds-space-2); }
.chat-head__square { width: var(--ds-control-height-sm); padding: 0; }
.chat-head__square.is-on, .chat-head__square.is-on:hover { border-color: var(--azul-principal); background: var(--ds-surface-brand); color: var(--azul-principal); }
/* No computador o próprio balão fecha; no celular a janela cobre o balão. */
.chat-head__close { display: none; }
@media (max-width: 768px) {
  .chat-head { gap: var(--ds-space-1); height: 60px; padding: 0 var(--ds-space-2) 0 0; border-bottom: 1px solid var(--ds-border); }
  .chat-head__who { gap: var(--ds-space-2); padding-inline: 0; }
  .chat-head__text strong { font-size: var(--ds-font-md); }
  .chat-head__actions > .app-button { min-width: var(--ds-control-height-md); height: var(--ds-control-height-md); padding: 0; }
  .chat-head__close { display: inline-flex; }
}
</style>

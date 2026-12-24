<script setup>
// Item da lista de conversas. Recebe o DTO pronto; nada é buscado aqui (lista leve, sem watchers).
import { computed } from 'vue'
import { BellOff, Pin, UserRoundCheck } from 'lucide-vue-next'
import ChatAvatar from './ChatAvatar.vue'
import ChatTagChip from './ChatTagChip.vue'
import { contactName, previewInfo, relativeTime, statusInfo, tagStyle } from '../chatFormat'
import { chatIcon } from '../chatIcons'

const props = defineProps({
  conversation: { type: Object, required: true },
  active: { type: Boolean, default: false },
  focused: { type: Boolean, default: false },
  typingName: { type: String, default: '' },
  compact: { type: Boolean, default: false },
  meId: { type: String, default: null },
  // Mostra quem está atendendo. Sem ele a lista fica como a do WhatsApp: nome, hora, prévia e não lidas.
  teamMode: { type: Boolean, default: false },
})
defineEmits(['select'])

const c = computed(() => props.conversation)
const name = computed(() => contactName(c.value.contact))
const preview = computed(() => previewInfo(c.value.lastMessage))
const previewIcon = computed(() => chatIcon(preview.value.icon))
const outbound = computed(() => c.value.lastMessage?.direction === 'outbound')
const status = computed(() => (outbound.value ? statusInfo(c.value.lastMessage?.status) : null))
const statusIcon = computed(() => (status.value ? chatIcon(status.value.icon) : null))
const tags = computed(() => c.value.contact?.tags || [])
const visibleTags = computed(() => tags.value.slice(0, props.compact ? 1 : 2))
const hiddenTags = computed(() => tags.value.length - visibleTags.value.length)
const unread = computed(() => c.value.unreadCount || 0)
const assignee = computed(() => c.value.assignedTo)
const assigneeLabel = computed(() => {
  if (!assignee.value) return 'Sem responsável'
  return assignee.value.id === props.meId ? 'Com você' : `Com ${assignee.value.name}`
})
const label = computed(() => {
  const parts = [name.value]
  if (unread.value) parts.push(`${unread.value} ${unread.value === 1 ? 'mensagem não lida' : 'mensagens não lidas'}`)
  if (props.typingName) parts.push(`${props.typingName} está digitando`)
  else parts.push(preview.value.text)
  if (c.value.contact?.patient) parts.push('Paciente')
  if (!props.teamMode && tags.value.length) parts.push(`Tags: ${tags.value.map(t => t.name).join(', ')}`)
  if (props.teamMode) parts.push(assigneeLabel.value)
  return parts.join(', ')
})
</script>

<template>
  <button
    type="button"
    class="chat-item"
    :class="{ 'is-active': active, 'is-focused': focused, 'is-unread': unread > 0, 'is-compact': compact }"
    :aria-current="active ? 'true' : undefined"
    :aria-label="label"
    :data-id="c.id"
    @click="$emit('select', c.id)"
  >
    <ChatAvatar :name="name" :photo-url="c.contact?.photoUrl" :size="compact ? 44 : 49" />
    <span class="chat-item__body">
      <span class="chat-item__row">
        <span class="chat-item__name">{{ name }}</span>
        <span v-if="c.contact?.patient" class="chat-item__patient" title="Paciente da clínica"><UserRoundCheck :size="14" aria-hidden="true" /></span>
        <span class="chat-item__space" />
        <span class="chat-item__time">{{ relativeTime(c.lastMessageAt) }}</span>
      </span>
      <span class="chat-item__row">
        <span v-if="typingName" class="chat-item__preview is-typing">{{ typingName }} está digitando…</span>
        <span v-else class="chat-item__preview">
          <component :is="statusIcon" v-if="statusIcon" :size="14" class="chat-item__status" :class="`is-${c.lastMessage?.status}`" aria-hidden="true" />
          <component :is="previewIcon" v-if="previewIcon" :size="14" class="chat-item__type" aria-hidden="true" />
          <span class="chat-item__text">{{ preview.text }}</span>
        </span>
        <span v-if="!teamMode && tags.length" class="chat-item__dots" :title="tags.map(t => t.name).join(', ')" aria-hidden="true">
          <i v-for="tag in tags.slice(0, 3)" :key="tag.id" :style="{ background: tagStyle(tag.colorKey).color }" />
        </span>
        <BellOff v-if="c.muted" :size="15" class="chat-item__flag" aria-hidden="true" />
        <Pin v-if="c.pinned" :size="15" class="chat-item__flag" aria-hidden="true" />
        <span v-if="unread" class="chat-item__badge" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span>
      </span>
      <span v-if="teamMode && (!compact || tags.length)" class="chat-item__row chat-item__meta">
        <span class="chat-item__tags">
          <ChatTagChip v-for="tag in visibleTags" :key="tag.id" :tag="tag" small />
          <span v-if="hiddenTags > 0" class="chat-item__more">+{{ hiddenTags }}</span>
        </span>
        <span v-if="!compact" class="chat-item__owner" :class="{ 'is-none': !assignee }" :title="assigneeLabel">
          <ChatAvatar v-if="assignee" :name="assignee.name" :size="18" />
          <span v-else>Sem responsável</span>
        </span>
      </span>
    </span>
  </button>
</template>

<style scoped>
.chat-item {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  width: 100%;
  min-height: 72px;
  padding: var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-md);
  background: transparent;
  text-align: left;
  font: inherit;
  color: var(--ds-text);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease);
  content-visibility: auto;
  contain-intrinsic-size: auto 80px;
}
.chat-item:hover { background: var(--ds-surface-subtle); }
.chat-item.is-focused, .chat-item:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.chat-item.is-active { background: var(--ds-brand-75); }
.chat-item.is-compact { min-height: 64px; padding: var(--ds-space-2) var(--ds-space-3); }
.chat-item__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.chat-item__row { display: flex; align-items: center; gap: var(--ds-space-1); min-width: 0; }
.chat-item__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--ds-font-md);
  font-weight: 500;
}
.is-unread .chat-item__name { font-weight: 700; }
.chat-item__space { flex: 1; }
.chat-item__patient { flex-shrink: 0; display: inline-flex; color: var(--ds-chat-accent-text); }
.chat-item__dots { flex-shrink: 0; display: inline-flex; gap: 3px; }
.chat-item__dots i { width: 8px; height: 8px; border-radius: 50%; }
.chat-item__flag { flex-shrink: 0; color: var(--ds-text-subtle); }
.chat-item__time { flex-shrink: 0; margin-left: var(--ds-space-1); font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.is-unread .chat-item__time { color: var(--ds-chat-accent-text); font-weight: 600; }
.chat-item__preview {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: var(--ds-font-sm);
  color: var(--ds-text-muted);
}
.is-unread .chat-item__preview { color: var(--ds-text-secondary); }
.chat-item__preview.is-typing { color: var(--ds-chat-accent-text); }
.chat-item__text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-item__type { flex-shrink: 0; }
.chat-item__status { flex-shrink: 0; color: var(--ds-chat-meta); }
.chat-item__status.is-read { color: var(--ds-chat-read); }
.chat-item__status.is-failed { color: var(--ds-text-danger); }
.chat-item__badge {
  flex-shrink: 0;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-chat-accent);
  color: var(--branco);
  font-size: 11px;
  font-weight: 700;
  line-height: 20px;
  text-align: center;
}
.chat-item__meta { justify-content: space-between; min-height: 18px; }
.chat-item__tags { display: flex; align-items: center; gap: 4px; min-width: 0; overflow: hidden; }
.chat-item__more { font-size: 11px; color: var(--ds-text-muted); font-weight: 600; }
.chat-item__owner { flex-shrink: 0; display: inline-flex; font-size: 11px; color: var(--ds-text-muted); }
.chat-item__owner.is-none { color: var(--ds-warning-text); font-weight: 600; }
</style>

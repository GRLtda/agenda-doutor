<script setup>
// Item da lista de conversas. Recebe o DTO pronto; nada é buscado aqui (lista leve, sem watchers).
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import ChatAvatar from './ChatAvatar.vue'
import ChatTagChip from './ChatTagChip.vue'
import { contactName, contactSituation, previewInfo, relativeTime, statusInfo, tagStyle } from '../chatFormat'
import { chatIcon } from '../chatIcons'

const props = defineProps({
  conversation: { type: Object, required: true },
  active: { type: Boolean, default: false },
  typingName: { type: String, default: '' },
  compact: { type: Boolean, default: false },
  meId: { type: String, default: null },
  // Mostra quem está atendendo. Sem ele a lista fica como a do WhatsApp: nome, hora, prévia e não lidas.
  teamMode: { type: Boolean, default: false },
})
defineEmits(['select'])

const c = computed(() => props.conversation)
const name = computed(() => contactName(c.value.contact))
const situation = computed(() => contactSituation(c.value.contact))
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
  parts.push(situation.value.label)
  if (c.value.pinned) parts.push('Fixada')
  if (c.value.muted) parts.push('Silenciada')
  if (!props.teamMode && tags.value.length) parts.push(`Tags: ${tags.value.map(t => t.name).join(', ')}`)
  if (props.teamMode) parts.push(assigneeLabel.value)
  return parts.join(', ')
})
</script>

<template>
  <button
    type="button"
    class="chat-item"
    :class="{ 'is-active': active, 'is-unread': unread > 0 }"
    :aria-current="active ? 'true' : undefined"
    :aria-label="label"
    :data-id="c.id"
    @click="$emit('select', c.id)"
  >
    <ChatAvatar :name="name" :photo-url="c.contact?.photoUrl" :size="44" :color="situation.color" :title="situation.label" />
    <span class="chat-item__body">
      <span class="chat-item__row">
        <span class="chat-item__name">{{ name }}</span>
        <span class="chat-item__time">{{ relativeTime(c.lastMessageAt) }}</span>
      </span>
      <span class="chat-item__row">
        <span v-if="typingName" class="chat-item__preview is-typing">{{ typingName }} está digitando…</span>
        <span v-else class="chat-item__preview">
          <AnimatedIcon v-if="statusIcon" :name="statusIcon" :size="16" class="chat-item__status" :class="`is-${c.lastMessage?.status}`" />
          <AnimatedIcon v-if="previewIcon" :name="previewIcon" :size="16" />
          <span class="chat-item__text">{{ preview.text }}</span>
        </span>
        <span v-if="!teamMode && tags.length" class="chat-item__dots" :title="tags.map(t => t.name).join(', ')" aria-hidden="true">
          <i v-for="tag in tags.slice(0, 3)" :key="tag.id" :style="{ background: tagStyle(tag.colorKey).color }" />
        </span>
        <AnimatedIcon v-if="c.muted" name="bellOff" :size="15" class="chat-item__flag" />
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
.chat-item { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 68px; padding: 10px var(--ds-space-4); border: 0; background: none; font: inherit; text-align: left; color: var(--ds-text); cursor: pointer; transition: background-color var(--ds-duration-base) ease; content-visibility: auto; contain-intrinsic-size: auto 68px; }
.chat-item:hover { background: var(--ds-surface-subtle); }
.chat-item:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.chat-item.is-active, .chat-item.is-active:hover { background: var(--ds-surface-brand); }
.is-active .chat-item__name { font-weight: 600; color: var(--azul-principal); }
.chat-item__body { display: flex; flex: 1; flex-direction: column; gap: 3px; min-width: 0; }
.chat-item__row { display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; min-height: 20px; }
.chat-item__name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-base); font-weight: 500; }
.is-unread .chat-item__name { font-weight: 600; }
.chat-item__time { flex-shrink: 0; font-size: var(--ds-font-xs); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.is-unread .chat-item__time { font-weight: 600; color: var(--ds-chat-accent-text); }
.chat-item__preview { display: flex; flex: 1; align-items: center; gap: 4px; min-width: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.is-unread .chat-item__preview { color: var(--ds-text-secondary); }
.chat-item__preview.is-typing { color: var(--ds-chat-accent-text); }
.chat-item__text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-item__status { color: var(--ds-chat-meta); }
.chat-item__status.is-read { color: var(--ds-chat-read); }
.chat-item__status.is-failed { color: var(--ds-text-danger); }
.chat-item__dots { display: inline-flex; flex-shrink: 0; gap: 3px; }
.chat-item__dots i { width: 8px; height: 8px; border-radius: 50%; }
.chat-item__flag { flex-shrink: 0; color: var(--ds-text-subtle); }
.chat-item__badge { flex-shrink: 0; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--ds-chat-accent); font-size: var(--ds-font-xs); font-weight: 600; font-variant-numeric: tabular-nums; line-height: 20px; text-align: center; color: var(--branco); }
.chat-item__meta { justify-content: space-between; }
.chat-item__tags { display: flex; align-items: center; gap: 4px; min-width: 0; overflow: hidden; }
.chat-item__more { font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
.chat-item__owner { display: inline-flex; flex-shrink: 0; font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-item__owner.is-none { font-weight: 500; color: var(--ds-warning-text); }
@media (max-width: 768px) {
  .chat-item { min-height: 72px; }
  .chat-item__name { font-size: var(--ds-font-md); }
}
@media (prefers-reduced-motion: reduce) { .chat-item { transition: none; } }
</style>

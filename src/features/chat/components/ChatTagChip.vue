<script setup>
// Chip de tag do contato: cor por colorKey → tokens --ds-tag-*, nunca hex.
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import { tagStyle } from '../chatFormat'

defineProps({
  tag: { type: Object, required: true },
  removable: { type: Boolean, default: false },
  small: { type: Boolean, default: false },
})
defineEmits(['remove'])
</script>

<template>
  <span class="chat-tag" :class="{ 'is-small': small }" :style="tagStyle(tag.colorKey)">
    <span class="chat-tag__name">{{ tag.name }}</span>
    <button v-if="removable" type="button" class="chat-tag__remove" :aria-label="`Remover a tag ${tag.name}`" @click.stop="$emit('remove', tag)">
      <AnimatedIcon name="cancel" :size="12" />
    </button>
  </span>
</template>

<style scoped>
.chat-tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  height: 22px;
  padding: 0 var(--ds-space-2);
  border-radius: var(--ds-radius-full);
  font-size: var(--ds-font-xs);
  font-weight: 600;
  white-space: nowrap;
}
.chat-tag.is-small { height: 18px; padding: 0 6px; font-size: 11px; }
.chat-tag__name { overflow: hidden; text-overflow: ellipsis; }
.chat-tag__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-right: -4px;
  border: 0;
  border-radius: var(--ds-radius-full);
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.chat-tag__remove:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
.chat-tag__remove:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
</style>

<script setup>
// Estado vazio do chat (docs/estados-vazios.md): ilustração SVG simples, título, texto e ação opcional.
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import emptySvg from '@/assets/illustrations/chat-empty.svg?raw'
import selectSvg from '@/assets/illustrations/chat-select.svg?raw'

defineProps({
  title: { type: String, required: true },
  text: { type: String, required: true },
  // 'conversations' (balões) ou 'select' (lista → conversa). Sem ilustração: só o ícone.
  illustration: { type: String, default: '' },
  icon: { type: [Object, Function], default: null },
  small: { type: Boolean, default: false },
})
const svgs = { conversations: emptySvg, select: selectSvg }
</script>

<template>
  <div class="chat-empty" :class="{ 'is-small': small }">
    <AppEmptyState :title="title" :text="text" :icon="icon">
      <template v-if="illustration" #illustration>
        <div class="chat-empty__art" aria-hidden="true" v-html="svgs[illustration]" />
      </template>
    </AppEmptyState>
    <div v-if="$slots.default" class="chat-empty__actions"><slot /></div>
  </div>
</template>

<style scoped>
.chat-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-4);
  height: 100%;
  min-height: 240px;
  padding: var(--ds-space-6) var(--ds-space-4);
  text-align: center;
}
.chat-empty :deep(.state-cell) { padding-bottom: 0; }
.chat-empty.is-small { min-height: 0; padding: var(--ds-space-4); }
.chat-empty__art { width: min(200px, 70%); margin: 0 auto var(--ds-space-3); }
.is-small .chat-empty__art { width: min(140px, 60%); }
.chat-empty__art :deep(svg) { display: block; width: 100%; height: auto; }
.chat-empty__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--ds-space-2); }
</style>

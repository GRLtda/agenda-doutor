<script setup lang="ts">
// Quem não fechou, com o motivo. Clique abre o cartão, de onde ele pode voltar para o quadro.
import { onMounted, ref } from 'vue'
import SideDrawer from '@/components/global/SideDrawer.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ChatAvatar from '@/features/chat/components/ChatAvatar.vue'
import { shortDate } from '@/features/chat/chatFormat'
import { getLostCards } from '@/api/funnel'
import { funnelErrorMessage, lostLabel, money } from '../funnel'
import type { FunnelCard } from '../funnel'

const emit = defineEmits<{ close: []; open: [id: string] }>()
const items = ref<FunnelCard[]>([])
const page = ref(0)
const pages = ref(1)
const loading = ref(false)
const error = ref('')

async function more() {
  loading.value = true
  error.value = ''
  try {
    const result = await getLostCards(page.value + 1)
    const known = new Set(items.value.map(item => item.id))
    items.value = [...items.value, ...result.items.filter(item => !known.has(item.id))]
    page.value++
    pages.value = result.pagination.pages
  } catch (err) {
    error.value = funnelErrorMessage(err, 'Não conseguimos carregar a lista. Tente de novo.')
  } finally {
    loading.value = false
  }
}
onMounted(more)
</script>

<template>
  <SideDrawer size="md" @close="emit('close')">
    <template #header><header class="funnel-lost__head"><h2>Não fecharam</h2><p>Bom lugar para tentar de novo mais tarde.</p></header></template>
    <div class="funnel-lost">
      <button v-for="card in items" :key="card.id" type="button" class="funnel-lost__item" @click="emit('open', card.id)">
        <ChatAvatar :name="card.name" :photo-url="card.photoUrl || ''" :size="36" />
        <span><strong>{{ card.name }}</strong><small>{{ lostLabel(card.lostReason) }}<template v-if="card.closedAt"> · {{ shortDate(card.closedAt) }}</template></small></span>
        <em v-if="card.valueCents">{{ money(card.valueCents) }}</em>
      </button>
      <template v-if="loading"><AppSkeleton height="56px" /><AppSkeleton height="56px" /></template>
      <p v-else-if="error" class="funnel-lost__error" role="alert">{{ error }}</p>
      <p v-else-if="!items.length">Ninguém por aqui. Quando alguém não fechar, marque o motivo no cartão.</p>
      <AppButton v-if="!loading && (error || page < pages)" size="sm" variant="outline" @click="more">{{ error ? 'Tentar de novo' : 'Ver mais' }}</AppButton>
    </div>
  </SideDrawer>
</template>

<style scoped>
.funnel-lost__head { padding: var(--ds-space-4) var(--ds-space-5); border-bottom: 1px solid var(--ds-border); }
.funnel-lost__head h2 { margin: 0; font-size: var(--ds-font-lg); font-weight: 700; color: var(--ds-text); }
.funnel-lost p, .funnel-lost__head p { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.funnel-lost { display: flex; flex-direction: column; align-items: stretch; gap: var(--ds-space-2); }
.funnel-lost__item { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); background: var(--ds-surface); font: inherit; text-align: left; cursor: pointer; }
.funnel-lost__item:hover { border-color: var(--ds-brand-200); }
.funnel-lost__item:focus-visible { outline: 2px solid var(--ds-border-focus); }
.funnel-lost__item span:nth-child(2) { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.funnel-lost__item strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--ds-font-sm); color: var(--ds-text); }
.funnel-lost__item small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.funnel-lost__item em { font-size: var(--ds-font-sm); font-style: normal; font-weight: 600; color: var(--ds-text-secondary); }
.funnel-lost .funnel-lost__error { color: var(--ds-text-danger); }
</style>

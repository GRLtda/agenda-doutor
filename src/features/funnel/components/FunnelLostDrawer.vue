<script setup lang="ts">
// Quem não fechou, com o motivo. Clique abre o cartão, de onde ele pode voltar para o quadro.
import { onMounted, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import ChatAvatar from '@/features/chat/components/ChatAvatar.vue'
import { shortDate } from '@/features/chat/chatFormat'
import { usePermissions } from '@/composables/usePermissions'
import { getLostCards } from '@/api/funnel'
import { funnelErrorMessage, lostLabel, money } from '../funnel'
import type { FunnelCard } from '../funnel'

const emit = defineEmits<{ close: []; open: [id: string] }>()
const { can } = usePermissions()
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
  <StepDrawer size="md" title="Não fecharam" subtitle="Bom lugar para tentar de novo mais tarde." hide-finish cancel-label="Fechar" @close="emit('close')">
    <PatientPanel title="Contatos" hint="toque para abrir" flush>
      <button v-for="card in items" :key="card.id" type="button" class="row" @click="emit('open', card.id)">
        <ChatAvatar :name="card.name" :photo-url="card.photoUrl || ''" :size="36" />
        <span class="words"><strong>{{ card.name }}</strong><small>{{ lostLabel(card.lostReason) }}<template v-if="card.closedAt">, {{ shortDate(card.closedAt) }}</template></small></span>
        <span v-if="card.valueCents && can('financeiro.valores')" class="value">{{ money(card.valueCents) }}</span>
        <AnimatedIcon class="go" name="next" :size="16" />
      </button>
      <template v-if="loading"><div v-for="n in items.length ? 1 : 5" :key="n" class="row" aria-hidden="true"><AppSkeleton width="36px" height="36px" border-radius="50%" /><span class="words"><AppSkeleton width="50%" height="14px" /><AppSkeleton width="35%" height="12px" /></span></div></template>
      <div v-else-if="error" class="state" role="alert"><p>{{ error }}</p><AppButton size="sm" variant="outline" @click="more"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton></div>
      <div v-else-if="!items.length" class="state"><p>Ninguém por aqui. Quando alguém não fechar, marque o motivo no cartão.</p></div>
      <div v-else-if="page < pages" class="state is-more"><AppButton size="sm" variant="outline" @click="more">Ver mais</AppButton></div>
    </PatientPanel>
  </StepDrawer>
</template>

<style scoped>
.row { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 60px; padding: var(--ds-space-2) var(--ds-space-4); border: 0; background: none; font: inherit; font-size: var(--ds-font-base); color: var(--ds-text); text-align: left; }
.row + .row, .row + .state { border-top: 1px solid var(--ds-border); }
button.row { cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
button.row:hover { background: var(--ds-surface-subtle); }
.row:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.words { flex: 1; display: grid; gap: 2px; min-width: 0; }
strong { overflow-wrap: anywhere; font-weight: 500; }
small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.value { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.go { color: var(--ds-text-subtle); }
.state { display: grid; justify-items: center; gap: var(--ds-space-3); padding: var(--ds-space-6) var(--ds-space-4); text-align: center; line-height: 1.5; color: var(--ds-text-muted); }
.is-more { padding: var(--ds-space-3); }
p { margin: 0; }
@media (max-width: 640px) { .row { padding-inline: var(--ds-space-3); } }
</style>

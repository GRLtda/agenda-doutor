<script setup lang="ts">
// Funil dentro dos dados do cliente, no chat. Some quando o funil está desligado ou sem permissão.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useToast } from '@/lib/toast'
import AppButton from '@/components/global/AppButton.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import { usePermissions } from '@/composables/usePermissions'
import * as api from '@/api/funnel'
import { cardAlerts, funnelErrorMessage, stageLabel, STAGES } from '../funnel'
import type { ContactCard, FunnelStage } from '../funnel'

const props = defineProps<{ contactId: string }>()
const { can } = usePermissions()
const toast = useToast()
const state = ref<ContactCard | null>(null)
const busy = ref(false)
const alerts = computed(() => (state.value?.card ? cardAlerts(state.value.card) : []))
const options = STAGES.map(stage => ({ value: stage.key, label: stage.label }))

let version = 0
async function load() {
  const mine = ++version
  try {
    const next = await api.getContactCard(props.contactId)
    if (mine === version) state.value = next
  } catch { /* Complemento do painel: sem resposta, só não aparece. */ }
}
async function run(action: () => Promise<unknown>, fallback: string) {
  busy.value = true
  try { await action() } catch (err) { toast.error(funnelErrorMessage(err, fallback)) } finally { busy.value = false }
  await load()
}
const move = (stage: string) => { const card = state.value?.card; if (card) void run(() => api.moveCard(card.id, stage as FunnelStage), 'Não conseguimos mudar a etapa. Tente de novo.') }
const add = () => run(() => api.createCard({ contactId: props.contactId }), 'Não conseguimos colocar no funil. Tente de novo.')
const dismiss = () => { const card = state.value?.card; if (card) void run(() => api.dismissCard(card.id), 'Não conseguimos tirar do funil. Tente de novo.') }

let soon: ReturnType<typeof setTimeout> | undefined
const onChanged = () => { clearTimeout(soon); soon = setTimeout(load, 500) }
watch(() => props.contactId, () => { state.value = null; void load() }, { immediate: true })
onMounted(() => window.addEventListener('funil:changed', onChanged))
onBeforeUnmount(() => { version++; clearTimeout(soon); window.removeEventListener('funil:changed', onChanged) })
</script>

<template>
  <section v-if="state?.enabled && (state.card || can('funil.edit'))" class="funnel-contact">
    <div class="funnel-contact__head">
      <h3>Funil</h3>
      <button v-if="state.card && can('funil.edit')" type="button" :disabled="busy" @click="dismiss">{{ state.card.patientId ? 'Tirar do funil' : 'Não é paciente' }}</button>
    </div>
    <template v-if="state.card">
      <StyledSelect v-if="can('funil.edit')" :model-value="state.card.stage" :options="options" aria-label="Etapa do funil" :disabled="busy" @update:model-value="move(String($event))" />
      <p v-else class="funnel-contact__stage">{{ stageLabel(state.card.stage) }}</p>
      <p v-for="alert in alerts" :key="alert.text">{{ alert.text }}</p>
    </template>
    <template v-else>
      <p>{{ state.notLead ? 'Marcado como "não é paciente".' : 'Fora do funil.' }}</p>
      <AppButton size="sm" variant="outline" :loading="busy" @click="add">Colocar no funil</AppButton>
    </template>
  </section>
</template>

<style scoped>
.funnel-contact { display: flex; flex-direction: column; gap: var(--ds-space-3); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); }
.funnel-contact__head { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); }
.funnel-contact__head h3 { margin: 0; font-size: var(--ds-font-sm); font-weight: 600; color: var(--ds-text); }
.funnel-contact__head button { padding: 0; border: 0; border-radius: var(--ds-radius-xs); background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.funnel-contact__head button:hover { text-decoration: underline; }
.funnel-contact__head button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
@media (max-width: 768px) { .funnel-contact__head button { min-height: 40px; } }
.funnel-contact p { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.funnel-contact .funnel-contact__stage { font-weight: 600; color: var(--ds-text); }
</style>

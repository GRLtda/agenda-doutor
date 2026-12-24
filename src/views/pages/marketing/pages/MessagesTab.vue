<script setup lang="ts">
// Marketing → Mensagens automáticas, no desenho da lista de Workflows. Docs: docs/mensagens-automaticas.md
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import { ChevronRight, History, MessageSquare, MessageSquareText } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTableList from '@/components/global/AppTableList.vue'
import Switch from '@/components/global/Switch.vue'
import AutomaticMessageDrawer from '@/features/marketing/components/AutomaticMessageDrawer.vue'
import { automaticMessages } from '@/features/marketing/automaticMessages'
import { usePermissions } from '@/composables/usePermissions'
import { useCrmSettingsStore } from '@/stores/crmSettings'
import { useCrmTemplatesStore } from '@/stores/crmTemplates'

interface Setting { type: string; isActive: boolean; template?: { _id: string; name: string } | null }
const store = useCrmSettingsStore()
const templates = useCrmTemplatesStore()
const router = useRouter()
const toast = useToast()
const { can } = usePermissions()
const canEdit = computed(() => can('marketing.edit'))
// Mostra a chave na posição nova enquanto salva; se falhar, ela volta sozinha.
const pending = ref<{ type: string; isActive: boolean } | null>(null)
const openType = ref('')
const saveError = ref('')

const rows = computed(() => automaticMessages(store.availableTypes as string[]).map(item => {
  const setting = (store.currentSettings as Setting[]).find(candidate => candidate.type === item.type)
  return {
    ...item,
    name: store.messageName(item.type),
    template: setting?.template || null,
    isActive: pending.value?.type === item.type ? pending.value.isActive : Boolean(setting?.isActive && setting.template),
  }
}))
const current = computed(() => rows.value.find(row => row.type === openType.value))
const loading = computed(() => store.isLoading && !rows.value.length)

async function save(type: string, templateId: string, isActive: boolean) {
  if (pending.value) return
  pending.value = { type, isActive }
  saveError.value = ''
  const result = await store.saveSetting(type, templateId, isActive)
  pending.value = null
  if (result.success) openType.value = ''
  else if (openType.value) saveError.value = result.error || ''
  else toast.error(result.error)
}
function open(type: string) {
  saveError.value = ''
  openType.value = type
}
function toggle(row: (typeof rows.value)[number], isActive: boolean) {
  if (row.template) save(row.type, row.template._id, isActive)
  else open(row.type)
}
onMounted(() => store.fetchAllSettingsData())
</script>

<template>
  <div class="messages-page">
    <header class="page-header">
      <div><h1 class="title">Mensagens Automáticas</h1><p class="subtitle">Escolha o que o paciente recebe no WhatsApp e quando.</p></div>
      <div class="header-actions">
        <AppButton variant="outline" @click="router.push({ name: 'marketing-logs' })"><History :size="18" /><span>Histórico de envios</span></AppButton>
        <AppButton variant="outline" @click="router.push({ name: 'marketing-modelos' })"><MessageSquareText :size="18" /><span>Modelos de mensagem</span></AppButton>
      </div>
    </header>

    <AppTableList class="messages-list" hide-header>
      <div v-if="loading" aria-label="Carregando mensagens" aria-busy="true"><div v-for="n in 8" :key="n" class="skeleton-item"><AppSkeleton width="40px" height="40px" border-radius="8px" /><div><AppSkeleton width="35%" /><AppSkeleton width="50%" height="12px" /></div><AppSkeleton width="56px" height="32px" border-radius="16px" /></div></div>
      <div v-else-if="!rows.length" class="list-state" role="alert"><p>Não foi possível carregar as mensagens automáticas.</p><AppButton variant="outline" @click="store.fetchAllSettingsData()">Tentar novamente</AppButton></div>
      <table v-else>
        <caption class="sr-only">Mensagens automáticas da clínica</caption>
        <thead><tr><th scope="col">Mensagem</th><th scope="col" class="model-cell">Modelo usado</th><th scope="col">Envio</th><th class="open-cell"><span class="sr-only">Abrir</span></th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.type" class="message-row" @click="open(row.type)">
            <td>
              <div class="message-identity">
                <div class="message-icon" :class="{ 'is-off': !row.isActive }"><component :is="row.icon" :size="20" aria-hidden="true" /></div>
                <div class="message-info"><button type="button" class="message-name" @click.stop="open(row.type)">{{ row.name }}</button><span class="message-when">{{ row.when }}</span></div>
              </div>
            </td>
            <td class="model-cell"><span class="model"><MessageSquare :size="16" aria-hidden="true" /><span>{{ row.template?.name || 'Nenhum modelo escolhido' }}</span></span></td>
            <td class="switch-cell" @click.stop>
              <Switch v-if="canEdit" :model-value="row.isActive" :disabled="Boolean(pending)" :aria-label="`Enviar ${row.name}`" @update:model-value="toggle(row, $event)" />
              <span v-else class="status-badge" :class="{ active: row.isActive }">{{ row.isActive ? 'Ativo' : 'Inativo' }}</span>
            </td>
            <td class="open-cell"><ChevronRight :size="18" aria-hidden="true" /></td>
          </tr>
        </tbody>
      </table>
    </AppTableList>

    <AutomaticMessageDrawer
      v-if="current"
      :key="current.type"
      :name="current.name"
      :when="current.when"
      :note="current.note"
      :template-id="current.template?._id || null"
      :is-active="current.isActive"
      :templates="templates.templates"
      :can-edit="canEdit"
      :error="saveError"
      :saving="pending?.type === current.type"
      @save="save(current.type, $event.templateId, $event.isActive)"
      @close="openType = ''"
    />
  </div>
</template>

<style scoped>
/* Medidas de WorkflowsListView: as duas listas mudam juntas. */
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
.title { font-size: 2rem; font-weight: 700; color: var(--preto); }
.subtitle { color: var(--cinza-texto); }
.header-actions { display: flex; flex-shrink: 0; flex-wrap: wrap; align-items: center; gap: 10px; }
.messages-list { height: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 1rem 1.25rem; border-bottom: 1px solid var(--ds-slate-200); font-size: 0.875rem; text-align: left; vertical-align: middle; }
tbody tr:last-child td { border-bottom: 0; }
th { height: 44px; padding-top: 0; padding-bottom: 0; background: var(--ds-slate-100); font-size: 0.75rem; font-weight: 500; color: var(--ds-slate-500); }
.message-row { cursor: pointer; }
.message-row:hover { background: var(--ds-slate-100); }
.message-identity { display: flex; align-items: center; gap: 0.75rem; }
.message-icon { display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 8px; background: var(--ds-indigo-50); color: var(--azul-principal); }
.message-icon.is-off { background: var(--ds-slate-100); color: var(--ds-slate-400); }
.message-info { display: flex; flex-direction: column; align-items: flex-start; gap: 0.25rem; min-width: 0; }
.message-name { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; text-align: left; color: var(--preto); cursor: pointer; }
.message-name:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.message-when { font-size: 0.8125rem; color: var(--ds-slate-500); }
.model { display: flex; align-items: center; gap: 0.5rem; color: var(--ds-slate-700); }
.model svg { flex-shrink: 0; color: var(--ds-slate-400); }
.switch-cell { width: 110px; }
.open-cell { width: 50px; padding-left: 0; color: var(--ds-slate-400); }
.status-badge { display: inline-flex; padding: 0.25rem 0.625rem; border-radius: 6px; background: var(--ds-slate-100); font-size: 0.75rem; color: var(--ds-slate-500); }
.status-badge.active { background: var(--ds-brand-75); color: var(--azul-principal); }
.skeleton-item { display: flex; align-items: center; gap: 1rem; padding: 1.25rem; border-bottom: 1px solid var(--ds-slate-200); }
.skeleton-item > div:nth-child(2) { display: flex; flex: 1; flex-direction: column; gap: 0.5rem; }
.list-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem; padding: 4rem 1rem; text-align: center; color: var(--ds-slate-500); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
@media (max-width: 768px) {
  .title { font-size: 1.5rem; }
  .subtitle { font-size: 0.8125rem; }
  .page-header { flex-direction: column; align-items: stretch; }
  .header-actions > * { flex: 1; font-size: 0.75rem; }
  thead, .model-cell, .open-cell { display: none; }
  td { padding: 0.875rem; }
  .switch-cell { width: 72px; padding-left: 0; }
  .message-when { font-size: 0.75rem; }
}
</style>

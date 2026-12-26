<script setup lang="ts">
// Marketing → Mensagens automáticas: o caminho do paciente com uma chave em cada mensagem e, ao lado, a conversa que ele recebe.
// Docs: docs/mensagens-automaticas.md
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import Switch from '@/components/global/Switch.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import ConnectionWarning from '@/features/marketing/components/ConnectionWarning.vue'
import MarketingPage from '@/features/marketing/components/MarketingPage.vue'
import MessageTextPicker from '@/features/marketing/components/MessageTextPicker.vue'
import PhoneChat from '@/features/marketing/components/PhoneChat.vue'
import StateNote from '@/features/marketing/components/StateNote.vue'
import { automaticMessages } from '@/features/marketing/automaticMessages'
import { sampleMessage, type MessageTemplate } from '@/features/marketing/messagePreview'
import { usePermissions } from '@/composables/usePermissions'
import { useClinicStore } from '@/stores/clinic'
import { useCrmSettingsStore } from '@/stores/crmSettings'
import { useCrmTemplatesStore } from '@/stores/crmTemplates'

interface Setting { type: string; isActive: boolean; template?: { _id: string } | null }
const store = useCrmSettingsStore()
const templates = useCrmTemplatesStore()
const router = useRouter()
const toast = useToast()
const { can } = usePermissions()
const canEdit = computed(() => can('marketing.edit'))
const clinic = computed(() => useClinicStore().currentClinic || { name: 'Sua clínica' })

// ---- Mensagens ---- A chave fica na posição nova enquanto salva; se falhar, volta sozinha.
const pending = ref<{ type: string; isActive: boolean } | null>(null)
const rows = computed(() => automaticMessages(store.availableTypes as string[]).map(item => {
  const setting = (store.currentSettings as Setting[]).find(({ type }) => type === item.type)
  const template = (templates.templates as MessageTemplate[]).find(({ _id }) => _id === setting?.template?._id)
  return { ...item, name: store.messageName(item.type), templateId: setting?.template?._id, template, isActive: pending.value?.type === item.type ? pending.value.isActive : Boolean(setting?.isActive && setting.template) }
}))
type Row = (typeof rows.value)[number]
const stages = computed(() => [...new Set(rows.value.map(({ stage }) => stage))].map(name => ({ name, rows: rows.value.filter(({ stage }) => stage === name) })))
const summary = computed(() => { const on = rows.value.filter(({ isActive }) => isActive).length; return `${on} de ${rows.value.length} ligadas` })
const loading = ref(!rows.value.length)
async function load() {
  loading.value = !rows.value.length
  await store.fetchAllSettingsData()
  loading.value = false
}
onMounted(load)

async function save(type: string, templateId: string, isActive: boolean) {
  if (pending.value) return
  pending.value = { type, isActive }
  const { success, error } = await store.saveSetting(type, templateId, isActive)
  pending.value = null
  if (!success) toast.error(error)
}

// ---- Aberta ---- No espaço largo a primeira já vem aberta; no estreito, só no toque.
const narrow = ref(false)
const route = useRoute()
const selected = ref(String(route.query.mensagem || '')) // vindo do editor, volta na mesma mensagem
if (selected.value) router.replace({ query: {} })
const picking = ref(false)
const chosen = computed(() => rows.value.find(({ type }) => type === selected.value))
const current = computed(() => chosen.value || (narrow.value ? undefined : rows.value[0]))
function toggle(row: Row, isActive: boolean) {
  if (!narrow.value || !row.templateId) selected.value = row.type // no celular, a chave da lista não abre a mensagem
  if (row.templateId) save(row.type, row.templateId, isActive)
  else picking.value = true
}
/** O editor volta para esta mensagem depois de salvar. */
const openEditor = (query: Record<string, string>) => router.push({ name: 'marketing-modelos', query: { ...query, mensagem: current.value!.type } })
/** Trocar o texto não liga nem desliga; escolher o primeiro texto já liga. */
function useText(row: Row, id: string) { if (id !== row.templateId) save(row.type, id, row.templateId ? row.isActive : true) }

// A conversa inteira, na ordem em que chega. Desligada só aparece quando está aberta, com o contorno tracejado.
const bubbles = computed(() => rows.value
  .filter(row => row.template && (row.type === current.value?.type || (row.isActive && !narrow.value)))
  .map(row => ({ key: row.type, day: row.moment, time: row.time, isOff: !row.isActive, ...sampleMessage(row.template!, clinic.value.name) })))
</script>

<template>
  <MarketingPage v-model:narrow="narrow" class="messages-page" title="Mensagens automáticas" subtitle="O que a clínica manda sozinha no WhatsApp." :is-open="Boolean(chosen)">
    <template #actions>
      <AppButton size="sm" variant="outline" aria-label="Histórico de envios" @click="router.push({ name: 'marketing-logs' })"><AnimatedIcon name="history" :size="16" /><span class="word">Histórico</span></AppButton>
      <AppButton size="sm" variant="outline" class="models" aria-label="Modelos de mensagem" @click="router.push({ name: 'marketing-modelos' })"><AnimatedIcon name="template" :size="16" /><span class="word">Modelos</span></AppButton>
    </template>

    <ConnectionWarning />

    <PatientSplit class="split" :is-open="Boolean(chosen)" :is-single="!loading && !rows.length" back="Todas as mensagens" @back="selected = ''">
      <template #list>
        <PatientPanel title="Caminho do paciente" :hint="rows.length ? summary : ''" flush :aria-busy="loading">
          <ul v-if="loading" aria-label="Carregando mensagens"><li v-for="n in 8" :key="n" class="waiting"><AppSkeleton width="10px" height="10px" border-radius="50%" /><span><AppSkeleton :width="n % 2 ? '46%' : '34%'" height="14px" /><AppSkeleton width="66%" height="12px" /></span><AppSkeleton width="56px" height="32px" border-radius="99px" /></li></ul>
          <StateNote v-else-if="!rows.length" role="alert" title="Não carregou" text="Não foi possível buscar as mensagens automáticas."><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></StateNote>
          <div v-else class="path">
            <section v-for="stage in stages" :key="stage.name" :aria-label="stage.name">
              <h3>{{ stage.name }}</h3>
              <ul>
                <li v-for="row in stage.rows" :key="row.type" class="step" :class="{ 'is-current': row.type === current?.type, 'is-on': row.isActive }">
                  <PatientSplitRow :title="row.name" :detail="row.when" :is-current="row.type === current?.type" @click="selected = row.type"><template #before><i class="stop" /></template></PatientSplitRow>
                  <Switch v-if="canEdit" controlled :model-value="row.isActive" :disabled="Boolean(pending)" :aria-label="`Enviar ${row.name}`" @update:model-value="toggle(row, $event)" />
                  <span v-else class="state">{{ row.isActive ? 'Ligada' : 'Desligada' }}</span>
                </li>
              </ul>
            </section>
          </div>
        </PatientPanel>
      </template>

      <PatientPanel v-if="current && !loading" class="opened" :title="current.name" :hint="current.when" flush>
        <template v-if="canEdit" #actions>
          <span class="tools">
            <MessageTextPicker v-model:open="picking" :templates="templates.templates" :clinic-name="clinic.name" :model-value="current.templateId" :disabled="Boolean(pending)" @update:model-value="useText(current, $event)" @create="openEditor({ novo: '1' })" />
            <AppButton v-if="current.template" size="sm" variant="outline" @click="openEditor({ editar: current.templateId! })"><AnimatedIcon name="edit" :size="16" />Editar</AppButton>
          </span>
        </template>
        <p v-if="current.note" class="remark">{{ current.note }}</p>
        <div v-if="narrow && canEdit" class="remark power">{{ current.isActive ? 'Ligada' : 'Desligada' }}<Switch controlled :model-value="current.isActive" :disabled="Boolean(pending)" :aria-label="`Enviar ${current.name}`" @update:model-value="toggle(current, $event)" /></div>
        <PhoneChat v-if="current.template" :clinic="clinic" :bubbles="bubbles" :current="current.type" />
        <StateNote v-else-if="current.templateId" role="alert" title="Não carregou" text="Esta mensagem tem um texto, mas ele não apareceu agora."><AppButton size="sm" variant="outline" :loading="store.isLoading" @click="load">Tentar de novo</AppButton></StateNote>
        <StateNote v-else title="Sem texto" :text="canEdit ? 'Escolha um texto para esta mensagem começar a sair.' : 'Ninguém escolheu o texto desta mensagem ainda.'" />
      </PatientPanel>
      <PatientPanel v-else title="" flush aria-hidden="true"><div class="ghost"><AppSkeleton width="110px" height="24px" /><AppSkeleton width="72%" height="150px" border-radius="12px" /><AppSkeleton width="110px" height="24px" /><AppSkeleton width="64%" height="110px" border-radius="12px" /></div></PatientPanel>
    </PatientSplit>
  </MarketingPage>
</template>

<style scoped>
.split { --split-list: max(400px, 44cqi); }
ul { margin: 0; padding: 0; list-style: none; }
/* O fio que liga as mensagens passa pelo meio das bolinhas e atrás dos títulos. */
.path { --rail: 21px; position: relative; padding-bottom: var(--ds-space-2); }
h3 { margin: 0; padding: var(--ds-space-3) var(--ds-space-4) 2px 38px; font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
.step { position: relative; display: flex; align-items: center; padding-right: var(--ds-space-4); transition: background-color var(--ds-duration-base) ease; }
.step > :first-child { flex: 1; min-width: 0; background: none; }
/* Só as partes do caminho: a moldura do bloco também é uma section. */
.path section { position: relative; }
.path section::before { content: ''; position: absolute; z-index: 1; top: 0; bottom: 0; left: calc(var(--rail) - 1px); width: 2px; background: var(--ds-border); pointer-events: none; }
.path section:first-child::before { top: 60px; }
.path section:last-child::before { bottom: 31px; }
.stop { position: relative; z-index: 2; flex: none; box-sizing: border-box; width: 12px; height: 12px; margin-right: 6px; border: 2px solid var(--ds-text-subtle); border-radius: 50%; background: var(--ds-surface); transition: background-color var(--ds-duration-base) ease, border-color var(--ds-duration-base) ease; }
.is-on .stop { border-color: var(--ds-emerald-500); background: var(--ds-emerald-500); }
.step:hover { background: color-mix(in srgb, var(--ds-surface-subtle) 80%, transparent); }
.state { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.is-on .state { font-weight: 500; color: var(--ds-success-text); }
.tools { display: flex; flex: none; gap: var(--ds-space-2); }
.remark { margin: 0; padding: var(--ds-space-3) var(--ds-space-4); border-bottom: 1px solid var(--ds-border); font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-secondary); }
.power { display: flex; align-items: center; justify-content: space-between; font-size: var(--ds-font-base); font-weight: 500; }
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 62px; padding: 10px var(--ds-space-4); }
.waiting + .waiting { border-top: 1px solid var(--ds-border); }
.waiting span { display: grid; flex: 1; gap: 8px; }
.ghost { display: grid; flex: 1; align-content: start; gap: var(--ds-space-4); padding: var(--ds-space-5); background: var(--ds-chat-bg); }
.ghost > :nth-child(odd) { justify-self: center; }
/* No celular os botões descem para baixo do nome, um ao lado do outro. */
@container (max-width: 620px) { .opened :deep(> header) { flex-wrap: wrap; } .tools { width: 100%; } .tools > * { flex: 1; } }
@container (min-width: 621px) { .step.is-current, .step.is-current:hover { background: var(--ds-surface-brand); } }
@container (max-width: 940px) { .split { --split-list: clamp(320px, 45cqi, 400px); } }
@media (max-width: 768px) { .models { display: none; } } /* no celular, estão no menu */
</style>

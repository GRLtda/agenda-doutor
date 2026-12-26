<script setup lang="ts">
// Marketing → Modelos de mensagem: os textos prontos por situação e, ao lado, o balão como o paciente vê.
// Docs: docs/modelos-whatsapp.md
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import TemplateEditor from '@/components/pages/marketing/TemplateEditor.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import MarketingPage from '@/features/marketing/components/MarketingPage.vue'
import PhoneChat from '@/features/marketing/components/PhoneChat.vue'
import StateNote from '@/features/marketing/components/StateNote.vue'
import { sampleMessage, type MessageTemplate } from '@/features/marketing/messagePreview'
import { deleteWarning, groupTemplates, templateDetail, usagesOf } from '@/features/marketing/templateGroups'
import { usePermissions } from '@/composables/usePermissions'
import { useClinicStore } from '@/stores/clinic'
import { useCrmTemplatesStore } from '@/stores/crmTemplates'
import { shortDate } from '@/utils/clinicRecords'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
const canEdit = computed(() => can('marketing.edit'))
const store = useCrmTemplatesStore()
const clinic = computed(() => useClinicStore().currentClinic || { name: 'Sua clínica' })
const templates = computed(() => store.templates as MessageTemplate[])

const loading = ref(!templates.value.length)
async function load() {
  loading.value = !templates.value.length
  await store.fetchTemplates()
  loading.value = false
}
onMounted(() => { load(); store.fetchVariables() })

// ---- Lista ---- No espaço largo o primeiro já vem aberto; no estreito, só no toque.
const search = ref('')
const narrow = ref(false)
const selectedId = ref('')
const groups = computed(() => groupTemplates(templates.value, search.value))
const visible = computed(() => groups.value.flatMap(({ items }) => items))
const chosen = computed(() => visible.value.find(({ _id }) => _id === selectedId.value))
const current = computed(() => chosen.value || (narrow.value ? undefined : visible.value[0]))
const usages = computed(() => (current.value ? usagesOf(current.value) : []))
const isBlank = computed(() => !loading.value && !templates.value.length)

// ---- Editor ---- Também abre pelo endereço: ?novo=1 e ?editar=<id>, usados em Mensagens e nos workflows.
const editing = ref<{ id: string | null } | null>(null)
let known = new Set<string>()
function edit(id: string | null) {
  if (!canEdit.value) return
  known = new Set(templates.value.map(({ _id }) => _id))
  editing.value = { id }
}
const route = useRoute()
const router = useRouter()
// Quem veio de uma mensagem automática volta para ela ao sair do editor.
let origin = ''
watch(() => route.query, ({ novo, editar, mensagem, ...query }) => {
  if (novo !== '1' && !editar) return
  origin = String(mensagem || '')
  edit(editar ? String(editar) : null)
  router.replace({ query })
}, { immediate: true })
function leave() {
  if (origin) router.push({ name: 'marketing-mensagens', query: { mensagem: origin } })
  else editing.value = null
}
/** Volta para a lista com o modelo mexido aberto, inclusive o que acabou de nascer. */
function onSaved() {
  if (origin) return leave()
  const id = editing.value?.id || (known.size && templates.value.find(({ _id }) => !known.has(_id))?._id)
  editing.value = null
  search.value = ''
  if (id && !narrow.value) selectedId.value = id
}

// ---- Excluir ---- Em uso, a pergunta já diz onde. Se a lista estiver velha, a API avisa e a pessoa confirma de novo.
const leaving = ref<MessageTemplate | null>(null)
const isAsking = ref(false)
const isDeleting = ref(false)
const inUse = ref('')
function askDelete(template: MessageTemplate) { leaving.value = template; inUse.value = deleteWarning(template); isAsking.value = true }
async function remove() {
  if (isDeleting.value || !leaving.value) return
  isDeleting.value = true
  const result = await store.deleteTemplate(leaving.value._id, { unlink: Boolean(inUse.value) })
  isDeleting.value = false
  if (result.inUse) { inUse.value = result.inUse; return }
  isAsking.value = false
  if (result.success) selectedId.value = ''
}
</script>

<template>
  <TemplateEditor v-if="editing" :template-id="editing.id || undefined" @close="leave" @save="onSaved" />

  <MarketingPage v-else v-model:narrow="narrow" class="templates-page" title="Modelos de mensagem" subtitle="Os textos prontos que a clínica manda no WhatsApp." :is-open="Boolean(chosen)">
    <template v-if="canEdit" #actions>
      <AppButton class="create" size="sm" variant="primary" aria-label="Novo modelo" @click="edit(null)"><AnimatedIcon name="add" :size="16" /><span>Novo<span class="rest"> modelo</span></span></AppButton>
    </template>

    <div v-if="isBlank" class="blank">
      <StateNote v-if="store.error" role="alert" title="Não carregou" :text="store.error"><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></StateNote>
      <StateNote v-else title="Nenhum modelo ainda" :text="canEdit ? 'Escreva um texto uma vez e use sempre: nome, data e horário entram sozinhos.' : 'Quando a clínica escrever os textos prontos, eles aparecem aqui.'" />
    </div>

    <PatientSplit v-else class="split" :is-open="Boolean(chosen)" :is-single="!loading && !visible.length" back="Todos os modelos" @back="selectedId = ''">
      <template #list>
        <PatientPanel class="models" title="Todos os modelos" :hint="loading ? '' : String(templates.length)" flush :aria-busy="loading">
          <template #actions><PatientSearch v-model="search" title="Buscar modelo" label="Buscar modelo por nome, texto ou etiqueta" placeholder="Nome ou texto" /></template>
          <ul v-if="loading" aria-label="Carregando modelos"><li v-for="n in 8" :key="n" class="waiting"><AppSkeleton :width="n % 2 ? '52%' : '38%'" height="14px" /><AppSkeleton width="70%" height="12px" /></li></ul>
          <StateNote v-else-if="!visible.length" title="Nada encontrado" :text="`Nenhum modelo com “${search.trim()}”.`" />
          <template v-else>
            <section v-for="group in groups" :key="group.key" :aria-label="group.label">
              <h3><i :style="{ background: group.color }" />{{ group.label }}<small>{{ group.items.length }}</small></h3>
              <ul><li v-for="template in group.items" :key="template._id"><PatientSplitRow is-one-line :title="template.name" :detail="templateDetail(template)" :is-current="template._id === current?._id" @click="selectedId = template._id" @dblclick="edit(template._id)" /></li></ul>
            </section>
          </template>
        </PatientPanel>
      </template>

      <PatientPanel v-if="current && !loading" :title="current.name" flush>
        <template v-if="canEdit" #actions>
          <span class="tools">
            <AppButton size="sm" variant="outline" @click="edit(current._id)"><AnimatedIcon name="edit" :size="16" />Editar</AppButton>
            <AppDropdownActions boxed menu-width="180px">
              <template #icon><AnimatedIcon name="more" :size="18" /></template>
              <template #default="{ close }"><button type="button" class="dropdown-item delete" @click="close(); askDelete(current)"><AnimatedIcon name="trash" :size="16" />Excluir</button></template>
            </AppDropdownActions>
          </span>
        </template>
        <PhoneChat :key="current._id" :clinic="clinic" :bubbles="[{ key: current._id, ...sampleMessage(current, clinic.name) }]" />
        <div class="facts">
          <p v-if="!usages.length">Nenhum envio automático usa este texto.</p>
          <ul v-else aria-label="Onde é usado"><li v-for="usage in usages" :key="usage.id"><i :class="{ on: usage.isActive }" /><span>{{ usage.name }}</span><small>{{ usage.isActive ? 'Ligado' : 'Desligado' }}</small></li></ul>
          <p class="quiet">O nome e os dados são de exemplo.<template v-if="current.updatedAt"> Texto mudado em {{ shortDate(current.updatedAt) }}.</template></p>
        </div>
      </PatientPanel>
      <PatientPanel v-else title="" flush aria-hidden="true"><div class="ghost"><AppSkeleton width="72%" height="190px" border-radius="12px" /></div></PatientPanel>
    </PatientSplit>

    <AppConfirmDialog v-model="isAsking" :title="`Excluir ${leaving?.name}?`" :description="inUse || 'O texto sai da lista e não dá para desfazer.'" :confirm-label="inUse ? 'Excluir mesmo assim' : 'Excluir'" :loading="isDeleting" @confirm="remove" />
  </MarketingPage>
</template>

<style scoped>
.split { --split-list: max(380px, 42cqi); }
ul, p { margin: 0; padding: 0; list-style: none; }
h3 { position: sticky; z-index: 1; top: 0; display: flex; align-items: center; gap: 8px; margin: 0; padding: 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
h3 i, .facts i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
h3 small { font-weight: 400; }
/* Desconta o nome do grupo, que fica preso no alto. */
.models li { scroll-margin-top: 28px; }
li + li { border-top: 1px solid var(--ds-border); }
.waiting { display: grid; align-content: center; gap: 8px; min-height: 62px; padding: 10px var(--ds-space-4); }
.tools { display: flex; flex: none; gap: var(--ds-space-2); }
.facts { flex: none; padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-3); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-base); }
.facts li { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 40px; }
.facts li span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.facts li small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.facts i { background: var(--ds-amber-500); }
.facts i.on { background: var(--ds-emerald-500); }
.facts p { padding-top: var(--ds-space-2); }
.facts .quiet { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.blank { padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.blank > * { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.ghost { flex: 1; padding: var(--ds-space-5); background: var(--ds-chat-bg); }
@container (max-width: 940px) { .split { --split-list: clamp(300px, 42cqi, 380px); } }
@media (max-width: 768px) { .rest { display: none; } }
</style>

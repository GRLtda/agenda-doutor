<script setup>
// Lista de modelos (anamnese e termo): abrir, duplicar e excluir um, ou selecionar vários para excluir de uma vez.
// Documentação: docs/termos-e-anamneses.md
import { computed, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/lib/toast'
import SettingsNote from './SettingsNote.vue'
import SettingsWaiting from './SettingsWaiting.vue'

const props = defineProps({
  items: { type: Array, default: () => [] },
  loading: Boolean,
  failed: Boolean,
  emptyText: { type: String, default: 'Crie o primeiro para começar.' },
  // Recebe a lista de ids e devolve { deleted, failed } (quantidades).
  deleteTemplates: { type: Function, required: true },
})
defineEmits(['edit', 'duplicate', 'create', 'retry'])
const toast = useToast()

const search = ref('')
const plain = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const found = computed(() => props.items.filter(({ name }) => plain(name).includes(plain(search.value.trim()))))

// Só vale o que ainda está na lista e à vista: o que saiu ou foi filtrado não é excluído sem a pessoa ver.
const isSelecting = ref(false)
const marked = ref([])
const selected = computed(() => found.value.filter(({ _id }) => marked.value.includes(_id)).map(({ _id }) => _id))
const allMarked = computed(() => selected.value.length > 0 && selected.value.length === found.value.length)
function toggle(id) { marked.value = marked.value.includes(id) ? marked.value.filter(item => item !== id) : [...marked.value, id] }
function markAll(value) { marked.value = value === true ? found.value.map(({ _id }) => _id) : [] }
function stopSelecting() { isSelecting.value = false; marked.value = [] }

const leaving = ref([]) // ids à espera da confirmação
const isDeleting = ref(false)
const models = count => (count === 1 ? '1 modelo' : `${count} modelos`)
const question = computed(() => (leaving.value.length === 1 ? `Excluir ${props.items.find(({ _id }) => _id === leaving.value[0])?.name}?` : `Excluir ${models(leaving.value.length)}?`))
async function confirmDelete() {
  isDeleting.value = true
  try {
    const { deleted, failed } = await props.deleteTemplates([...leaving.value])
    if (deleted) toast.success(`${models(deleted)} ${deleted === 1 ? 'excluído' : 'excluídos'}.`)
    if (failed) toast.error(`${models(failed)} não ${failed === 1 ? 'foi excluído' : 'foram excluídos'}. Tente de novo.`)
    else stopSelecting()
  } finally {
    isDeleting.value = false
    leaving.value = []
  }
}
</script>

<template>
  <SettingsWaiting v-if="loading && !items.length" title="Modelos" />
  <SettingsNote v-else-if="failed && !items.length" is-error title="Os modelos não carregaram" text="Confira a internet e tente de novo."><AppButton size="sm" variant="outline" @click="$emit('retry')">Tentar de novo</AppButton></SettingsNote>
  <SettingsNote v-else-if="!items.length" title="Nenhum modelo ainda" :text="emptyText"><AppButton size="sm" variant="primary" @click="$emit('create')"><AnimatedIcon name="add" :size="16" />Novo modelo</AppButton></SettingsNote>
  <PatientPanel v-else :title="isSelecting ? (selected.length ? `${selected.length} de ${found.length}` : 'Escolha os modelos') : models(items.length)" flush>
    <template #actions>
      <div class="actions">
        <template v-if="isSelecting">
          <AppButton size="sm" variant="outline" @click="stopSelecting">Cancelar</AppButton>
          <AppButton size="sm" variant="dangerous" :disabled="!selected.length" @click="leaving = selected">Excluir</AppButton>
        </template>
        <template v-else>
          <PatientSearch v-model="search" title="Buscar modelo" label="Buscar modelo pelo nome" placeholder="Nome do modelo" />
          <AppButton size="sm" variant="outline" @click="isSelecting = true">Selecionar</AppButton>
        </template>
      </div>
    </template>
    <SettingsNote v-if="!found.length" title="Nenhum modelo com esse nome"><AppButton size="sm" variant="outline" @click="search = ''">Limpar busca</AppButton></SettingsNote>
    <ul v-else>
      <li v-if="isSelecting" class="all"><label><Checkbox :model-value="selected.length && !allMarked ? 'indeterminate' : allMarked" @update:model-value="markAll" />Selecionar todos</label></li>
      <li v-for="item in found" :key="item._id" class="template" :class="{ 'is-marked': isSelecting && selected.includes(item._id) }">
        <Checkbox v-if="isSelecting" :model-value="selected.includes(item._id)" :aria-label="`Selecionar ${item.name}`" @update:model-value="toggle(item._id)" />
        <button type="button" class="open" @click="isSelecting ? toggle(item._id) : $emit('edit', item._id)"><strong>{{ item.name }}</strong><small><slot name="detail" :item="item" /></small></button>
        <AppDropdownActions v-if="!isSelecting" menu-width="180px">
          <template #default="{ close }">
            <button type="button" class="dropdown-item" @click="close(); $emit('edit', item._id)"><AnimatedIcon name="edit" :size="16" />Editar</button>
            <button type="button" class="dropdown-item" @click="close(); $emit('duplicate', item._id)"><AnimatedIcon name="copy" :size="16" />Duplicar</button>
            <button type="button" class="dropdown-item delete" @click="close(); leaving = [item._id]"><AnimatedIcon name="trash" :size="16" />Excluir</button>
          </template>
        </AppDropdownActions>
      </li>
    </ul>
  </PatientPanel>
  <AppConfirmDialog :model-value="leaving.length > 0" :title="question" description="Não dá para desfazer." confirm-label="Excluir" :loading="isDeleting" @update:model-value="leaving = []" @confirm="confirmDelete" />
</template>

<style scoped>
.actions { display: flex; flex: 1; align-items: center; justify-content: flex-end; gap: var(--ds-space-2); }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: var(--ds-space-3); padding: 0 var(--ds-space-3) 0 var(--ds-space-4); }
li + li { border-top: 1px solid var(--ds-border); }
.template:hover, .is-marked { background: var(--ds-surface-subtle); }
label { display: flex; flex: 1; align-items: center; gap: var(--ds-space-3); min-height: 48px; font-size: var(--ds-font-base); cursor: pointer; }
.open { flex: 1; min-width: 0; padding: 13px 0; border: 0; background: none; font: inherit; text-align: left; color: inherit; cursor: pointer; }
.open:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; border-radius: var(--ds-radius-md); }
strong { display: block; overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 600; }
small { display: block; margin-top: 2px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
</style>

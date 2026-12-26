<script setup>
// Gerenciar tags do chat: lista com cor, nome e quantos contatos; criar, editar e apagar (chat.tags_manage).
import { computed, onMounted, ref } from 'vue'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import RowTool from '@/components/global/RowTool.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import ChatTagChip from './ChatTagChip.vue'
import { useChatStore } from '@/stores/chat'
import { TAG_COLORS, TAG_COLOR_NAMES, chatErrorMessage, chatFieldErrors, tagStyle } from '../chatFormat'

const emit = defineEmits(['close'])
const chat = useChatStore()
const toast = useToast()
const loading = ref(true)
const loadError = ref('')
const form = ref(null) // { id?, name, colorKey }
const errors = ref({})
const saving = ref(false)
const toDelete = ref(null)
const deleting = ref(false)
const canManage = computed(() => chat.can('chat.tags_manage'))

async function load() {
  loading.value = true
  loadError.value = ''
  try { await chat.loadTags(true) } catch (err) { loadError.value = chatErrorMessage(err, 'Não conseguimos carregar as tags. Tente de novo.') } finally { loading.value = false }
}
onMounted(load)

function edit(tag) {
  errors.value = {}
  form.value = tag ? { id: tag.id, name: tag.name, colorKey: tag.colorKey } : { name: '', colorKey: 'blue' }
}
async function save() {
  const name = form.value.name.trim()
  if (!name) { errors.value = { name: 'Digite o nome da tag.' }; return }
  if (chat.tags.some(t => t.id !== form.value.id && t.name.toLowerCase() === name.toLowerCase())) {
    errors.value = { name: 'Já existe uma tag com esse nome.' }
    return
  }
  saving.value = true
  try {
    await chat.saveTag({ ...form.value, name })
    toast.success(form.value.id ? 'Tag atualizada.' : 'Tag criada.')
    form.value = null
  } catch (err) {
    const fields = chatFieldErrors(err)
    if (fields.name || fields.colorKey) errors.value = fields
    else errors.value = { name: chatErrorMessage(err, 'Não conseguimos salvar a tag. Tente de novo.') }
  } finally {
    saving.value = false
  }
}
async function confirmDelete() {
  deleting.value = true
  try {
    await chat.removeTag(toDelete.value.id)
    toast.success('Tag apagada e removida dos contatos.')
    toDelete.value = null
  } catch (err) {
    toast.error(chatErrorMessage(err, 'Não conseguimos apagar a tag. Tente de novo.'))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <StepDrawer size="md" title="Tags do chat" subtitle="Separe os contatos por cor e nome." cancel-label="Fechar" hide-finish @close="emit('close')">
    <PatientPanel v-if="form" :title="form.id ? 'Editar tag' : 'Nova tag'">
      <template #actions><ChatTagChip :tag="{ name: form.name || 'Nome da tag', colorKey: form.colorKey }" /></template>
      <div class="form">
        <FormInput v-model="form.name" label="Nome" placeholder="Ex.: Pós-procedimento" required :error="errors.name" @update:model-value="errors = {}" />
        <div role="group" aria-label="Cor">
          <span class="label">Cor</span>
          <div class="colors">
            <button v-for="key in TAG_COLORS" :key="key" type="button" class="swatch" :style="{ background: tagStyle(key).background, color: tagStyle(key).color }" :title="TAG_COLOR_NAMES[key]" :aria-label="TAG_COLOR_NAMES[key]" :aria-pressed="form.colorKey === key" @click="form.colorKey = key"><AnimatedIcon v-if="form.colorKey === key" name="tick" :size="16" /></button>
          </div>
          <p v-if="errors.colorKey" class="error" role="alert">{{ errors.colorKey }}</p>
        </div>
        <div class="buttons"><AppButton size="sm" variant="outline" @click="form = null">Cancelar</AppButton><AppButton size="sm" variant="primary" :loading="saving" @click="save">{{ form.id ? 'Salvar tag' : 'Criar tag' }}</AppButton></div>
      </div>
    </PatientPanel>

    <PatientPanel title="Tags" flush>
      <template v-if="canManage && !form" #actions><AppButton size="sm" variant="outline" @click="edit(null)"><AnimatedIcon name="add" :size="16" />Nova tag</AppButton></template>
      <template v-if="loading"><div v-for="n in 4" :key="n" class="row" aria-hidden="true"><AppSkeleton :width="`${110 - (n % 3) * 24}px`" height="24px" border-radius="99px" /></div></template>
      <div v-else-if="loadError" class="state" role="alert"><p>{{ loadError }}</p><AppButton size="sm" variant="outline" @click="load"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton></div>
      <div v-else-if="!chat.tags.length" class="state"><p>Nenhuma tag ainda. Crie “Lead” ou “Retorno” para achar os contatos mais rápido.</p></div>
      <div v-for="tag in chat.tags" v-else :key="tag.id" class="row">
        <ChatTagChip :tag="tag" />
        <small>{{ tag.contactsCount || 0 }} {{ tag.contactsCount === 1 ? 'contato' : 'contatos' }}</small>
        <span v-if="canManage" class="tools"><RowTool icon="edit" :label="`Editar a tag ${tag.name}`" @click="edit(tag)" /><RowTool icon="trash" :label="`Apagar a tag ${tag.name}`" @click="toDelete = tag" /></span>
      </div>
    </PatientPanel>
    <AppConfirmDialog
      :model-value="!!toDelete"
      :title="`Apagar a tag ${toDelete?.name || ''}?`"
      description="Ela sai de todos os contatos que a usam. Não dá para desfazer."
      confirm-label="Apagar tag"
      :loading="deleting"
      @update:model-value="v => { if (!v) toDelete = null }"
      @confirm="confirmDelete"
    />
  </StepDrawer>
</template>

<style scoped>
.form { display: grid; gap: var(--ds-space-4); }
.label { display: block; margin-bottom: 0.5rem; font-size: 0.875rem; font-weight: 500; }
.colors { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); }
.swatch { display: grid; place-items: center; width: 40px; height: 40px; border: 2px solid transparent; border-radius: 50%; cursor: pointer; }
.swatch[aria-pressed='true'] { border-color: currentColor; }
.swatch:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.buttons { display: flex; justify-content: flex-end; gap: var(--ds-space-2); }
.error { margin: 6px 0 0; font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-danger); }
.row { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 52px; padding: var(--ds-space-2) var(--ds-space-2) var(--ds-space-2) var(--ds-space-4); }
.row + .row { border-top: 1px solid var(--ds-border); }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--ds-text-muted); }
.tools { display: flex; margin-left: auto; }
.state { display: grid; justify-items: center; gap: var(--ds-space-3); padding: var(--ds-space-6) var(--ds-space-4); text-align: center; line-height: 1.5; color: var(--ds-text-muted); }
.state p { margin: 0; }
</style>

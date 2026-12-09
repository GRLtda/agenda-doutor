<script setup>
// Gerenciar tags do chat: lista com cor, nome e quantos contatos; criar, editar e apagar (chat.tags.manage).
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'vue-toastification'
import { Check, Pencil, Plus, Tag, Trash2 } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import ChatTagChip from './ChatTagChip.vue'
import ChatEmpty from './ChatEmpty.vue'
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
const canManage = computed(() => chat.can('chat.tags.manage'))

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
  <StepDrawer size="md" title="Tags do chat" subtitle="Organize os contatos por etiquetas coloridas." cancel-label="Fechar" hide-finish @close="emit('close')">
    <div class="tags">
      <div v-if="form" class="tags__form">
        <FormInput v-model="form.name" label="Nome da tag" placeholder="Ex.: Lead, Pós-procedimento" required :error="errors.name" @update:model-value="errors = {}" />
        <fieldset class="tags__colors">
          <legend>Cor</legend>
          <button
            v-for="key in TAG_COLORS"
            :key="key"
            type="button"
            class="tags__swatch"
            :class="{ 'is-on': form.colorKey === key }"
            :style="{ background: tagStyle(key).background, color: tagStyle(key).color }"
            :aria-label="TAG_COLOR_NAMES[key]"
            :aria-pressed="form.colorKey === key"
            @click="form.colorKey = key"
          ><Check v-if="form.colorKey === key" :size="14" aria-hidden="true" /></button>
          <p v-if="errors.colorKey" class="tags__error">{{ errors.colorKey }}</p>
        </fieldset>
        <div class="tags__preview">Prévia: <ChatTagChip :tag="{ name: form.name || 'Nome da tag', colorKey: form.colorKey }" /></div>
        <div class="tags__actions">
          <AppButton variant="ghost" @click="form = null">Cancelar</AppButton>
          <AppButton variant="primary" :loading="saving" @click="save">{{ form.id ? 'Salvar tag' : 'Criar tag' }}</AppButton>
        </div>
      </div>
      <AppButton v-else-if="canManage" variant="outline" @click="edit(null)"><Plus :size="16" aria-hidden="true" /> Nova tag</AppButton>

      <div v-if="loading" class="tags__list"><AppSkeleton v-for="n in 4" :key="n" height="48px" /></div>
      <div v-else-if="loadError" class="tags__state" role="alert"><p>{{ loadError }}</p><AppButton variant="outline" @click="load">Tentar de novo</AppButton></div>
      <ChatEmpty v-else-if="!chat.tags.length" small :icon="Tag" title="Nenhuma tag ainda" text="Crie tags como “Lead” ou “Retorno” para achar os contatos mais rápido." />
      <ul v-else class="tags__list">
        <li v-for="tag in chat.tags" :key="tag.id" class="tags__item">
          <ChatTagChip :tag="tag" />
          <span class="tags__count">{{ tag.contactsCount || 0 }} {{ tag.contactsCount === 1 ? 'contato' : 'contatos' }}</span>
          <template v-if="canManage">
            <button type="button" class="tags__icon" :aria-label="`Editar a tag ${tag.name}`" @click="edit(tag)"><Pencil :size="15" aria-hidden="true" /></button>
            <button type="button" class="tags__icon is-danger" :aria-label="`Apagar a tag ${tag.name}`" @click="toDelete = tag"><Trash2 :size="15" aria-hidden="true" /></button>
          </template>
        </li>
      </ul>
    </div>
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
.tags { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.tags__form { display: flex; flex-direction: column; gap: var(--ds-space-3); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface-subtle); }
.tags__colors { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); margin: 0; padding: 0; border: 0; }
.tags__colors legend { margin-bottom: var(--ds-space-2); font-size: var(--ds-font-base); font-weight: 600; color: var(--ds-text-secondary); }
.tags__swatch { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: 2px solid transparent; border-radius: var(--ds-radius-full); cursor: pointer; }
.tags__swatch.is-on { border-color: currentColor; }
.tags__swatch:focus-visible { outline: none; box-shadow: var(--ds-ring); }
.tags__preview { display: flex; align-items: center; gap: var(--ds-space-2); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.tags__actions { display: flex; justify-content: flex-end; gap: var(--ds-space-2); }
.tags__error { width: 100%; margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.tags__list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--ds-space-2); }
.tags__item { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 48px; padding: 0 var(--ds-space-2) 0 var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); }
.tags__count { flex: 1; font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.tags__icon { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.tags__icon:hover { background: var(--ds-surface-subtle); color: var(--ds-text); }
.tags__icon.is-danger:hover { color: var(--ds-text-danger); }
.tags__state { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-3); color: var(--ds-text-muted); font-size: var(--ds-font-sm); }
.tags__state p { margin: 0; }
</style>

<script setup>
// Respostas rápidas: atalho (/endereco), título e texto. Criar/editar/apagar com chat.quick_replies_manage.
import { computed, onMounted, ref } from 'vue'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import RowTool from '@/components/global/RowTool.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useChatStore } from '@/stores/chat'
import { chatErrorMessage, chatFieldErrors } from '../chatFormat'

const emit = defineEmits(['close'])
const chat = useChatStore()
const toast = useToast()
const loading = ref(true)
const loadError = ref('')
const search = ref('')
const form = ref(null)
const errors = ref({})
const saving = ref(false)
const toDelete = ref(null)
const deleting = ref(false)
const canManage = computed(() => chat.can('chat.quick_replies_manage'))
const list = computed(() => {
  const term = search.value.trim().toLowerCase()
  return chat.quickReplies.filter(r => !term || [r.shortcut, r.title, r.text].some(v => v.toLowerCase().includes(term)))
})

async function load() {
  loading.value = true
  loadError.value = ''
  try { await chat.loadQuickReplies(true) } catch (err) { loadError.value = chatErrorMessage(err, 'Não conseguimos carregar as respostas rápidas. Tente de novo.') } finally { loading.value = false }
}
onMounted(load)

function edit(reply) {
  errors.value = {}
  form.value = reply ? { ...reply } : { shortcut: '', title: '', text: '' }
}
function normalizeShortcut(value) {
  form.value.shortcut = value.replace(/^\//, '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '').slice(0, 30)
  errors.value = { ...errors.value, shortcut: '' }
}
async function save() {
  const f = form.value
  const next = {}
  if (!f.shortcut) next.shortcut = 'Digite o atalho, por exemplo endereco.'
  else if (chat.quickReplies.some(r => r.id !== f.id && r.shortcut === f.shortcut)) next.shortcut = 'Já existe uma resposta com esse atalho.'
  if (!f.title.trim()) next.title = 'Digite um título curto.'
  if (!f.text.trim()) next.text = 'Escreva o texto da resposta.'
  errors.value = next
  if (Object.keys(next).length) return
  saving.value = true
  try {
    await chat.saveQuickReply({ ...f, title: f.title.trim(), text: f.text.trim() })
    toast.success(f.id ? 'Resposta rápida atualizada.' : 'Resposta rápida criada.')
    form.value = null
  } catch (err) {
    const fields = chatFieldErrors(err)
    errors.value = Object.keys(fields).length ? fields : { text: chatErrorMessage(err, 'Não conseguimos salvar a resposta. Tente de novo.') }
  } finally {
    saving.value = false
  }
}
async function confirmDelete() {
  deleting.value = true
  try {
    await chat.removeQuickReply(toDelete.value.id)
    toast.success('Resposta rápida apagada.')
    toDelete.value = null
  } catch (err) {
    toast.error(chatErrorMessage(err, 'Não conseguimos apagar a resposta. Tente de novo.'))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <StepDrawer size="md" title="Respostas rápidas" subtitle="No chat, digite / e o atalho para usar." cancel-label="Fechar" hide-finish @close="emit('close')">
    <PatientPanel v-if="form" :title="form.id ? 'Editar resposta' : 'Nova resposta'">
      <div class="fields">
        <FormInput :model-value="form.shortcut" label="Atalho" placeholder="endereco" required :error="errors.shortcut" @update:model-value="normalizeShortcut" />
        <FormInput v-model="form.title" label="Título" placeholder="Endereço da clínica" required :error="errors.title" @update:model-value="errors = { ...errors, title: '' }" />
        <AppTextarea v-model="form.text" class="wide" label="Texto" placeholder="Estamos na Rua…" :rows="4" :max-rows="10" :maxlength="4096" :error="errors.text" @update:model-value="errors = { ...errors, text: '' }" />
        <div class="buttons wide"><AppButton size="sm" variant="outline" @click="form = null">Cancelar</AppButton><AppButton size="sm" variant="primary" :loading="saving" @click="save">{{ form.id ? 'Salvar resposta' : 'Criar resposta' }}</AppButton></div>
      </div>
    </PatientPanel>

    <PatientPanel title="Respostas" flush>
      <template v-if="canManage && !form" #actions><AppButton size="sm" variant="outline" @click="edit(null)"><AnimatedIcon name="add" :size="16" />Nova resposta</AppButton></template>
      <AppSearchInput v-if="chat.quickReplies.length > 5" v-model="search" class="find" placeholder="Buscar resposta" aria-label="Buscar resposta" />
      <template v-if="loading"><div v-for="n in 4" :key="n" class="row" aria-hidden="true"><div class="words"><AppSkeleton width="45%" height="14px" /><AppSkeleton width="80%" height="12px" /></div></div></template>
      <div v-else-if="loadError" class="state" role="alert"><p>{{ loadError }}</p><AppButton size="sm" variant="outline" @click="load"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton></div>
      <div v-else-if="!list.length" class="state"><p>{{ search.trim() ? `Nada com “${search.trim()}”.` : 'Nenhuma resposta ainda. Comece pelo endereço, pelos horários e pelo preparo dos procedimentos.' }}</p></div>
      <div v-for="r in list" v-else :key="r.id" class="row">
        <div class="words"><span><b>/{{ r.shortcut }}</b> {{ r.title }}</span><p>{{ r.text }}</p></div>
        <span v-if="canManage" class="tools"><RowTool icon="edit" :label="`Editar /${r.shortcut}`" @click="edit(r)" /><RowTool icon="trash" :label="`Apagar /${r.shortcut}`" @click="toDelete = r" /></span>
      </div>
    </PatientPanel>
    <AppConfirmDialog
      :model-value="!!toDelete"
      :title="`Apagar /${toDelete?.shortcut || ''}?`"
      description="A resposta some para toda a equipe. Não dá para desfazer."
      confirm-label="Apagar resposta"
      :loading="deleting"
      @update:model-value="v => { if (!v) toDelete = null }"
      @confirm="confirmDelete"
    />
  </StepDrawer>
</template>

<style scoped>
.buttons { display: flex; justify-content: flex-end; gap: var(--ds-space-2); }
.find { width: auto; margin: var(--ds-space-3); }
.row { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 60px; padding: 10px var(--ds-space-2) 10px var(--ds-space-4); }
.row + .row, .find + * { border-top: 1px solid var(--ds-border); }
.words { flex: 1; display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
b { margin-right: 4px; font-weight: 600; color: var(--azul-principal); }
.words p { display: -webkit-box; overflow: hidden; margin: 0; font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-muted); -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.tools { display: flex; }
.state { display: grid; justify-items: center; gap: var(--ds-space-3); padding: var(--ds-space-6) var(--ds-space-4); text-align: center; line-height: 1.5; color: var(--ds-text-muted); }
.state p { margin: 0; }
</style>

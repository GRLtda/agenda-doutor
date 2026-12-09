<script setup>
// Respostas rápidas: atalho (/endereco), título e texto. Criar/editar/apagar com chat.quick_replies.manage.
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'vue-toastification'
import { Pencil, Plus, Trash2, Zap } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import ChatEmpty from './ChatEmpty.vue'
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
const canManage = computed(() => chat.can('chat.quick_replies.manage'))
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
  <StepDrawer size="md" title="Respostas rápidas" subtitle="Textos prontos. No chat, digite / e o atalho para usar." cancel-label="Fechar" hide-finish @close="emit('close')">
    <div class="qr">
      <div v-if="form" class="qr__form">
        <FormInput :model-value="form.shortcut" label="Atalho" placeholder="endereco" required :error="errors.shortcut" @update:model-value="normalizeShortcut" />
        <FormInput v-model="form.title" label="Título" placeholder="Endereço da clínica" required :error="errors.title" @update:model-value="errors = { ...errors, title: '' }" />
        <AppTextarea v-model="form.text" label="Texto" placeholder="Estamos na Rua…" :rows="4" :max-rows="10" :maxlength="4096" :error="errors.text" @update:model-value="errors = { ...errors, text: '' }" />
        <div class="qr__actions">
          <AppButton variant="ghost" @click="form = null">Cancelar</AppButton>
          <AppButton variant="primary" :loading="saving" @click="save">{{ form.id ? 'Salvar resposta' : 'Criar resposta' }}</AppButton>
        </div>
      </div>
      <div v-else class="qr__bar">
        <AppSearchInput v-model="search" placeholder="Buscar resposta" />
        <AppButton v-if="canManage" variant="outline" size="lg" @click="edit(null)"><Plus :size="16" aria-hidden="true" /> Nova</AppButton>
      </div>

      <div v-if="loading" class="qr__list"><AppSkeleton v-for="n in 3" :key="n" height="64px" /></div>
      <div v-else-if="loadError" class="qr__state" role="alert"><p>{{ loadError }}</p><AppButton variant="outline" @click="load">Tentar de novo</AppButton></div>
      <ChatEmpty v-else-if="!list.length" small :icon="Zap" :title="search ? 'Nada encontrado' : 'Nenhuma resposta rápida'" :text="search ? 'Tente outro atalho ou palavra.' : 'Crie respostas para endereço, horários e preparo dos procedimentos.'" />
      <ul v-else class="qr__list">
        <li v-for="r in list" :key="r.id" class="qr__item">
          <div class="qr__body">
            <span class="qr__top"><strong>/{{ r.shortcut }}</strong> {{ r.title }}</span>
            <p>{{ r.text }}</p>
          </div>
          <template v-if="canManage">
            <button type="button" class="qr__icon" :aria-label="`Editar /${r.shortcut}`" @click="edit(r)"><Pencil :size="15" aria-hidden="true" /></button>
            <button type="button" class="qr__icon is-danger" :aria-label="`Apagar /${r.shortcut}`" @click="toDelete = r"><Trash2 :size="15" aria-hidden="true" /></button>
          </template>
        </li>
      </ul>
    </div>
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
.qr { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.qr__bar { display: flex; gap: var(--ds-space-2); }
.qr__bar :deep(.app-button) { gap: 6px; flex-shrink: 0; }
.qr__form { display: flex; flex-direction: column; gap: var(--ds-space-3); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface-subtle); }
.qr__actions { display: flex; justify-content: flex-end; gap: var(--ds-space-2); }
.qr__list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--ds-space-2); }
.qr__item { display: flex; align-items: flex-start; gap: var(--ds-space-1); padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); }
.qr__body { flex: 1; min-width: 0; }
.qr__top { font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.qr__top strong { color: var(--azul-principal); margin-right: var(--ds-space-1); }
.qr__body p { margin: 4px 0 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: pre-wrap; }
.qr__icon { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; flex-shrink: 0; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.qr__icon:hover { background: var(--ds-surface-subtle); color: var(--ds-text); }
.qr__icon.is-danger:hover { color: var(--ds-text-danger); }
.qr__state { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-3); color: var(--ds-text-muted); font-size: var(--ds-font-sm); }
.qr__state p { margin: 0; }
</style>

<script setup>
// Dados do cliente (terceiro bloco / BottomSheet no celular): quem é e quando vem, depois funil, tags, notas da
// equipe e fotos. Só aparece o que está preenchido; o que é raro fica nos três pontos. Escritas exigem chat.assign.
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from '@/lib/toast'
import { differenceInYears } from 'date-fns'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import ChatAvatar from './ChatAvatar.vue'
import ChatTagChip from './ChatTagChip.vue'
import { useChatStore } from '@/stores/chat'
import { usePermissions } from '@/composables/usePermissions'
import { chatErrorMessage, chatFieldErrors, contactName, contactSituation, relativeTime, shortDate, shortDateTime, tagStyle } from '../chatFormat'

const FunnelContactSection = defineAsyncComponent(() => import('@/features/funnel/components/FunnelContactSection.vue'))
const ChatLinkPatientDrawer = defineAsyncComponent(() => import('./ChatLinkPatientDrawer.vue'))

const props = defineProps({
  conversation: { type: Object, required: true },
  showClose: { type: Boolean, default: true },
})
const emit = defineEmits(['close', 'open-media', 'manage-tags', 'schedule'])
const { can: canCrm } = usePermissions()
const chat = useChatStore()
const toast = useToast()
const router = useRouter()

const contactId = computed(() => props.conversation.contact?.id)
const detail = computed(() => chat.contacts[contactId.value] || null)
const contact = computed(() => ({ ...props.conversation.contact, ...(detail.value || {}) }))
const name = computed(() => contactName(contact.value))
const situation = computed(() => contactSituation(contact.value))
const canEdit = computed(() => chat.can('chat.assign'))
const summary = computed(() => contact.value.patientSummary || null)
const loading = computed(() => detail.value?._loading && !detail.value?._loaded)

watch(contactId, id => { if (id) chat.loadContact(id) }, { immediate: true })

// --- Nome ---
const editingName = ref(false)
const nameDraft = ref('')
const nameError = ref('')
const savingName = ref(false)
function startEditName() {
  nameDraft.value = contact.value.name || contact.value.pushName || ''
  nameError.value = ''
  editingName.value = true
}
async function saveName() {
  const value = nameDraft.value.trim()
  if (!value) { nameError.value = 'Digite um nome para o contato.'; return }
  savingName.value = true
  try {
    await chat.updateContact(contactId.value, { displayName: value })
    editingName.value = false
  } catch (error) {
    const fields = chatFieldErrors(error)
    nameError.value = fields.displayName || chatErrorMessage(error, 'Não conseguimos salvar o nome. Tente de novo.')
  } finally {
    savingName.value = false
  }
}

// --- Celular ---
const copied = ref(false)
async function copyPhone() {
  try {
    await navigator.clipboard.writeText(contact.value.phoneFormatted || contact.value.phone)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1600)
  } catch {
    toast.info('Não foi possível copiar automaticamente. Selecione o número e copie.')
  }
}
const waLink = computed(() => {
  const digits = String(contact.value.phone || '').replace(/\D/g, '')
  return digits ? `https://wa.me/${digits}` : ''
})

// --- Paciente ---
const linkOpen = ref(false)
const unlinking = ref(false)
const age = computed(() => (summary.value?.birthDate ? differenceInYears(new Date(), new Date(summary.value.birthDate)) : null))
const about = computed(() => {
  const count = summary.value?.appointmentsCount || 0
  return [
    summary.value?.name !== name.value && summary.value?.name,
    age.value !== null && `${age.value} anos`,
    count && `${count} ${count === 1 ? 'atendimento' : 'atendimentos'}`,
  ].filter(Boolean).join(' · ')
})
async function unlink() {
  unlinking.value = true
  try {
    await chat.unlinkPatient(contactId.value)
    toast.success('Paciente desvinculado deste contato.')
  } catch (error) {
    toast.error(chatErrorMessage(error, 'Não conseguimos desvincular o paciente. Tente de novo.'))
  } finally {
    unlinking.value = false
  }
}
function createPatient() {
  router.push({ path: '/pacientes/novo', state: { patientPrefill: { name: contact.value.name || contact.value.pushName || '', phone: contact.value.phone || '' } } })
}

// --- Tags ---
const tagPicker = ref(false)
const tagSearch = ref('')
const savingTags = ref(false)
const contactTags = computed(() => contact.value.tags || [])
const manyTags = computed(() => chat.tags.length > 8)
const tagOptions = computed(() => {
  const term = tagSearch.value.trim().toLowerCase()
  return chat.tags.filter(t => !term || t.name.toLowerCase().includes(term))
})
async function openTagPicker() {
  tagPicker.value = !tagPicker.value
  tagSearch.value = ''
  if (tagPicker.value) await chat.loadTags().catch(() => {})
}
async function toggleTag(tag) {
  const ids = contactTags.value.map(t => t.id)
  const next = ids.includes(tag.id) ? ids.filter(id => id !== tag.id) : [...ids, tag.id]
  if (next.length > 20) { toast.info('Um contato pode ter no máximo 20 tags.'); return }
  savingTags.value = true
  try {
    await chat.setTags(contactId.value, next)
  } catch (error) {
    toast.error(chatErrorMessage(error, 'Não conseguimos salvar as tags. Tente de novo.'))
  } finally {
    savingTags.value = false
  }
}

// --- Notas ---
const notesState = computed(() => chat.notes[contactId.value] || { items: [], loading: false, error: '' })
const noteDraft = ref('')
const noteError = ref('')
const savingNote = ref(false)
watch(contactId, id => { if (id) chat.loadNotes(id) }, { immediate: true })
async function addNote() {
  const text = noteDraft.value.trim()
  if (!text) { noteError.value = 'Escreva a nota antes de salvar.'; return }
  savingNote.value = true
  noteError.value = ''
  try {
    await chat.addNote(contactId.value, text)
    noteDraft.value = ''
  } catch (error) {
    const fields = chatFieldErrors(error)
    noteError.value = fields.text || chatErrorMessage(error, 'Não conseguimos salvar a nota. Tente de novo.')
  } finally {
    savingNote.value = false
  }
}
const noteToDelete = ref(null)
async function confirmDeleteNote() {
  const note = noteToDelete.value
  try {
    await chat.removeNote(contactId.value, note.id)
    noteToDelete.value = null
  } catch (error) {
    noteToDelete.value = null
    toast.error(chatErrorMessage(error, 'Não conseguimos apagar a nota. Tente de novo.'))
  }
}
const canDeleteNote = note => chat.can('chat.transfer') || note.author?.id === chat.meId

// --- Mídias trocadas (das mensagens já carregadas) ---
const mediaItems = computed(() => chat.thread(props.conversation.id).items
  .filter(m => ['image', 'video'].includes(m.type) && (m.media?.thumbnailUrl || m._preview) && m.media?.status !== 'failed')
  .slice(-9)
  .reverse())

// --- Bloqueio ---
const blockConfirm = ref(false)
const blocking = ref(false)
async function setBlocked(value) {
  blocking.value = true
  try {
    await chat.updateContact(contactId.value, { blocked: value })
    toast.success(value ? 'Contato bloqueado. As mensagens dele não vão mais aparecer.' : 'Contato desbloqueado.')
    blockConfirm.value = false
  } catch (error) {
    toast.error(chatErrorMessage(error, 'Não conseguimos alterar o bloqueio. Tente de novo.'))
  } finally {
    blocking.value = false
  }
}

const nameInput = ref(null)
watch(editingName, v => { if (v) nextTick(() => nameInput.value?.inputRef?.focus?.()) })
</script>

<template>
  <aside class="chat-panel" :class="{ 'is-sheet': !showClose }" aria-label="Dados do cliente">
    <header v-if="showClose" class="chat-panel__bar">
      <h2>Dados do cliente</h2>
      <AppButton class="chat-panel__square" size="sm" variant="outline" aria-label="Fechar dados do cliente" @click="emit('close')"><AnimatedIcon name="cancel" :size="16" /></AppButton>
    </header>

    <div class="chat-panel__body ds-scroll">
      <!-- Quem é e quando vem -->
      <section class="chat-panel__card chat-panel__who">
        <AppDropdownActions class="chat-panel__menu" menu-width="220px">
          <template #icon><AnimatedIcon name="more" :size="18" /></template>
          <template #default="{ close }">
            <button v-if="canEdit" type="button" class="dropdown-item" @click="close(); startEditName()"><AnimatedIcon name="edit" :size="16" />Mudar o nome</button>
            <a v-if="waLink" class="dropdown-item" :href="waLink" target="_blank" rel="noopener noreferrer" @click="close()"><AnimatedIcon name="openLink" :size="16" />Abrir no WhatsApp</a>
            <button v-if="summary && canEdit" type="button" class="dropdown-item" :disabled="unlinking" @click="close(); unlink()"><AnimatedIcon name="release" :size="16" />Desvincular paciente</button>
            <button v-if="canEdit && !contact.blocked" type="button" class="dropdown-item delete" :disabled="blocking" @click="close(); blockConfirm = true"><AnimatedIcon name="block" :size="16" />Bloquear contato</button>
          </template>
        </AppDropdownActions>
        <ChatAvatar :name="name" :photo-url="contact.photoUrl" :size="56" :color="situation.color" />
        <div v-if="editingName" class="chat-panel__name-edit">
          <FormInput ref="nameInput" v-model="nameDraft" label="Nome do contato" :error="nameError" @update:model-value="nameError = ''" @keydown.enter="saveName" />
          <div class="chat-panel__actions">
            <AppButton size="sm" variant="outline" @click="editingName = false">Cancelar</AppButton>
            <AppButton size="sm" variant="primary" :loading="savingName" @click="saveName">Salvar</AppButton>
          </div>
        </div>
        <h3 v-else class="chat-panel__name">{{ name }}</h3>
        <button v-if="contact.phoneFormatted || contact.phone" type="button" class="chat-panel__phone" :aria-label="copied ? 'Celular copiado' : 'Copiar celular'" title="Copiar celular" @click="copyPhone">{{ contact.phoneFormatted || contact.phone }}<AnimatedIcon :name="copied ? 'tick' : 'copy'" :size="16" /></button>
        <p v-if="about" class="chat-panel__about">{{ about }}</p>
        <p v-if="contact.pushName && contact.pushName !== name" class="chat-panel__about">No WhatsApp: {{ contact.pushName }}</p>

        <div v-if="contact.blocked" class="chat-panel__blocked">
          <span>Contato bloqueado</span>
          <AppButton v-if="canEdit" size="sm" variant="outline" :loading="blocking" @click="setBlocked(false)">Desbloquear</AppButton>
        </div>

        <div v-if="loading" class="chat-panel__sk"><AppSkeleton height="14px" width="70%" /><AppSkeleton height="12px" width="50%" /></div>
        <ol v-else-if="summary" class="chat-panel__line">
          <li :class="{ 'is-empty': !summary.lastAppointment }" style="--dot: var(--ds-emerald-500)"><i /><small>Última visita</small><strong>{{ summary.lastAppointment ? shortDate(summary.lastAppointment.startTime) : 'Ainda não veio' }}</strong></li>
          <li :class="{ 'is-empty': !summary.nextAppointment }" style="--dot: var(--ds-blue-500)"><i /><small>Próximo horário</small><strong>{{ summary.nextAppointment ? shortDateTime(summary.nextAppointment.startTime) : 'Sem horário' }}</strong></li>
        </ol>

        <div v-if="summary" class="chat-panel__actions">
          <AppButton v-if="canCrm('atendimentos.create')" size="sm" variant="outline" @click="emit('schedule')"><AnimatedIcon name="schedule" :size="16" />Agendar</AppButton>
          <AppButton size="sm" variant="outline" :to="`/pacientes/${summary.id}`"><AnimatedIcon name="user" :size="16" />Abrir ficha</AppButton>
        </div>
        <template v-else-if="!loading">
          <p class="chat-panel__about">Ainda não está ligado a um paciente.</p>
          <div v-if="canEdit" class="chat-panel__actions">
            <AppButton size="sm" variant="outline" @click="linkOpen = true"><AnimatedIcon name="link" :size="16" />Vincular</AppButton>
            <AppButton v-if="canCrm('pacientes.create')" size="sm" variant="outline" @click="createPatient"><AnimatedIcon name="addPerson" :size="16" />Cadastrar</AppButton>
          </div>
        </template>
      </section>

      <FunnelContactSection v-if="contactId && canCrm('funil.view')" :contact-id="contactId" />

      <section v-if="contactTags.length || canEdit" class="chat-panel__card">
        <div class="chat-panel__head">
          <h3>Tags</h3>
          <button v-if="canEdit" type="button" class="chat-panel__link" :aria-expanded="tagPicker" @click="openTagPicker">{{ tagPicker ? 'Pronto' : 'Adicionar' }}</button>
        </div>
        <div v-if="tagPicker" class="chat-panel__picker">
          <AppSearchInput v-if="manyTags" v-model="tagSearch" placeholder="Buscar tag" />
          <div class="chat-panel__tags" role="group" aria-label="Escolher tags">
            <button v-for="tag in tagOptions" :key="tag.id" type="button" :aria-pressed="contactTags.some(t => t.id === tag.id)" :disabled="savingTags" @click="toggleTag(tag)"><i :style="{ background: tagStyle(tag.colorKey).color }" />{{ tag.name }}</button>
          </div>
          <p v-if="!tagOptions.length" class="chat-panel__muted">{{ chat.tags.length ? 'Nenhuma tag com esse nome.' : 'Nenhuma tag criada ainda.' }}</p>
          <button v-if="chat.can('chat.tags_manage')" type="button" class="chat-panel__link" @click="tagPicker = false; emit('manage-tags')">Criar e editar tags</button>
        </div>
        <div v-else-if="contactTags.length" class="chat-panel__tags">
          <ChatTagChip v-for="tag in contactTags" :key="tag.id" :tag="tag" :removable="canEdit" @remove="toggleTag" />
        </div>
      </section>

      <section v-if="canEdit || notesState.items.length || notesState.error" class="chat-panel__card">
        <div class="chat-panel__head"><h3>Notas internas</h3><small>Só a equipe vê</small></div>
        <div v-if="canEdit" class="chat-panel__note-form">
          <AppTextarea v-model="noteDraft" placeholder="Escreva uma nota" :rows="1" :max-rows="6" :maxlength="2000" :error="noteError" @update:model-value="noteError = ''" />
          <AppButton v-if="noteDraft.trim() || savingNote" size="sm" variant="primary" :loading="savingNote" @click="addNote">Salvar nota</AppButton>
        </div>
        <div v-if="notesState.loading && !notesState.items.length" class="chat-panel__sk"><AppSkeleton height="40px" /></div>
        <p v-else-if="notesState.error" class="chat-panel__muted" role="alert">{{ notesState.error }} <button type="button" class="chat-panel__link" @click="chat.loadNotes(contactId)">Tentar de novo</button></p>
        <ul v-else-if="notesState.items.length" class="chat-panel__notes">
          <li v-for="note in notesState.items" :key="note.id">
            <p>{{ note.text }}</p>
            <small>{{ note.author?.name || 'Equipe' }} · {{ relativeTime(note.createdAt) }}</small>
            <button v-if="canDeleteNote(note)" type="button" aria-label="Apagar nota" @click="noteToDelete = note"><AnimatedIcon name="trash" :size="16" /></button>
          </li>
        </ul>
      </section>

      <section v-if="mediaItems.length || detail?.mediaCount" class="chat-panel__card">
        <div class="chat-panel__head"><h3>Fotos e vídeos</h3></div>
        <div v-if="mediaItems.length" class="chat-panel__media">
          <button v-for="m in mediaItems" :key="m.id" type="button" :aria-label="`Abrir ${m.type === 'video' ? 'vídeo' : 'foto'}`" @click="emit('open-media', m)">
            <img :src="m._preview || m.media.thumbnailUrl" alt="" loading="lazy" decoding="async" />
          </button>
        </div>
        <p v-else class="chat-panel__muted">Role a conversa para ver as mais antigas.</p>
      </section>
    </div>

    <AppConfirmDialog
      v-model="blockConfirm"
      title="Bloquear este contato?"
      :description="`As mensagens de ${name} deixam de aparecer no chat e a clínica não consegue enviar mensagens para ele. Você pode desbloquear quando quiser.`"
      confirm-label="Bloquear"
      :loading="blocking"
      @confirm="setBlocked(true)"
    />
    <AppConfirmDialog
      :model-value="!!noteToDelete"
      title="Apagar esta nota?"
      description="A nota some para toda a equipe. Não dá para desfazer."
      confirm-label="Apagar nota"
      @update:model-value="v => { if (!v) noteToDelete = null }"
      @confirm="confirmDeleteNote"
    />
    <ChatLinkPatientDrawer v-if="linkOpen" :contact="contact" @close="linkOpen = false" />
  </aside>
</template>

<style scoped>
.chat-panel { display: flex; flex-direction: column; height: 100%; min-height: 0; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); font-family: var(--fonte-principal); color: var(--ds-text); }
.chat-panel__bar { display: flex; flex: none; align-items: center; justify-content: space-between; height: 48px; padding: 0 0 var(--ds-space-2) var(--ds-space-2); }
.chat-panel__bar h2 { margin: 0; font-size: var(--ds-font-base); font-weight: 600; }
.chat-panel__square { width: var(--ds-control-height-sm); padding: 0; }
.chat-panel__body { display: flex; flex: 1; flex-direction: column; gap: var(--ds-space-2); min-height: 0; overflow-y: auto; overscroll-behavior: contain; border-radius: var(--ds-radius-lg); }
.chat-panel__body > * { flex-shrink: 0; }
.chat-panel__card { position: relative; display: flex; flex-direction: column; gap: var(--ds-space-3); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); }
.chat-panel__who { gap: 2px; }
.chat-panel__menu { position: absolute; top: var(--ds-space-2); right: var(--ds-space-2); }
.chat-panel__name { margin: var(--ds-space-3) 0 0; overflow-wrap: anywhere; font-size: var(--ds-font-lg); font-weight: 600; letter-spacing: -0.01em; line-height: 1.3; }
.chat-panel__name-edit { display: grid; gap: var(--ds-space-2); margin-top: var(--ds-space-3); }
.chat-panel__phone { display: inline-flex; align-items: center; align-self: flex-start; gap: 6px; min-height: 28px; padding: 0; border: 0; background: none; font: inherit; font-size: var(--ds-font-base); font-variant-numeric: tabular-nums; color: var(--ds-text-secondary); cursor: pointer; }
.chat-panel__phone:hover { color: var(--azul-principal); }
.chat-panel__phone svg { color: var(--ds-text-muted); }
.chat-panel__about, .chat-panel__muted { margin: 0; overflow-wrap: anywhere; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.chat-panel__blocked { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); margin-top: var(--ds-space-3); padding: var(--ds-space-2) var(--ds-space-2) var(--ds-space-2) var(--ds-space-3); border-radius: 10px; background: var(--ds-danger-bg); font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-danger-text); }
/* Última visita e próximo horário ligados por uma linha, como em Pacientes. */
.chat-panel__line { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); margin: var(--ds-space-4) 0 0; padding: 0; list-style: none; }
.chat-panel__line li { position: relative; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 20px var(--ds-space-2) 0 0; }
.chat-panel__line i { position: absolute; top: 0; left: 0; width: 12px; height: 12px; border: 3px solid var(--dot); border-radius: 50%; background: var(--ds-surface); }
.chat-panel__line li:first-child::before { content: ''; position: absolute; top: 5px; right: 4px; left: 16px; height: 2px; border-radius: 2px; background: var(--ds-border); }
.chat-panel__line small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-panel__line strong { font-size: var(--ds-font-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
.chat-panel__line .is-empty i { border: 2px dashed var(--ds-slate-300); }
.chat-panel__line .is-empty strong { font-weight: 500; color: var(--ds-text-muted); }
.chat-panel__actions { display: flex; gap: var(--ds-space-2); }
.chat-panel__who > .chat-panel__actions { margin-top: var(--ds-space-4); }
.chat-panel__actions > * { flex: 1; padding-inline: var(--ds-space-2); }
.chat-panel__head { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); min-height: 20px; }
.chat-panel__head h3 { margin: 0; font-size: var(--ds-font-sm); font-weight: 600; }
.chat-panel__head small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-panel__tags { display: flex; flex-wrap: wrap; gap: 6px; }
.chat-panel__picker { display: grid; gap: var(--ds-space-3); }
/* Mesma forma das escolhas do Filtrar. */
.chat-panel__picker .chat-panel__tags button { display: inline-flex; align-items: center; gap: 6px; height: var(--ds-control-height-sm); padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); cursor: pointer; }
.chat-panel__picker .chat-panel__tags button[aria-pressed='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.chat-panel__picker i { width: 8px; height: 8px; border-radius: 50%; }
.chat-panel__note-form { display: flex; flex-direction: column; align-items: flex-end; gap: var(--ds-space-2); }
.chat-panel__notes { margin: 0; padding: 0; list-style: none; }
.chat-panel__notes li { position: relative; padding: var(--ds-space-2) 36px var(--ds-space-2) 0; }
.chat-panel__notes li + li { border-top: 1px solid var(--ds-border); }
.chat-panel__notes p { margin: 0 0 2px; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--ds-font-sm); }
.chat-panel__notes small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-panel__notes button { position: absolute; top: 4px; right: -8px; display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: var(--ds-radius-control); background: none; color: var(--ds-text-muted); cursor: pointer; }
.chat-panel__notes button:hover { background: var(--ds-surface-subtle); color: var(--ds-text-danger); }
.chat-panel__media { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.chat-panel__media button { aspect-ratio: 1; padding: 0; overflow: hidden; border: 0; border-radius: var(--ds-radius-sm); background: var(--ds-surface-muted); cursor: zoom-in; }
.chat-panel__media img { width: 100%; height: 100%; object-fit: cover; }
.chat-panel__link { justify-self: start; padding: 0; border: 0; border-radius: var(--ds-radius-xs); background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.chat-panel__link:hover { text-decoration: underline; }
.chat-panel :is(.chat-panel__link, .chat-panel__phone, .chat-panel__media button, .chat-panel__notes button, .chat-panel__tags button):focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.chat-panel__sk { display: grid; gap: var(--ds-space-2); margin-top: var(--ds-space-3); }
/* Na gaveta do celular quem rola é a gaveta, e os alvos crescem para o dedo. */
.chat-panel.is-sheet { height: auto; padding: 0; background: none; }
.is-sheet .chat-panel__body { overflow: visible; }
@media (max-width: 768px) {
  .chat-panel__actions > .app-button { height: var(--ds-control-height-md); }
  .chat-panel__phone, .chat-panel__link { min-height: 40px; }
  .chat-panel__picker .chat-panel__tags button { height: var(--ds-control-height-md); }
  .chat-panel__notes button { width: 40px; height: 40px; }
}
</style>

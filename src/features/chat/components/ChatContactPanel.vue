<script setup>
// Dados do cliente (coluna da direita / BottomSheet no celular): nome editável, celular, paciente
// vinculado, tags, notas internas, mídias trocadas e bloqueio. Escritas exigem chat.assign.
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import { differenceInYears } from 'date-fns'
import { Ban, CalendarClock, CalendarPlus, Check, Copy, ExternalLink, FileUser, Image as ImageIcon, Link2, Pencil, Plus, StickyNote, Tag, Trash2, UserPlus, UserRound, X } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import ChatAvatar from './ChatAvatar.vue'
import ChatTagChip from './ChatTagChip.vue'
import { useChatStore } from '@/stores/chat'
import { usePermissions } from '@/composables/usePermissions'
import { chatErrorMessage, chatFieldErrors, contactName, relativeTime, shortDate, shortDateTime, tagStyle } from '../chatFormat'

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
function onBlockToggle(value) {
  if (value) blockConfirm.value = true
  else setBlocked(false)
}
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
  <aside class="chat-panel ds-scroll" aria-label="Dados do cliente">
    <header class="chat-panel__bar">
      <h2>Dados do cliente</h2>
      <button v-if="showClose" type="button" class="chat-panel__close" aria-label="Fechar dados do cliente" @click="emit('close')"><X :size="18" aria-hidden="true" /></button>
    </header>

    <div class="chat-panel__card chat-panel__who">
      <div class="chat-panel__id">
        <ChatAvatar :name="name" :photo-url="contact.photoUrl" :size="56" />
        <div class="chat-panel__id-text">
          <h3 class="chat-panel__name">
            <span>{{ name }}</span>
            <button v-if="canEdit && !editingName" type="button" class="chat-panel__mini" aria-label="Editar nome do contato" title="Editar nome" @click="startEditName"><Pencil :size="14" aria-hidden="true" /></button>
          </h3>
          <div class="chat-panel__phone">
            <span>{{ contact.phoneFormatted || contact.phone }}</span>
            <button type="button" class="chat-panel__mini" :aria-label="copied ? 'Celular copiado' : 'Copiar celular'" :title="copied ? 'Copiado' : 'Copiar celular'" @click="copyPhone">
              <Check v-if="copied" :size="14" aria-hidden="true" /><Copy v-else :size="14" aria-hidden="true" />
            </button>
          </div>
          <p v-if="contact.pushName && contact.pushName !== name" class="chat-panel__push">No WhatsApp: {{ contact.pushName }}</p>
        </div>
      </div>
      <div v-if="editingName" class="chat-panel__name-edit">
        <FormInput ref="nameInput" v-model="nameDraft" label="Nome do contato" :error="nameError" @update:model-value="nameError = ''" @keydown.enter="saveName" />
        <div class="chat-panel__row-actions">
          <AppButton size="sm" variant="ghost" @click="editingName = false">Cancelar</AppButton>
          <AppButton size="sm" variant="primary" :loading="savingName" @click="saveName">Salvar</AppButton>
        </div>
      </div>
    </div>

    <!-- Paciente -->
    <section class="chat-panel__card">
      <div class="chat-panel__head">
        <h3><UserRound :size="16" aria-hidden="true" /> Paciente</h3>
        <button v-if="summary && canEdit" type="button" class="chat-panel__link is-muted" :disabled="unlinking" @click="unlink">Desvincular</button>
      </div>
      <div v-if="loading" class="chat-panel__sk"><AppSkeleton height="14px" width="70%" /><AppSkeleton height="12px" width="50%" /></div>
      <template v-else-if="summary">
        <p class="chat-panel__patient-name">{{ summary.name }}<span v-if="age !== null"> · {{ age }} anos</span></p>
        <div class="chat-panel__next" :class="{ 'is-empty': !summary.nextAppointment }">
          <CalendarClock :size="18" aria-hidden="true" />
          <span><small>Próximo atendimento</small><strong>{{ summary.nextAppointment ? shortDateTime(summary.nextAppointment.startTime) : 'Nenhum agendado' }}</strong></span>
        </div>
        <dl class="chat-panel__facts">
          <div><dt>Último</dt><dd>{{ summary.lastAppointment ? shortDate(summary.lastAppointment.startTime) : 'Ainda não houve' }}</dd></div>
          <div><dt>Atendimentos</dt><dd>{{ summary.appointmentsCount || 0 }}</dd></div>
        </dl>
        <div class="chat-panel__actions">
          <AppButton v-if="canCrm('atendimentos.create')" size="md" variant="primary" @click="emit('schedule')"><CalendarPlus :size="16" aria-hidden="true" /> Agendar</AppButton>
          <AppButton size="md" variant="outline" :to="`/pacientes/${summary.id}`"><FileUser :size="16" aria-hidden="true" /> Abrir ficha</AppButton>
        </div>
      </template>
      <template v-else>
        <p class="chat-panel__muted">Este contato ainda não está ligado a um paciente.</p>
        <div v-if="canEdit" class="chat-panel__actions">
          <AppButton size="md" variant="primary" @click="linkOpen = true"><Link2 :size="16" aria-hidden="true" /> Vincular</AppButton>
          <AppButton v-if="canCrm('pacientes.create')" size="md" variant="outline" @click="createPatient"><UserPlus :size="16" aria-hidden="true" /> Cadastrar</AppButton>
        </div>
      </template>
    </section>

    <FunnelContactSection v-if="contactId && canCrm('funil.view')" :contact-id="contactId" />

    <!-- Tags -->
    <section class="chat-panel__card">
      <div class="chat-panel__head">
        <h3><Tag :size="16" aria-hidden="true" /> Tags</h3>
        <button v-if="canEdit" type="button" class="chat-panel__link" :aria-expanded="tagPicker" @click="openTagPicker"><template v-if="tagPicker">Fechar</template><template v-else><Plus :size="14" aria-hidden="true" /> Adicionar</template></button>
      </div>
      <div v-if="contactTags.length" class="chat-panel__tags">
        <ChatTagChip v-for="tag in contactTags" :key="tag.id" :tag="tag" :removable="canEdit" @remove="toggleTag" />
      </div>
      <p v-else-if="!tagPicker" class="chat-panel__muted">Nenhuma tag.</p>
      <transition name="ds-pop">
        <div v-if="tagPicker" class="chat-panel__picker">
          <AppSearchInput v-model="tagSearch" placeholder="Buscar tag" autofocus />
          <div class="chat-panel__picker-list ds-scroll" role="listbox" aria-label="Tags" aria-multiselectable="true">
            <button
              v-for="tag in tagOptions"
              :key="tag.id"
              type="button"
              role="option"
              :aria-selected="contactTags.some(t => t.id === tag.id)"
              class="chat-panel__picker-item"
              :disabled="savingTags"
              @click="toggleTag(tag)"
            >
              <span class="chat-panel__dot" :style="{ background: tagStyle(tag.colorKey).color }" aria-hidden="true" />
              <span>{{ tag.name }}</span>
              <Check v-if="contactTags.some(t => t.id === tag.id)" :size="14" aria-hidden="true" />
            </button>
            <p v-if="!tagOptions.length" class="chat-panel__muted">{{ chat.tags.length ? 'Nenhuma tag com esse nome.' : 'Nenhuma tag criada ainda.' }}</p>
          </div>
          <button v-if="chat.can('chat.tags_manage')" type="button" class="chat-panel__link" @click="tagPicker = false; emit('manage-tags')">Criar e editar tags</button>
        </div>
      </transition>
    </section>

    <!-- Notas internas -->
    <section class="chat-panel__card">
      <div class="chat-panel__head"><h3><StickyNote :size="16" aria-hidden="true" /> Notas internas</h3><small>Só a equipe vê</small></div>
      <div v-if="canEdit" class="chat-panel__note-form">
        <AppTextarea v-model="noteDraft" placeholder="Escreva uma nota sobre este contato" :rows="1" :max-rows="6" :maxlength="2000" :error="noteError" @update:model-value="noteError = ''" />
        <AppButton v-if="noteDraft.trim() || savingNote" size="sm" variant="primary" :loading="savingNote" @click="addNote">Salvar nota</AppButton>
      </div>
      <div v-if="notesState.loading && !notesState.items.length" class="chat-panel__sk"><AppSkeleton height="40px" /></div>
      <p v-else-if="notesState.error" class="chat-panel__error" role="alert">{{ notesState.error }} <button type="button" class="chat-panel__link" @click="chat.loadNotes(contactId)">Tentar de novo</button></p>
      <p v-else-if="!notesState.items.length && !canEdit" class="chat-panel__muted">Nenhuma nota.</p>
      <ul v-else-if="notesState.items.length" class="chat-panel__notes">
        <li v-for="note in notesState.items" :key="note.id">
          <p>{{ note.text }}</p>
          <span>{{ note.author?.name || 'Equipe' }} · {{ relativeTime(note.createdAt) }}</span>
          <button v-if="canDeleteNote(note)" type="button" class="chat-panel__mini" aria-label="Apagar nota" @click="noteToDelete = note"><Trash2 :size="14" aria-hidden="true" /></button>
        </li>
      </ul>
    </section>

    <!-- Mídias -->
    <section class="chat-panel__card">
      <div class="chat-panel__head"><h3><ImageIcon :size="16" aria-hidden="true" /> Fotos e vídeos</h3><small v-if="detail?.mediaCount">{{ detail.mediaCount }}</small></div>
      <div v-if="mediaItems.length" class="chat-panel__media">
        <button v-for="m in mediaItems" :key="m.id" type="button" :aria-label="`Abrir ${m.type === 'video' ? 'vídeo' : 'foto'}`" @click="emit('open-media', m)">
          <img :src="m._preview || m.media.thumbnailUrl" alt="" loading="lazy" decoding="async" />
        </button>
      </div>
      <p v-else class="chat-panel__muted">{{ detail?.mediaCount ? 'Role a conversa para ver as fotos e vídeos mais antigos.' : 'Nenhuma foto ou vídeo trocado.' }}</p>
    </section>

    <!-- Links do rodapé: pouco usados, sem competir com o paciente -->
    <div class="chat-panel__foot">
      <a v-if="waLink" :href="waLink" target="_blank" rel="noopener noreferrer"><ExternalLink :size="15" aria-hidden="true" /> Abrir no WhatsApp</a>
      <button v-if="canEdit" type="button" :class="{ 'is-danger': !contact.blocked }" :disabled="blocking" @click="onBlockToggle(!contact.blocked)"><Ban :size="15" aria-hidden="true" /> {{ contact.blocked ? 'Desbloquear contato' : 'Bloquear contato' }}</button>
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
.chat-panel { display: flex; flex-direction: column; gap: var(--ds-space-3); height: 100%; min-height: 0; padding: 0 var(--ds-space-3) var(--ds-space-4); overflow-y: auto; background: var(--ds-surface-subtle); }
.chat-panel > * { flex-shrink: 0; }
.chat-panel__bar { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; min-height: 60px; margin: 0 calc(var(--ds-space-3) * -1); padding: 0 var(--ds-space-3) 0 var(--ds-space-4); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface); }
.chat-panel__bar h2 { margin: 0; font-size: var(--ds-font-md); font-weight: 700; color: var(--ds-text); }
.chat-panel__close { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.chat-panel__close:hover { background: var(--ds-surface-subtle); color: var(--ds-text); }
.chat-panel__card { position: relative; display: flex; flex-direction: column; gap: var(--ds-space-3); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); }
.chat-panel__head { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); min-height: 20px; }
.chat-panel__head h3 { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-size: var(--ds-font-sm); font-weight: 700; color: var(--ds-text); }
.chat-panel__head h3 svg { color: var(--azul-principal); }
.chat-panel__head small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-panel__id { display: flex; align-items: center; gap: var(--ds-space-3); min-width: 0; }
.chat-panel__id-text { flex: 1; min-width: 0; }
.chat-panel__name { display: flex; align-items: center; gap: 2px; margin: 0; font-size: var(--ds-font-md); font-weight: 700; color: var(--ds-text); overflow-wrap: anywhere; }
.chat-panel__name span { min-width: 0; }
.chat-panel__name-edit { display: flex; flex-direction: column; gap: var(--ds-space-2); }
.chat-panel__push { margin: 0; font-size: var(--ds-font-xs); color: var(--ds-text-muted); overflow-wrap: anywhere; }
.chat-panel__phone { display: flex; align-items: center; gap: 2px; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.chat-panel__mini { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.chat-panel__mini:hover { background: var(--ds-surface-subtle); color: var(--ds-text); }
.chat-panel__mini:focus-visible, .chat-panel__close:focus-visible, .chat-panel__link:focus-visible, .chat-panel__foot :focus-visible, .chat-panel__media button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.chat-panel__patient-name { margin: 0; font-size: var(--ds-font-base); font-weight: 600; color: var(--ds-text); overflow-wrap: anywhere; }
.chat-panel__patient-name span { font-weight: 400; color: var(--ds-text-muted); }
.chat-panel__next { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3); border-radius: var(--ds-radius-control); background: var(--ds-brand-75); color: var(--ds-brand-700); }
.chat-panel__next span { display: flex; flex-direction: column; min-width: 0; }
.chat-panel__next small { font-size: var(--ds-font-xs); }
.chat-panel__next strong { font-size: var(--ds-font-base); font-weight: 700; }
.chat-panel__next.is-empty { background: var(--ds-surface-subtle); color: var(--ds-text-muted); }
.chat-panel__next.is-empty strong { font-weight: 600; }
.chat-panel__facts { display: flex; flex-direction: column; gap: var(--ds-space-1); margin: 0; font-size: var(--ds-font-sm); }
.chat-panel__facts div { display: flex; justify-content: space-between; gap: var(--ds-space-2); }
.chat-panel__facts dt { color: var(--ds-text-muted); }
.chat-panel__facts dd { margin: 0; font-weight: 600; color: var(--ds-text); text-align: right; }
.chat-panel__actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: var(--ds-space-2); }
.chat-panel__actions :deep(.app-button) { width: 100%; padding-inline: var(--ds-space-2); gap: 6px; white-space: nowrap; }
.chat-panel__row-actions { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); }
.chat-panel__tags { display: flex; flex-wrap: wrap; gap: 6px; }
.chat-panel__picker { display: flex; flex-direction: column; gap: var(--ds-space-2); padding-top: var(--ds-space-3); border-top: 1px solid var(--ds-border-subtle); }
.chat-panel__picker-list { max-height: 200px; display: flex; flex-direction: column; }
.chat-panel__picker-item { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 36px; padding: 0 var(--ds-space-2); border: 0; border-radius: var(--ds-radius-sm); background: transparent; text-align: left; font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text); cursor: pointer; }
.chat-panel__picker-item span:nth-child(2) { flex: 1; }
.chat-panel__picker-item:hover { background: var(--ds-surface-subtle); }
.chat-panel__picker-item svg { color: var(--azul-principal); }
.chat-panel__dot { width: 10px; height: 10px; border-radius: 50%; }
.chat-panel__note-form { display: flex; flex-direction: column; align-items: flex-end; gap: var(--ds-space-2); }
.chat-panel__notes { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--ds-space-2); }
.chat-panel__notes li { position: relative; padding: var(--ds-space-2) var(--ds-space-8) var(--ds-space-2) var(--ds-space-3); border-radius: var(--ds-radius-control); background: var(--ds-surface-subtle); }
.chat-panel__notes p { margin: 0 0 2px; font-size: var(--ds-font-sm); color: var(--ds-text); white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-panel__notes span { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.chat-panel__notes .chat-panel__mini { position: absolute; top: 4px; right: 4px; }
.chat-panel__media { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.chat-panel__media button { aspect-ratio: 1; padding: 0; overflow: hidden; border: 0; border-radius: var(--ds-radius-sm); background: var(--ds-surface-muted); cursor: zoom-in; }
.chat-panel__media img { width: 100%; height: 100%; object-fit: cover; }
.chat-panel__muted { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.chat-panel__error { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.chat-panel__link { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; border-radius: var(--ds-radius-xs); background: none; color: var(--azul-principal); font: inherit; font-size: var(--ds-font-sm); font-weight: 600; cursor: pointer; }
.chat-panel__link:hover { text-decoration: underline; }
.chat-panel__link.is-muted { color: var(--ds-text-muted); font-weight: 500; }
.chat-panel__sk { display: flex; flex-direction: column; gap: var(--ds-space-2); }
.chat-panel__foot { display: flex; flex-direction: column; }
.chat-panel__foot a, .chat-panel__foot button { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 40px; padding: 0 var(--ds-space-3); border: 0; border-radius: var(--ds-radius-control); background: transparent; color: var(--ds-text-secondary); font: inherit; font-size: var(--ds-font-sm); font-weight: 600; text-decoration: none; cursor: pointer; }
.chat-panel__foot a:hover, .chat-panel__foot button:hover { background: var(--ds-surface-muted); }
.chat-panel__foot .is-danger { color: var(--ds-text-danger); }
</style>

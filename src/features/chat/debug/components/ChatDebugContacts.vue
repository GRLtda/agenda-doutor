<script setup>
// Contatos sincronizados: de onde vem cada nome, se tem foto, se está ligado a um paciente e a conversa dele.
// Docs: docs/chat-whatsapp-debug.md
import { computed, onMounted, ref, toRef, watch } from 'vue'
import { Camera, CameraOff, Link2, Link2Off, Phone, Radio, UserRound } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTableList from '@/components/global/AppTableList.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import ChatEmpty from '@/features/chat/components/ChatEmpty.vue'
import { getDebugContacts } from '@/api/chat'
import { chatErrorMessage } from '@/features/chat/chatFormat'
import { ago, CONTACT_FILTERS, dateTime } from '@/features/chat/debug/chatDebugFormat'
import { useDebugPolling } from '@/features/chat/debug/useDebugPolling'

const props = defineProps({ live: { type: Boolean, default: true } })
const emit = defineEmits(['show-traces'])

const rows = ref([])
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const nextCursor = ref(null)
const search = ref('')
const filter = ref('')
let debounce = null

const params = () => ({ limit: 50, ...(search.value.trim() ? { search: search.value.trim() } : {}), ...(filter.value ? { filter: filter.value } : {}) })

async function loadFirst() {
  loading.value = true
  try {
    const { data } = await getDebugContacts(params())
    rows.value = data.data
    nextCursor.value = data.nextCursor
    error.value = ''
  } catch (e) {
    error.value = chatErrorMessage(e, 'Não foi possível carregar os contatos agora. Tente de novo em instantes.')
  } finally {
    loading.value = false
  }
}

// Ao vivo: relê a primeira página e atualiza o que já está na tela (novos contatos entram no topo).
async function poll() {
  if (loading.value || error.value) return
  const { data } = await getDebugContacts(params())
  const byId = new Map(data.data.map(row => [row.id, row]))
  const known = new Set(rows.value.map(row => row.id))
  const added = data.data.filter(row => !known.has(row.id))
  rows.value = [...added, ...rows.value.map(row => byId.get(row.id) || row)]
}

async function loadMore() {
  if (!nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  try {
    const { data } = await getDebugContacts({ ...params(), cursor: nextCursor.value })
    const seen = new Set(rows.value.map(row => row.id))
    rows.value = [...rows.value, ...data.data.filter(row => !seen.has(row.id))]
    nextCursor.value = data.nextCursor
  } catch (e) {
    error.value = chatErrorMessage(e, 'Não foi possível carregar mais contatos agora.')
  } finally {
    loadingMore.value = false
  }
}

const { refresh } = useDebugPolling(poll, { interval: 5000, live: toRef(props, 'live') })
onMounted(loadFirst)
watch(filter, loadFirst)
watch(search, () => { clearTimeout(debounce); debounce = setTimeout(loadFirst, 300) })
defineExpose({ refresh: () => loadFirst() })

/** Qual nome o chat realmente mostra: editado → paciente → agenda do celular → perfil do WhatsApp. */
function nameSource(row) {
  if (row.displayName) return { name: row.displayName, source: 'Editado na clínica' }
  if (row.patientLinked) return { name: row.savedName || row.pushName || 'Paciente vinculado', source: 'Paciente vinculado' }
  if (row.savedName) return { name: row.savedName, source: 'Agenda do celular' }
  if (row.pushName) return { name: row.pushName, source: 'Perfil do WhatsApp' }
  return { name: row.identity === 'lid' ? 'Contato do WhatsApp' : `Número final ${row.phoneLast4 || '—'}`, source: 'Sem nome' }
}
const decorated = computed(() => rows.value.map(row => ({ ...row, shown: nameSource(row) })))
const STATUS = { open: 'Aberta', pending: 'Pendente', resolved: 'Finalizada', archived: 'Arquivada' }
const hasFilters = computed(() => Boolean(search.value.trim() || filter.value))
function clear() { search.value = ''; filter.value = '' }
</script>

<template>
  <AppTableList class="ct" :pagination="{}">
    <template #filters>
      <div class="ct__filters">
        <AppSearchInput v-model="search" placeholder="Buscar por nome ou final do número" aria-label="Buscar contatos" />
        <StyledSelect v-model="filter" :options="CONTACT_FILTERS" prefix="Filtro:" placeholder="Todos os contatos" />
      </div>
    </template>

    <div v-if="error" class="ct__error" role="alert">
      <span>{{ error }}</span>
      <AppButton variant="outline" size="sm" @click="loadFirst">Tentar de novo</AppButton>
    </div>

    <div v-if="loading" class="ct__scroll" aria-busy="true" aria-label="Carregando contatos">
      <div v-for="n in 8" :key="n" class="ct__skeleton"><AppSkeleton width="100%" height="40px" border-radius="8px" /></div>
    </div>

    <ChatEmpty
      v-else-if="!decorated.length && !error"
      :title="hasFilters ? 'Nenhum contato com esses filtros' : 'Nenhum contato sincronizado'"
      :text="hasFilters ? 'Mude a busca ou o filtro para ver outros contatos.' : 'Os contatos aparecem aqui quando alguém escreve para o WhatsApp da clínica ou quando a clínica inicia uma conversa.'"
      illustration="conversations"
      small
    >
      <AppButton v-if="hasFilters" variant="outline" @click="clear">Limpar filtros</AppButton>
    </ChatEmpty>

    <div v-else class="ct__scroll">
      <table class="ct__table">
        <caption class="sr-only">Contatos sincronizados do WhatsApp</caption>
        <thead>
          <tr><th>Contato</th><th>Número</th><th>Foto</th><th>Paciente</th><th>Conversa</th><th>Criado</th><th><span class="sr-only">Ações</span></th></tr>
        </thead>
        <tbody>
          <tr v-for="row in decorated" :key="row.id">
            <td>
              <div class="who">
                <span class="who__avatar" aria-hidden="true"><UserRound :size="16" /></span>
                <div>
                  <strong>{{ row.shown.name }}</strong>
                  <small>{{ row.shown.source }}</small>
                </div>
              </div>
              <ul class="names" aria-label="Nomes conhecidos">
                <li :class="{ 'is-empty': !row.displayName }">Editado: {{ row.displayName || '—' }}</li>
                <li :class="{ 'is-empty': !row.savedName }">Agenda: {{ row.savedName || '—' }}</li>
                <li :class="{ 'is-empty': !row.pushName }">Perfil: {{ row.pushName || '—' }}</li>
              </ul>
            </td>
            <td>
              <span class="pill"><Phone :size="12" aria-hidden="true" />…{{ row.phoneLast4 || '—' }}</span>
              <small>{{ row.identity === 'lid' ? 'Sem número visível (LID)' : 'Telefone' }}</small>
            </td>
            <td>
              <span class="pill" :class="row.photo.stored ? 'is-ok' : 'is-muted'">
                <component :is="row.photo.stored ? Camera : CameraOff" :size="12" aria-hidden="true" />{{ row.photo.stored ? 'Guardada' : 'Sem foto' }}
              </span>
              <small>{{ row.photo.checkedAt ? `Conferida ${ago(row.photo.checkedAt)}` : 'Nunca conferida' }}</small>
              <small v-if="!row.savedName">Agenda {{ row.savedNameCheckedAt ? `conferida ${ago(row.savedNameCheckedAt)}` : 'nunca conferida' }}</small>
            </td>
            <td>
              <span class="pill" :class="row.patientLinked ? 'is-ok' : 'is-muted'">
                <component :is="row.patientLinked ? Link2 : Link2Off" :size="12" aria-hidden="true" />{{ row.patientLinked ? 'Vinculado' : 'Sem vínculo' }}
              </span>
              <small v-if="row.blocked" class="bad">Bloqueado</small>
              <small v-if="row.tags">{{ row.tags }} tag(s)</small>
            </td>
            <td>
              <template v-if="row.conversation">
                <strong class="num">{{ row.conversation.messages }} mensagem(ns)</strong>
                <small>{{ STATUS[row.conversation.status] || row.conversation.status }} · {{ row.conversation.unread }} não lida(s)</small>
                <small>Última {{ ago(row.conversation.lastMessageAt) }}</small>
              </template>
              <small v-else>Sem conversa</small>
            </td>
            <td><small class="plain">{{ dateTime(row.createdAt) }}</small></td>
            <td class="actions">
              <AppButton variant="outline" size="sm" @click="emit('show-traces', { id: row.id, label: row.shown.name })">
                <Radio :size="13" aria-hidden="true" />Ver rastros
              </AppButton>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="nextCursor" class="ct__more">
        <AppButton variant="outline" :loading="loadingMore" @click="loadMore">Carregar mais contatos</AppButton>
      </div>
    </div>
  </AppTableList>
</template>

<style scoped>
.ct { min-width: 0; }
.ct__filters { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); width: 100%; }
.ct__filters > :first-child { flex: 1 1 260px; }
.ct__filters :deep(.styled-select-container) { flex: 0 1 240px; min-width: 200px; }
.ct__error { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); flex-wrap: wrap; margin: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); border-radius: var(--ds-radius-md); background: var(--ds-danger-bg); border: 1px solid var(--ds-danger-border); color: var(--ds-danger-text); font-size: var(--ds-font-sm); }
.ct__scroll { overflow: auto; min-height: 0; }
.ct__skeleton { padding: var(--ds-space-2) var(--ds-space-4); }
.ct__table { width: 100%; min-width: 980px; border-collapse: collapse; }
th, td { padding: 12px 16px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--ds-border-subtle); font-size: var(--ds-font-sm); }
th { position: sticky; top: 0; z-index: 1; background: var(--ds-surface-subtle); color: var(--ds-text-muted); font-size: var(--ds-font-xs); font-weight: 600; white-space: nowrap; }
td small { display: block; margin-top: 3px; font-size: 0.6875rem; color: var(--ds-text-muted); }
td small.bad { color: var(--ds-danger-text); font-weight: 600; }
td small.plain { margin: 0; white-space: nowrap; }
.who { display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; }
.who__avatar { display: grid; place-items: center; width: 32px; height: 32px; flex-shrink: 0; border-radius: 50%; background: var(--ds-surface-brand); color: var(--azul-principal); }
.who strong { display: block; font-size: var(--ds-font-sm); color: var(--ds-text); overflow-wrap: anywhere; }
.names { list-style: none; margin: 6px 0 0 40px; padding: 0; display: flex; flex-direction: column; gap: 1px; }
.names li { font-size: 0.6875rem; color: var(--ds-text-secondary); overflow-wrap: anywhere; }
.names li.is-empty { color: var(--ds-text-muted); }
.pill { display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: var(--ds-radius-full); background: var(--ds-surface-muted); color: var(--ds-text-secondary); font-size: var(--ds-font-xs); font-weight: 600; white-space: nowrap; }
.pill.is-ok { background: var(--ds-success-bg); color: var(--ds-success-text); }
.pill.is-muted { color: var(--ds-text-muted); }
.num { font-size: var(--ds-font-xs); color: var(--ds-text); }
.actions { text-align: right; white-space: nowrap; }
.ct__more { display: flex; justify-content: center; padding: var(--ds-space-4); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
</style>

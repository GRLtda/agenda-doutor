<script setup>
// Mensagens sincronizadas, só metadados: direção, origem, status, mídia, identificadores e horários.
// O texto de uma mensagem só abre sob pedido (e fica registrado na auditoria). Docs: docs/chat-whatsapp-debug.md
import { computed, onMounted, reactive, ref, toRef, watch } from 'vue'
import { ArrowDownLeft, ArrowUpRight, Eye } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTableList from '@/components/global/AppTableList.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import ChatEmpty from '@/features/chat/components/ChatEmpty.vue'
import { getDebugMessages, getDebugMessageText } from '@/api/chat'
import { chatErrorMessage, fileSize } from '@/features/chat/chatFormat'
import {
  clock, dateTime, MEDIA_STATUS_LABELS, MESSAGE_FILTERS, MESSAGE_STATUS_LABELS, mergeNewest, SOURCE_LABELS, typeLabel,
} from '@/features/chat/debug/chatDebugFormat'
import { useDebugPolling } from '@/features/chat/debug/useDebugPolling'

const props = defineProps({ live: { type: Boolean, default: true } })

const rows = ref([])
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const nextCursor = ref(null)
const filter = ref('')
const texts = reactive({})
const params = () => ({ limit: 50, ...(filter.value ? { filter: filter.value } : {}) })

async function loadFirst() {
  loading.value = true
  try {
    const { data } = await getDebugMessages(params())
    rows.value = data.data
    nextCursor.value = data.nextCursor
    error.value = ''
  } catch (e) {
    error.value = chatErrorMessage(e, 'Não foi possível carregar as mensagens agora. Tente de novo em instantes.')
  } finally {
    loading.value = false
  }
}

// Ao vivo: mensagens novas entram no topo e as já exibidas ganham o status mais recente.
async function poll() {
  if (loading.value || error.value) return
  const { data } = await getDebugMessages(params())
  const byId = new Map(data.data.map(row => [row.id, row]))
  rows.value = mergeNewest(rows.value.map(row => byId.get(row.id) || row), data.data, 1000)
}

async function loadMore() {
  if (!nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  try {
    const { data } = await getDebugMessages({ ...params(), cursor: nextCursor.value })
    const seen = new Set(rows.value.map(row => row.id))
    rows.value = [...rows.value, ...data.data.filter(row => !seen.has(row.id))]
    nextCursor.value = data.nextCursor
  } catch (e) {
    error.value = chatErrorMessage(e, 'Não foi possível carregar mais mensagens agora.')
  } finally {
    loadingMore.value = false
  }
}

async function reveal(row) {
  if (texts[row.id]?.loading) return
  texts[row.id] = { loading: true, text: null, error: '' }
  try {
    texts[row.id] = { loading: false, text: (await getDebugMessageText(row.id)).data.text, error: '' }
  } catch (e) {
    texts[row.id] = { loading: false, text: null, error: chatErrorMessage(e, 'Não foi possível abrir o texto agora. Tente de novo em instantes.') }
  }
}

useDebugPolling(poll, { interval: 4000, live: toRef(props, 'live') })
onMounted(loadFirst)
watch(filter, loadFirst)
defineExpose({ refresh: () => loadFirst() })

const times = row => [
  row.sentAt && `${row.direction === 'inbound' ? 'Recebida' : 'Enviada'} ${dateTime(row.sentAt)}`,
  row.deliveredAt && `entregue ${clock(row.deliveredAt, false)}`,
  row.readAt && `lida ${clock(row.readAt, false)}`,
  row.failedAt && `falhou ${clock(row.failedAt, false)}`,
].filter(Boolean)
const decorated = computed(() => rows.value.map(row => ({ ...row, lines: times(row) })))
</script>

<template>
  <AppTableList class="ms" :pagination="{}">
    <template #filters>
      <div class="ms__filters">
        <StyledSelect v-model="filter" :options="MESSAGE_FILTERS" prefix="Filtro:" placeholder="Todas as mensagens" />
        <span class="ms__note">Só metadados. O texto abre por mensagem e fica registrado na auditoria.</span>
      </div>
    </template>

    <div v-if="error" class="ms__error" role="alert">
      <span>{{ error }}</span>
      <AppButton variant="outline" size="sm" @click="loadFirst">Tentar de novo</AppButton>
    </div>

    <div v-if="loading" class="ms__scroll" aria-busy="true" aria-label="Carregando mensagens">
      <div v-for="n in 8" :key="n" class="ms__skeleton"><AppSkeleton width="100%" height="40px" border-radius="8px" /></div>
    </div>

    <ChatEmpty
      v-else-if="!decorated.length && !error"
      :title="filter ? 'Nenhuma mensagem com esse filtro' : 'Nenhuma mensagem sincronizada'"
      :text="filter ? 'Escolha outro filtro para ver mais mensagens.' : 'As mensagens aparecem aqui assim que chegarem ou forem enviadas pelo chat.'"
      illustration="conversations"
      small
    >
      <AppButton v-if="filter" variant="outline" @click="filter = ''">Limpar filtro</AppButton>
    </ChatEmpty>

    <div v-else class="ms__scroll">
      <table class="ms__table">
        <caption class="sr-only">Mensagens sincronizadas do WhatsApp</caption>
        <thead>
          <tr><th>Mensagem</th><th>Contato</th><th>Status</th><th>Mídia</th><th>Identificadores</th><th><span class="sr-only">Texto</span></th></tr>
        </thead>
        <tbody>
          <template v-for="row in decorated" :key="row.id">
            <tr>
              <td>
                <span class="dir" :class="row.direction"><component :is="row.direction === 'inbound' ? ArrowDownLeft : ArrowUpRight" :size="13" aria-hidden="true" />{{ row.direction === 'inbound' ? 'Recebida' : 'Enviada' }}</span>
                <small>{{ typeLabel(row.type) }} · {{ SOURCE_LABELS[row.source] || row.source }} · nº {{ row.seq }}<template v-if="row.isReply"> · resposta</template><template v-if="row.reactions"> · {{ row.reactions }} reação(ões)</template></small>
              </td>
              <td><span class="plain">{{ row.contact || '—' }}</span></td>
              <td>
                <span class="status" :class="`is-${row.status}`">{{ MESSAGE_STATUS_LABELS[row.status] || row.status }}</span>
                <small v-for="line in row.lines" :key="line">{{ line }}</small>
                <small v-if="row.attempts > 1">{{ row.attempts }} tentativas</small>
                <small v-if="row.errorMessage" class="bad">{{ row.errorMessage }}</small>
              </td>
              <td>
                <template v-if="row.media">
                  <span class="status" :class="`is-media-${row.media.status}`">{{ MEDIA_STATUS_LABELS[row.media.status] || row.media.status }}</span>
                  <small>{{ row.media.mimeType || 'tipo desconhecido' }}<template v-if="row.media.sizeBytes"> · {{ fileSize(row.media.sizeBytes) }}</template></small>
                  <small v-if="row.media.status === 'stored'">{{ row.media.thumbnail ? 'Com miniatura' : 'Sem miniatura' }}</small>
                  <small v-if="row.media.failureReason" class="bad">{{ row.media.failureReason }}</small>
                </template>
                <small v-else>—</small>
              </td>
              <td>
                <code>{{ row.externalTail ? `WhatsApp …${row.externalTail}` : 'sem id do WhatsApp' }}</code>
                <code>{{ row.providerTail ? `Whatszu …${row.providerTail}` : 'sem id do Whatszu' }}</code>
                <code v-if="row.hasClientId">enviada pelo CRM</code>
              </td>
              <td class="actions">
                <AppButton v-if="texts[row.id]?.text == null" variant="outline" size="sm" :loading="texts[row.id]?.loading" @click="reveal(row)">
                  <Eye :size="13" aria-hidden="true" />Ver texto
                </AppButton>
              </td>
            </tr>
            <tr v-if="texts[row.id]?.text != null || texts[row.id]?.error" class="reveal">
              <td colspan="6">
                <p v-if="texts[row.id].error" class="bad">{{ texts[row.id].error }}</p>
                <template v-else>
                  <p class="reveal__text">{{ texts[row.id].text || '(sem texto: só mídia)' }}</p>
                  <small>Aberto agora e registrado na auditoria, sem o conteúdo.</small>
                </template>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <div v-if="nextCursor" class="ms__more">
        <AppButton variant="outline" :loading="loadingMore" @click="loadMore">Carregar mensagens mais antigas</AppButton>
      </div>
    </div>
  </AppTableList>
</template>

<style scoped>
.ms { min-width: 0; }
.ms__filters { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ds-space-3); width: 100%; }
.ms__filters :deep(.styled-select-container) { flex: 0 1 260px; min-width: 220px; }
.ms__note { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.ms__error { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); flex-wrap: wrap; margin: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); border-radius: var(--ds-radius-md); background: var(--ds-danger-bg); border: 1px solid var(--ds-danger-border); color: var(--ds-danger-text); font-size: var(--ds-font-sm); }
.ms__scroll { overflow: auto; min-height: 0; }
.ms__skeleton { padding: var(--ds-space-2) var(--ds-space-4); }
.ms__table { width: 100%; min-width: 980px; border-collapse: collapse; }
th, td { padding: 12px 16px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--ds-border-subtle); font-size: var(--ds-font-sm); }
th { position: sticky; top: 0; z-index: 1; background: var(--ds-surface-subtle); color: var(--ds-text-muted); font-size: var(--ds-font-xs); font-weight: 600; white-space: nowrap; }
td small { display: block; margin-top: 3px; font-size: 0.6875rem; color: var(--ds-text-muted); overflow-wrap: anywhere; }
td small.bad, p.bad { color: var(--ds-danger-text); font-weight: 600; }
.ms__table td:nth-child(2) { min-width: 150px; }
.plain { font-size: var(--ds-font-xs); color: var(--ds-text-secondary); overflow-wrap: anywhere; }
.dir { display: inline-flex; align-items: center; gap: 5px; font-size: var(--ds-font-xs); font-weight: 700; }
.dir.inbound { color: var(--ds-tag-blue-text); }
.dir.outbound { color: var(--ds-tag-green-text); }
.status { display: inline-block; padding: 2px 9px; border-radius: var(--ds-radius-full); background: var(--ds-surface-muted); color: var(--ds-text-secondary); font-size: var(--ds-font-xs); font-weight: 600; white-space: nowrap; }
.status.is-read, .status.is-delivered, .status.is-media-stored { background: var(--ds-success-bg); color: var(--ds-success-text); }
.status.is-failed, .status.is-media-failed { background: var(--ds-danger-bg); color: var(--ds-danger-text); }
.status.is-queued, .status.is-media-pending, .status.is-media-skipped { background: var(--ds-warning-bg); color: var(--ds-warning-text); }
code { display: block; white-space: nowrap; font-family: var(--ds-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 0.6875rem; color: var(--ds-text-secondary); line-height: 1.6; }
.actions { text-align: right; white-space: nowrap; }
.reveal td { background: var(--ds-surface-subtle); }
.reveal__text { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text); white-space: pre-wrap; overflow-wrap: anywhere; }
.ms__more { display: flex; justify-content: center; padding: var(--ds-space-4); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
</style>

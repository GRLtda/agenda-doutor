<script setup>
// Visão geral da depuração: saúde da conexão, números da base e diagnóstico automático.
// Docs: docs/chat-whatsapp-debug.md
import { computed, onMounted, ref, toRef } from 'vue'
import { AlertTriangle, CheckCircle2, CircleAlert, Info } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { getDebugOverview } from '@/api/chat'
import { chatErrorMessage, tagStyle } from '@/features/chat/chatFormat'
import {
  ago, CONNECTION_LABELS, dateTime, diagnose, eventLabel, outcomeInfo, stageInfo,
} from '@/features/chat/debug/chatDebugFormat'
import { useDebugPolling } from '@/features/chat/debug/useDebugPolling'

const props = defineProps({ live: { type: Boolean, default: true } })
const data = ref(null)
const error = ref('')
const loading = ref(true)

async function load() {
  try {
    data.value = (await getDebugOverview()).data
    error.value = ''
  } catch (e) {
    error.value = chatErrorMessage(e, 'Não foi possível carregar a visão geral agora. Tente de novo em instantes.')
    throw e
  } finally {
    loading.value = false
  }
}
const { refresh } = useDebugPolling(load, { interval: 5000, live: toRef(props, 'live') })
onMounted(() => load().catch(() => {}))
defineExpose({ refresh: () => refresh() })

const hints = computed(() => diagnose(data.value))
const hintIcon = { error: CircleAlert, warning: AlertTriangle, info: Info, ok: CheckCircle2 }
const connection = computed(() => CONNECTION_LABELS[data.value?.connection?.status] || { label: 'Sem conexão', tone: 'gray' })
const media = computed(() => data.value?.totals.media || {})
const queueCounts = computed(() => data.value?.queue?.counts)
const QUEUE_MODES = { bullmq: 'Redis (BullMQ)', deferred: 'Local, sem Redis', inline: 'Imediata (testes)' }
const outcomes = computed(() => (data.value?.traces24h.outcomes || []).slice(0, 14))
</script>

<template>
  <div class="ov">
    <div v-if="error" class="ov__error" role="alert">
      <span>{{ error }}</span>
      <AppButton variant="outline" size="sm" @click="load().catch(() => {})">Tentar de novo</AppButton>
    </div>

    <div v-if="loading" class="ov__skeleton" aria-busy="true" aria-label="Carregando a visão geral">
      <AppSkeleton v-for="n in 4" :key="n" height="92px" border-radius="12px" />
    </div>

    <template v-else-if="data">
      <section class="ov__hints" aria-label="Diagnóstico">
        <article v-for="hint in hints" :key="hint.title" class="hint" :class="`is-${hint.level}`">
          <component :is="hintIcon[hint.level]" :size="18" aria-hidden="true" />
          <div>
            <strong>{{ hint.title }}</strong>
            <p>{{ hint.text }}</p>
          </div>
        </article>
      </section>

      <section class="ov__cards" aria-label="Situação">
        <article class="card">
          <span class="card__label">Conexão do WhatsApp</span>
          <span class="chip" :style="tagStyle(connection.tone)">{{ connection.label }}</span>
          <small v-if="data.connection">
            Número final {{ data.connection.phoneLast4 || '—' }} · instância …{{ data.connection.instanceTail }}
          </small>
          <small v-if="data.connection?.connectedAt">Conectou {{ ago(data.connection.connectedAt) }}</small>
          <small v-else-if="data.connection?.disconnectedAt">Caiu {{ ago(data.connection.disconnectedAt) }}</small>
          <small v-if="data.connection?.pausedUntil" class="warn">Envio pausado: {{ data.connection.pauseReason || 'sem motivo informado' }}</small>
        </article>

        <article class="card">
          <span class="card__label">Último evento do Whatszu</span>
          <strong class="card__value">{{ ago(data.activity.lastWebhookAt) }}</strong>
          <small>{{ data.activity.lastWebhookEvent ? eventLabel(data.activity.lastWebhookEvent) : 'Nenhum evento registrado' }}</small>
          <small>Última mensagem recebida {{ ago(data.activity.lastInboundAt) }}</small>
          <small>Última enviada {{ ago(data.activity.lastOutboundAt) }}</small>
        </article>

        <article class="card">
          <span class="card__label">Eventos nas últimas 24 h</span>
          <strong class="card__value">{{ data.webhook24h.received }}</strong>
          <small :class="{ warn: data.webhook24h.pending }">{{ data.webhook24h.pending }} sem processar</small>
          <small :class="{ bad: data.webhook24h.withError }">{{ data.webhook24h.withError }} com erro</small>
        </article>

        <article class="card">
          <span class="card__label">Fila de tarefas</span>
          <strong class="card__value">{{ QUEUE_MODES[data.queue.mode] || data.queue.mode }}</strong>
          <small v-if="queueCounts">
            {{ queueCounts.waiting || 0 }} esperando · {{ queueCounts.active || 0 }} rodando · {{ queueCounts.delayed || 0 }} agendadas
          </small>
          <small v-if="queueCounts" :class="{ bad: queueCounts.failed }">{{ queueCounts.failed || 0 }} falharam</small>
          <small v-if="data.queue.error" class="bad">Fila indisponível agora.</small>
        </article>
      </section>

      <section class="ov__grid">
        <article class="panel">
          <h2>O que já foi sincronizado</h2>
          <dl class="stats">
            <div><dt>Contatos</dt><dd>{{ data.totals.contacts }}</dd></div>
            <div><dt>Sem nome da agenda</dt><dd>{{ data.totals.contactsNoSavedName }}</dd></div>
            <div><dt>Sem foto</dt><dd>{{ data.totals.contactsNoPhoto }}</dd></div>
            <div><dt>Conversas</dt><dd>{{ data.totals.conversations }}</dd></div>
            <div><dt>Mensagens</dt><dd>{{ data.totals.messages }}</dd></div>
            <div><dt>Não lidas</dt><dd>{{ data.totals.unread }}</dd></div>
            <div><dt>Não enviadas</dt><dd :class="{ bad: data.totals.failedMessages }">{{ data.totals.failedMessages }}</dd></div>
            <div><dt>Mídia baixando</dt><dd>{{ media.pending || 0 }}</dd></div>
            <div><dt>Mídia guardada</dt><dd>{{ media.stored || 0 }}</dd></div>
            <div><dt>Mídia com problema</dt><dd :class="{ bad: (media.failed || 0) + (media.skipped || 0) }">{{ (media.failed || 0) + (media.skipped || 0) }}</dd></div>
          </dl>
        </article>

        <article class="panel">
          <h2>Resultados nas últimas 24 h</h2>
          <p v-if="!outcomes.length" class="panel__empty">Nenhum rastro ainda. Assim que uma mensagem chegar ou sair, ela aparece aqui.</p>
          <ul v-else class="outcomes">
            <li v-for="row in outcomes" :key="`${row.stage}-${row.outcome}`">
              <span class="chip chip--sm" :style="tagStyle(stageInfo(row.stage).tone)">{{ stageInfo(row.stage).label }}</span>
              <span class="outcomes__label" :class="`is-${outcomeInfo(row.outcome, row.ok).tone}`">{{ outcomeInfo(row.outcome, row.ok).label }}</span>
              <strong>{{ row.total }}</strong>
            </li>
          </ul>
        </article>

        <article class="panel">
          <h2>Ambiente</h2>
          <dl class="kv">
            <div><dt>Segredo do webhook</dt><dd>{{ data.environment.webhookSecretConfigured ? 'Configurado' : 'Não configurado' }}</dd></div>
            <div><dt>Modo</dt><dd>{{ data.environment.production ? 'Produção' : 'Desenvolvimento' }}</dd></div>
            <div><dt>Rastros guardados por</dt><dd>{{ data.environment.traceRetentionHours }} h</dd></div>
            <div><dt>Atualizado às</dt><dd>{{ dateTime(data.generatedAt) }}</dd></div>
          </dl>
          <p class="panel__note">Esta tela só guarda metadados (tipo, resultado, tempo). O texto das mensagens não é gravado nos rastros.</p>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.ov { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.ov__error { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); flex-wrap: wrap; padding: var(--ds-space-3) var(--ds-space-4); border-radius: var(--ds-radius-md); background: var(--ds-danger-bg); border: 1px solid var(--ds-danger-border); color: var(--ds-danger-text); font-size: var(--ds-font-sm); }
.ov__skeleton { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--ds-space-3); }
.ov__hints { display: flex; flex-direction: column; gap: var(--ds-space-2); }
.hint { display: flex; gap: var(--ds-space-3); align-items: flex-start; padding: var(--ds-space-3) var(--ds-space-4); border-radius: var(--ds-radius-md); border: 1px solid var(--ds-border); background: var(--ds-surface); }
.hint svg { flex-shrink: 0; margin-top: 2px; }
.hint strong { display: block; font-size: var(--ds-font-sm); color: var(--ds-text); }
.hint p { margin: 2px 0 0; font-size: var(--ds-font-xs); color: var(--ds-text-secondary); line-height: 1.5; }
.hint.is-error { background: var(--ds-danger-bg); border-color: var(--ds-danger-border); }
.hint.is-error svg { color: var(--ds-danger-text); }
.hint.is-warning { background: var(--ds-warning-bg); border-color: var(--ds-warning-border); }
.hint.is-warning svg { color: var(--ds-warning-text); }
.hint.is-info svg { color: var(--ds-tag-blue-text); }
.hint.is-ok { background: var(--ds-success-bg); border-color: var(--ds-success-border); }
.hint.is-ok svg { color: var(--ds-success-text); }
.ov__cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: var(--ds-space-3); }
.card, .panel { display: flex; flex-direction: column; gap: var(--ds-space-1); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); min-width: 0; }
.card__label { font-size: var(--ds-font-xs); color: var(--ds-text-muted); font-weight: 600; }
.card__value { font-size: var(--ds-font-lg); color: var(--ds-text); font-weight: 700; }
.card small { font-size: var(--ds-font-xs); color: var(--ds-text-secondary); }
.warn { color: var(--ds-warning-text) !important; }
.bad { color: var(--ds-danger-text) !important; font-weight: 600; }
.chip { align-self: flex-start; padding: 2px 10px; border-radius: var(--ds-radius-full); font-size: var(--ds-font-xs); font-weight: 600; white-space: nowrap; }
.chip--sm { padding: 1px 8px; font-size: 0.6875rem; }
.ov__grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: var(--ds-space-3); align-items: start; }
.panel h2 { margin: 0 0 var(--ds-space-2); font-size: var(--ds-font-md); font-weight: 700; color: var(--ds-text); }
.panel__empty, .panel__note { margin: 0; font-size: var(--ds-font-xs); color: var(--ds-text-muted); line-height: 1.5; }
.panel__note { margin-top: var(--ds-space-3); }
.stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ds-space-2) var(--ds-space-4); margin: 0; }
.stats div, .kv div { display: flex; align-items: baseline; justify-content: space-between; gap: var(--ds-space-2); padding: 6px 0; border-bottom: 1px solid var(--ds-border-subtle); }
.kv { margin: 0; }
dt { font-size: var(--ds-font-xs); color: var(--ds-text-secondary); }
dd { margin: 0; font-size: var(--ds-font-sm); font-weight: 700; color: var(--ds-text); text-align: right; }
.outcomes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.outcomes li { display: flex; align-items: center; gap: var(--ds-space-2); padding: 6px 0; border-bottom: 1px solid var(--ds-border-subtle); }
.outcomes__label { flex: 1; min-width: 0; font-size: var(--ds-font-xs); color: var(--ds-text-secondary); }
.outcomes__label.is-error { color: var(--ds-danger-text); font-weight: 600; }
.outcomes__label.is-warning { color: var(--ds-warning-text); }
.outcomes strong { font-size: var(--ds-font-sm); color: var(--ds-text); }
@media (max-width: 640px) { .stats { grid-template-columns: 1fr; } }
</style>

<script setup>
// Tela pública para quando o link da anamnese não abre: diz o que aconteceu e por quê.
// O motivo vem da API (code); os dados (clínica, datas) são opcionais e só enriquecem o texto.
import { computed } from 'vue'
import { Clock, CheckCircle2, Link2, WifiOff, RefreshCw, FileQuestion } from 'lucide-vue-next'

const props = defineProps({
  reason: { type: String, default: 'expired' }, // expired | answered | notFound | unavailable | connection
  details: { type: Object, default: () => ({}) }, // { clinicName, sentAt, expiresAt, answeredAt }
})
const emit = defineEmits(['retry'])

const TONES = {
  expired: { icon: Clock, color: 'var(--ds-warning-text)' },
  answered: { icon: CheckCircle2, color: 'var(--ds-success-text)' },
  notFound: { icon: Link2, color: 'var(--ds-text-secondary)' },
  unavailable: { icon: FileQuestion, color: 'var(--ds-text-secondary)' },
  connection: { icon: WifiOff, color: 'var(--azul-principal)' },
}

function shortDate(value) {
  const d = value ? new Date(value) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  const day = d.getDate()
  const month = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
  return `${day} ${month}`
}
function dateTime(value) {
  const d = value ? new Date(value) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return `${shortDate(value)}, às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

const validityDays = computed(() => {
  const { sentAt, expiresAt } = props.details || {}
  if (!sentAt || !expiresAt) return 7
  const days = Math.round((new Date(expiresAt) - new Date(sentAt)) / 86400000)
  return days > 0 ? days : 7
})

const timeline = computed(() => {
  const { sentAt, expiresAt } = props.details || {}
  if (props.reason !== 'expired' || !shortDate(sentAt) || !shortDate(expiresAt)) return []
  return [
    { label: 'Link enviado', value: shortDate(sentAt), tone: 'past' },
    { label: 'Venceu', value: shortDate(expiresAt), tone: 'warn' },
    { label: 'Hoje', value: shortDate(new Date()), tone: 'now' },
  ]
})

const copy = computed(() => {
  const answeredAt = dateTime(props.details?.answeredAt)
  const map = {
    expired: {
      tag: 'Prazo encerrado',
      title: 'Este link expirou',
      subtitle: 'O prazo para preencher a anamnese terminou.',
      why: `Por segurança, cada link de anamnese vale por <strong>${validityDays.value} dias</strong> a partir do envio. Depois disso ele deixa de abrir, mesmo que o formulário não tenha sido preenchido.`,
      steps: [
        'Chame a clínica pelo WhatsApp ou telefone',
        'Peça um novo link de anamnese',
        'Preencha assim que receber: leva cerca de 2 minutos',
      ],
    },
    answered: {
      title: 'Você já respondeu este formulário',
      subtitle: 'Suas respostas foram enviadas à clínica.',
      why: answeredAt
        ? `Cada link só pode ser usado <strong>uma vez</strong>. Suas respostas foram recebidas em <strong>${answeredAt}</strong> e já estão com a equipe.`
        : 'Cada link só pode ser usado <strong>uma vez</strong>. Suas respostas já foram recebidas e estão com a equipe.',
      steps: [
        'Não é preciso preencher de novo',
        'Se esqueceu algo, avise a clínica no próximo contato',
        'Você já pode fechar esta página',
      ],
    },
    notFound: {
      title: 'Não encontramos este formulário',
      subtitle: 'O endereço parece incompleto ou incorreto.',
      why: 'Isso costuma acontecer quando o link é <strong>copiado pela metade</strong> ou quebra em duas linhas na mensagem. Também ocorre se a clínica cancelou este formulário.',
      steps: [
        'Abra de novo a mensagem original e toque no link inteiro',
        'Se copiou e colou, confira se nenhum trecho ficou de fora',
        'Persistindo, peça um novo link à clínica',
      ],
    },
    unavailable: {
      title: 'Formulário indisponível',
      subtitle: 'As perguntas deste formulário não estão disponíveis.',
      why: 'O link está correto, mas o modelo de anamnese enviado <strong>não tem perguntas</strong> para exibir. Isso é um problema do formulário, não do seu aparelho.',
      steps: [
        'Avise a clínica que o formulário veio vazio',
        'Peça que confiram o modelo e reenviem o link',
        'Assim que reenviarem, abra o novo link',
      ],
    },
    connection: {
      title: 'Não foi possível abrir agora',
      subtitle: 'Seu aparelho parece estar sem internet.',
      why: 'O formulário não carregou por causa da conexão. <strong>O link continua válido</strong> e nada foi perdido.',
      steps: [
        'Confira o Wi-Fi ou os dados móveis',
        'Toque em tentar novamente',
        'Se continuar, aguarde um instante e abra o link outra vez',
      ],
    },
  }
  return map[props.reason] || map.expired
})
const tone = computed(() => TONES[props.reason] || TONES.expired)
const clinicInitial = computed(() => (props.details?.clinicName || '').trim().charAt(0).toUpperCase())
</script>

<template>
  <div class="link-status">
    <div v-if="details?.clinicName" class="clinic">
      <span class="clinic-mark" aria-hidden="true">{{ clinicInitial }}</span>
      <span>{{ details.clinicName }}</span>
    </div>

    <main class="card" role="alert">
      <header class="head">
        <component :is="tone.icon" :size="44" :stroke-width="1.5" :style="{ color: tone.color }" aria-hidden="true" />
        <div class="head-text">
          <h1>{{ copy.title }}</h1>
          <p>{{ copy.subtitle }}</p>
        </div>
      </header>

      <ol v-if="timeline.length" class="timeline" aria-label="Linha do tempo do link">
        <li v-for="item in timeline" :key="item.label" :class="item.tone">
          <span class="dot" aria-hidden="true"></span>
          <strong>{{ item.value }}</strong>
          <span>{{ item.label }}</span>
        </li>
      </ol>

      <section class="block">
        <h2>Por que isso aconteceu</h2>
        <p v-html="copy.why"></p>
      </section>

      <button v-if="reason === 'connection'" type="button" class="retry" @click="emit('retry')">
        <RefreshCw :size="16" aria-hidden="true" /> Tentar novamente
      </button>

      <section class="block">
        <h2>O que fazer agora</h2>
        <ol class="steps">
          <li v-for="(step, index) in copy.steps" :key="step">
            <span class="num">{{ index + 1 }}</span>
            <span>{{ step }}</span>
          </li>
        </ol>
      </section>
    </main>

    <p class="foot">Por segurança, links de anamnese têm prazo de validade. Suas informações são confidenciais.</p>
  </div>
</template>

<style scoped>
.link-status {
  min-height: 100vh;
  box-sizing: border-box;
  width: 100%;
  background: var(--ds-canvas);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-5);
  padding: var(--ds-space-8) var(--ds-space-4);
}
.clinic {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-base);
  font-weight: 600;
}
.clinic-mark {
  width: 28px;
  height: 28px;
  border-radius: var(--ds-radius-sm);
  background: var(--ds-blue-50);
  color: var(--azul-principal);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--ds-font-sm);
  font-weight: 700;
}
.card {
  width: 100%;
  max-width: 440px;
  box-sizing: border-box;
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-xl);
  box-shadow: var(--ds-shadow-sm);
  padding: var(--ds-space-8) 28px;
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-6);
}
.head { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-5); text-align: center; }
.head-text { display: flex; flex-direction: column; gap: var(--ds-space-2); }
h1 { margin: 0; font-size: 1.625rem; line-height: 1.2; font-weight: 700; color: var(--ds-text); letter-spacing: -0.01em; overflow-wrap: anywhere; }
.head-text p { margin: 0; font-size: var(--ds-font-md); line-height: 1.5; color: var(--ds-text-muted); }

.timeline { position: relative; list-style: none; margin: 0; padding: 0; display: flex; }
.timeline::before { content: ''; position: absolute; left: 4px; right: 4px; top: 4px; height: 1px; background: var(--ds-border); }
.timeline li { position: relative; flex: 1; display: flex; flex-direction: column; gap: 6px; align-items: center; min-width: 0; }
.timeline li:first-child { align-items: flex-start; }
.timeline li:last-child { align-items: flex-end; }
.timeline strong { font-size: var(--ds-font-sm); color: var(--ds-text); }
.timeline li > span:last-child { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.dot { width: 9px; height: 9px; border-radius: var(--ds-radius-full); background: var(--ds-slate-400); }
.timeline .warn .dot { background: var(--ds-warning-solid); }
.timeline .now .dot { background: var(--ds-text); }

.block { display: flex; flex-direction: column; gap: var(--ds-space-2); }
.block h2 { margin: 0; font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); letter-spacing: 0.04em; text-transform: uppercase; }
.block p { margin: 0; font-size: var(--ds-font-base); line-height: 1.55; color: var(--ds-text-secondary); }

.retry {
  display: flex; align-items: center; justify-content: center; gap: var(--ds-space-2);
  height: var(--ds-control-height-lg); border: 0; border-radius: var(--ds-radius-control);
  background: var(--azul-principal); color: var(--branco, #fff); font: inherit; font-size: var(--ds-font-base); font-weight: 600; cursor: pointer;
}
.retry:hover { opacity: 0.92; }
.retry:focus-visible { outline: none; box-shadow: var(--ds-ring); }

.steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--ds-space-3); }
.steps li { display: flex; gap: var(--ds-space-3); align-items: flex-start; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-secondary); }
.num {
  flex: none; width: 22px; height: 22px; border-radius: var(--ds-radius-full); margin-top: 1px;
  background: var(--ds-surface-muted); color: var(--ds-text-muted);
  font-size: var(--ds-font-xs); font-weight: 600; display: flex; align-items: center; justify-content: center;
}
.foot { margin: 0; max-width: 380px; text-align: center; font-size: var(--ds-font-xs); line-height: 1.5; color: var(--ds-text-muted); }

@media (max-width: 480px) {
  .link-status { justify-content: flex-start; padding: var(--ds-space-6) var(--ds-space-3); }
  .card { padding: var(--ds-space-6) var(--ds-space-5); gap: var(--ds-space-5); }
  h1 { font-size: 1.375rem; }
}
</style>

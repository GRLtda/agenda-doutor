<script setup>
import { defineProps, defineEmits } from 'vue'
import { AlertCircle, Check } from 'lucide-vue-next'
import AnamnesisQuestionInputs from './AnamnesisQuestionInputs.vue'

const props = defineProps({
  questions: {
    type: Array,
    required: true,
  },
  answers: {
    type: Object,
    required: true,
  },
  validationErrors: {
    type: Object,
    default: () => ({}),
  },
  readonly: {
    type: Boolean,
    default: false,
  },
  level: {
    type: Number,
    default: 0,
  },
  // Número da pergunta principal, para rotular as sub-perguntas (2A, 2B...).
  parentNumber: {
    type: Number,
    default: 0,
  },
})

const emit = defineEmits(['update:answers'])

function getSubQuestionLetter(index) {
  return String.fromCharCode(65 + index)
}

// Mesma normalização usada na validação do envio (AnswerAnamnesisView):
// true/"true"/"sim" -> "Sim" e false/"false"/"nao" -> "Não". Sem isso a pergunta
// condicional era exigida na validação, mas nunca aparecia na tela.
function normalizeAnswerValue(value) {
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não'
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim()
    if (lower === 'true' || lower === 'sim') return 'Sim'
    if (lower === 'false' || lower === 'não' || lower === 'nao') return 'Não'
  }
  return String(value)
}

// Resposta preenchida (mesma regra da validação do envio). false de Sim/Não conta como resposta.
function isFilled(qId) {
  const value = props.answers[qId]?.answer
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'string') return value.trim() !== ''
  return value !== null && value !== undefined
}

function getVisibleSubQuestions(question) {
  if (!question.conditionalQuestions || question.conditionalQuestions.length === 0) {
    return []
  }

  const answerObj = props.answers[question.qId]

  // Normal Condition: Logic based on parent's answer
  const currentAnswer = answerObj ? normalizeAnswerValue(answerObj.answer) : ''

  return question.conditionalQuestions
    .filter((group) => {
      const triggerValue = normalizeAnswerValue(group.showWhenAnswerIs)

      if (answerObj && triggerValue === currentAnswer) {
        return true
      }

      // Só na leitura (modal da clínica): mostra o que já foi respondido mesmo que o gatilho
      // tenha mudado. No formulário do paciente a tela segue a resposta atual; do contrário o
      // paciente veria um campo preenchido que o envio descarta.
      if (!props.readonly) return false

      const hasAnsweredChild = group.questions.some(childQ => {
          const childVal = props.answers[childQ.qId]?.answer
          // Consider "answered" if not null/undefined and not empty string/array
          if (Array.isArray(childVal)) return childVal.length > 0
          return childVal !== undefined && childVal !== '' && childVal !== null
      })
      
      return hasAnsweredChild
    })
    .flatMap((group) => group.questions)
}
</script>

<template>
  <div class="questions-renderer">
    <div
      v-for="(question, index) in questions"
      :id="'qb-' + question.qId"
      :key="question.qId"
      class="question-block"
      :class="{
        'has-error': validationErrors[question.qId],
        'is-done': !validationErrors[question.qId] && isFilled(question.qId),
        'sub-question': level > 0,
      }"
    >
      <div class="q-head">
        <span v-if="level === 0" class="q-num" aria-hidden="true">
          <Check v-if="!validationErrors[question.qId] && isFilled(question.qId)" :size="14" :stroke-width="2.6" />
          <template v-else>{{ index + 1 }}</template>
        </span>
        <span :id="'qt-' + question.qId" class="q-title">
          <span v-if="level > 0" class="q-sub">{{ parentNumber }}{{ getSubQuestionLetter(index) }}</span>
          {{ question.title }}
        </span>
      </div>

      <div v-if="answers[question.qId]" class="q-body">
        <AnamnesisQuestionInputs
          :question="question"
          :qId="question.qId"
          v-model="answers[question.qId].answer"
          :disabled="readonly"
          :invalid="!!validationErrors[question.qId]"
        />
      </div>

      <p v-if="validationErrors[question.qId]" :id="'qe-' + question.qId" class="q-error" role="alert">
        <AlertCircle :size="16" aria-hidden="true" />
        Responda esta pergunta para enviar o formulário.
      </p>

      <!-- Renderização Recursiva de Perguntas Condicionais -->
      <div
        v-if="getVisibleSubQuestions(question).length > 0"
        class="conditional-group"
      >
        <Transition name="slide-fade">
          <div class="sub-question-wrapper">
            <AnamnesisQuestionsRenderer
              :questions="getVisibleSubQuestions(question)"
              :answers="answers"
              :validationErrors="validationErrors"
              :readonly="readonly"
              :level="level + 1"
              :parent-number="level === 0 ? index + 1 : parentNumber"
            />
          </div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<style scoped>
.question-block {
  padding: 28px 0;
  border-top: 1px solid var(--ds-border);
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-4);
  min-width: 0;
}
.q-head { display: flex; gap: 14px; align-items: flex-start; min-width: 0; }
.q-num {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: var(--ds-radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--ds-font-sm);
  font-weight: 700;
  background: var(--ds-surface-muted);
  border: 1px solid var(--ds-border);
  color: var(--ds-text-secondary);
}
.is-done > .q-head .q-num { background: var(--ds-success-bg); border-color: var(--ds-success-border); color: var(--ds-success-text); }
.has-error > .q-head .q-num { background: var(--ds-danger-bg); border-color: var(--ds-danger-border); color: var(--ds-danger-text); }
.q-title {
  font-size: 1.0625rem;
  line-height: 1.45;
  font-weight: 600;
  color: var(--ds-text);
  text-align: left;
  min-width: 0;
  overflow-wrap: anywhere;
  padding-top: 2px;
}
.q-sub { color: var(--azul-principal); margin-right: 6px; font-weight: 700; }
.q-error {
  display: flex;
  gap: 6px;
  align-items: center;
  margin: 0;
  font-size: var(--ds-font-base);
  font-weight: 500;
  color: var(--ds-danger-text);
  text-align: left;
}

/* Sub-perguntas: recuadas, ligadas à pergunta pela linha azul clara. */
.conditional-group {
  margin-left: 14px;
  padding-left: 18px;
  border-left: 2px solid var(--ds-blue-100);
}
.sub-question-wrapper { overflow: hidden; }
.sub-question { padding: var(--ds-space-4) 0 0; border-top: 0; }
.sub-question .q-title { font-size: 0.9375rem; }

/* Leitura (modal do profissional): sem a barra de progresso, mais compacto. */
.slide-fade-enter-active { transition: all 0.3s ease-out; }
.slide-fade-leave-active { transition: all 0.2s cubic-bezier(1, 0.5, 0.8, 1); }
.slide-fade-enter-from,
.slide-fade-leave-to { transform: translateY(-10px); opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .slide-fade-enter-active, .slide-fade-leave-active { transition: none; }
}
</style>

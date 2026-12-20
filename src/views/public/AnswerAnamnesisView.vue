<script setup>
import { ref, computed, nextTick, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAnamnesisStore } from '@/stores/anamnesis'
import confetti from 'canvas-confetti'
import Cookies from 'js-cookie'
import { CheckCircle2, Clock, Building, ArrowRight } from 'lucide-vue-next'
import AnamnesisQuestionsRenderer from '../public/AnamnesisQuestionsRenderer.vue'
import AnamnesisLinkStatus from './AnamnesisLinkStatus.vue'
import FormAlert from '@/components/global/FormAlert.vue'

const route = useRoute()
const anamnesisStore = useAnamnesisStore()

const responseData = ref(null)
const answers = ref({})
const submissionStatus = ref('pending')
const validationErrors = ref({})
// Links antigos enviados em negrito no WhatsApp podem terminar em * ou **.
// Preserve todos os caracteres válidos do nanoid, inclusive _ e -.
const token = route.params.token.replace(/^([A-Za-z0-9_-]{12})\*{1,2}$/, '$1')
const errorReason = ref('expired')
const errorDetails = ref({})
// Traduz o status da API no motivo mostrado por AnamnesisLinkStatus.
// 409 já respondido, 410 expirado, 404 link incompleto, 'missing' sem perguntas; o resto é conexão (com nova tentativa).
function showProblem(status, details = {}) {
  errorReason.value = status === 409 ? 'answered' : status === 410 ? 'expired' : status === 404 ? 'notFound' : status === 'missing' ? 'unavailable' : 'connection'
  errorDetails.value = details || {}
  submissionStatus.value = 'error'
}
const storageKey = `anamnesis-answers-${token}`
const sendError = ref('') // falha de envio (conexão)
const triedSubmit = ref(false)
// Aviso acima do botão: acompanha as pendências e some quando a última é respondida.
const submitError = computed(() => {
  if (sendError.value) return sendError.value
  const pending = Object.keys(validationErrors.value).length
  if (!triedSubmit.value || !pending) return ''
  return pending === 1
    ? 'Falta responder 1 pergunta. Ela está destacada em vermelho no formulário.'
    : `Faltam responder ${pending} perguntas. Elas estão destacadas em vermelho no formulário.`
})

// Rascunho no aparelho. Cookie tem teto de ~4 KB e descartava textos longos em silêncio,
// por isso o rascunho fica no localStorage (o cookie antigo ainda é lido uma vez).
function readDraft() {
  try {
    const local = window.localStorage.getItem(storageKey)
    if (local) return local
  } catch { /* navegação privada ou armazenamento bloqueado */ }
  return Cookies.get(storageKey)
}
function saveDraft(value) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value))
  } catch { /* sem espaço ou bloqueado: a pessoa ainda consegue enviar normalmente */ }
}
function clearDraft() {
  try { window.localStorage.removeItem(storageKey) } catch { /* ignora */ }
  Cookies.remove(storageKey, { path: '/' })
}
const logoError = ref(false)

// --- FUNÇÕES DE LÓGICA (Sem alteração) ---

// Vazia = nada marcado/digitado. Só espaços também conta como vazia; false ("Não") é resposta.
function isEmptyAnswer(a) {
  if (Array.isArray(a)) return a.length === 0
  if (typeof a === 'string') return a.trim() === ''
  return a === null || a === undefined
}

function getDefaultAnswer(questionType) {
  if (questionType === 'multiple_choice') return []
  return null
}

function initializeAnswers(questionsArray) {
  if (!Array.isArray(questionsArray)) return

  for (const q of questionsArray) {
    if (!q || !q.qId) continue

    answers.value[q.qId] = {
      qId: q.qId,
      questionTitle: q.title,
      answer: getDefaultAnswer(q.questionType),
    }

    if (q.conditionalQuestions && q.conditionalQuestions.length > 0) {
      for (const group of q.conditionalQuestions) {
        initializeAnswers(group.questions)
      }
    }
  }
}

// Normaliza valores de resposta para comparação consistente
// Trata: boolean true -> "Sim", boolean false -> "Não"
// Também trata strings "true"/"false"/"sim"/"não" (case-insensitive)
function normalizeAnswerValue(value) {
  if (typeof value === 'boolean') {
    return value ? 'Sim' : 'Não'
  }

  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim()
    if (lower === 'true' || lower === 'sim') return 'Sim'
    if (lower === 'false' || lower === 'não' || lower === 'nao') return 'Não'
  }

  return String(value)
}

onMounted(loadForm)
// Aviso de validade exibido acima do formulário.
const expiresAtLabel = computed(() => {
  const raw = responseData.value?.patientAccessTokenExpires
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
})

async function loadForm() {
  submissionStatus.value = 'pending'
  const { success, data, status, details } = await anamnesisStore.fetchPublicAnamnesis(token)

  if (!success) return showProblem(status, details)
  if (!data || typeof data !== 'object') return showProblem()
  const questions = data.template?.questions
  if (!Array.isArray(questions) || !questions.length) return showProblem('missing')
  responseData.value = data

  initializeAnswers(questions)

  const savedAnswersRaw = readDraft()

  if (savedAnswersRaw) {
    try {
      const savedAnswers = JSON.parse(savedAnswersRaw)
      if (savedAnswers && typeof savedAnswers === 'object') {
        Object.keys(answers.value).forEach((qId) => {
          if (savedAnswers[qId]) {
            answers.value[qId] = savedAnswers[qId]
          }
        })
      }
    } catch {
      clearDraft()
    }
  }
}

// Progresso do cabeçalho: perguntas visíveis (principais + condicionais ativas) já respondidas.
function isAnswered(qId) {
  return !isEmptyAnswer(answers.value[qId]?.answer)
}
function countProgress(list, acc = { total: 0, done: 0 }) {
  if (!Array.isArray(list)) return acc
  for (const q of list) {
    acc.total += 1
    if (isAnswered(q.qId)) acc.done += 1
    for (const group of q.conditionalQuestions || []) {
      const a = answers.value[q.qId]?.answer
      if (a === group.showWhenAnswerIs || normalizeAnswerValue(a) === normalizeAnswerValue(group.showWhenAnswerIs)) {
        countProgress(group.questions, acc)
      }
    }
  }
  return acc
}
const progress = computed(() => {
  const { total, done } = countProgress(responseData.value?.template?.questions)
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 }
})

// --- WATCHERS (Sem alteração) ---
watch(
  answers,
  (newAnswers) => {
    if (responseData.value && submissionStatus.value === 'pending') {
      saveDraft(newAnswers)

      Object.keys(newAnswers).forEach((qId) => {
        const answer = newAnswers[qId].answer
        const isAnswerFilled = !isEmptyAnswer(answer)
        if (isAnswerFilled && validationErrors.value[qId]) {
          delete validationErrors.value[qId]
        }
      })
    }
  },
  { deep: true },
)

watch(submissionStatus, (newStatus) => {
  if (newStatus === 'success') {
    confetti({
      particleCount: 150,
      spread: 90,
      origin: { y: 0.6 },
      zIndex: 9999,
    })
  }
})

// --- FUNÇÕES DE VALIDAÇÃO E SUBMIT (Sem alteração) ---
function validateRecursive(questionsArray) {
  if (!Array.isArray(questionsArray)) return

  for (const q of questionsArray) {
    const answerObj = answers.value[q.qId]
    const answer = answerObj ? answerObj.answer : null

    const isAnswerEmpty = isEmptyAnswer(answer)

    if (isAnswerEmpty) {
      validationErrors.value[q.qId] = true
    } else {
      delete validationErrors.value[q.qId]
    }

    if (q.conditionalQuestions && q.conditionalQuestions.length > 0) {
      for (const group of q.conditionalQuestions) {
        const cleanSubErrors = (subQuestions) => {
          if (!subQuestions) return
          subQuestions.forEach((subQ) => delete validationErrors.value[subQ.qId])
        }

        if (answer === group.showWhenAnswerIs || normalizeAnswerValue(answer) === normalizeAnswerValue(group.showWhenAnswerIs)) {
          validateRecursive(group.questions)
        } else {
          cleanSubErrors(group.questions)
        }
      }
    }
  }
}

function validateForm() {
  validationErrors.value = {}
  validateRecursive(responseData.value.template.questions)
  return Object.keys(validationErrors.value).length === 0
}

function buildPayloadRecursive(questionsArray, payload) {
  if (!Array.isArray(questionsArray)) return

  for (const q of questionsArray) {
    const answerObj = answers.value[q.qId]
    if (answerObj) {
      payload.push(answerObj)

      if (q.conditionalQuestions && q.conditionalQuestions.length > 0) {
        for (const group of q.conditionalQuestions) {
          const normalizedA = normalizeAnswerValue(answerObj.answer)
          const normalizedT = normalizeAnswerValue(group.showWhenAnswerIs)
          if (answerObj.answer === group.showWhenAnswerIs || normalizedA === normalizedT) {
            buildPayloadRecursive(group.questions, payload)
          }
        }
      }
    }
  }
}

async function handleSubmit() {
  if (anamnesisStore.isLoading) return
  if (!validateForm()) {
    triedSubmit.value = true
    sendError.value = ''
    // Leva a pessoa à primeira pergunta pendente (na ordem da tela, não na do objeto).
    await nextTick()
    const firstErrorId = [...document.querySelectorAll('.question-block.has-error')][0]?.id.replace('qb-', '')
    const block = document.getElementById(`qb-${firstErrorId}`)
    block?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    document.getElementById(`q-${firstErrorId}`)?.focus({ preventScroll: true })
    return
  }
  triedSubmit.value = false
  sendError.value = ''

  const payloadArray = []
  buildPayloadRecursive(responseData.value.template.questions, payloadArray)

  const payload = { answers: payloadArray }
  const { success, status, message } = await anamnesisStore.submitPublicAnamnesis(token, payload)

  // Link vencido, já respondido ou inexistente troca a tela; falha de conexão/servidor mantém o formulário.
  if (!success && [404, 409, 410].includes(status)) return showProblem(status)
  if (!success) {
    sendError.value = message || 'Não foi possível enviar suas respostas agora. Verifique sua conexão e toque em Enviar novamente: o que você preencheu foi mantido.'
    return
  }
  if (success) {
    clearDraft()
    submissionStatus.value = 'success'
  }
}
</script>

<template>
  <div class="anamnesis-page">
    <!-- ✨ TELA DE SUCESSO REFINADA -->
    <div v-if="submissionStatus === 'success'" class="status-wrapper">
      <div class="status-card success-card">
        <!-- Elementos decorativos -->
        <div class="decorative-circles">
          <div class="circle circle-1"></div>
          <div class="circle circle-2"></div>
          <div class="circle circle-3"></div>
        </div>

        <!-- Ícone com background animado -->
        <div class="icon-wrapper success-icon-bg">
          <div class="icon-glow"></div>
          <CheckCircle2 class="status-icon success-icon" :size="48" />
        </div>

        <!-- Conteúdo principal -->
        <div class="status-content">
          <h2 class="status-title success-title">Tudo certo!</h2>
          <p class="status-subtitle">Suas respostas foram enviadas com sucesso</p>

        </div>

        <!-- Mensagem de agradecimento -->
        <div class="thank-you-box">
          <p>Agradecemos pela sua colaboração! Suas informações são muito importantes para garantir um atendimento de qualidade.</p>
        </div>

        <!-- Rodapé -->
        <div class="status-footer">
          <div class="footer-divider"></div>
          <p class="footer-text">
            Você já pode fechar esta página com segurança
          </p>
        </div>
      </div>
    </div>

    <AnamnesisLinkStatus
      v-else-if="submissionStatus === 'error'"
      :reason="errorReason"
      :details="errorDetails"
      @retry="loadForm"
    />

    <template v-else-if="responseData && answers">
      <header class="page-header">
        <div class="header-inner">
          <div class="header-row">
            <div class="clinic-branding">
              <img
                v-if="responseData.clinicInfo?.logoUrl && !logoError"
                :src="responseData.clinicInfo.logoUrl"
                alt="Logo da clínica"
                class="clinic-logo"
                @error="logoError = true"
              />
              <div v-else class="clinic-logo-placeholder">
                <Building :size="18" />
              </div>
              <span class="clinic-name">{{ responseData.clinicInfo?.name }}</span>
            </div>
            <span class="progress-label">{{ progress.done }} de {{ progress.total }} respondidas</span>
          </div>
          <div
            class="progress-track"
            role="progressbar"
            aria-label="Progresso do formulário"
            aria-valuemin="0"
            :aria-valuemax="progress.total"
            :aria-valuenow="progress.done"
          >
            <div class="progress-fill" :style="{ width: progress.percent + '%' }"></div>
          </div>
        </div>
      </header>

      <main class="main-content">
        <div class="card">
          <div class="form-header">
            <span class="eyebrow">Ficha de anamnese</span>
            <h1>{{ responseData.template.name }}</h1>
            <p class="intro">
              Preencha com calma e sinceridade. Suas respostas são confidenciais:
              apenas a equipe da clínica tem acesso.
            </p>

            <div v-if="responseData.patientInfo" class="patient-strip">
              <span class="patient-avatar" aria-hidden="true">{{ responseData.patientInfo.name.charAt(0) }}</span>
              <div class="patient-details">
                <span class="patient-name">{{ responseData.patientInfo.name }}</span>
                <span class="patient-meta">
                  <template v-if="responseData.patientInfo.gender">{{ responseData.patientInfo.gender }}</template>
                  <template v-if="responseData.patientInfo.cpf">
                    <template v-if="responseData.patientInfo.gender"> · </template>CPF {{ responseData.patientInfo.cpf.substring(0, 3) }}.***.***-**
                  </template>
                </span>
              </div>
            </div>

            <p v-if="expiresAtLabel" class="expiry-notice">
              <Clock :size="16" aria-hidden="true" />
              <span>Link válido até <strong>{{ expiresAtLabel }}</strong></span>
            </p>
          </div>

          <form novalidate @submit.prevent="handleSubmit">
            <AnamnesisQuestionsRenderer
              :questions="responseData.template.questions"
              :answers="answers"
              :validationErrors="validationErrors"
            />

            <div class="submit-area">
              <FormAlert v-if="submitError" variant="error" role="alert">{{ submitError }}</FormAlert>
              <button type="submit" class="submit-button" :disabled="anamnesisStore.isLoading">
                {{ anamnesisStore.isLoading ? 'Enviando…' : 'Enviar respostas' }}
                <ArrowRight v-if="!anamnesisStore.isLoading" :size="18" aria-hidden="true" />
              </button>
              <p class="lpgd">Ao clicar em 'Enviar Respostas', declaro, sob minha responsabilidade, que todas as informações prestadas neste formulário são verdadeiras e completas, e autorizo seu uso exclusivamente para fins de atendimento clínico, conforme a Lei nº 13.709/2018 (LGPD).</p>
            </div>
          </form>
        </div>
      </main>
    </template>

    <div v-else class="loading-state">
      <div class="spinner"></div>
      <p>Carregando formulário...</p>
    </div>
  </div>
</template>

<style scoped>
/* Tela de resposta: cabeçalho fixo com progresso + folha única de leitura. */
.anamnesis-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  background: var(--ds-surface-subtle);
  min-height: 100vh;
}
.page-header {
  position: sticky;
  top: 0;
  z-index: 10;
  width: 100%;
  background: var(--ds-surface);
  border-bottom: 1px solid var(--ds-border);
  padding-top: env(safe-area-inset-top);
}
.header-inner {
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.header-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.clinic-branding { display: flex; align-items: center; gap: 10px; min-width: 0; }
.clinic-logo { height: 30px; width: auto; max-width: 120px; border-radius: 8px; object-fit: contain; }
.clinic-logo-placeholder {
  width: 30px; height: 30px; flex: none; border-radius: 8px;
  background: var(--ds-blue-50); color: var(--azul-principal);
  display: flex; align-items: center; justify-content: center;
}
.clinic-name {
  font-size: 0.9375rem; font-weight: 600; color: var(--ds-text-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.progress-label { flex: none; font-size: 0.8125rem; color: var(--ds-text-muted); font-variant-numeric: tabular-nums; }
.progress-track { height: 6px; border-radius: var(--ds-radius-full); background: var(--ds-border); overflow: hidden; }
.progress-fill { height: 100%; background: var(--azul-principal); border-radius: var(--ds-radius-full); transition: width 0.3s ease; }

.main-content { width: 100%; padding: 32px 16px 56px; box-sizing: border-box; }
.card {
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-xl);
  box-shadow: var(--ds-shadow-sm);
  max-width: 720px;
  width: 100%;
  margin: 0 auto;
  padding: 36px 36px 40px;
  box-sizing: border-box;
}
.form-header { display: flex; flex-direction: column; gap: 12px; padding-bottom: 24px; text-align: left; }
.eyebrow { font-size: 0.8125rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--azul-principal); }
h1 { margin: 0; font-size: 1.875rem; line-height: 1.2; font-weight: 700; letter-spacing: -0.015em; color: var(--ds-text); overflow-wrap: anywhere; text-align: left; }
p { color: var(--cinza-texto); text-align: left; }
.intro { margin: 0; font-size: 1rem; line-height: 1.55; color: var(--ds-text-secondary); }
.patient-strip {
  display: flex; align-items: center; gap: 12px; margin-top: 4px;
  padding: 12px 14px; border-radius: 12px; background: var(--ds-surface-subtle); border: 1px solid var(--ds-border);
}
.patient-avatar {
  width: 34px; height: 34px; flex: none; border-radius: 50%;
  background: var(--ds-blue-50); color: var(--azul-principal);
  display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.875rem;
}
.patient-details { display: flex; flex-direction: column; min-width: 0; }
.patient-name { font-size: 0.9375rem; font-weight: 600; color: var(--ds-text); overflow-wrap: anywhere; }
.patient-meta { font-size: 0.8125rem; color: var(--ds-text-muted); }
.expiry-notice { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 0.875rem; line-height: 1.4; color: var(--ds-text-muted); }
.expiry-notice svg { flex: none; }
.expiry-notice strong { font-weight: 600; color: var(--ds-text-secondary); }

.submit-area { border-top: 1px solid var(--ds-border); padding-top: 28px; display: flex; flex-direction: column; gap: 16px; }
.submit-button {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  width: 100%; height: 52px; border: 0; border-radius: 12px;
  background: var(--azul-principal); color: var(--branco);
  font: inherit; font-size: 1rem; font-weight: 600; cursor: pointer;
  transition: background-color 0.2s;
}
.submit-button:hover:not(:disabled) { background: var(--azul-escuro); }
.submit-button:disabled { opacity: 0.7; cursor: progress; }
.submit-button:focus-visible { outline: none; box-shadow: var(--ds-ring); }
.lpgd { margin: 0; font-size: 0.8125rem; line-height: 1.5; color: var(--ds-text-muted); text-align: center; }

/* --- ✨ TELAS DE STATUS REFINADAS --- */
.status-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  width: 100%;
  padding: 2rem;
}

.status-card {
  position: relative;
  border-radius: 1.5rem;
  max-width: 480px;
  width: 100%;
  padding: 3rem 2.5rem;
  text-align: center;
  overflow: hidden;
  animation: card-appear 0.6s ease-out forwards;
}

/* Círculos decorativos */
.decorative-circles {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
  overflow: hidden;
}

.circle {
  position: absolute;
  border-radius: 50%;
  opacity: 0.5;
}

.success-card .circle-1 {
  width: 200px;
  height: 200px;
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(16, 185, 129, 0) 70%);
  top: -80px;
  right: -60px;
  animation: float 6s ease-in-out infinite;
}

.success-card .circle-2 {
  width: 120px;
  height: 120px;
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.1) 0%, rgba(59, 130, 246, 0) 70%);
  bottom: -40px;
  left: -30px;
  animation: float 8s ease-in-out infinite reverse;
}

.success-card .circle-3 {
  width: 80px;
  height: 80px;
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(16, 185, 129, 0) 70%);
  top: 50%;
  right: -20px;
  animation: float 5s ease-in-out infinite;
}




/* Wrapper do ícone */
.icon-wrapper {
  position: relative;
  width: 100px;
  height: 100px;
  margin: 0 auto 1.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  animation: pop-in 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
}

.success-icon-bg {
  background: linear-gradient(135deg, var(--ds-emerald-50) 0%, var(--ds-emerald-100) 100%);
}


.icon-glow {
  position: absolute;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: rgba(16, 185, 129, 0.2);
  animation: pulse-glow 2s ease-in-out infinite;
}


.status-icon {
  position: relative;
  z-index: 1;
}

.success-icon {
  color: var(--ds-emerald-500);
}


/* Conteúdo */
.status-content {
  margin-bottom: 1.5rem;
  animation: slide-up 0.6s ease-out forwards;
  animation-delay: 0.15s;
  opacity: 0;
}

.status-title {
  font-family: var(--fonte-titulo);
  font-size: 1.75rem;
  font-weight: 700;
  margin: 0 0 0.5rem;
  letter-spacing: -0.025em;
}

.success-title {
  color: var(--ds-emerald-800);
}


.status-subtitle {
  font-size: 1rem;
  color: var(--ds-slate-500);
  margin: 0 0 1rem;
  line-height: 1.5;
}

/* Badge da clínica */
.clinic-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: linear-gradient(135deg, var(--ds-green-50) 0%, var(--ds-green-100) 100%);
  border: 1px solid var(--ds-green-200);
  border-radius: 2rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ds-green-800);
}

.clinic-badge svg {
  color: var(--ds-green-500);
}

/* Box de agradecimento */
.thank-you-box {
  background: linear-gradient(135deg, var(--ds-slate-50) 0%, var(--ds-slate-100) 100%);
  border-radius: 1rem;
  padding: 1.25rem;
  margin-bottom: 1.5rem;
  border: 1px solid var(--ds-slate-200);
  animation: slide-up 0.6s ease-out forwards;
  animation-delay: 0.25s;
  opacity: 0;
}

.thank-you-box p {
  font-size: 0.875rem;
  color: var(--ds-slate-600);
  line-height: 1.6;
  margin: 0;
}

.status-footer {
  animation: slide-up 0.6s ease-out forwards;
  animation-delay: 0.35s;
  opacity: 0;
}

.footer-divider {
  width: 60px;
  height: 3px;
  background: linear-gradient(90deg, var(--ds-emerald-500) 0%, var(--ds-emerald-400) 100%);
  border-radius: 2px;
  margin: 0 auto 1rem;
}


.footer-text {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--ds-slate-500);
  margin: 0;
}


@keyframes pop-in {
  from {
    transform: scale(0.5);
    opacity: 0;
  }
  to {
    transform: scale(1);
    opacity: 1;
  }
}

@keyframes slide-up {
  from {
    transform: translateY(20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@keyframes float {
  0%, 100% {
    transform: translateY(0) rotate(0deg);
  }
  50% {
    transform: translateY(-15px) rotate(5deg);
  }
}

@keyframes pulse-glow {
  0%, 100% {
    transform: scale(1);
    opacity: 0.2;
  }
  50% {
    transform: scale(1.15);
    opacity: 0.4;
  }
}

@keyframes card-appear {
  from {
    transform: translateY(30px) scale(0.95);
    opacity: 0;
  }
  to {
    transform: translateY(0) scale(1);
    opacity: 1;
  }
}

.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  gap: 1rem;
}
.spinner {
  width: 48px;
  height: 48px;
  border: 5px solid var(--azul-principal);
  border-bottom-color: transparent;
  border-radius: 50%;
  display: inline-block;
  box-sizing: border-box;
  animation: rotation 1s linear infinite;
}
@keyframes rotation {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

/* --- Estilos Responsivos --- */
@media (max-width: 560px) {
  /* Celular: sem caixa em volta; o conteúdo usa a largura toda da tela. */
  .anamnesis-page { background: var(--ds-surface); }
  .header-inner { padding: 10px 16px; }
  .main-content { padding: 20px 16px 40px; }
  .card { padding: 0; border: 0; border-radius: 0; box-shadow: none; background: transparent; }
  h1 { font-size: 1.5rem; }
}
@media (max-width: 768px) {
  /* ✨ Estilos responsivos para as telas de status */
  .status-wrapper {
    padding: 1rem;
    min-height: 100vh;
    background: linear-gradient(135deg, var(--ds-slate-50) 0%, var(--ds-slate-200) 100%)
  }

  .status-card {
    padding: 0;
    border-radius: 1.25rem;
    margin: 0;
  }

  .icon-wrapper {
    width: 80px;
    height: 80px;
    margin-bottom: 1.25rem;
  }

  .status-icon {
    width: 40px;
    height: 40px;
  }

  .status-title {
    font-size: 1.5rem;
  }

  .status-subtitle {
    font-size: 0.9rem;
  }

  .clinic-badge {
    font-size: 0.8rem;
    padding: 0.4rem 0.85rem;
  }

  .thank-you-box {
    padding: 1rem;
  }

  .thank-you-box p {
    font-size: 0.8rem;
  }

  .footer-text {
    font-size: 0.8rem;
  }

  /* Esconde círculos decorativos em mobile para performance */
  .decorative-circles {
    display: none;
  }
}

</style>

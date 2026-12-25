<script setup>
import { ref, onMounted, computed, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { parseApiError } from '@/utils/apiError'
import confetti from 'canvas-confetti'
import { marked } from 'marked'
import { sanitizeRecordHtml } from '@/utils/recordHtml'
import {
  CheckCircle2,
  AlertTriangle,
  Building,
  Eraser,
  Send,
  Pencil,
  Type,
  Upload
} from 'lucide-vue-next'

const route = useRoute()
const consentTermsStore = useConsentTermsStore()

const responseData = ref(null)
const submissionStatus = ref('pending') // pending, success, error
const token = route.params.token
const logoError = ref(false)

// Canvas de assinatura
const signatureCanvas = ref(null)
const isDrawing = ref(false)
const hasSignature = ref(false)
let ctx = null

// Checkboxes de aceite
const acceptedTerms = ref(false)
const identityConfirmation = ref(false)

// Métodos de assinatura
const signatureMethod = ref('draw') // 'draw', 'type', 'upload'
const typedName = ref('')
const uploadedSignature = ref(null)
const fileInput = ref(null)
const signatureError = ref('')
const submissionError = ref('')
watch([typedName, acceptedTerms, identityConfirmation], () => {
  signatureError.value = ''
  submissionError.value = ''
})
watch(signatureMethod, async () => {
  hasSignature.value = false
  signatureError.value = ''
  submissionError.value = ''
  await nextTick()
  if (signatureMethod.value === 'draw') initCanvas()
  else if (signatureMethod.value === 'type') onTypedNameInput()
  else hasSignature.value = !!uploadedSignature.value
})

// Computed
const renderedContent = computed(() => {
  if (!responseData.value?.renderedContent) return ''
  // breaks respeita quebras de linha simples. A limpeza vem antes do marcador, que é HTML nosso.
  return sanitizeRecordHtml(marked.parse(responseData.value.renderedContent, { breaks: true, gfm: true })).replace(
    /\{ ?assinatura ?\}/gi,
    '<div class="signature-placeholder" id="signature-area">Área de Assinatura</div>',
  )
})

const canSubmit = computed(() => {
  return hasSignature.value && acceptedTerms.value && identityConfirmation.value
})

// -- Lifecycle --
onMounted(async () => {
  await loadTerm()
})

// Cada motivo tem seu texto: quem abre o link precisa saber o que houve e o que fazer.
const PROBLEMS = {
  signed: { title: 'Termo já assinado', subtitle: 'Sua assinatura já foi registrada. Não é preciso assinar de novo.', hint: 'Para receber uma cópia, peça à clínica.' },
  expired: { title: 'Link expirado', subtitle: 'O prazo deste link terminou.', hint: 'Peça um novo link à clínica para assinar o termo.' },
  notFound: { title: 'Termo não encontrado', subtitle: 'Este link não abre nenhum termo.', hint: 'Confira se o link foi copiado inteiro ou peça um novo à clínica.' },
  connection: { title: 'Não foi possível abrir agora', subtitle: 'O termo não carregou.', hint: 'Confira sua conexão e tente de novo.' },
}
const problem = ref('connection')
function showProblem(status) {
  problem.value = status === 409 ? 'signed' : status === 410 || status === 403 ? 'expired' : status === 404 ? 'notFound' : 'connection'
  submissionStatus.value = 'error'
}

async function loadTerm() {
  submissionStatus.value = 'pending'
  const { success, status } = await consentTermsStore.fetchPublicTerm(token)

  if (success && consentTermsStore.publicTerm) {
    responseData.value = consentTermsStore.publicTerm
    await nextTick()
    initCanvas()
  } else {
    showProblem(status)
  }
}

// -- Canvas Functions --
let lastPoint = { x: 0, y: 0 }

function getPoint(e, canvas) {
  const rect = canvas.getBoundingClientRect()
  const clientX = e.touches ? e.touches[0].clientX : e.clientX
  const clientY = e.touches ? e.touches[0].clientY : e.clientY
  return {
    x: clientX - rect.left,
    y: clientY - rect.top
  }
}

function initCanvas() {
  const canvas = signatureCanvas.value
  if (!canvas) return

  ctx = canvas.getContext('2d')
  
  // Set canvas size (High DPI support)
  const container = canvas.parentElement
  const ratio = Math.max(window.devicePixelRatio || 1, 1)
  
  canvas.width = container.clientWidth * ratio
  canvas.height = 150 * ratio
  
  ctx.scale(ratio, ratio)

  // Style
  ctx.strokeStyle = '#1f2937'
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // Slight shadow to assist with antialiasing effect
  ctx.shadowBlur = 0.5
  ctx.shadowColor = '#1f2937'

  // Event listeners
  canvas.addEventListener('mousedown', startDrawing)
  canvas.addEventListener('mousemove', draw)
  canvas.addEventListener('mouseup', stopDrawing)
  canvas.addEventListener('mouseleave', stopDrawing)

  // Touch events
  canvas.addEventListener('touchstart', handleTouchStart, { passive: false })
  canvas.addEventListener('touchmove', handleTouchMove, { passive: false })
  canvas.addEventListener('touchend', stopDrawing)
}

function startDrawing(e) {
  signatureError.value = ''
  submissionError.value = ''
  isDrawing.value = true
  const point = getPoint(e, signatureCanvas.value)
  lastPoint = point
  
  ctx.beginPath()
  ctx.moveTo(point.x, point.y)
  ctx.lineTo(point.x, point.y)
  ctx.stroke()
}

function draw(e) {
  if (!isDrawing.value) return
  if (e.type === 'touchmove') e.preventDefault()
  
  const point = getPoint(e, signatureCanvas.value)
  
  ctx.beginPath()
  ctx.moveTo(lastPoint.x, lastPoint.y)
  ctx.lineTo(point.x, point.y)
  ctx.stroke()
  
  lastPoint = point
  hasSignature.value = true
}

function stopDrawing() {
  isDrawing.value = false
  ctx.beginPath()
}

function handleTouchStart(e) {
  e.preventDefault()
  if (e.touches.length > 1) return
  startDrawing(e)
}

function handleTouchMove(e) {
  if (!isDrawing.value) return
  e.preventDefault()
  draw(e)
}

function clearSignature() {
  signatureError.value = ''
  submissionError.value = ''
  if (signatureMethod.value === 'draw') {
    if (ctx && signatureCanvas.value) {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, signatureCanvas.value.width, signatureCanvas.value.height)
      ctx.restore()
    }
  } else if (signatureMethod.value === 'type') {
    typedName.value = ''
  } else if (signatureMethod.value === 'upload') {
    uploadedSignature.value = null
    if (fileInput.value) fileInput.value.value = ''
  }
  hasSignature.value = false
}

function handleFileUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return
  signatureError.value = ''
  submissionError.value = ''
  
  uploadedSignature.value = null
  hasSignature.value = false
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    signatureError.value = 'Selecione uma imagem PNG, JPEG ou WebP.'
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    signatureError.value = 'A imagem deve ter no máximo 5 MB. Use uma imagem menor ou desenhe sua assinatura.'
    return
  }
  
  const reader = new FileReader()
  reader.onerror = () => { signatureError.value = 'Não foi possível ler a imagem. Selecione o arquivo novamente.' }
  reader.onload = (e) => {
    uploadedSignature.value = e.target?.result
    hasSignature.value = true
  }
  reader.readAsDataURL(file)
}

function onTypedNameInput() {
  hasSignature.value = typedName.value.trim().length > 0
}

function generateTypedSignatureImage() {
  // Cria um canvas temporário para gerar imagem da assinatura digitada
  const canvas = document.createElement('canvas')
  canvas.width = 400
  canvas.height = 100
  const context = canvas.getContext('2d')
  
  context.fillStyle = '#fafafa'
  context.fillRect(0, 0, canvas.width, canvas.height)
  
  context.font = 'italic 32px "Brush Script MT", cursive'
  context.fillStyle = '#1f2937'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(typedName.value, canvas.width / 2, canvas.height / 2)
  
  return canvas.toDataURL('image/png')
}

function getSignatureData() {
  if (signatureMethod.value === 'draw') {
    if (!signatureCanvas.value) return null
    return signatureCanvas.value.toDataURL('image/png')
  } else if (signatureMethod.value === 'type') {
    return generateTypedSignatureImage()
  } else if (signatureMethod.value === 'upload') {
    return uploadedSignature.value
  }
  return null
}

// -- Submit --
async function handleSubmit() {
  if (consentTermsStore.isLoading) return
  submissionError.value = ''
  if (!canSubmit.value) {
    if (!hasSignature.value) {
      signatureError.value = 'Por favor, assine o termo no campo indicado.'
    } else if (!acceptedTerms.value || !identityConfirmation.value) {
      submissionError.value = 'Por favor, marque todas as confirmações obrigatórias.'
    }
    return
  }

  const signatureData = getSignatureData()
  if (!signatureData) {
    signatureError.value = 'Não foi possível capturar a assinatura. Assine novamente.'
    return
  }

  const payload = {
    signatureData,
    acceptedTerms: acceptedTerms.value,
    identityConfirmation: identityConfirmation.value,
    signatureMethod: signatureMethod.value
  }

  const { success, error, message } = await consentTermsStore.submitSignature(token, payload)
  if (!success) {
    // Assinado, vencido ou apagado enquanto a tela estava aberta.
    if ([404, 409, 410].includes(error?.response?.status)) return showProblem(error.response.status)
    if (parseApiError(error).fields?.signatureData) signatureError.value = message
    else submissionError.value = message
    return
  }

  if (success) {
    submissionStatus.value = 'success'
    // Aberto "neste aparelho" dentro do atendimento: avisa a tela da clínica para voltar sozinha.
    if (window.parent !== window) {
      window.parent.postMessage({ type: 'agenda:consent-signed', token }, window.location.origin)
    }
    confetti({
      particleCount: 150,
      spread: 90,
      origin: { y: 0.6 },
      zIndex: 9999,
    })
  }
}
</script>

<template>
  <div class="consent-page">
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
          <h2 class="status-title success-title">Termo Assinado!</h2>
          <p class="status-subtitle">Sua assinatura foi registrada com sucesso</p>
        </div>

        <!-- Mensagem de agradecimento -->
        <div class="thank-you-box">
          <p>Sua assinatura digital foi registrada com segurança. A clínica receberá uma cópia do termo assinado.</p>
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

    <!-- ✨ TELA DE ERRO REFINADA -->
    <div v-else-if="submissionStatus === 'error'" class="status-wrapper">
      <div class="status-card error-card">
        <!-- Elementos decorativos -->
        <div class="decorative-circles error-circles">
          <div class="circle circle-1"></div>
          <div class="circle circle-2"></div>
          <div class="circle circle-3"></div>
        </div>

        <!-- Ícone com background animado -->
        <div class="icon-wrapper error-icon-bg">
          <div class="icon-glow error-glow"></div>
          <AlertTriangle class="status-icon error-icon" :size="48" />
        </div>

        <!-- Conteúdo principal -->
        <div class="status-content">
          <h2 class="status-title error-title">{{ PROBLEMS[problem].title }}</h2>
          <p class="status-subtitle">{{ PROBLEMS[problem].subtitle }}</p>
        </div>

        <!-- Box de instrução -->
        <div class="instruction-box">
          <div class="instruction-header">
            <span class="instruction-icon">💡</span>
            <span class="instruction-label">O que fazer agora?</span>
          </div>
          <p>{{ PROBLEMS[problem].hint }}</p>
          <button v-if="problem === 'connection'" type="button" class="retry-button" @click="loadTerm">
            Tentar de novo
          </button>
        </div>

        <!-- Rodapé -->
        <div class="status-footer">
          <div class="footer-divider error-divider"></div>
          <p class="footer-text error-footer-text">
            Links de termos expiram após um período para sua segurança
          </p>
        </div>
      </div>
    </div>

    <!-- Form -->
    <template v-else-if="responseData">
      <header class="page-header">
        <div class="clinic-branding">
          <img
            v-if="responseData.clinicInfo?.logoUrl && !logoError"
            :src="responseData.clinicInfo.logoUrl"
            alt="Logo da clínica"
            class="clinic-logo"
            @error="logoError = true"
          />
          <div v-else class="clinic-logo-placeholder">
            <Building :size="24" />
          </div>
          <span class="clinic-name">{{ responseData.clinicInfo?.name }}</span>
        </div>
      </header>

      <main class="main-content">
        <div class="card">
          <!-- Patient Info -->
          <div v-if="responseData.patientInfo" class="patient-info-header">
            <div class="patient-avatar">
              {{ responseData.patientInfo.name.charAt(0) }}
            </div>
            <div class="patient-details">
              <h2 class="patient-name">{{ responseData.patientInfo.name }}</h2>
              <div class="patient-meta">
                <span>{{ responseData.patientInfo.gender }}</span>
                <span v-if="responseData.patientInfo.cpf">
                  CPF: {{ responseData.patientInfo.cpf }}.***.***-**
                </span>
              </div>
            </div>
          </div>

          <!-- Term Title -->
          <header class="form-header">
            <h1>{{ responseData.template?.name }}</h1>
            <p>Leia atentamente o termo abaixo e assine para confirmar.</p>
          </header>

          <!-- Term Content -->
          <div class="term-content" v-html="renderedContent"></div>

          <!-- Signature Area -->
          <div class="signature-section" :class="{ 'has-error': signatureError }">
            <div class="signature-header">
              <h3>Sua Assinatura</h3>
              <button @click="clearSignature" class="clear-btn" type="button">
                <Eraser :size="16" />
                Limpar
              </button>
            </div>

            <!-- Signature Method Tabs -->
            <div class="signature-tabs">
              <button 
                type="button"
                :class="['tab-btn', { active: signatureMethod === 'draw' }]"
                @click="signatureMethod = 'draw'"
              >
                <Pencil :size="16" />
                Desenhar
              </button>
              <button 
                type="button"
                :class="['tab-btn', { active: signatureMethod === 'type' }]"
                @click="signatureMethod = 'type'"
              >
                <Type :size="16" />
                Digitar Nome
              </button>
              <button 
                type="button"
                :class="['tab-btn', { active: signatureMethod === 'upload' }]"
                @click="signatureMethod = 'upload'"
              >
                <Upload :size="16" />
                Carregar
              </button>
            </div>

            <!-- Draw Method -->
            <div v-if="signatureMethod === 'draw'" class="canvas-container">
              <canvas 
                ref="signatureCanvas"
                class="signature-canvas"
              ></canvas>
              <p v-if="!hasSignature" class="canvas-hint">
                Desenhe sua assinatura aqui
              </p>
            </div>

            <!-- Type Method -->
            <div v-else-if="signatureMethod === 'type'" class="type-container">
              <input 
                v-model="typedName"
                @input="onTypedNameInput"
                type="text"
                class="typed-signature-input"
                placeholder="Digite seu nome completo"
              />
              <div v-if="typedName" class="typed-signature-preview">
                {{ typedName }}
              </div>
            </div>

            <!-- Upload Method -->
            <div v-else-if="signatureMethod === 'upload'" class="upload-container">
              <input 
                ref="fileInput"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                @change="handleFileUpload"
                class="file-input"
                id="signature-upload"
              />
              <label v-if="!uploadedSignature" for="signature-upload" class="upload-label">
                <Upload :size="32" />
                <span>Clique para carregar uma imagem de assinatura</span>
                <span class="upload-hint">PNG, JPG ou GIF</span>
              </label>
              <div v-else class="uploaded-preview">
                <img :src="uploadedSignature" alt="Assinatura carregada" />
              </div>
            </div>
          </div>

          <p v-if="signatureError" class="signature-error" role="alert">{{ signatureError }}</p>
          <!-- Confirmations -->
          <div class="confirmations">
            <div class="checkbox-item" role="checkbox" tabindex="0" :aria-checked="acceptedTerms" @click="acceptedTerms = !acceptedTerms" @keydown.space.prevent="acceptedTerms = !acceptedTerms">
              <div class="custom-checkbox" :class="{ checked: acceptedTerms }">
                <svg v-if="acceptedTerms" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </div>
              <span>Li e concordo com todos os termos descritos acima.</span>
            </div>
            <div class="checkbox-item" role="checkbox" tabindex="0" :aria-checked="identityConfirmation" @click="identityConfirmation = !identityConfirmation" @keydown.space.prevent="identityConfirmation = !identityConfirmation">
              <div class="custom-checkbox" :class="{ checked: identityConfirmation }">
                <svg v-if="identityConfirmation" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </div>
              <span>Confirmo que sou o(a) paciente identificado(a) neste documento.</span>
            </div>
          </div>

          <!-- Submit -->
          <p v-if="submissionError" class="signature-error" role="alert">{{ submissionError }}</p>
          <button 
            @click="handleSubmit" 
            class="submit-button"
            :disabled="!canSubmit || consentTermsStore.isLoading"
          >
            <Send :size="18" />
            {{ consentTermsStore.isLoading ? 'Enviando assinatura…' : 'Assinar e Enviar' }}
          </button>

          <p class="lgpd">
            Ao clicar em 'Assinar e Enviar', você concorda com o registro da sua 
            assinatura digital, incluindo data, hora e outras informações para 
            fins de autenticidade, conforme a Lei nº 13.709/2018 (LGPD).
          </p>
        </div>
      </main>
    </template>

    <!-- Loading -->
    <div v-else class="loading-state">
      <div class="spinner"></div>
      <p>Carregando termo...</p>
    </div>
  </div>
</template>

<style scoped>
.signature-error {
  color: var(--ds-red-700);
  background: var(--ds-red-50);
  padding: 12px;
  border: 1px solid var(--ds-red-200);
  border-radius: 8px;
}
.signature-section.has-error :is(canvas, input, .upload-label) {
  border-color: var(--ds-red-700);
  outline: 1px solid var(--ds-red-700);
}
.consent-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  background-color: var(--ds-slate-50);
  min-height: 100vh;
}

.page-header {
  padding: 1rem 2rem;
  width: 100%;
  background-color: var(--branco);
  border-bottom: 1px solid var(--ds-slate-200);
  display: flex;
  justify-content: center;
}

.main-content {
  padding: 2rem;
  width: 100%;
}

.card {
  background: var(--branco);
  border-radius: 1rem;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.07);
  border: 1px solid var(--ds-slate-200);
  max-width: 800px;
  width: 100%;
  margin: 0 auto;
  padding: 2.5rem 3rem;
}

.clinic-branding {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.clinic-logo {
  height: 40px;
  max-height: 40px;
  border-radius: 0.5rem;
  width: auto;
  object-fit: contain;
}

.clinic-logo-placeholder {
  width: 40px;
  height: 40px;
  background-color: var(--ds-indigo-50);
  color: var(--azul-principal);
  border-radius: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.clinic-name {
  font-weight: 600;
  font-size: 1.125rem;
  color: var(--ds-slate-700);
}

.patient-info-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 2rem;
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--ds-slate-100);
}

.patient-avatar {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background-color: var(--ds-indigo-50);
  color: var(--azul-principal);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.75rem;
  font-weight: 600;
  flex-shrink: 0;
}

.patient-name {
  font-size: 1.25rem;
  margin: 0;
  text-align: left;
}

.patient-meta {
  display: flex;
  gap: 1rem;
  color: var(--cinza-texto);
  font-size: 0.875rem;
  margin-top: 0.25rem;
}

.form-header {
  text-align: center;
  margin-bottom: 2rem;
}

.form-header h1 {
  font-size: 1.5rem;
  margin: 0 0 0.5rem 0;
}

.form-header p {
  margin: 0;
  color: var(--cinza-texto);
}

.term-content {
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1.5rem;
  line-height: 1.7;
  margin-bottom: 2rem;
}

/* Estilos para markdown renderizado */
.term-content :deep(h1) {
  font-size: 1.75rem;
  font-weight: 700;
  margin-top: 0;
  margin-bottom: 1rem;
  color: var(--ds-slate-900);
}

.term-content :deep(h2) {
  font-size: 1.5rem;
  font-weight: 600;
  margin-top: 1.5rem;
  margin-bottom: 0.75rem;
  color: var(--ds-slate-900);
}

.term-content :deep(h3) {
  font-size: 1.25rem;
  font-weight: 600;
  margin-top: 1.25rem;
  margin-bottom: 0.5rem;
  color: var(--ds-slate-900);
}

.term-content :deep(p) {
  margin-bottom: 0.75rem;
  color: var(--ds-slate-700);
}

.term-content :deep(strong) {
  font-weight: 700;
  color: var(--ds-slate-900);
}

.term-content :deep(em) {
  font-style: italic;
}

.term-content :deep(ol) {
  padding-left: 1.5rem;
  margin-bottom: 1rem;
  list-style-type: decimal;
}

.term-content :deep(ul) {
  padding-left: 1.5rem;
  margin-bottom: 1rem;
  list-style-type: disc;
}

.term-content :deep(li) {
  margin-bottom: 0.25rem;
  color: var(--ds-slate-700);
  line-height: 1.6;
}

.term-content :deep(.signature-placeholder) {
  background: var(--ds-amber-100);
  border: 2px dashed var(--ds-amber-500);
  border-radius: 0.5rem;
  padding: 1rem;
  text-align: center;
  color: var(--ds-amber-800);
  font-weight: 500;
  margin: 1rem 0;
}

.signature-section {
  margin-bottom: 1.5rem;
}

.signature-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.signature-header h3 {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}

.clear-btn {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.5rem 0.75rem;
  background: none;
  border: 1px solid var(--ds-slate-300);
  border-radius: 0.5rem;
  font-size: 0.875rem;
  color: var(--cinza-texto);
  cursor: pointer;
  transition: border-color 0.2s;
}

.clear-btn:hover {
  border-color: var(--azul-principal);
  color: var(--azul-principal);
}

.canvas-container {
  position: relative;
  border: 2px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  background: var(--ds-slate-50);
  overflow: hidden;
}

.signature-canvas {
  display: block;
  width: 100%;
  height: 150px;
  cursor: crosshair;
  touch-action: none;
}

.canvas-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: var(--ds-slate-400);
  font-size: 0.875rem;
  pointer-events: none;
  margin: 0;
}

/* Signature Method Tabs */
.signature-tabs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.tab-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--ds-slate-200);
  background: var(--ds-slate-50);
  border-radius: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--cinza-texto);
  cursor: pointer;
  transition: all 0.2s;
}

.tab-btn:hover {
  border-color: var(--azul-principal);
  color: var(--azul-principal);
}

.tab-btn.active {
  background: var(--azul-principal);
  border-color: var(--azul-principal);
  color: white;
}

/* Type Method */
.type-container {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.typed-signature-input {
  width: 100%;
  padding: 0.75rem 1rem;
  border: 2px solid var(--ds-slate-200);
  border-radius: 0.5rem;
  font-size: 1rem;
  transition: border-color 0.2s;
}

.typed-signature-input:focus {
  outline: none;
  border-color: var(--azul-principal);
}

.typed-signature-preview {
  background: var(--ds-slate-50);
  border: 2px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1.5rem;
  text-align: center;
  font-family: 'Brush Script MT', cursive;
  font-size: 2rem;
  font-style: italic;
  color: var(--ds-slate-800);
  min-height: 100px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Upload Method */
.upload-container {
  position: relative;
}

.file-input {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
}

.upload-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem;
  border: 2px dashed var(--ds-slate-300);
  border-radius: 0.75rem;
  background: var(--ds-slate-50);
  cursor: pointer;
  transition: border-color 0.2s, background-color 0.2s;
  color: var(--cinza-texto);
}

.upload-label:hover {
  border-color: var(--azul-principal);
  background: var(--ds-indigo-50);
  color: var(--azul-principal);
}

.upload-hint {
  font-size: 0.75rem;
  color: var(--ds-slate-400);
}

.uploaded-preview {
  background: var(--ds-slate-50);
  border: 2px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.uploaded-preview img {
  max-width: 100%;
  max-height: 150px;
  object-fit: contain;
}

.confirmations {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.checkbox-item {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  font-size: 0.9rem;
  cursor: pointer;
  padding: 0.75rem 1rem;
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.5rem;
  transition: border-color 0.2s, background-color 0.2s;
  user-select: none;
}

.checkbox-item:hover {
  border-color: var(--azul-principal);
  background-color: var(--ds-indigo-50);
}

.custom-checkbox {
  width: 22px;
  height: 22px;
  min-width: 22px;
  border: 2px solid var(--ds-slate-300);
  border-radius: 4px;
  background: white;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.custom-checkbox.checked {
  background: var(--azul-principal);
  border-color: var(--azul-principal);
}

.custom-checkbox svg {
  width: 14px;
  height: 14px;
  color: white;
}

.checkbox-item span {
  color: var(--ds-slate-700);
  line-height: 1.4;
}

.submit-button {
  width: 100%;
  padding: 1rem;
  border: none;
  background: var(--azul-principal);
  color: var(--branco);
  font-size: 1rem;
  font-weight: 600;
  border-radius: 0.75rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  transition: background-color 0.2s, opacity 0.2s;
}

.submit-button:hover:not(:disabled) {
  background-color: var(--azul-escuro);
}

.submit-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.lgpd {
  font-size: 0.75rem;
  color: var(--cinza-texto);
  text-align: center;
  margin-top: 1rem;
  margin-bottom: 0;
}

/* --- ✨ TELAS DE STATUS REFINADAS --- */
.retry-button {
  margin-top: 12px;
  padding: 10px 18px;
  border: 0;
  border-radius: 8px;
  background: var(--azul-principal);
  color: #fff;
  font-weight: 600;
  cursor: pointer;
}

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

.error-circles .circle-1 {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(245, 158, 11, 0) 70%);
}

.error-circles .circle-2 {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(239, 68, 68, 0) 70%);
}

.error-circles .circle-3 {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(245, 158, 11, 0) 70%);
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

.error-icon-bg {
  background: linear-gradient(135deg, var(--ds-amber-50) 0%, var(--ds-amber-100) 100%);
}

.icon-glow {
  position: absolute;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: rgba(16, 185, 129, 0.2);
  animation: pulse-glow 2s ease-in-out infinite;
}

.error-glow {
  background: rgba(245, 158, 11, 0.2);
}

.status-icon {
  position: relative;
  z-index: 1;
}

.success-icon {
  color: var(--ds-emerald-500);
}

.error-icon {
  color: var(--ds-amber-500);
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

.error-title {
  color: var(--ds-amber-800);
}

.status-subtitle {
  font-size: 1rem;
  color: var(--ds-slate-500);
  margin: 0 0 1rem;
  line-height: 1.5;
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

/* Box de instruções */
.instruction-box {
  background: linear-gradient(135deg, var(--ds-amber-50) 0%, var(--ds-amber-100) 100%);
  border-radius: 1rem;
  padding: 1.25rem;
  margin-bottom: 1.5rem;
  border: 1px solid var(--ds-amber-200);
  text-align: left;
  animation: slide-up 0.6s ease-out forwards;
  animation-delay: 0.25s;
  opacity: 0;
}

.instruction-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.instruction-icon {
  font-size: 1.25rem;
}

.instruction-label {
  font-weight: 600;
  color: var(--ds-amber-800);
  font-size: 0.9rem;
}

.instruction-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.instruction-list li {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  font-size: 0.875rem;
  color: var(--ds-amber-900);
  line-height: 1.5;
}

.list-bullet {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  background: var(--ds-amber-400);
  color: var(--ds-amber-900);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 700;
}

/* Rodapé */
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

.error-divider {
  background: linear-gradient(90deg, var(--ds-amber-500) 0%, var(--ds-amber-400) 100%);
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

.error-footer-text {
  font-size: 0.8rem;
  color: var(--ds-slate-500);
}

/* Loading */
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
  animation: spin 1s linear infinite;
}

@keyframes pop-in {
  from { transform: scale(0.5); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}

@keyframes slide-up {
  from { transform: translateY(20px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}

@keyframes float {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-15px) rotate(5deg); }
}

@keyframes pulse-glow {
  0%, 100% { transform: scale(1); opacity: 0.2; }
  50% { transform: scale(1.15); opacity: 0.4; }
}

@keyframes card-appear {
  from { transform: translateY(30px) scale(0.95); opacity: 0; }
  to { transform: translateY(0) scale(1); opacity: 1; }
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* Responsive */
@media (max-width: 768px) {
  .page-header {
    padding: 1rem;
  }

  .main-content {
    padding: 1rem;
  }

  .card {
    padding: 1.5rem 1rem;
  }

  .patient-info-header {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .patient-meta {
    justify-content: center;
    flex-wrap: wrap;
  }

  .form-header h1 {
    font-size: 1.25rem;
  }

  /* ✨ Estilos responsivos para as telas de status */
  .status-wrapper {
    padding: 1rem;
    min-height: 100vh;
    background: linear-gradient(135deg, var(--ds-slate-50) 0%, var(--ds-slate-200) 100%);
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

  .thank-you-box,
  .instruction-box {
    padding: 1rem;
  }

  .thank-you-box p {
    font-size: 0.8rem;
  }

  .instruction-list li {
    font-size: 0.8rem;
  }

  .list-bullet {
    width: 20px;
    height: 20px;
    font-size: 0.7rem;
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

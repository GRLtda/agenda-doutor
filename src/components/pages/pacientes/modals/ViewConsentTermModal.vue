<script setup>
import { ref, onMounted, computed } from 'vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { apiMessage } from '@/utils/apiError'
import { readBlobError } from '@/utils/blobError'
import { downloadConsentTermPdf, sendConsentTermPdf } from '@/api/consent-terms'
import { useToast } from 'vue-toastification'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import {
  Clock, 
  CheckCircle2, 
  MapPin, 
  Monitor, 
  Calendar,
  Download,
  Send,
} from 'lucide-vue-next'
import { marked } from 'marked'
import { sanitizeRecordHtml } from '@/utils/recordHtml'

const props = defineProps({
  patientId: { type: String, required: true },
  termId: { type: String, required: true },
})
const emit = defineEmits(['close'])

const consentTermsStore = useConsentTermsStore()
const toast = useToast()

const term = ref(null)
const isLoading = ref(true)

onMounted(async () => {
  isLoading.value = true
  const data = await consentTermsStore.fetchTermById(props.patientId, props.termId)
  if (data) {
    term.value = data
  } else {
    toast.error('Não foi possível abrir o termo agora. Confira sua conexão e tente novamente.')
    emit('close')
  }
  isLoading.value = false
})

// Configurar marked para quebras de linha (para conteúdo markdown legado)
marked.setOptions({
  breaks: true,
  gfm: true
})

// Função para detectar se o conteúdo já é HTML
function isHtml(content) {
  // Verifica se começa com tag HTML típica
  return /<[a-z][\s\S]*>/i.test(content?.trim() || '')
}

const renderedContent = computed(() => {
  if (!term.value?.renderedContent) return ''
  // Remove a tag {assinatura} do conteúdo para visualização
  const content = term.value.renderedContent.replace(/\{ ?assinatura ?\}/gi, '')
  
  // Se já é HTML (novo formato TipTap), retorna direto
  if (isHtml(content)) {
    return sanitizeRecordHtml(content)
  }
  
  // Caso contrário, processa como markdown (termos antigos)
  return sanitizeRecordHtml(marked.parse(content))
})

const isSigned = computed(() => term.value?.status === 'Assinado')

function formatDate(date) {
  if (!date) return '-'
  return new Date(date).toLocaleString('pt-BR')
}

const isDownloading = ref(false)
const isSending = ref(false)

async function handleDownloadPdf() {
  if (!isSigned.value) return
  
  isDownloading.value = true
  try {
    const response = await downloadConsentTermPdf(props.patientId, props.termId)
    const blob = new Blob([response.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `termo_${props.termId}.pdf`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
    toast.success('PDF baixado com sucesso!')
  } catch (err) {
    console.error('Erro ao baixar PDF:', err)
    toast.error(apiMessage(await readBlobError(err), 'O PDF não foi baixado. Confira sua conexão e tente de novo.'))
  } finally {
    isDownloading.value = false
  }
}

async function handleSendPdf() {
  if (!isSigned.value) return
  
  isSending.value = true
  try {
    await sendConsentTermPdf(props.patientId, props.termId)
    toast.success('PDF enviado para o paciente via WhatsApp!')
  } catch (err) {
    console.error('Erro ao enviar PDF:', err)
    toast.error(apiMessage(err, 'O PDF não foi enviado. Confira sua conexão e tente de novo.'))
  } finally {
    isSending.value = false
  }
}
</script>

<template>
  <StepDrawer
    size="lg"
    :title="isLoading ? 'Termo de consentimento' : term?.template?.name || 'Termo de consentimento'"
    :subtitle="isLoading ? '' : term?.status || ''"
    cancel-label="Fechar"
    :hide-finish="!isSigned"
    finish-label="Baixar PDF"
    :finish-icon="Download"
    :loading="isDownloading"
    @finish="handleDownloadPdf"
    @close="emit('close')"
  >
    <template v-if="isSigned" #footer-middle>
      <StepDrawerAction :icon="Send" :label="isSending ? 'Enviando…' : 'Enviar ao paciente'" short-label="Enviar" :disabled="isSending || isDownloading" @click="handleSendPdf" />
    </template>


    <!-- Carregando: skeleton com a forma do termo e da assinatura -->
    <div v-if="isLoading" class="drawer-content" role="status" aria-label="Carregando termo" aria-busy="true">
      <div class="term-content skeleton-term">
        <AppSkeleton width="55%" height="1.5rem" />
        <AppSkeleton v-for="n in 6" :key="n" :width="n % 3 === 0 ? '80%' : '100%'" height="0.875rem" />
        <AppSkeleton width="40%" height="1.25rem" />
        <AppSkeleton v-for="n in 4" :key="`b${n}`" :width="n === 4 ? '65%' : '100%'" height="0.875rem" />
      </div>
      <div class="signature-section skeleton-signature">
        <AppSkeleton width="45%" height="1.125rem" />
        <AppSkeleton height="6rem" />
        <AppSkeleton width="70%" height="0.875rem" />
        <AppSkeleton width="50%" height="0.875rem" />
      </div>
    </div>

    <!-- Content -->
    <div v-else-if="term" class="drawer-content">
      <!-- Conteúdo do Termo -->
      <div class="term-content" v-html="renderedContent"></div>

      <!-- Informações de Assinatura -->
      <div v-if="isSigned && term.signature" class="signature-section">
        <h3 class="section-title">Dados da Assinatura</h3>
        
        <div class="signature-display">
          <img 
            v-if="term.signature.imageData" 
            :src="term.signature.imageData" 
            alt="Assinatura do paciente"
            class="signature-image"
          />
        </div>

        <div class="lgpd-info">
          <div class="info-item">
            <Calendar :size="14" />
            <span><strong>Assinado em:</strong> {{ formatDate(term.signature.signedAt) }}</span>
          </div>
          <div class="info-item">
            <MapPin :size="14" />
            <span><strong>IP:</strong> {{ term.signature.ipAddress || 'N/A' }}</span>
          </div>
          <div class="info-item">
            <Monitor :size="14" />
            <span><strong>Navegador:</strong> {{ term.signature.userAgent || 'N/A' }}</span>
          </div>
          <div class="info-item" v-if="term.signature.acceptedTerms">
            <CheckCircle2 :size="14" class="check-icon" />
            <span>Aceitou os termos e condições</span>
          </div>
          <div class="info-item" v-if="term.signature.identityConfirmation">
            <CheckCircle2 :size="14" class="check-icon" />
            <span>Confirmou sua identidade</span>
          </div>
        </div>
      </div>

      <!-- Aviso de Pendente -->
      <div v-else class="pending-notice">
        <Clock :size="24" />
        <p>Este termo ainda não foi assinado pelo paciente.</p>
      </div>
    </div>

  </StepDrawer>
</template>

<style scoped>

h2 {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--preto);
  margin: 0;
}

.term-content {
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1.5rem;
  line-height: 1.7;
  margin-bottom: 1.5rem;
}

.term-content :deep(h1) {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--ds-slate-900);
  margin-bottom: 1rem;
}

.term-content :deep(h2) {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--ds-slate-900);
  margin-top: 1.5rem;
  margin-bottom: 0.75rem;
}

.term-content :deep(h3) {
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--ds-slate-900);
  margin-top: 1rem;
  margin-bottom: 0.5rem;
}

.term-content :deep(p) {
  margin-bottom: 1rem;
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

.signature-section {
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  padding: 1.5rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--preto);
  margin: 0 0 1rem 0;
}

.signature-display {
  background: var(--ds-slate-50);
  border: 1px dashed var(--ds-slate-300);
  border-radius: 0.5rem;
  padding: 1rem;
  margin-bottom: 1rem;
  display: flex;
  justify-content: center;
}

.signature-image {
  max-width: 100%;
  max-height: 150px;
  object-fit: contain;
}

.lgpd-info {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.info-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--cinza-texto);
}

.info-item .check-icon {
  color: var(--ds-emerald-500);
}

.pending-notice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2rem;
  background: var(--ds-amber-100);
  border: 1px solid var(--ds-amber-200);
  border-radius: 0.75rem;
  color: var(--ds-amber-800);
  text-align: center;
}

.pending-notice p {
  margin: 0;
  font-size: 0.875rem;
}

/* Skeleton de carregamento */
.skeleton-term,
.skeleton-signature {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
</style>

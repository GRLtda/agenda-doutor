<script setup>
import { ref, onMounted, computed } from 'vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { apiMessage } from '@/utils/apiError'
import { readBlobError } from '@/utils/blobError'
import { saveResponse } from '@/utils/saveFile'
import { downloadConsentTermPdf, sendConsentTermPdf } from '@/api/consent-terms'
import { useToast } from '@/lib/toast'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ConsentTermReader from '@/components/pages/termos/ConsentTermReader.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { termKind } from '@/utils/consentTerm'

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

const isSigned = computed(() => term.value?.status === 'Assinado')

const reading = computed(() => ({ ...term.value, kind: termKind(term.value) }))

const isDownloading = ref(false)
const isSending = ref(false)

async function handleDownloadPdf() {
  if (!isSigned.value) return
  
  isDownloading.value = true
  try {
    const response = await downloadConsentTermPdf(props.patientId, props.termId)
    saveResponse(response, 'Termo.pdf')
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
    :subtitle="term?.patient?.name || ''"
    cancel-label="Fechar"
    :hide-finish="!isSigned"
    finish-label="Baixar PDF"
    :finish-icon="stepIcon('download')"
    :loading="isDownloading"
    @finish="handleDownloadPdf"
    @close="emit('close')"
  >
    <template v-if="isSigned" #footer-middle>
      <StepDrawerAction :icon="stepIcon('send')" :label="isSending ? 'Enviando…' : 'Enviar ao paciente'" short-label="Enviar" :disabled="isSending || isDownloading" @click="handleSendPdf" />
    </template>


    <PatientPanel :title="isLoading ? 'Termo' : isSigned ? 'Termo assinado' : 'Termo sem assinatura'" flush>
      <div v-if="isLoading" class="loading" role="status" aria-label="Carregando termo" aria-busy="true">
        <AppSkeleton width="55%" height="18px" />
        <AppSkeleton v-for="n in 9" :key="n" :width="n % 3 ? '100%' : '72%'" height="14px" />
      </div>
      <div v-else-if="term" class="term"><ConsentTermReader :term="reading" :label="term.template?.name || 'Termo'" :patient-name="term.patient?.name || ''" /></div>
    </PatientPanel>
  </StepDrawer>
</template>

<style scoped>
.term { container-type: inline-size; }
.loading { display: grid; gap: var(--ds-space-3); padding: var(--ds-space-4); }
</style>

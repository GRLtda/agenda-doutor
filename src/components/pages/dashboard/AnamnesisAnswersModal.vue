<script setup>
import { computed, ref, watch } from 'vue'
import AnamnesisQuestionsRenderer from '@/views/public/AnamnesisQuestionsRenderer.vue'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { useToast } from '@/lib/toast'
import AnamnesisAnswers from '@/components/pages/anamneses/AnamnesisAnswers.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { answerRows } from '@/utils/anamnesisAnswers'

const props = defineProps({
  anamnesis: { type: Object, required: true },
  isOpen: { type: Boolean, default: false },
  isEditing: { type: Boolean, default: false },
})

const emit = defineEmits(['close', 'saved'])
const anamnesisStore = useAnamnesisStore()
const toast = useToast()

const localAnswers = ref({})
const isSaving = ref(false)
const saveError = ref('')
const resolvedTemplate = ref(null)

function getTemplateId(anamnesis) {
  return (
    anamnesis?.template?._id ||
    anamnesis?.templateId ||
    anamnesis?.template?.id ||
    anamnesis?.template?.templateId ||
    null
  )
}

// Initialize localAnswers when anamnesis changes
watch(
  () => props.anamnesis,
  async (newVal) => {
    localAnswers.value = {}
    resolvedTemplate.value = null

    if (!newVal) return

    let template = newVal.template || null
    const templateId = getTemplateId(newVal)

    if ((!template || !template.questions) && templateId) {
      template =
        anamnesisStore.templates.find((t) => t._id === templateId) ||
        (await anamnesisStore.fetchTemplateById(templateId))
    }

    if (template) {
      resolvedTemplate.value = template

      const map = {}
      
      // 1. Populate with existing answers
      if (newVal.answers) {
        newVal.answers.forEach(ans => {
          map[ans.qId] = { ...ans } // Clone
        })
      }

      // 2. Ensure all questions from template have an entry (for v-model binding)
      const initQuestions = (questions) => {
        questions.forEach(q => {
          if (!map[q.qId]) {
            // Initialize empty answer
            map[q.qId] = { 
              qId: q.qId, 
              questionTitle: q.title, 
              answer: q.questionType === 'checkbox' ? [] : '' 
            }
          }
          // Recursively init conditional questions
          if (q.conditionalQuestions) {
             q.conditionalQuestions.forEach(group => initQuestions(group.questions))
          }
        })
      }
      
      if (template.questions) {
        initQuestions(template.questions)
      }
      
      localAnswers.value = map
    }
  },
  { immediate: true, deep: true },
)

const template = computed(
  () =>
    resolvedTemplate.value ||
    props.anamnesis.template ||
    (props.anamnesis.templateName ? { name: props.anamnesis.templateName } : {}) ||
    {},
)
const patientName = computed(() => props.anamnesis.patient?.name || 'Paciente')
const answeredAt = computed(() => (props.anamnesis.updatedAt ? `Respondida em ${new Date(props.anamnesis.updatedAt).toLocaleDateString('pt-BR')}` : ''))
const rows = computed(() => answerRows(template.value.questions, props.anamnesis.answers))

async function handleSave() {
  saveError.value = ''
  if (!props.anamnesis.patient || !props.anamnesis._id) {
    saveError.value = 'Esta anamnese não está vinculada a um paciente. Feche o painel e abra a anamnese de novo.'
    return
  }

  isSaving.value = true
  
  // Só vai o que foi respondido.
  const answersArray = Object.values(localAnswers.value).filter(a => {
      return a.answer !== '' && a.answer !== null && (Array.isArray(a.answer) ? a.answer.length > 0 : true)
  })

  const payload = {
    answers: answersArray,
    status: 'Preenchido',
  }

  const result = await anamnesisStore.updateAnamnesisResponse(
    props.anamnesis.patient._id || props.anamnesis.patient, // Handle populated or ID
    props.anamnesis._id,
    payload
  )

  isSaving.value = false

  if (result.success) {
    emit('saved', result.data)
  } else {
    saveError.value =
      result.error || 'As respostas não foram salvas porque a conexão caiu. O que você preencheu continua aqui; tente de novo.'
  }
}
</script>

<template>
  <StepDrawer
    v-if="isOpen"
    size="lg"
    :title="isEditing ? 'Responder anamnese' : 'Respostas da anamnese'"
    :subtitle="`${template.name || 'Sem título'}, ${patientName}`"
    cancel-label="Fechar"
    :hide-finish="!isEditing"
    finish-label="Salvar respostas"
    :finish-icon="stepIcon('save')"
    error-title="Não foi possível salvar."
    :loading="isSaving"
    :error="saveError"
    @finish="handleSave"
    @close="$emit('close')"
  >
    <PatientPanel :title="isEditing ? 'Perguntas' : 'Respostas'" :hint="isEditing ? '' : answeredAt" :flush="!isEditing">
      <p v-if="!template.questions && (isEditing || !rows.length)" class="empty">Este modelo não tem perguntas.</p>
      <AnamnesisQuestionsRenderer v-else-if="isEditing" :questions="template.questions" :answers="localAnswers" />
      <div v-else class="answers"><AnamnesisAnswers :rows="rows" label="Respostas da anamnese" /></div>
    </PatientPanel>
  </StepDrawer>
</template>

<style scoped>
.answers { container-type: inline-size; }
.empty { margin: 0; padding: var(--ds-space-6) var(--ds-space-4); text-align: center; color: var(--ds-text-muted); }
</style>

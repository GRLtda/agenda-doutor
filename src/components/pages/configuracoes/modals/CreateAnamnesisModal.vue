<script setup>
// Montar um modelo de anamnese: perguntas, respostas possíveis e perguntas que só aparecem conforme a resposta.
import { ref, onMounted, computed } from 'vue'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { apiMessage } from '@/utils/apiError'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppButton from '@/components/global/AppButton.vue'
import { useToast } from '@/lib/toast'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import RowTool from '@/components/global/RowTool.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import AnamnesisOptions from './AnamnesisOptions.vue'

const props = defineProps({
  templateIdToEdit: { type: String, default: null },
  templateToDuplicate: { type: Object, default: null },
})
const emit = defineEmits(['close'])
const anamnesisStore = useAnamnesisStore()
const toast = useToast()

const isLoading = ref(true)
const submitError = ref('')
const isSaving = ref(false)
const drawerTitle = computed(() => {
  if (isEditMode.value) return 'Editar modelo de anamnese'
  if (props.templateToDuplicate) return 'Duplicar modelo de anamnese'
  return 'Criar novo modelo de anamnese'
})
const templateName = ref('')
const questions = ref([])
const openConditionalGroups = ref({})
const validationErrors = ref(new Set())

const isEditMode = computed(() => !!props.templateIdToEdit && !props.templateToDuplicate)

const questionTypes = [
  { value: 'text', label: 'Texto curto' },
  { value: 'long_text', label: 'Texto longo' },
  { value: 'yes_no', label: 'Sim / Não' },
  { value: 'yes_no_dontknow', label: 'Sim / Não / Não sei' },
  { value: 'single_choice', label: 'Escolher uma resposta' },
  { value: 'multiple_choice', label: 'Escolher várias respostas' },
]

const hasChoices = (question) => ['single_choice', 'multiple_choice'].includes(question.questionType)
// O aviso some assim que a pergunta é escrita.
const titleError = (question) => (validationErrors.value.has(question._tempId) && !question.title?.trim() ? 'Escreva a pergunta.' : '')
const isYesNo = (question) => ['yes_no', 'yes_no_dontknow'].includes(question.questionType)

// Trocar o tipo da pergunta mantém as condições dela; com erro, elas voltam a aparecer para poder corrigir.
const hasGroupError = (question) => (question.conditionalQuestions || []).some((group) => (group.questions || []).some(titleError))

function generateQId() {
  return 'q_' + Math.random().toString(36).substring(2, 9)
}

function validateQuestions(questionArray) {
  let isValid = true
  if (!questionArray) return true

  for (const q of questionArray) {
    if (!q.title || !q.title.trim()) {
      validationErrors.value.add(q._tempId)
      isValid = false
    }

    if (q.conditionalQuestions && q.conditionalQuestions.length > 0) {
      for (const group of q.conditionalQuestions) {
        if (group.questions && group.questions.length > 0) {
          if (!validateQuestions(group.questions)) {
            isValid = false
          }
        }
      }
    }
  }
  return isValid
}

function processLoadedQuestions(questionArray) {
  if (!questionArray || questionArray.length === 0) {
    return []
  }

  return questionArray.map((q) => {
    const newQId = props.templateToDuplicate ? generateQId() : q.qId || generateQId()

    const processedConditionalQuestions = (q.conditionalQuestions || []).map(
      (group) => {
        let processedShowWhenAnswerIs = group.showWhenAnswerIs

        if (typeof processedShowWhenAnswerIs === 'boolean') {
          processedShowWhenAnswerIs = String(processedShowWhenAnswerIs)
        } else if (
          processedShowWhenAnswerIs === null ||
          processedShowWhenAnswerIs === undefined
        ) {
          processedShowWhenAnswerIs = ''
        }

        return {
          ...group,
          showWhenAnswerIs: processedShowWhenAnswerIs,
          _tempId: Date.now() + Math.random(),
          questions: processLoadedQuestions(group.questions || []),
        }
      }
    )

    return {
      ...q,
      qId: newQId,
      _tempId: q._id || newQId,
      options: q.options || [],
      conditionalQuestions: processedConditionalQuestions,
    }
  })
}

onMounted(async () => {
  isLoading.value = true
  try {
    if (props.templateToDuplicate) {
      templateName.value = `${props.templateToDuplicate.name} (Cópia)`
      questions.value = processLoadedQuestions(props.templateToDuplicate.questions)
    } else if (isEditMode.value) {
      const templateData = await anamnesisStore.fetchTemplateById(
        props.templateIdToEdit
      )
      if (templateData) {
        templateName.value = templateData.name
        questions.value = processLoadedQuestions(templateData.questions)
      } else {
        toast.error('Não foi possível carregar o modelo para edição.')
        emit('close')
      }
    } else {
      addNewQuestion()
    }
  } catch (error) {
    console.error('Erro no onMounted do modal:', error)
    toast.error(apiMessage(error, 'O modelo não foi aberto. Confira sua conexão e tente de novo.'))
    emit('close')
  } finally {
    // Small delay to ensure smooth transition if fetch is too fast
    setTimeout(() => {
      isLoading.value = false
    }, 400)
  }
})

function addNewQuestion() {
  questions.value.push({
    _tempId: Date.now(),
    qId: generateQId(),
    title: '',
    questionType: 'text',
    options: [],
    conditionalQuestions: [],
  })
}

function removeQuestion(index) {
  questions.value.splice(index, 1)
}

function addOption(questionIndex) {
  questions.value[questionIndex].options.push('')
}

function removeOption(questionIndex, optionIndex) {
  questions.value[questionIndex].options.splice(optionIndex, 1)
}

function addConditionalQuestionGroup(questionIndex) {
  const question = questions.value[questionIndex]
  if (!question.conditionalQuestions) {
    question.conditionalQuestions = []
  }

  let defaultCondition = ''
  if (isYesNo(question)) {
    defaultCondition = 'true'
  } else if (question.questionType === 'single_choice' && question.options.length > 0) {
    defaultCondition = question.options[0]
  }

  const newGroup = {
    _tempId: Date.now(),
    showWhenAnswerIs: defaultCondition,
    questions: [],
  }

  question.conditionalQuestions.push(newGroup)

  addConditionalQuestion(questionIndex, question.conditionalQuestions.length - 1)

}

function removeConditionalQuestionGroup(questionIndex, groupIndex) {
  questions.value[questionIndex].conditionalQuestions.splice(groupIndex, 1)
}

function addConditionalQuestion(questionIndex, groupIndex) {
  const group = questions.value[questionIndex].conditionalQuestions[groupIndex]
  if (!group.questions) {
    group.questions = []
  }
  group.questions.push({
    _tempId: Date.now(),
    qId: generateQId(),
    title: '',
    questionType: 'text',
    options: [],
    conditionalQuestions: [],
  })
}

function removeConditionalQuestion(questionIndex, groupIndex, subQuestionIndex) {
  questions.value[questionIndex].conditionalQuestions[groupIndex].questions.splice(
    subQuestionIndex,
    1
  )
}

function addSubQuestionOption(questionIndex, groupIndex, subQuestionIndex) {
  const subQuestion =
    questions.value[questionIndex].conditionalQuestions[groupIndex].questions[
      subQuestionIndex
    ]
  if (!subQuestion.options) {
    subQuestion.options = []
  }
  subQuestion.options.push('')
}

function removeSubQuestionOption(
  questionIndex,
  groupIndex,
  subQuestionIndex,
  optionIndex
) {
  questions.value[questionIndex].conditionalQuestions[groupIndex].questions[
    subQuestionIndex
  ].options.splice(optionIndex, 1)
}

function toggleConditionalGroup(questionTempId) {
  openConditionalGroups.value[questionTempId] =
    !openConditionalGroups.value[questionTempId]
}

function getConditionOptions(question) {
  if (isYesNo(question)) {
    return [
      { label: 'Sim', value: 'true' },
      { label: 'Não', value: 'false' },
      ...(question.questionType === 'yes_no_dontknow' ? [{ label: 'Não sei', value: 'Não sei' }] : []),
    ]
  }
  if (question.questionType === 'single_choice') {
    return question.options.map((opt) => ({ label: opt, value: opt }))
  }
  return []
}

function cleanPayload(questionArray) {
  if (!questionArray) return []
  return questionArray.map((q) => {
    const { _tempId, ...questionData } = q

    const cleanedConditionalQuestions = (
      questionData.conditionalQuestions || []
    ).map((group) => {
      const { _tempId: groupTempId, ...groupData } = group
      return {
        ...groupData,
        questions: cleanPayload(groupData.questions || []),
      }
    })

    return {
      ...questionData,
      conditionalQuestions: cleanedConditionalQuestions,
    }
  })
}

async function handleSubmit() {
  if (isSaving.value) return
  submitError.value = ''
  validationErrors.value.clear()
  let isFormValid = true

  if (!templateName.value) {
    validationErrors.value.add('templateName')
    isFormValid = false
  }

  if (!validateQuestions(questions.value)) {
    isFormValid = false
  }

  if (!isFormValid) {
    for (const question of questions.value) if (hasGroupError(question)) openConditionalGroups.value[question._tempId] = true
    toast.error('Falta preencher os campos em vermelho.')
    return
  }

  const preparedQuestions = cleanPayload(questions.value)

  const payload = {
    name: templateName.value,
    questions: preparedQuestions,
  }

  isSaving.value = true
  try {
    if (isEditMode.value) {
      await anamnesisStore.updateTemplate(
        props.templateIdToEdit,
        payload
      )
      toast.success('Modelo atualizado com sucesso!')
    } else {
      await anamnesisStore.createTemplate(payload)
      toast.success('Modelo criado com sucesso!')
    }
    emit('close')
  } catch (error) {
    console.error('Erro ao salvar o modelo:', error)
    isSaving.value = false // no sucesso segue travado: a janela está fechando
    submitError.value = apiMessage(error, 'O modelo não foi salvo porque a conexão caiu. Suas perguntas continuam aqui; tente de novo.')
  }
}
</script>

<template>
  <StepDrawer
    size="xl"
    :title="drawerTitle"
    subtitle="Monte as perguntas que o paciente vai responder."
    :finish-label="isEditMode ? 'Salvar alterações' : 'Criar modelo'"
    :finish-icon="stepIcon('tick')"
    error-title="Não foi possível salvar."
    :loading="isSaving"
    :error="submitError"
    @finish="handleSubmit"
    @close="emit('close')"
  >
    <div v-if="isLoading" class="waiting" role="status" aria-label="Carregando modelo" aria-busy="true"><AppSkeleton height="130px" border-radius="16px" /><AppSkeleton v-for="n in 2" :key="n" height="180px" border-radius="16px" /></div>

    <template v-else>
      <PatientPanel title="Modelo">
        <FormInput v-model="templateName" label="Nome" placeholder="Ex.: Anamnese facial" required :error="validationErrors.has('templateName') && !templateName ? 'Dê um nome ao modelo.' : ''" />
      </PatientPanel>

      <PatientPanel v-for="(question, qIndex) in questions" :key="question._tempId" :title="`Pergunta ${qIndex + 1}`">
        <template #actions><RowTool icon="trash" :label="`Remover pergunta ${qIndex + 1}`" @click="removeQuestion(qIndex)" /></template>
        <div class="question">
          <div class="ask">
            <FormInput v-model="question.title" label="O que perguntar" placeholder="Ex.: Você tem alguma alergia?" :error="titleError(question)" />
            <StyledSelect v-model="question.questionType" label="Como responde" :options="questionTypes" />
          </div>
          <AnamnesisOptions v-if="hasChoices(question)" :options="question.options" @write="(index, text) => { question.options[index] = text }" @add="addOption(qIndex)" @remove="removeOption(qIndex, $event)" />

          <template v-if="isYesNo(question) || hasGroupError(question)">
            <AppButton class="toggle" size="sm" variant="outline" :aria-expanded="Boolean(openConditionalGroups[question._tempId])" @click="toggleConditionalGroup(question._tempId)">
              Perguntas conforme a resposta<template v-if="question.conditionalQuestions?.length"> ({{ question.conditionalQuestions.length }})</template>
              <AnimatedIcon class="fold" name="next" :size="16" :class="{ flip: openConditionalGroups[question._tempId] }" />
            </AppButton>

            <div v-if="openConditionalGroups[question._tempId]" class="groups">
              <section v-for="(group, gIndex) in question.conditionalQuestions" :key="group._tempId" class="group" :aria-label="`Condição ${gIndex + 1}`">
                <header>
                  <span>Se responder</span>
                  <StyledSelect v-model="group.showWhenAnswerIs" class="when" aria-label="Se responder" :options="getConditionOptions(question)" />
                  <span class="then">perguntar:</span>
                  <RowTool class="end" icon="trash" label="Remover esta condição" @click="removeConditionalQuestionGroup(qIndex, gIndex)" />
                </header>
                <div v-for="(subQuestion, sIndex) in group.questions" :key="subQuestion._tempId" class="sub">
                  <div class="sub-line">
                    <div class="ask">
                      <FormInput v-model="subQuestion.title" placeholder="Ex.: Quais alergias?" :input-attrs="{ 'aria-label': 'Pergunta' }" :error="titleError(subQuestion)" />
                      <StyledSelect v-model="subQuestion.questionType" aria-label="Como responde" :options="questionTypes" />
                    </div>
                    <RowTool icon="trash" label="Remover pergunta" @click="removeConditionalQuestion(qIndex, gIndex, sIndex)" />
                  </div>
                  <AnamnesisOptions v-if="hasChoices(subQuestion)" :options="subQuestion.options" @write="(index, text) => { subQuestion.options[index] = text }" @add="addSubQuestionOption(qIndex, gIndex, sIndex)" @remove="removeSubQuestionOption(qIndex, gIndex, sIndex, $event)" />
                </div>
                <AppButton class="toggle" size="sm" variant="outline" @click="addConditionalQuestion(qIndex, gIndex)"><AnimatedIcon name="add" :size="16" />Pergunta</AppButton>
              </section>
              <AppButton class="toggle" size="sm" variant="outline" @click="addConditionalQuestionGroup(qIndex)"><AnimatedIcon name="add" :size="16" />{{ question.conditionalQuestions?.length ? 'Outra condição' : 'Condição' }}</AppButton>
            </div>
          </template>
        </div>
      </PatientPanel>

      <AppButton variant="outline" @click="addNewQuestion"><AnimatedIcon name="add" :size="18" />Nova pergunta</AppButton>
    </template>
  </StepDrawer>
</template>

<style scoped>
.waiting, .question, .groups { display: grid; gap: var(--ds-space-4); }
.ask { display: grid; grid-template-columns: minmax(0, 1fr) 230px; align-items: start; gap: var(--ds-space-3); }
.toggle { justify-self: start; }
.fold { transform: rotate(90deg); }
.fold.flip { transform: rotate(-90deg); }
/* O traço liga as perguntas condicionais à pergunta de cima. */
.groups { padding-left: var(--ds-space-4); border-left: 2px solid var(--ds-border); }
.group { display: grid; gap: var(--ds-space-3); }
.group + .group { padding-top: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.group > header { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ds-space-2); font-size: var(--ds-font-base); font-weight: 500; }
.when { width: 130px; }
.end { margin-left: auto; }
.sub { display: grid; gap: var(--ds-space-3); }
.sub-line { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: var(--ds-space-1); }
/* A lixeira fica no meio do campo, mesmo com erro embaixo dele. */
.sub-line > :last-child { margin-top: calc((var(--ds-control-height) - 40px) / 2); }
@media (max-width: 640px) {
  .ask { grid-template-columns: minmax(0, 1fr); }
  .groups { padding-left: var(--ds-space-3); }
  .then { display: none; }
}
</style>

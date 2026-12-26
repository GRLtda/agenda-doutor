<script setup>
// Nome do planejamento facial, antes de criar o rascunho. Documentação: docs/sidebar-etapas.md
import { nextTick, onMounted, ref } from 'vue'
import FormInput from '@/components/global/FormInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'

defineProps({
  teleportTo: {
    type: [String, Object],
    default: 'body',
  },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['close', 'confirm'])

const title = ref('Planejamento Facial')
const titleInput = ref(null)

function confirm() {
  const value = title.value.trim()
  if (!value) return
  emit('confirm', value)
}

onMounted(() => {
  nextTick(() => {
    titleInput.value?.inputRef?.focus()
    titleInput.value?.inputRef?.select()
  })
})
</script>

<template>
  <StepDrawer
    size="sm"
    title="Novo planejamento facial"
    subtitle="Um nome para achar depois."
    finish-label="Criar planejamento"
    :finish-icon="stepIcon('tick')"
    :finish-disabled="!title.trim()"
    :teleport-to="teleportTo"
    :loading="loading"
    :error="error"
    error-title="O planejamento não foi criado."
    @finish="confirm"
    @close="emit('close')"
  >
    <PatientPanel title="Planejamento">
      <form @submit.prevent="confirm">
        <FormInput ref="titleInput" v-model="title" label="Nome" autocomplete="off" placeholder="Ex.: Primeira avaliação" :input-attrs="{ maxlength: 120 }" />
      </form>
    </PatientPanel>
  </StepDrawer>
</template>

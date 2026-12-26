<script setup>
// Nome e descrição de uma automação: cria uma nova ou muda uma que já existe.
import { ref, watch } from 'vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import FormInput from '@/components/global/FormInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import { useWorkflowsStore } from '@/stores/workflows'

const props = defineProps({ workflow: { type: Object, default: null } }) // sem workflow, cria
const emit = defineEmits(['close', 'created'])
const store = useWorkflowsStore()
const name = ref(props.workflow?.name || '')
const description = ref(props.workflow?.description || '')
const error = ref('')
const isSaving = ref(false)
watch(name, () => { error.value = '' })

async function save() {
  if (isSaving.value) return
  const data = { name: name.value.trim(), description: description.value.trim() }
  if (!data.name) { error.value = 'Dê um nome para a automação.'; return }
  isSaving.value = true
  try {
    if (props.workflow) await store.updateWorkflow(props.workflow._id, data)
    else emit('created', await store.createWorkflow(data))
    emit('close')
  } catch { /* o aviso já apareceu pela store */ } finally { isSaving.value = false }
}
</script>

<template>
  <StepDrawer
    :title="workflow ? 'Mudar nome e descrição' : 'Nova automação'" :subtitle="workflow ? 'Os passos continuam iguais.' : 'Dê um nome. Os passos você monta em seguida.'"
    :finish-label="workflow ? 'Salvar' : 'Criar e montar'" :error-title="workflow ? 'Não foi possível salvar.' : 'Não foi possível criar.'"
    :loading="isSaving" :finish-disabled="!name.trim()" @finish="save" @close="emit('close')"
  >
    <FormInput v-model="name" label="Nome" placeholder="Ex.: Retorno depois do procedimento" required :error="error" />
    <AppTextarea v-model="description" label="Descrição" placeholder="Para que ela serve" :rows="4" />
  </StepDrawer>
</template>

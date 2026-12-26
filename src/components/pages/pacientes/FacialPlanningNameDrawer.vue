<script setup>
import { nextTick, onMounted, ref } from 'vue'
import { FilePenLine } from 'lucide-vue-next'
import FormInput from '@/components/global/FormInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'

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
    subtitle="Defina um nome para identificar este planejamento."
    finish-label="Criar planejamento"
    :finish-icon="FilePenLine"
    :finish-disabled="!title.trim()"
    :teleport-to="teleportTo"
    :loading="loading"
    :error="error"
    error-title="O planejamento não foi criado."
    @finish="confirm"
    @close="emit('close')"
  >

    <form class="planning-name-form" @submit.prevent="confirm">
      <FormInput
        ref="titleInput"
        v-model="title"
        label="Nome do planejamento"
        autocomplete="off"
        placeholder="Ex.: Planejamento facial inicial"
        :input-attrs="{ maxlength: 120 }"
      />
      <p>Pressione Enter para criar e salvar o rascunho.</p>
    </form>

  </StepDrawer>
</template>

<style scoped>

.planning-name-form p {
  color: var(--ds-slate-500);
  font-size: 0.8rem;
}

.planning-name-form {
  display: grid;
  gap: 8px;
}

.planning-name-form p {
  margin: 0;
}

</style>

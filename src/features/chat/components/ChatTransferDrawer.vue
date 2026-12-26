<script setup>
// Transferir conversa (StepDrawer de uma etapa): busca na equipe ativa e escolhe quem vai atender.
import { computed, onMounted, ref } from 'vue'
import { useToast } from '@/lib/toast'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import ChatAvatar from './ChatAvatar.vue'
import { getEmployeesAndInvites } from '@/api/employees'
import { useChatStore } from '@/stores/chat'
import { chatErrorMessage, contactName } from '../chatFormat'

const props = defineProps({ conversation: { type: Object, required: true } })
const emit = defineEmits(['close'])
const chat = useChatStore()
const toast = useToast()

const ROLES = { owner: 'Proprietário', recepcionista: 'Recepcionista', medico: 'Médico(a)', gerente: 'Gerente' }
const people = ref([])
const loading = ref(true)
const loadError = ref('')
const selected = ref('')
const saving = ref(false)
const error = ref('')

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const { data } = await getEmployeesAndInvites()
    people.value = (data?.activeEmployees || []).map(e => ({
      id: String(e._id || e.id), name: e.name || e.email, role: ROLES[e.role] || 'Equipe', photo: e.profilePhotoUrl || '',
    }))
  } catch (err) {
    loadError.value = chatErrorMessage(err, 'Não conseguimos carregar a equipe. Tente de novo.')
  } finally {
    loading.value = false
  }
}
onMounted(load)

const currentId = computed(() => props.conversation.assignedTo?.id || null)
const canTransfer = computed(() => chat.can('chat.transfer'))
// Sem chat.transfer, quem está atendendo só pode passar adiante a própria conversa (a API valida).
const options = computed(() => people.value.filter(p => p.id !== currentId.value).map(p => ({ ...p, value: p.id, label: p.id === chat.meId ? `${p.name} (você)` : p.name, detail: p.role })))

async function finish() {
  if (!selected.value) {
    error.value = 'Escolha a pessoa que vai atender esta conversa.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    await chat.transfer(props.conversation.id, selected.value)
    const person = people.value.find(p => p.id === selected.value)
    toast.success(`Conversa transferida para ${person?.name || 'a pessoa escolhida'}.`)
    emit('close')
  } catch (err) {
    error.value = chatErrorMessage(err, 'Não conseguimos transferir a conversa. Tente de novo.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <StepDrawer
    size="md"
    title="Transferir conversa"
    :subtitle="`Escolha quem vai atender ${contactName(conversation.contact)}.`"
    finish-label="Transferir"
    :finish-icon="stepIcon('transfer')"
    :loading="saving"
    :finish-disabled="!selected"
    :error="error"
    error-title="Não foi possível transferir."
    @finish="finish"
    @close="emit('close')"
  >
    <p v-if="!canTransfer" class="note">Você pode passar esta conversa para outra pessoa porque está atendendo ela.</p>
    <PatientPanel title="Equipe" flush>
      <ChoiceList v-model="selected" class="people" :options="options" label="Pessoas da equipe" placeholder="Buscar pessoa da equipe" :loading="loading" :failure="loadError" empty="Não há outra pessoa ativa na equipe para receber a conversa." @update:model-value="error = ''" @retry="load">
        <template #before="{ option }"><ChatAvatar :name="option.name" :photo-url="option.photo" :size="36" /></template>
        <template #waiting><AppSkeleton width="36px" height="36px" border-radius="50%" /></template>
      </ChoiceList>
    </PatientPanel>
  </StepDrawer>
</template>

<style scoped>
.note { margin: 0; line-height: 1.5; color: var(--ds-text-secondary); }
.people { --choice-height: none; }
</style>

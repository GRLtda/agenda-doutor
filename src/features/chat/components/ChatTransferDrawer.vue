<script setup>
// Transferir conversa (StepDrawer de uma etapa): busca na equipe ativa e escolhe quem vai atender.
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'vue-toastification'
import { Check, Users } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppButton from '@/components/global/AppButton.vue'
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
const search = ref('')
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
const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  return people.value
    .filter(p => p.id !== currentId.value)
    // Sem chat.transfer, quem está atendendo só pode passar adiante a própria conversa (a API valida).
    .filter(p => !term || p.name.toLowerCase().includes(term) || p.role.toLowerCase().includes(term))
})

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
    :finish-icon="Users"
    :loading="saving"
    :finish-disabled="!selected"
    :error="error"
    error-title="Não foi possível transferir."
    @finish="finish"
    @close="emit('close')"
  >
    <div class="transfer">
      <p v-if="!canTransfer" class="transfer__note">Você pode passar esta conversa para outra pessoa porque está atendendo ela.</p>
      <AppSearchInput v-model="search" placeholder="Buscar pessoa da equipe" autofocus />

      <div v-if="loading" class="transfer__list" aria-busy="true">
        <div v-for="n in 4" :key="n" class="transfer__sk"><AppSkeleton width="40px" height="40px" border-radius="50%" /><AppSkeleton width="50%" height="12px" /></div>
      </div>
      <div v-else-if="loadError" class="transfer__state" role="alert">
        <p>{{ loadError }}</p>
        <AppButton variant="outline" @click="load">Tentar de novo</AppButton>
      </div>
      <p v-else-if="!filtered.length" class="transfer__state">
        {{ search ? `Ninguém da equipe com “${search}”.` : 'Não há outra pessoa ativa na equipe para receber a conversa.' }}
      </p>
      <div v-else class="transfer__list" role="radiogroup" aria-label="Pessoas da equipe">
        <button
          v-for="p in filtered"
          :key="p.id"
          type="button"
          role="radio"
          class="transfer__person"
          :class="{ 'is-selected': selected === p.id }"
          :aria-checked="selected === p.id"
          @click="selected = p.id; error = ''"
        >
          <ChatAvatar :name="p.name" :photo-url="p.photo" :size="40" />
          <span class="transfer__info">
            <strong>{{ p.name }}<template v-if="p.id === chat.meId"> (você)</template></strong>
            <span>{{ p.role }}</span>
          </span>
          <span class="transfer__check" aria-hidden="true"><Check v-if="selected === p.id" :size="16" /></span>
        </button>
      </div>
    </div>
  </StepDrawer>
</template>

<style scoped>
.transfer { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.transfer__note { margin: 0; padding: var(--ds-space-3); border-radius: var(--ds-radius-sm); background: var(--ds-surface-subtle); font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.transfer__list { display: flex; flex-direction: column; gap: var(--ds-space-2); }
.transfer__sk { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-2); }
.transfer__person { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 60px; padding: var(--ds-space-2) var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); text-align: left; font: inherit; color: var(--ds-text); cursor: pointer; transition: border-color var(--ds-duration-fast) ease, background-color var(--ds-duration-fast) ease; }
.transfer__person:hover { border-color: var(--ds-border-control-hover); }
.transfer__person:focus-visible { outline: none; box-shadow: var(--ds-ring); }
.transfer__person.is-selected { border-color: var(--ds-border-focus); background: var(--ds-surface-brand); }
.transfer__info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.transfer__info strong { font-size: var(--ds-font-base); }
.transfer__info span { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.transfer__check { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border: 1px solid var(--ds-border-control); border-radius: 50%; color: var(--branco); }
.is-selected .transfer__check { border-color: var(--azul-principal); background: var(--azul-principal); }
.transfer__state { margin: 0; padding: var(--ds-space-6) var(--ds-space-3); display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-3); text-align: center; color: var(--ds-text-muted); font-size: var(--ds-font-sm); }
.transfer__state p { margin: 0; }
</style>

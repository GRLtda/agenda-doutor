<script setup>
import { onMounted, ref, watch } from 'vue'
import { useToast } from 'vue-toastification'
import { RotateCcw } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import { getDeletedAppointments, restoreAppointment } from '@/api/appointments'
import { apiMessage } from '@/utils/apiError'

// `version` muda quando a tela exclui algo, para a lista reler.
const props = defineProps({ patientId: { type: String, required: true }, version: { type: Number, default: 0 } })
const emit = defineEmits(['restored'])
const toast = useToast()
const items = ref([])
const loadError = ref('')
const restoringId = ref(null)
const format = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

async function load() {
  loadError.value = ''
  try {
    items.value = (await getDeletedAppointments(props.patientId)).data
  } catch (error) {
    items.value = []
    loadError.value = apiMessage(error, 'Não foi possível carregar os atendimentos excluídos.')
  }
}

async function restore(item) {
  restoringId.value = item._id
  try {
    await restoreAppointment(item._id)
    toast.success('Atendimento restaurado.')
    await load()
    emit('restored')
  } catch (error) {
    toast.error(apiMessage(error, 'Não foi possível restaurar o atendimento. Tente de novo.'))
  } finally {
    restoringId.value = null
  }
}

onMounted(load)
watch(() => [props.patientId, props.version], load)
</script>

<template>
  <p v-if="loadError" class="deleted-error" role="alert">{{ loadError }}</p>
  <details v-else-if="items.length" class="deleted-appointments">
    <summary>Atendimentos excluídos ({{ items.length }})</summary>
    <ul>
      <li v-for="item in items" :key="item._id">
        <div>
          <strong>{{ format.format(new Date(item.startTime)) }}</strong>
          <span>{{ item.status }} · excluído em {{ format.format(new Date(item.deletedAt)) }}<template v-if="item.deletedBy"> por <TeamAvatar class="deleted-by" :person="{ _id: item.deletedById, name: item.deletedBy }" :size="18" /> {{ item.deletedBy }}</template></span>
        </div>
        <AppButton variant="secondary" :disabled="restoringId !== null" @click="restore(item)">
          <RotateCcw :size="14" />
          {{ restoringId === item._id ? 'Restaurando...' : 'Restaurar' }}
        </AppButton>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.deleted-by { vertical-align: middle; }
.deleted-error { margin-top: 1rem; font-size: 0.8125rem; color: var(--ds-slate-600); }
.deleted-appointments { margin-top: 1rem; font-size: 0.8125rem; color: var(--ds-slate-600); }
.deleted-appointments summary { cursor: pointer; font-weight: 500; }
.deleted-appointments ul { list-style: none; margin: 0.75rem 0 0; padding: 0; display: grid; gap: 0.5rem; }
.deleted-appointments li { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; padding: 0.625rem 0.75rem; border: 1px solid var(--ds-slate-200); border-radius: 0.5rem; }
.deleted-appointments li div { display: grid; gap: 0.125rem; }
</style>

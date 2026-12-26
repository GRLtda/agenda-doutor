<script setup>
import { onMounted, ref, watch } from 'vue'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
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
    <summary>Ver {{ items.length }} {{ items.length === 1 ? 'excluído' : 'excluídos' }}</summary>
    <ul>
      <li v-for="item in items" :key="item._id">
        <div>
          <strong>{{ format.format(new Date(item.startTime)) }}</strong>
          <span>{{ item.status }} · excluído em {{ format.format(new Date(item.deletedAt)) }}<template v-if="item.deletedBy"> por <TeamAvatar class="deleted-by" :person="{ _id: item.deletedById, name: item.deletedBy }" :size="18" /> {{ item.deletedBy }}</template></span>
        </div>
        <AppButton size="sm" variant="outline" :disabled="restoringId !== null" @click="restore(item)">
          <AnimatedIcon name="undo" :size="16" />
          {{ restoringId === item._id ? 'Restaurando...' : 'Restaurar' }}
        </AppButton>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.deleted-by { vertical-align: middle; }
.deleted-error { margin: 0; padding: var(--ds-space-3) var(--ds-space-4); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.deleted-appointments { border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
summary { display: flex; align-items: center; min-height: 44px; padding: 0 var(--ds-space-4); font-weight: 500; cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary:hover { color: var(--azul-principal); }
summary:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); padding: 10px var(--ds-space-3) 10px var(--ds-space-4); border-top: 1px solid var(--ds-border); }
li div { display: grid; gap: 2px; min-width: 0; }
li strong { font-weight: 500; color: var(--ds-text); }
</style>

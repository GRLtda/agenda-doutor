<script setup>
// Botão que pergunta "para quem?": abre a busca de pacientes (menu no computador, gaveta no celular) e devolve quem foi escolhido.
import { computed, onUnmounted, ref, Teleport, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import { searchPatients } from '@/api/patients'
import { apiMessage } from '@/utils/apiError'
import { phoneLabel } from '@/utils/patientSituation'

defineProps({ label: { type: String, required: true }, title: { type: String, default: 'Para qual paciente?' } })
const emit = defineEmits(['pick'])
const open = ref(false)
const isPhone = useMediaQuery('(max-width: 768px)')
const surface = computed(() => (isPhone.value ? BottomSheet : 'div'))

const search = ref('')
const people = ref([])
const isLoading = ref(false)
const error = ref('')
let request = 0
let timer
async function find() {
  const turn = ++request
  isLoading.value = true
  error.value = ''
  try {
    const { data } = await searchPatients(search.value.trim() || undefined)
    if (turn === request) people.value = data.data
  } catch (reason) {
    if (turn === request) { people.value = []; error.value = apiMessage(reason, 'Os pacientes não carregaram. Confira sua conexão e tente de novo.') }
  } finally { if (turn === request) isLoading.value = false }
}
watch(search, () => { clearTimeout(timer); timer = setTimeout(find, 300) })
watch(open, isOpen => { if (isOpen) { search.value = ''; find() } })
onUnmounted(() => { clearTimeout(timer); request += 1 })
function pick(patient) { open.value = false; emit('pick', patient) }
// O menu fica fora do botão: clicar no botão com ele aberto só fecha.
const trigger = ref(null)
function keepTrigger(event) { if (trigger.value?.$el.contains(event.target)) event.preventDefault() }
</script>

<template>
  <PopoverRoot :open="open && !isPhone" @update:open="open = $event">
    <PopoverAnchor as-child>
      <AppButton ref="trigger" size="sm" variant="primary" :aria-expanded="open" @click="open = !open"><AnimatedIcon name="add" :size="16" />{{ label }}</AppButton>
    </PopoverAnchor>
    <component :is="isPhone ? Teleport : PopoverPortal" to="body">
      <component
        :is="isPhone ? 'div' : PopoverContent"
        v-if="open"
        v-bind="isPhone ? {} : { align: 'end', sideOffset: 8, collisionPadding: 12, style: 'z-index: 1200; outline: none', 'aria-label': title, onInteractOutside: keepTrigger }"
      >
        <component :is="surface" v-bind="isPhone ? { title, onClose: () => (open = false) } : { class: 'menu' }">
          <div class="body">
            <p v-if="!isPhone" class="title">{{ title }}</p>
            <AppSearchInput v-model="search" placeholder="Nome ou telefone" aria-label="Buscar paciente por nome, CPF, telefone ou e-mail" />
            <div class="people" :aria-busy="isLoading">
              <ul v-if="isLoading" aria-hidden="true"><li v-for="n in 5" :key="n" class="waiting"><AppSkeleton width="36px" height="36px" border-radius="50%" /><AppSkeleton :width="n % 2 ? '55%' : '42%'" height="14px" /></li></ul>
              <p v-else-if="error" class="state" role="alert">{{ error }}</p>
              <p v-else-if="!people.length" class="state">{{ search.trim() ? `Ninguém com “${search.trim()}”.` : 'Nenhum paciente cadastrado ainda.' }}</p>
              <ul v-else>
                <li v-for="patient in people" :key="patient._id">
                  <PatientSplitRow :title="patient.name" :detail="phoneLabel(patient) || 'Sem telefone'" @click="pick(patient)"><template #before><PatientInitials :name="patient.name" :size="36" /></template></PatientSplitRow>
                </li>
              </ul>
            </div>
          </div>
        </component>
      </component>
    </component>
  </PopoverRoot>
</template>

<style scoped>
.menu { width: 360px; max-width: calc(100vw - 24px); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); animation: menu-in var(--ds-duration-fast) var(--ds-ease-out); }
@keyframes menu-in { from { opacity: 0; transform: translateY(-4px) scale(.98); } }
.body { display: grid; gap: var(--ds-space-3); font-family: var(--fonte-principal); font-size: var(--ds-font-base); color: var(--ds-text); }
ul, p { margin: 0; padding: 0; list-style: none; }
.title { font-weight: 600; }
/* Altura fixa: o menu não pula enquanto a pessoa digita. */
.people { height: 318px; overflow-y: auto; overscroll-behavior: contain; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); }
li + li { border-top: 1px solid var(--ds-border); }
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 62px; padding: 0 var(--ds-space-4); }
.state { padding: var(--ds-space-8, 2rem) var(--ds-space-4); line-height: 1.5; text-align: center; color: var(--ds-text-muted); }
@media (max-width: 768px) { .people { height: 46vh; } }
@media (prefers-reduced-motion: reduce) { .menu { animation: none; } }
</style>

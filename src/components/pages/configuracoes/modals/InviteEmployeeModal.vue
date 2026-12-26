<script setup>
// Convite para a equipe: e-mail e cargo; depois, o link para mandar. Documentação: docs/equipe.md
import { ref, onMounted, computed } from 'vue'
import { useEmployeesStore } from '@/stores/employees'
import { usePlanAccess } from '@/composables/usePlanAccess'
import { useUnsavedSettings } from '@/composables/useSettingsWindow'
import { useToast } from '@/lib/toast'
import FormInput from '@/components/global/FormInput.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import StepLinkCard from '@/components/global/StepLinkCard.vue'
import SummaryRows from '@/components/global/SummaryRows.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import StepSuccess from '@/components/global/StepSuccess.vue'
import { stepIcon } from '@/components/global/stepIcon'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import { fetchRoles } from '@/api/permissions'

const emit = defineEmits(['close'])
const employeesStore = useEmployeesStore()
const { currentPlan } = usePlanAccess()
const toast = useToast()

const email = ref('')
const role = ref('recepcionista')
// Cargos da clínica (inclui personalizados). Sem acesso à lista, usa os modelos.
const clinicRoles = ref([])
const roleError = ref('')
const validationError = ref(null)
const generatedLink = ref(null)
const linkCopied = ref(false)
const canShare = ref(false)
const suggestedRole = ref(role.value)
useUnsavedSettings(() => !generatedLink.value && (Boolean(email.value.trim()) || role.value !== suggestedRole.value))

const roleOptions = computed(() => {
  if (clinicRoles.value.length) {
    return clinicRoles.value
      .filter((r) => !r.isProtected && !(currentPlan.value === 'basic' && r.baseRole === 'medico'))
      .map((r) => ({ value: r._id, label: r.name, detail: r.description || '' }))
  }
  const options = [
    { value: 'recepcionista', label: 'Recepcionista' },
    { value: 'medico', label: 'Médico' },
    { value: 'gerente', label: 'Gerente' },
  ]

  if (currentPlan.value === 'basic') {
    return options.filter((opt) => opt.value !== 'medico')
  }

  return options
})

onMounted(async () => {
  if (typeof navigator !== 'undefined' && navigator.share) {
    canShare.value = true
  }
  try {
    clinicRoles.value = await fetchRoles()
    const recep = clinicRoles.value.find((r) => r.systemKey === 'recepcionista') || clinicRoles.value.find((r) => !r.isProtected)
    if (recep) role.value = suggestedRole.value = recep._id
  } catch {
    clinicRoles.value = []
  }
})

const expirationDate = computed(() => {
  const date = new Date()
  date.setDate(date.getDate() + 7)
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
})

const formattedRole = computed(() => {
  const selected = roleOptions.value.find((r) => r.value === role.value)
  return selected ? selected.label : role.value
})

const summary = computed(() => [
  { key: 'email', label: 'Enviado para', value: email.value },
  { key: 'cargo', label: 'Cargo', value: formattedRole.value },
  { key: 'validade', label: 'Vale até', value: expirationDate.value },
])

function validateEmail(email) {
  const re =
    /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
  return re.test(String(email).toLowerCase())
}

async function handleInvite() {
  validationError.value = null
  if (!email.value || !validateEmail(email.value)) {
    validationError.value = 'Por favor, insira um e-mail válido.'
    return
  }

  roleError.value = ''
  const usingClinicRoles = clinicRoles.value.length > 0
  const { success, data, error } = await employeesStore.inviteEmployee(
    usingClinicRoles ? { email: email.value, roleId: role.value } : { email: email.value, role: role.value },
  )

  // Tenta extrair o token de diferentes locais para garantir compatibilidade
  const token = data?.invitation?.token || data?.invitationToken || data?.token

  if (success && token) {
    const origin = window.location.origin
    generatedLink.value = `${origin}/e/${token}`
  } else {
    console.error('Erro ao criar convite: ', { success, data, error })
    // Erro de cargo (ex.: cargo com acesso maior que o seu) vai no campo de cargo.
    if (/cargo|acesso/i.test(error || '') && !/e-mail/i.test(error || '')) roleError.value = error
    else validationError.value =
      error || 'O convite não foi criado porque o link de acesso não foi gerado. Tente de novo em instantes.'
  }
}

function markLinkAsCopied() {
  linkCopied.value = true
  setTimeout(() => (linkCopied.value = false), 1800)
  toast.info('Link copiado!')
}

function copyLink() {
  if (!generatedLink.value) return

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(generatedLink.value)
      .then(markLinkAsCopied)
      .catch((err) => {
        console.error('Erro ao copiar o link com Clipboard API:', err)
        toast.error('Não foi possível copiar o link porque o navegador não permitiu. Selecione o link no campo e copie manualmente.')
      })
  } else {
    // Fallback for browsers that do not support Clipboard API
    const textarea = document.createElement('textarea')
    textarea.value = generatedLink.value
    textarea.style.position = 'fixed' // Avoid scrolling to bottom
    textarea.style.opacity = '0' // Hide it
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    try {
      document.execCommand('copy')
      markLinkAsCopied()
    } catch (err) {
      console.error('Erro ao copiar o link com execCommand:', err)
      toast.error('Não foi possível copiar o link porque o navegador não permitiu. Selecione o link no campo e copie manualmente.')
    } finally {
      document.body.removeChild(textarea)
    }
  }
}

async function shareLink() {
  if (!generatedLink.value) return
  try {
    await navigator.share({
      title: 'Convite para a Clínica',
      text: `Olá! Você foi convidado como ${formattedRole.value}. Abra o link para criar sua conta ou, se já tiver uma, entrar e aceitar.`,
      url: generatedLink.value,
    })
  } catch (err) {
    console.error('Erro ao compartilhar:', err)
  }
}
</script>

<template>
  <StepDrawer
    size="lg"
    :title="generatedLink ? 'Convite criado' : 'Convidar novo membro'"
    :subtitle="generatedLink ? 'O link de acesso está pronto.' : 'A pessoa recebe um link para entrar na clínica.'"
    :cancel-label="generatedLink ? 'Fechar' : 'Cancelar'"
    :finish-label="generatedLink ? (linkCopied ? 'Copiado' : 'Copiar link') : 'Gerar convite'"
    :finish-icon="stepIcon(generatedLink ? (linkCopied ? 'tick' : 'copy') : 'mail')"
    :loading="employeesStore.isLoading"
    :success="!!generatedLink"
    @finish="generatedLink ? copyLink() : handleInvite()"
    @close="$emit('close')"
  >
    <template v-if="generatedLink && canShare" #footer-middle>
      <StepDrawerAction :icon="stepIcon('send')" label="Compartilhar" @click="shareLink" />
    </template>

    <Transition name="ds-step" mode="out-in">
      <div v-if="!generatedLink" key="form" class="step">
        <PatientPanel title="Quem vai entrar">
          <FormInput v-model="email" label="E-mail" type="email" placeholder="email@exemplo.com" :error="validationError || ''" @update:model-value="validationError = null" />
        </PatientPanel>
        <PatientPanel title="Cargo" hint="define o que a pessoa vê e faz" flush>
          <ChoiceList v-model="role" class="roles" :options="roleOptions" :search-from="10" label="Cargo do membro" placeholder="Buscar cargo" :error="roleError" @update:model-value="roleError = ''" />
        </PatientPanel>
      </div>

      <div v-else key="done" class="step">
        <StepSuccess title="Convite criado com sucesso" text="Também enviamos por e-mail. Se preferir, mande o link: a pessoa cria a conta ou entra com a que já tem." label="Convite criado com sucesso" />
        <PatientPanel title="Convite" flush><SummaryRows class="details-card" :rows="summary" /></PatientPanel>
        <StepLinkCard label="Link de acesso" input-label="Link de acesso do convite" :link="generatedLink" :copied="linkCopied" hint="O link vale por 7 dias." @copy="copyLink" />
      </div>
    </Transition>
  </StepDrawer>
</template>

<style scoped>
.step { display: grid; gap: var(--ds-space-4); }
.roles { --choice-height: none; }
</style>

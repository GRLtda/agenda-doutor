<script setup>
// Identidade: logo, nome e CNPJ aparecem para toda a equipe; alterar exige `configuracoes.geral`.
import { computed, onBeforeUnmount, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import SettingsRow from '@/components/pages/configuracoes/SettingsRow.vue'
import SettingsSaveBar from '@/components/pages/configuracoes/SettingsSaveBar.vue'
import SettingsWaiting from '@/components/pages/configuracoes/SettingsWaiting.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useClinicForm } from '@/composables/useClinicForm'
import { formatCNPJ } from '@/directives/cnpj-mask.js'
import { useToast } from '@/lib/toast'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'
import { usePermissionsStore } from '@/stores/permissions'
import { parseApiError } from '@/utils/apiError'

const auth = useAuthStore()
const clinics = useClinicStore()
const toast = useToast()
const permissions = usePermissionsStore()
const canEdit = computed(() => permissions.can('configuracoes.geral'))
// A logo nova aparece na hora e só sobe ao salvar.
const picker = ref(null)
const newLogo = ref(null) // { file, url }
const logo = computed(() => newLogo.value?.url || auth.user?.clinic?.logoUrl || '')
function dropLogo() { if (newLogo.value) URL.revokeObjectURL(newLogo.value.url); newLogo.value = null }
function pickLogo({ target }) {
  const [file] = target.files
  target.value = ''
  if (!file) return
  dropLogo()
  newLogo.value = { file, url: URL.createObjectURL(file) }
}
onBeforeUnmount(dropLogo)
// Só a identidade vai para a API: horários e regras têm partes e permissões próprias.
const { form, isDirty, isSaving, save, discard } = useClinicForm({
  // A API guarda o CNPJ só com números; sem a máscara aqui, abrir a tela já contaria como mudança.
  read: clinic => ({ name: clinic.name ?? '', cnpj: formatCNPJ(clinic.cnpj), marketingName: clinic.marketingName ?? '', responsibleName: clinic.responsibleName ?? '' }),
  alsoChanged: () => Boolean(newLogo.value),
  saved: 'Informações da clínica salvas.',
  failed: 'As informações da clínica não foram salvas. Tente de novo.',
})

const isSending = ref(false)
async function submit() {
  if (!canEdit.value || isSending.value) return
  isSending.value = true
  if (newLogo.value) {
    const data = new FormData()
    data.append('image', newLogo.value.file)
    const { success, error } = await clinics.uploadLogo(data)
    if (!success) {
      toast.error(parseApiError(error).message || 'A logo não foi enviada. Nenhuma mudança foi salva.')
      isSending.value = false
      return
    }
    dropLogo()
  }
  await save()
  isSending.value = false
}
function cancel() { discard(); dropLogo() }
</script>

<template>
  <form v-if="form" class="identity" @submit.prevent="submit">
    <PatientPanel title="Clínica" flush>
      <div class="logo">
        <span class="picture"><img v-if="logo" :src="logo" alt="Logo da clínica" /><AnimatedIcon v-else name="clinic" :size="32" /></span>
        <div><strong>{{ form.name || 'Sua clínica' }}</strong><small v-if="canEdit">Logo em JPG, PNG ou WebP, até 5 MB</small></div>
        <template v-if="canEdit">
          <input ref="picker" type="file" accept="image/png, image/jpeg, image/webp" hidden @change="pickLogo" />
          <AppButton type="button" size="sm" variant="outline" :disabled="isSending" @click="picker.click()"><AnimatedIcon name="addPhoto" :size="16" />{{ logo ? 'Alterar logo' : 'Enviar logo' }}</AppButton>
        </template>
      </div>
      <template v-if="canEdit">
        <SettingsRow label="Nome da clínica" required field><FormInput v-model="form.name" placeholder="Nome da clínica" :input-attrs="{ 'aria-label': 'Nome da clínica' }" /></SettingsRow>
        <SettingsRow label="CNPJ" required field><FormInput v-model="form.cnpj" placeholder="00.000.000/0000-00" cnpj-mask :input-attrs="{ 'aria-label': 'CNPJ', inputmode: 'numeric' }" /></SettingsRow>
      </template>
      <SettingsRow v-else label="CNPJ">{{ form.cnpj || 'Não informado' }}</SettingsRow>
      <SettingsRow v-if="permissions.can('configuracoes.unidades')" label="Endereços de atendimento">
        <AppButton size="sm" variant="outline" :to="{ query: { ...$route.query, tab: 'unidades' } }">Ver endereços</AppButton>
      </SettingsRow>
    </PatientPanel>
    <SettingsSaveBar v-if="canEdit" :is-dirty="isDirty" :is-saving="isSending || isSaving" @cancel="cancel" />
  </form>
  <SettingsWaiting v-else :rows="3" />
</template>

<style scoped>
.identity { flex: 1 0 auto; display: flex; flex-direction: column; gap: var(--ds-space-4); }
.logo { display: flex; align-items: center; gap: var(--ds-space-4); padding: var(--ds-space-4); border-bottom: 1px solid var(--ds-border); }
.logo > div { flex: 1; min-width: 0; }
.picture { display: grid; flex: none; place-items: center; overflow: hidden; width: 80px; height: 80px; border: 1px solid var(--ds-border); border-radius: 18px; color: var(--ds-text-subtle); }
img { width: 100%; height: 100%; object-fit: contain; }
strong { display: block; overflow-wrap: anywhere; font-size: var(--ds-font-lg); font-weight: 600; }
small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
@container (max-width: 620px) { .logo { flex-wrap: wrap; } .logo > :last-child:not(div) { width: 100%; } }
</style>

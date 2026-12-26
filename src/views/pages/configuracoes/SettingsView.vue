<script setup>
// Configurações da clínica, em janela (`?settings=1&tab=...`). Documentação: docs/configuracoes.md
import { computed, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import SettingsShell from '@/components/pages/configuracoes/SettingsShell.vue'
import { provideSettingsWindow } from '@/composables/useSettingsWindow'
import { useFeatureNoticesStore } from '@/stores/featureNotices'
import { usePermissionsStore } from '@/stores/permissions'
import AnamnesisTemplates from './tabs/AnamnesisTemplates.vue'
import AuditLog from './tabs/AuditLog.vue'
import ClinicConfigSettings from './tabs/ClinicConfigSettings.vue'
import ConsentTermsTemplates from './tabs/ConsentTermsTemplates.vue'
import EmployeesSettings from './tabs/EmployeesSettings.vue'
import GeneralSettings from './tabs/GeneralSettings.vue'
import RolesSettings from './tabs/RolesSettings.vue'
import UnitsSettings from './tabs/UnitsSettings.vue'
import WorkingHoursSettings from './tabs/WorkingHoursSettings.vue'

const emit = defineEmits(['close'])
const route = useRoute()
const router = useRouter()
const permissions = usePermissionsStore()
const notices = useFeatureNoticesStore()
const isPhone = useMediaQuery('(max-width: 768px)')

// `notice` liga a parte a um aviso de novidade: tag "Novo" até a pessoa abrir (docs/avisos-funcionalidades.md).
// Cada parte exige uma permissão; sem ela a parte nem aparece (docs/permissoes.md).
// A Identidade é de todos (nome, logo e CNPJ); quem não tem `configuracoes.geral` só lê.
const allTabs = [
  { value: 'identidade', group: 'Clínica', label: 'Identidade da clínica', description: 'Como a clínica aparece no sistema e nos documentos.', icon: 'clinic', component: GeneralSettings },
  { value: 'unidades', group: 'Clínica', permission: 'configuracoes.unidades', label: 'Endereços', description: 'Onde a clínica atende.', icon: 'place', component: UnitsSettings },
  { value: 'horario', group: 'Clínica', permission: 'configuracoes.horarios', label: 'Horário de funcionamento', description: 'Os dias e as horas em que a agenda abre.', icon: 'clock', component: WorkingHoursSettings },
  { value: 'configuracoes', group: 'Clínica', permission: 'configuracoes.geral', label: 'Regras da agenda', description: 'O que acontece com cancelamentos e atrasos.', icon: 'sliders', component: ClinicConfigSettings },
  { value: 'anamnese', group: 'Modelos', permission: 'configuracoes.modelos', label: 'Modelos de anamnese', description: 'As perguntas que o paciente responde.', icon: 'anamnesis', component: AnamnesisTemplates },
  { value: 'termos', group: 'Modelos', permission: 'configuracoes.modelos', label: 'Termos de consentimento', description: 'Os textos que o paciente assina.', icon: 'signature', component: ConsentTermsTemplates },
  { value: 'funcionarios', group: 'Equipe', permission: 'equipe.view', label: 'Membros da equipe', description: 'Quem tem acesso à clínica.', icon: 'people', component: EmployeesSettings },
  { value: 'cargos', group: 'Equipe', permission: 'equipe.view', notice: 'cargos-permissoes', label: 'Cargos e permissões', description: 'O que cada cargo vê e faz.', icon: 'access', component: RolesSettings },
  { value: 'auditoria', group: 'Equipe', permission: 'auditoria.view', label: 'Histórico de atividades', description: 'Quem fez o quê, e quando.', icon: 'history', component: AuditLog },
]
const tabs = computed(() => allTabs
  .filter(tab => !tab.permission || permissions.can(tab.permission))
  .map(tab => ({ ...tab, isNew: Boolean(tab.notice) && notices.isNew(tab.notice) })))

// O endereço manda: a parte aberta vem de `tab`. Sem ela (ou sem permissão), a primeira no computador e a lista no celular.
const asked = computed(() => tabs.value.find(({ value }) => value === [route.query.tab].flat()[0]))
const current = computed(() => asked.value || tabs.value[0])
const isMenu = computed(() => isPhone.value && !asked.value)

// Abriu a parte da novidade por qualquer caminho: a tag e o balão somem.
watch(() => (current.value?.isNew && !isMenu.value ? current.value.notice : null), notice => { if (notice) void notices.open(notice) }, { immediate: true })

const { isDirty, level } = provideSettingsWindow()

// No celular a parte aberta conta como uma tela: o voltar do aparelho leva para a lista.
let cameFromMenu = false
watch(isMenu, value => { if (value) cameFromMenu = false })
function select(tab) {
  const to = { query: { ...route.query, tab } }
  if (!isPhone.value) return router.replace(to)
  cameFromMenu = true
  return router.push(to)
}
async function goBack() {
  if (level.value) { if (await canLeave()) level.value?.back(); return }
  if (cameFromMenu) router.back()
  else router.replace({ query: { ...route.query, tab: undefined } })
}

// Com mudança sem salvar, qualquer saída pergunta antes: outra parte, fechar, voltar ou outro endereço.
const answer = shallowRef(null)
function canLeave() {
  if (!isDirty.value) return true
  answer.value?.(false)
  return new Promise(resolve => { answer.value = resolve })
}
function reply(value) { const resolve = answer.value; answer.value = null; resolve?.(value) }
async function guard(to, from) {
  if (to.path === from.path && to.query.settings === from.query.settings && to.query.tab === from.query.tab) return true
  if (!await canLeave()) return false
  if (isPhone.value && level.value && to.query.settings) { level.value.back(); return false }
  return true
}
onBeforeRouteUpdate(guard)
onBeforeRouteLeave(guard)
</script>

<template>
  <SettingsShell :tabs="tabs" :current="current" :is-phone="isPhone" :is-menu="isMenu" :back="level?.label" :has-level="Boolean(level)" @close="emit('close')" @back="goBack" @select="select">
    <component :is="current.component" v-if="current" :key="current.value" />
  </SettingsShell>
  <AppConfirmDialog :model-value="Boolean(answer)" title="Sair sem salvar?" description="O que você mudou aqui será perdido." confirm-label="Sair sem salvar" cancel-label="Continuar aqui" @update:model-value="reply(false)" @confirm="reply(true)" />
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Building,
  MapPin,
  Clock,
  FileSignature,
  FileText,
  History,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-vue-next'
import OptionsModalShell from '@/components/global/OptionsModalShell.vue'
import { usePermissionsStore } from '@/stores/permissions'
import { useFeatureNoticesStore } from '@/stores/featureNotices'
import UnitsSettings from '@/views/pages/configuracoes/tabs/UnitsSettings.vue'
import GeneralSettings from '@/views/pages/configuracoes/tabs/GeneralSettings.vue'
import WorkingHoursSettings from '@/views/pages/configuracoes/tabs/WorkingHoursSettings.vue'
import AnamnesisTemplates from '@/views/pages/configuracoes/tabs/AnamnesisTemplates.vue'
import ConsentTermsTemplates from '@/views/pages/configuracoes/tabs/ConsentTermsTemplates.vue'
import EmployeesSettings from '@/views/pages/configuracoes/tabs/EmployeesSettings.vue'
import RolesSettings from '@/views/pages/configuracoes/tabs/RolesSettings.vue'
import AuditLog from '@/views/pages/configuracoes/tabs/AuditLog.vue'
import ClinicConfigSettings from '@/views/pages/configuracoes/tabs/ClinicConfigSettings.vue'

const emit = defineEmits(['close'])
const route = useRoute()
const router = useRouter()
const permissionsStore = usePermissionsStore()
const featureNotices = useFeatureNoticesStore()
const activeTab = ref('identidade')
const MOBILE_BREAKPOINT = 1024

// `notice` liga a aba a um aviso de novidade: tag "Novo" até a pessoa abrir (docs/avisos-funcionalidades.md).
// Cada aba exige uma permissão; sem ela a aba nem aparece (docs/permissoes.md).
// A Identidade é de todos (nome, logo e CNPJ); quem não tem `configuracoes.geral` só lê.
const allTabs = [
  {
    value: 'identidade',
    label: 'Identidade da Clínica',
    description: 'Dados básicos da clínica e marca visual.',
    icon: Building,
    component: GeneralSettings,
  },
  { value: 'unidades', permission: 'configuracoes.unidades', label: 'Endereços', description: 'Endereços e local padrão dos agendamentos.', icon: MapPin, component: UnitsSettings },
  {
    value: 'configuracoes', permission: 'configuracoes.geral',
    label: 'Configurações',
    description: 'Preferências gerais e regras de operação.',
    icon: Settings,
    component: ClinicConfigSettings,
  },
  {
    value: 'horario', permission: 'configuracoes.horarios',
    label: 'Horário de Funcionamento',
    description: 'Defina os horários de atendimento.',
    icon: Clock,
    component: WorkingHoursSettings,
  },
  {
    value: 'anamnese', permission: 'configuracoes.modelos',
    label: 'Modelos de Anamnese',
    description: 'Crie e organize modelos para consultas.',
    icon: FileText,
    component: AnamnesisTemplates,
  },
  {
    value: 'termos', permission: 'configuracoes.modelos',
    label: 'Termos de Consentimento',
    description: 'Gerencie os termos assinados por pacientes.',
    icon: FileSignature,
    component: ConsentTermsTemplates,
  },
  {
    value: 'funcionarios', permission: 'equipe.view',
    label: 'Membros da Equipe',
    description: 'Acessos, papéis e convites da equipe.',
    icon: Users,
    component: EmployeesSettings,
  },
  {
    value: 'cargos', permission: 'equipe.view',
    notice: 'cargos-permissoes',
    label: 'Cargos e Permissões',
    description: 'O que cada cargo vê e faz no sistema.',
    icon: ShieldCheck,
    component: RolesSettings,
  },
  {
    value: 'auditoria', permission: 'auditoria.view',
    label: 'Histórico de Atividades',
    description: 'Registro de alterações importantes no sistema.',
    icon: History,
    component: AuditLog,
  },
]

const getIsMobileViewport = () => {
  if (typeof window === 'undefined') return false
  return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`).matches
}

const isMobile = ref(getIsMobileViewport())
const mobileStage = ref('menu')
let mobileMediaQuery = null
let mobileMediaListener = null
let previousBodyOverflow = ''
let previousHtmlOverflow = ''

const tabs = computed(() => allTabs
  .filter((tab) => !tab.permission || permissionsStore.can(tab.permission))
  .map((tab) => ({ ...tab, isNew: Boolean(tab.notice) && featureNotices.isNew(tab.notice) })))
const isValidTab = (value) => tabs.value.some((tab) => tab.value === value)

const normalizeTabQuery = (value) => {
  const normalized = Array.isArray(value) ? value[0] : value
  return isValidTab(normalized) ? normalized : null
}

// Se a aba ativa deixou de ser permitida (ou nunca foi), cai na primeira permitida.
watch(tabs, (list) => {
  if (!list.some((tab) => tab.value === activeTab.value) && list[0]) activeTab.value = list[0].value
}, { immediate: true })

const currentTab = computed(() => tabs.value.find((tab) => tab.value === activeTab.value) || tabs.value[0] || null)

// Abriu a aba da novidade por qualquer caminho: a tag e o balão somem.
watch(
  () => (currentTab.value?.isNew && (!isMobile.value || mobileStage.value === 'detail') ? currentTab.value.notice : null),
  (notice) => { if (notice) void featureNotices.open(notice) },
  { immediate: true }
)

const syncMobileStage = (isMobileViewport) => {
  isMobile.value = isMobileViewport
  mobileStage.value = isMobileViewport && !route.query.tab ? 'menu' : 'detail'
}

const openTab = (value, options = {}) => {
  const { mobileFromMenu = false } = options
  if (!isValidTab(value)) return

  activeTab.value = value
  router.replace({ query: { ...route.query, tab: value } })

  if (isMobile.value && mobileFromMenu) {
    mobileStage.value = 'detail'
  }
}

const handleBackToMenu = () => {
  mobileStage.value = 'menu'
  router.replace({ query: { ...route.query, tab: undefined } })
}

const closeSettingsModal = () => {
  router.replace({
    query: {
      ...route.query,
      settings: undefined,
      tab: undefined,
    },
  })
  emit('close')
}

const handleMobileBack = () => {
  if (mobileStage.value === 'detail') {
    handleBackToMenu()
    return
  }

  closeSettingsModal()
}

const lockBackgroundScroll = () => {
  if (typeof window === 'undefined') return
  previousBodyOverflow = document.body.style.overflow
  previousHtmlOverflow = document.documentElement.style.overflow
  document.body.style.overflow = 'hidden'
  document.documentElement.style.overflow = 'hidden'
}

const unlockBackgroundScroll = () => {
  if (typeof window === 'undefined') return
  document.body.style.overflow = previousBodyOverflow
  document.documentElement.style.overflow = previousHtmlOverflow
}

onMounted(() => {
  lockBackgroundScroll()

  const queryTab = normalizeTabQuery(route.query.tab)
  if (queryTab) {
    activeTab.value = queryTab
  }

  mobileMediaQuery = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`)
  mobileMediaListener = (event) => syncMobileStage(event.matches)
  syncMobileStage(mobileMediaQuery.matches)
  mobileMediaQuery.addEventListener('change', mobileMediaListener)
})

onBeforeUnmount(() => {
  unlockBackgroundScroll()
  if (mobileMediaQuery && mobileMediaListener) {
    mobileMediaQuery.removeEventListener('change', mobileMediaListener)
  }
})

watch(
  () => route.query.tab,
  (value) => {
    const queryTab = normalizeTabQuery(value)

    if (queryTab) {
      activeTab.value = queryTab
      if (isMobile.value) {
        mobileStage.value = 'detail'
      }
      return
    }

    if (isMobile.value) {
      mobileStage.value = 'menu'
    }
  }
)
</script>

<template>
  <OptionsModalShell
    :tabs="tabs"
    :active-tab="activeTab"
    :is-mobile="isMobile"
    :mobile-stage="mobileStage"
    title="Configurações"
    sidebar-description="Ajustes da clínica em um painel central."
    close-label="Fechar configurações"
    :overlay-opacity="0.527"
    :active-icon-only="true"
    :show-sliding-indicator="true"
    :show-tab-actions="true"
    @close="closeSettingsModal"
    @mobile-back="handleMobileBack"
    @select-tab="openTab"
  >
    <component :is="currentTab.component" v-if="currentTab" />
  </OptionsModalShell>
</template>

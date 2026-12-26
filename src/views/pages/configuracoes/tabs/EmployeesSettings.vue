<script setup>
// Membros da equipe: quem já entrou e, embaixo, os convites.
// Documentação: docs/equipe.md
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getPlanLimits } from '@/api/employees'
import { changeMemberRole, fetchMembers, fetchRoles } from '@/api/permissions'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import SettingsNote from '@/components/pages/configuracoes/SettingsNote.vue'
import SettingsWaiting from '@/components/pages/configuracoes/SettingsWaiting.vue'
import TeamInvites from '@/components/pages/configuracoes/TeamInvites.vue'
import InviteEmployeeModal from '@/components/pages/configuracoes/modals/InviteEmployeeModal.vue'
import DoctorSeats from '@/components/pages/configuracoes/permissions/DoctorSeats.vue'
import MemberAccessDrawer from '@/components/pages/configuracoes/permissions/MemberAccessDrawer.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { usePlanAccess } from '@/composables/usePlanAccess'
import { formatPhone } from '@/directives/phone-mask'
import { useToast } from '@/lib/toast'
import { MEMBER_CATEGORY_LABELS } from '@/permissions/memberCategory'
import { useEmployeesStore } from '@/stores/employees'
import { usePermissionsStore } from '@/stores/permissions'

const employeesStore = useEmployeesStore()
const { currentPlan } = usePlanAccess()
const toast = useToast()

const isModalOpen = ref(false)

const editingRoleFor = ref(null)
const savingRoleFor = ref(null)

const employeeToRemove = ref(null)
const isConfirming = ref(false)

// Cada ação aparece só para quem tem a permissão correspondente (docs/permissoes.md).
const permissionsStore = usePermissionsStore()
const canInvite = computed(() => permissionsStore.can('equipe.invite'))
const canRemove = computed(() => permissionsStore.can('equipe.remove'))
const canChangeRole = computed(() => permissionsStore.canAny(['equipe.change_role', 'equipe.manage_permissions']))
const canManagePermissions = computed(() => permissionsStore.can('equipe.manage_permissions'))
const hasMenu = computed(() => canInvite.value || canRemove.value || canChangeRole.value || canManagePermissions.value) // guarda o lugar dos três pontos nas duas listas
const canSeeRoles = computed(() => permissionsStore.canAny(['equipe.view', 'equipe.manage_permissions']))

const members = ref([])
const clinicRoles = ref([])
const accessFor = ref(null)
const memberById = computed(() => new Map(members.value.map((m) => [m._id, m])))

async function loadAccessData() {
  if (!canSeeRoles.value) return
  try {
    const [m, r] = await Promise.all([fetchMembers(), fetchRoles()])
    members.value = m
    clinicRoles.value = r
  } catch (err) {
    // A lista da equipe continua; só os nomes de cargo personalizados não aparecem.
    console.error('[equipe] falha ao carregar cargos', err)
  }
}

// Vagas de médico do plano (convites pendentes também contam). Recarrega a cada mudança na lista.
const planLimits = ref(null)
async function loadPlanLimits() {
  if (!permissionsStore.canAny(['equipe.view', 'equipe.invite'])) return
  try {
    planLimits.value = await getPlanLimits()
  } catch (err) {
    planLimits.value = null // some só o contador; a API confere a vaga em cada mudança
    console.error('[equipe] falha ao carregar as vagas do plano', err)
  }
}

function memberCan(employee) {
  return memberById.value.get(employee._id)?.canManage ?? !isOwner(employee)
}

function onAccessSaved() {
  toast.success('Acessos atualizados. A pessoa já vê as mudanças na próxima ação.')
  accessFor.value = null
  employeesStore.fetchEmployees()
  loadAccessData()
}
const employees = computed(() => employeesStore.activeEmployees)
const invitations = computed(() => [...employeesStore.pendingInvitations, ...(employeesStore.declinedInvitations || [])])
const isFirstLoad = computed(
  () => employeesStore.isLoading && !employees.value.length && !invitations.value.length,
)
const loadFailed = computed(
  () => !!employeesStore.error && !employees.value.length && !invitations.value.length,
)

// Cargos da clínica (inclui os personalizados). Sem acesso à lista, usa os modelos.
const roleOptions = computed(() => {
  if (clinicRoles.value.length) {
    return clinicRoles.value
      .filter((r) => !r.isProtected && !(currentPlan.value === 'basic' && r.baseRole === 'medico'))
      .map((r) => ({ value: r._id, label: r.name }))
  }
  const options = [
    { value: 'recepcionista', label: 'Recepcionista' },
    { value: 'medico', label: 'Médico(a)' },
    { value: 'gerente', label: 'Gerente' },
  ]
  return currentPlan.value === 'basic' ? options.filter((opt) => opt.value !== 'medico') : options
})

const removeDialogOpen = computed({
  get: () => !!employeeToRemove.value,
  set: (open) => { if (!open) employeeToRemove.value = null },
})
onMounted(() => {
  employeesStore.fetchEmployees()
  loadAccessData()
  loadPlanLimits()
  document.addEventListener('mousedown', handleOutsideRoleEdit)
  document.addEventListener('keydown', handleEscape)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleOutsideRoleEdit)
  document.removeEventListener('keydown', handleEscape)
})

watch([employees, invitations], loadPlanLimits)

function plural(count, singular, pluralLabel) {
  return `${count} ${count === 1 ? singular : pluralLabel}`
}

// Rótulo: nome do cargo da clínica quando conhecido; senão a categoria.
function getRoleLabel(roleValue, employeeId) {
  const member = employeeId ? memberById.value.get(employeeId) : null
  if (member?.role?.name) return member.role.name
  return clinicRoles.value.find((r) => r.systemKey === roleValue)?.name || MEMBER_CATEGORY_LABELS[roleValue] || 'Membro'
}

// Valor do seletor de cargo: id do cargo da clínica quando houver; senão a categoria.
function currentRoleValue(employee) {
  if (!clinicRoles.value.length) return employee.role
  const member = memberById.value.get(employee._id)
  return member?.role?.id || clinicRoles.value.find((r) => r.systemKey === employee.role)?._id || ''
}

function isOwner(employee) {
  return employee.role === 'owner'
}

// --- Alterar cargo (edição na própria célula) ---
function openEditRole(employee) {
  editingRoleFor.value = employee._id
}

function handleOutsideRoleEdit(event) {
  if (!editingRoleFor.value || savingRoleFor.value) return
  const target = event.target
  if (target?.closest?.('.role-editor') || target?.closest?.('[role="listbox"]')) return
  editingRoleFor.value = null
}

function handleEscape(event) {
  if (event.key === 'Escape' && !savingRoleFor.value) editingRoleFor.value = null
}

async function handleUpdateRole(employee, role) {
  if (role === currentRoleValue(employee)) {
    editingRoleFor.value = null
    return
  }
  savingRoleFor.value = employee._id
  let result
  if (clinicRoles.value.length) {
    try {
      await changeMemberRole(employee._id, role)
      await employeesStore.fetchEmployees()
      await loadAccessData()
      result = { success: true }
    } catch (err) {
      result = { success: false, error: err.response?.data?.message || 'Não conseguimos trocar o cargo agora. Verifique sua internet e tente de novo.' }
    }
  } else {
    result = await employeesStore.updateEmployeeRole(employee._id, role)
  }
  savingRoleFor.value = null
  editingRoleFor.value = null
  if (result.success) toast.success(`Cargo de ${employee.name} atualizado. A pessoa já vê as mudanças na próxima ação.`)
  else toast.error(result.error)
}

// --- Demitir ---
async function confirmRemove() {
  const employee = employeeToRemove.value
  if (!employee) return
  isConfirming.value = true
  const { success, error, futureAppointments } = await employeesStore.deactivateEmployee(employee._id)
  isConfirming.value = false
  employeeToRemove.value = null
  if (success) {
    toast.success(`${employee.name} foi removido(a) da equipe.`)
    if (futureAppointments) toast.warning(`${plural(futureAppointments, 'atendimento futuro continua', 'atendimentos futuros continuam')} com ${employee.name}. Remarque na agenda.`)
    loadAccessData()
  } else toast.error(error)
}
</script>

<template>
  <InviteEmployeeModal v-if="isModalOpen" @close="isModalOpen = false" />
  <MemberAccessDrawer v-if="accessFor" :member="accessFor" :roles="clinicRoles" @close="accessFor = null" @saved="onAccessSaved" />
  <Teleport defer to="#tab-actions">
    <AppButton v-if="canInvite && (employees.length || loadFailed)" size="sm" variant="primary" @click="isModalOpen = true"><AnimatedIcon name="add" :size="16" />Convidar</AppButton>
  </Teleport>

  <SettingsWaiting v-if="isFirstLoad" title="Equipe" :rows="4" has-picture />
  <SettingsNote v-else-if="loadFailed" is-error title="A equipe não carregou" :text="employeesStore.error"><AppButton size="sm" variant="outline" @click="employeesStore.fetchEmployees()">Tentar de novo</AppButton></SettingsNote>
  <div v-else class="team">
    <DoctorSeats v-if="planLimits" class="plan" :limits="planLimits" />
    <PatientPanel v-if="employees.length" title="Equipe" :hint="plural(employees.length, 'pessoa', 'pessoas')" flush>
      <ul aria-label="Equipe">
        <li v-for="employee in employees" :key="employee._id">
          <TeamAvatar :person="{ ...employee, isFormer: false }" :size="40" />
          <div class="who"><strong>{{ employee.name }}</strong><small>{{ employee.email }}</small><small v-if="employee.phone">{{ formatPhone(employee.phone) }}</small></div>
          <div v-if="editingRoleFor === employee._id" class="role role-editor">
            <StyledSelect :model-value="currentRoleValue(employee)" :options="roleOptions" :disabled="savingRoleFor === employee._id" :aria-label="`Cargo de ${employee.name}`" @update:model-value="handleUpdateRole(employee, $event)" />
          </div>
          <div v-else class="role">{{ getRoleLabel(employee.role, employee._id) }}<small v-if="isOwner(employee) || employee.role === 'medico'">Conta como médico</small></div>
          <span v-if="hasMenu" class="dots">
            <AppDropdownActions v-if="!isOwner(employee) && memberCan(employee) && (canChangeRole || canRemove || canManagePermissions)" menu-width="200px">
              <template #default="{ close }">
                <button v-if="canChangeRole" type="button" class="dropdown-item" @click="close(); openEditRole(employee)"><AnimatedIcon name="user" :size="16" />Alterar cargo</button>
                <button v-if="canManagePermissions && memberById.get(employee._id)" type="button" class="dropdown-item" @click="close(); accessFor = memberById.get(employee._id)"><AnimatedIcon name="access" :size="16" />Ajustar acessos</button>
                <button v-if="canRemove" type="button" class="dropdown-item delete" @click="close(); employeeToRemove = employee"><AnimatedIcon name="trash" :size="16" />Demitir</button>
              </template>
            </AppDropdownActions>
          </span>
        </li>
      </ul>
    </PatientPanel>
    <SettingsNote v-else title="Sua equipe começa aqui" text="Convide a primeira pessoa para dar acesso à clínica."><AppButton v-if="canInvite" size="sm" variant="primary" @click="isModalOpen = true"><AnimatedIcon name="add" :size="16" />Convidar</AppButton></SettingsNote>
    <TeamInvites :role-label="getRoleLabel" :has-menu="hasMenu" />
  </div>
  <AppConfirmDialog v-model="removeDialogOpen" :title="`Demitir ${employeeToRemove?.name || 'este membro'}?`" description="A pessoa perde o acesso à clínica na hora e só volta com um novo convite." confirm-label="Demitir" :loading="isConfirming" @confirm="confirmRemove" />
</template>

<style scoped>
.team { flex: 1; display: flex; flex-direction: column; gap: var(--ds-space-4); }
.plan { padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 68px; padding: 10px var(--ds-space-3) 10px var(--ds-space-4); font-size: var(--ds-font-base); }
li + li { border-top: 1px solid var(--ds-border); }
.who { flex: 1; min-width: 0; }
strong { display: block; overflow-wrap: anywhere; font-weight: 600; }
small { display: block; margin-top: 2px; overflow-wrap: anywhere; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.who small + small { display: inline-block; }
.role { flex: none; text-align: right; }
.role-editor { width: 200px; text-align: left; }
.role-editor > * { margin: 0; }
.dots { flex: none; width: 36px; }
@container (max-width: 520px) {
  li { flex-wrap: wrap; }
  .who { flex-basis: calc(100% - 112px); }
  .role { order: 4; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--ds-space-2); width: 100%; margin-top: -8px; padding-left: 52px; text-align: left; font-size: var(--ds-font-sm); }
  .role small { margin: 0; }
  .role-editor { display: block; margin-top: 0; }
}
</style>

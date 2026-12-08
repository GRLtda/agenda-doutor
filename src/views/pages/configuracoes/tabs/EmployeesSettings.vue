<script setup>
// Membros da Equipe: tabela da equipe ativa e tabela de convites pendentes.
// Documentação: docs/equipe.md
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useToast } from 'vue-toastification'
import { UserPlus, Trash2, UserCog, Mail, Users, XCircle, Copy, Clock } from 'lucide-vue-next'
import { useEmployeesStore } from '@/stores/employees'
import { useAuthStore } from '@/stores/auth'
import { usePlanAccess } from '@/composables/usePlanAccess'
import InviteEmployeeModal from '@/components/pages/configuracoes/modals/InviteEmployeeModal.vue'
import AppTableList from '@/components/global/AppTableList.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppButton from '@/components/global/AppButton.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'

const employeesStore = useEmployeesStore()
const authStore = useAuthStore()
const { currentPlan } = usePlanAccess()
const toast = useToast()

const view = ref('active') // 'active' | 'pending'
const isModalOpen = ref(false)

const editingRoleFor = ref(null)
const savingRoleFor = ref(null)
const failedPhotos = ref(new Set())

const employeeToRemove = ref(null)
const inviteToCancel = ref(null)
const isConfirming = ref(false)

const canManageTeam = computed(() => ['owner', 'gerente'].includes(authStore.user?.role))
const isActiveView = computed(() => view.value === 'active')
const employees = computed(() => employeesStore.activeEmployees)
const invitations = computed(() => employeesStore.pendingInvitations)
const isFirstLoad = computed(
  () => employeesStore.isLoading && !employees.value.length && !invitations.value.length,
)
const loadFailed = computed(
  () => !!employeesStore.error && !employees.value.length && !invitations.value.length,
)

const viewTitle = computed(() => (isActiveView.value ? 'Equipe ativa' : 'Convites pendentes'))
const viewSubtitle = computed(() => {
  if (isActiveView.value) return plural(employees.value.length, 'membro', 'membros')
  return plural(invitations.value.length, 'convite aguardando aceite', 'convites aguardando aceite')
})

const roleOptions = computed(() => {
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
const cancelDialogOpen = computed({
  get: () => !!inviteToCancel.value,
  set: (open) => { if (!open) inviteToCancel.value = null },
})

onMounted(() => {
  employeesStore.fetchEmployees()
  document.addEventListener('mousedown', handleOutsideRoleEdit)
  document.addEventListener('keydown', handleEscape)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleOutsideRoleEdit)
  document.removeEventListener('keydown', handleEscape)
})

watch(view, () => { editingRoleFor.value = null })

function plural(count, singular, pluralLabel) {
  return `${count} ${count === 1 ? singular : pluralLabel}`
}

function getRoleLabel(roleValue) {
  if (roleValue === 'owner') return 'Proprietário'
  const known = { recepcionista: 'Recepcionista', medico: 'Médico(a)', gerente: 'Gerente' }
  return known[roleValue] || 'Sem cargo'
}

function initialOf(name) {
  return (name || '?').trim().charAt(0).toUpperCase() || '?'
}

function hasPhoto(url) {
  return !!url && !failedPhotos.value.has(url)
}

function photoFailed(url) {
  failedPhotos.value = new Set([...failedPhotos.value, url])
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return format(date, 'dd/MM/yyyy', { locale: ptBR })
}

function isExpired(invite) {
  return !!invite.tokenExpires && new Date(invite.tokenExpires).getTime() < Date.now()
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
  if (role === employee.role) {
    editingRoleFor.value = null
    return
  }
  savingRoleFor.value = employee._id
  const { success, error } = await employeesStore.updateEmployeeRole(employee._id, role)
  savingRoleFor.value = null
  editingRoleFor.value = null
  if (success) toast.success(`Cargo de ${employee.name} alterado para ${getRoleLabel(role)}.`)
  else toast.error(error)
}

// --- Demitir ---
async function confirmRemove() {
  const employee = employeeToRemove.value
  if (!employee) return
  isConfirming.value = true
  const { success, error } = await employeesStore.deactivateEmployee(employee._id)
  isConfirming.value = false
  employeeToRemove.value = null
  if (success) toast.success(`${employee.name} foi removido(a) da equipe.`)
  else toast.error(error)
}

// --- Convites ---
async function confirmCancelInvite() {
  const invite = inviteToCancel.value
  if (!invite) return
  isConfirming.value = true
  const { success, error } = await employeesStore.cancelPendingInvitation(invite._id)
  isConfirming.value = false
  inviteToCancel.value = null
  if (success) toast.success(`Convite para ${invite.email} cancelado.`)
  else toast.error(error)
}

async function copyInviteLink(token) {
  if (!token) return
  const link = `${window.location.origin}/e/${token}`
  try {
    await navigator.clipboard.writeText(link)
    toast.info('Link do convite copiado.')
  } catch {
    toast.error('Não foi possível copiar o link porque o navegador bloqueou o acesso à área de transferência. Copie o link manualmente.')
  }
}
</script>

<template>
  <div class="team-settings">
    <InviteEmployeeModal v-if="isModalOpen" @close="isModalOpen = false" />

    <Teleport to="#tab-actions">
      <AppButton v-if="canManageTeam" variant="primary" @click="isModalOpen = true">
        <UserPlus :size="16" />
        Convidar Funcionário
      </AppButton>
    </Teleport>

    <div class="team-toolbar">
      <div class="toolbar-title">
        <h3>{{ viewTitle }}</h3>
        <p v-if="!isFirstLoad && !loadFailed">{{ viewSubtitle }}</p>
      </div>
      <AppButton
        variant="outline"
        :aria-pressed="!isActiveView"
        @click="view = isActiveView ? 'pending' : 'active'"
      >
        <template v-if="isActiveView">
          <Mail :size="16" />
          Convites pendentes
          <span v-if="invitations.length" class="count-badge">{{ invitations.length }}</span>
        </template>
        <template v-else>
          <Users :size="16" />
          Equipe ativa
          <span v-if="employees.length" class="count-badge">{{ employees.length }}</span>
        </template>
      </AppButton>
    </div>

    <AppTableList class="team-table" hide-header :items="isActiveView ? employees : invitations">
      <template #default>
        <!-- Equipe ativa -->
        <div v-if="isActiveView" class="table-container" :aria-busy="employeesStore.isLoading">
          <table>
            <caption class="sr-only">Membros ativos da equipe</caption>
            <thead>
              <tr>
                <th scope="col">Membro</th>
                <th scope="col">Cargo</th>
                <th scope="col">Telefone</th>
                <th scope="col" class="actions-cell">Ações</th>
              </tr>
            </thead>
            <tbody>
              <template v-if="isFirstLoad">
                <tr v-for="n in 4" :key="n">
                  <td>
                    <div class="person-cell">
                      <AppSkeleton width="40px" height="40px" border-radius="50%" />
                      <div class="person-details"><AppSkeleton width="150px" /><AppSkeleton width="190px" height="12px" /></div>
                    </div>
                  </td>
                  <td><AppSkeleton width="100px" height="24px" border-radius="99px" /></td>
                  <td><AppSkeleton width="120px" /></td>
                  <td class="actions-cell"><AppSkeleton width="28px" height="28px" /></td>
                </tr>
              </template>
              <tr v-else-if="loadFailed">
                <td colspan="4" class="state-cell">
                  <div class="error-state" role="alert">
                    <p>{{ employeesStore.error }}</p>
                    <AppButton variant="outline" @click="employeesStore.fetchEmployees()">Tentar novamente</AppButton>
                  </div>
                </td>
              </tr>
              <tr v-else-if="!employees.length">
                <td colspan="4" class="state-cell">
                  <AppEmptyState
                    title="Sua equipe começa aqui"
                    text="Você ainda não tem outros membros na equipe. Convide a primeira pessoa para dar acesso à clínica."
                    :icon="Users"
                  />
                  <div v-if="canManageTeam" class="empty-action">
                    <AppButton variant="primary" @click="isModalOpen = true"><UserPlus :size="16" />Convidar Funcionário</AppButton>
                  </div>
                </td>
              </tr>
              <tr v-for="employee in employees" v-else :key="employee._id">
                <td>
                  <div class="person-cell">
                    <div class="avatar">
                      <img
                        v-if="hasPhoto(employee.profilePhotoUrl)"
                        :src="employee.profilePhotoUrl"
                        :alt="`Foto de ${employee.name}`"
                        @error="photoFailed(employee.profilePhotoUrl)"
                      />
                      <span v-else aria-hidden="true">{{ initialOf(employee.name) }}</span>
                    </div>
                    <div class="person-details">
                      <span class="person-name" :title="employee.name">{{ employee.name }}</span>
                      <span class="secondary" :title="employee.email">{{ employee.email }}</span>
                    </div>
                  </div>
                </td>
                <td>
                  <div v-if="editingRoleFor === employee._id" class="role-editor">
                    <StyledSelect
                      :model-value="employee.role"
                      :options="roleOptions"
                      :disabled="savingRoleFor === employee._id"
                      @update:model-value="handleUpdateRole(employee, $event)"
                    />
                  </div>
                  <span v-else class="role-badge" :class="`role--${employee.role}`">{{ getRoleLabel(employee.role) }}</span>
                </td>
                <td>
                  <span v-if="employee.phone">{{ employee.phone }}</span>
                  <span v-else class="empty-value">Não informado</span>
                </td>
                <td class="actions-cell">
                  <AppDropdownActions v-if="canManageTeam && !isOwner(employee)" menu-width="200px">
                    <template #default="{ close }">
                      <button type="button" class="dropdown-item" @click="close(); openEditRole(employee)">
                        <UserCog :size="14" />Alterar cargo
                      </button>
                      <button type="button" class="dropdown-item delete" @click="close(); employeeToRemove = employee">
                        <Trash2 :size="14" />Demitir
                      </button>
                    </template>
                  </AppDropdownActions>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Convites pendentes -->
        <div v-else class="table-container" :aria-busy="employeesStore.isLoading">
          <table>
            <caption class="sr-only">Convites pendentes</caption>
            <thead>
              <tr>
                <th scope="col">Convidado</th>
                <th scope="col">Cargo</th>
                <th scope="col">Enviado em</th>
                <th scope="col">Válido até</th>
                <th scope="col">Situação</th>
                <th scope="col" class="actions-cell">Ações</th>
              </tr>
            </thead>
            <tbody>
              <template v-if="isFirstLoad">
                <tr v-for="n in 3" :key="n">
                  <td><div class="person-cell"><AppSkeleton width="40px" height="40px" border-radius="50%" /><AppSkeleton width="200px" /></div></td>
                  <td><AppSkeleton width="100px" height="24px" border-radius="99px" /></td>
                  <td><AppSkeleton width="90px" /></td>
                  <td><AppSkeleton width="90px" /></td>
                  <td><AppSkeleton width="120px" height="24px" border-radius="99px" /></td>
                  <td class="actions-cell"><AppSkeleton width="28px" height="28px" /></td>
                </tr>
              </template>
              <tr v-else-if="loadFailed">
                <td colspan="6" class="state-cell">
                  <div class="error-state" role="alert">
                    <p>{{ employeesStore.error }}</p>
                    <AppButton variant="outline" @click="employeesStore.fetchEmployees()">Tentar novamente</AppButton>
                  </div>
                </td>
              </tr>
              <tr v-else-if="!invitations.length">
                <td colspan="6" class="state-cell">
                  <AppEmptyState
                    title="Nenhum convite pendente"
                    text="Todos os convites enviados já foram aceitos ou cancelados."
                    :icon="Mail"
                  />
                  <div class="empty-action">
                    <AppButton variant="outline" @click="view = 'active'"><Users :size="16" />Ver equipe ativa</AppButton>
                  </div>
                </td>
              </tr>
              <tr v-for="invite in invitations" v-else :key="invite._id">
                <td>
                  <div class="person-cell">
                    <div class="avatar avatar-invite" aria-hidden="true"><Mail :size="18" /></div>
                    <span class="person-name" :title="invite.email">{{ invite.email }}</span>
                  </div>
                </td>
                <td><span class="role-badge" :class="`role--${invite.role}`">{{ getRoleLabel(invite.role) }}</span></td>
                <td>{{ formatDate(invite.createdAt) }}</td>
                <td>{{ formatDate(invite.tokenExpires) }}</td>
                <td>
                  <span v-if="isExpired(invite)" class="status-badge status--expired"><Clock :size="13" />Expirado</span>
                  <span v-else class="status-badge status--waiting"><Clock :size="13" />Aguardando aceite</span>
                </td>
                <td class="actions-cell">
                  <AppDropdownActions v-if="canManageTeam" menu-width="210px">
                    <template #default="{ close }">
                      <button
                        v-if="invite.token && !isExpired(invite)"
                        type="button"
                        class="dropdown-item"
                        @click="close(); copyInviteLink(invite.token)"
                      >
                        <Copy :size="14" />Copiar link
                      </button>
                      <button type="button" class="dropdown-item delete" @click="close(); inviteToCancel = invite">
                        <XCircle :size="14" />Cancelar convite
                      </button>
                    </template>
                  </AppDropdownActions>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </AppTableList>

    <AppConfirmDialog
      v-model="removeDialogOpen"
      :title="`Demitir ${employeeToRemove?.name || 'este membro'}?`"
      description="A pessoa perde o acesso à clínica imediatamente e só volta com um novo convite. Esta ação não pode ser desfeita."
      confirm-label="Demitir"
      :loading="isConfirming"
      @confirm="confirmRemove"
    />

    <AppConfirmDialog
      v-model="cancelDialogOpen"
      :title="`Cancelar o convite de ${inviteToCancel?.email || 'este convidado'}?`"
      description="O link enviado deixa de funcionar e o e-mail poderá receber um novo convite. Esta ação não pode ser desfeita."
      confirm-label="Cancelar convite"
      cancel-label="Manter convite"
      :loading="isConfirming"
      @confirm="confirmCancelInvite"
    />
  </div>
</template>

<style scoped>
.team-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
.toolbar-title h3 { font-size: 1rem; font-weight: 600; color: var(--preto); margin: 0; }
.toolbar-title p { font-size: .8125rem; color: var(--cinza-texto); margin: .125rem 0 0; }
.count-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; padding: 0 .375rem; border-radius: 99px; background: var(--ds-indigo-50); color: var(--azul-principal); font-size: .75rem; font-weight: 600; }

.team-table { height: auto; }
.table-container { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 1rem 1.25rem; text-align: left; border-bottom: 1px solid var(--ds-slate-200); vertical-align: middle; white-space: nowrap; font-size: .875rem; }
th { background: var(--ds-slate-100); color: var(--ds-slate-500); font-size: .75rem; font-weight: 500; letter-spacing: .01em; }
thead th { height: 44px; padding-top: 0; padding-bottom: 0; box-shadow: inset 0 -1px var(--ds-slate-200); border-bottom: 0; }
tbody tr:last-child td { border-bottom: none; }
tbody tr { background: var(--branco); }
tbody tr:hover { background: var(--ds-slate-50); }
tbody tr:has(> .state-cell):hover { background: transparent; }
.actions-cell { text-align: right; width: 70px; }
.state-cell { white-space: normal; text-align: center; padding: 3rem 1rem; }
.empty-action { display: flex; justify-content: center; margin-top: var(--ds-space-4); }
.error-state { display: flex; flex-direction: column; align-items: center; gap: 1rem; color: var(--cinza-texto); }

.person-cell { display: flex; align-items: center; gap: .75rem; }
.person-details { display: flex; flex-direction: column; gap: .3rem; min-width: 0; }
.person-name { color: var(--preto); font-weight: 600; max-width: 280px; overflow: hidden; text-overflow: ellipsis; }
.secondary { color: var(--cinza-texto); font-size: .8125rem; max-width: 280px; overflow: hidden; text-overflow: ellipsis; }
.avatar { width: 40px; height: 40px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: 50%; overflow: hidden; color: var(--azul-principal); background: var(--ds-indigo-50); font-weight: 600; }
.avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-invite { color: var(--ds-slate-500); background: var(--ds-slate-100); }
.empty-value { color: var(--cinza-texto); background: var(--ds-slate-100); border-radius: 6px; padding: .3rem .5rem; font-size: .8125rem; }

.role-editor { width: 170px; }
.role-badge { display: inline-block; font-weight: 600; padding: .25rem .75rem; border-radius: 99px; font-size: .8rem; }
.role--medico { background-color: var(--ds-sky-100); color: var(--ds-sky-500); }
.role--recepcionista { background-color: var(--ds-yellow-50); color: var(--ds-yellow-700); }
.role--gerente { background-color: var(--ds-green-50); color: var(--ds-green-600); }
.role--owner { background-color: var(--ds-amber-500); color: var(--branco); }

.status-badge { display: inline-flex; align-items: center; gap: .3rem; font-size: .75rem; font-weight: 500; padding: .25rem .625rem; border-radius: 99px; }
.status--waiting { background: var(--ds-slate-100); color: var(--ds-slate-600); }
.status--expired { background: var(--ds-red-50); color: var(--ds-red-500); }

.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }

@media (max-width: 768px) {
  .team-toolbar { flex-direction: column; align-items: stretch; }
  th, td { padding: .875rem 1rem; }
  /* As colunas rolam na horizontal, mas o menu de ações fica sempre ao alcance do dedo. */
  th.actions-cell, td.actions-cell { position: sticky; right: 0; box-shadow: -1px 0 0 var(--ds-slate-200); }
  td.actions-cell { background: inherit; }
  thead th.actions-cell { background: var(--ds-slate-100); }
}
</style>

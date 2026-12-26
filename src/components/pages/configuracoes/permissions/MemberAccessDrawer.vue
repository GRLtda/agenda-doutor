<script setup lang="ts">
/**
 * Acesso de um membro: cargo + exceções (liberar/bloquear) + unidades, com o
 * resumo do que a pessoa VÊ e FAZ. Efetiva = (cargo ∪ liberadas) − bloqueadas.
 * Ver docs/permissoes.md#tela-de-gestão.
 */
import { computed, onMounted, ref, watch } from 'vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import StyledMultiSelect from '@/components/global/StyledMultiSelect.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { PERMISSION_CATALOG, PERMISSION_ENTRIES, isDoctorOnlyPermission } from '@/permissions/catalog'
import type { GrantedScope, PermissionKey, PermissionModule } from '@/permissions/catalog'
import { headlineSummary, summarizeModule } from '@/permissions/summary'
import type { PermissionMap } from '@/permissions/summary'
import { findPermissionIssues } from '@/permissions/dependencies'
import type { PermissionIssue } from '@/permissions/dependencies'
import PermissionIssues from './PermissionIssues.vue'
import { readPermissionError } from '@/permissions/apiError'
import { updateMemberAccess } from '@/api/permissions'
import type { ClinicRole, MemberAccess } from '@/api/permissions'
import { listUnits } from '@/api/units'
import { usePermissionsStore } from '@/stores/permissions'
import { usePlanAccess } from '@/composables/usePlanAccess'
import { useUnsavedSettings } from '@/composables/useSettingsWindow'

const props = defineProps<{ member: MemberAccess; roles: ClinicRole[] }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved', member: MemberAccess): void }>()
const mine = usePermissionsStore()

type Mode = 'role' | 'grant' | 'deny'
const roleId = ref<string>('')
const modes = ref<Partial<Record<PermissionKey, Mode>>>({})
const unitIds = ref<string[]>([])
const unitOptions = ref<Array<{ value: string; label: string }>>([])
const search = ref('')
const saving = ref(false)
const formError = ref('')
const fieldErrors = ref<Record<string, string>>({})

// Só para o aviso de sair sem salvar.
const snapshot = (): string => JSON.stringify([roleId.value, Object.entries(modes.value).sort(), [...unitIds.value].sort()])
const original = ref('')
useUnsavedSettings(() => props.member.canManage && snapshot() !== original.value)

function load(member: MemberAccess): void {
  roleId.value = member.role.id ?? props.roles.find((r) => r.systemKey === member.baseRole)?._id ?? ''
  const next: Partial<Record<PermissionKey, Mode>> = {}
  for (const g of member.overrides.grant) next[g.key] = 'grant'
  for (const d of member.overrides.deny) next[d] = 'deny'
  modes.value = next
  unitIds.value = [...member.unitIds]
  original.value = snapshot()
  formError.value = ''
  fieldErrors.value = {}
}
watch(() => props.member, load, { immediate: true })

onMounted(async () => {
  try {
    const { data } = await listUnits()
    unitOptions.value = (data?.units ?? []).map((u: { _id: string; name: string }) => ({ value: u._id, label: u.name }))
  } catch {
    unitOptions.value = []
  }
})

const { currentPlan } = usePlanAccess()
// No plano de um médico só, cargo de médico não é oferecido (o dono é quem atende).
const roleOptions = computed(() => props.roles.filter((r) => !r.isProtected && !(currentPlan.value === 'basic' && r.baseRole === 'medico' && r._id !== props.member.role.id)).map((r) => ({ value: r._id, label: r.name })))
const selectedRole = computed(() => props.roles.find((r) => r._id === roleId.value) ?? null)
const modeOptions = [
  { value: 'role', label: 'Como no cargo' },
  { value: 'grant', label: 'Liberar' },
  { value: 'deny', label: 'Bloquear' },
]

/** Permissões efetivas calculadas na tela, só para o resumo (a API recalcula). */
const effective = computed<PermissionMap>(() => {
  const map: PermissionMap = Object.fromEntries((selectedRole.value?.permissions ?? []).map((p) => [p.key, p.scope]))
  for (const [key, mode] of Object.entries(modes.value) as Array<[PermissionKey, Mode]>) {
    if (mode === 'grant') map[key] = map[key] ?? 'all'
    if (mode === 'deny') delete map[key]
  }
  return map
})
const headline = computed(() => headlineSummary(effective.value))
const visibleModules = computed(() => {
  const term = search.value.trim().toLowerCase()
  return (Object.keys(PERMISSION_CATALOG) as PermissionModule[]).map((module) => ({
    module,
    label: PERMISSION_CATALOG[module].label,
    summary: summarizeModule(module, effective.value).text,
    entries: PERMISSION_ENTRIES.filter((e) => e.module === module && (!term || `${PERMISSION_CATALOG[module].label} ${e.label}`.toLowerCase().includes(term))),
  })).filter((m) => m.entries.length)
})
/** Ato de médico só é liberado para quem tem cargo de médico; o que a pessoa já tinha continua. */
const needsDoctor = (key: PermissionKey) => isDoctorOnlyPermission(key) && selectedRole.value?.baseRole !== 'medico' && !props.member.overrides.grant.some((g) => g.key === key)
const canGrant = (key: PermissionKey) => !needsDoctor(key) && (mine.isOwner || isDoctorOnlyPermission(key) || mine.can(key))

function setMode(key: PermissionKey, value: string): void {
  const next = { ...modes.value }
  if (value === 'grant' || value === 'deny') next[key] = value
  else delete next[key]
  modes.value = next
  fieldErrors.value = {}
}

/** Conflitos do resultado final (cargo + exceções). Corrigir desfaz o bloqueio ou libera o que falta. */
const issues = computed(() => (props.member.baseRole === 'owner' ? [] : findPermissionIssues(effective.value)))
const issueOf = computed(() => new Map(issues.value.map((i) => [i.key, i])))
const roleGives = (key: PermissionKey) => Boolean(selectedRole.value?.permissions.some((p) => p.key === key))
const canFix = (issue: PermissionIssue) => props.member.canManage && issue.kind === 'missing' && (roleGives(issue.fix) || canGrant(issue.fix))
const fixLabel = computed(() => (issues.value.some(canFix) ? 'Corrigir tudo' : ''))
function fixAll(): void {
  for (let round = 0; round < PERMISSION_ENTRIES.length; round++) {
    const issue = issues.value.find(canFix)
    if (!issue) return
    setMode(issue.fix, roleGives(issue.fix) ? 'role' : 'grant')
  }
}

async function save(): Promise<void> {
  saving.value = true
  formError.value = ''
  fieldErrors.value = {}
  const grant = (Object.entries(modes.value) as Array<[PermissionKey, Mode]>).filter(([, m]) => m === 'grant').map(([key]) => ({ key, scope: (mine.isOwner ? 'all' : mine.scopeOf(key) ?? 'all') as GrantedScope }))
  const deny = (Object.entries(modes.value) as Array<[PermissionKey, Mode]>).filter(([, m]) => m === 'deny').map(([key]) => key)
  try {
    const saved = await updateMemberAccess(props.member._id, { ...(roleId.value ? { roleId: roleId.value } : {}), grant, deny, unitIds: unitIds.value })
    emit('saved', saved)
  } catch (error) {
    const info = readPermissionError(error, 'Não conseguimos salvar os acessos agora. Suas escolhas continuam na tela; tente de novo em instantes.')
    if (info.field === 'roleId' || info.field === 'unitIds' || info.field === 'deny') fieldErrors.value = { [info.field]: info.message }
    else formError.value = info.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <StepDrawer
    size="xl"
    aside-beside-title
    :title="`Acessos de ${member.name}`"
    :subtitle="member.email"
    :hide-finish="!member.canManage"
    :cancel-label="member.canManage ? 'Cancelar' : 'Fechar'"
    finish-label="Salvar acessos"
    :finish-icon="stepIcon('tick')"
    :loading="saving"
    :error="formError"
    error-title="Não foi possível salvar os acessos."
    @finish="save"
    @close="emit('close')"
  >
    <!-- O topo da janela põe os textos soltos em bloco; aqui é a foto. -->
    <template #aside><TeamAvatar :person="member" :size="40" style="display: inline-flex" /></template>
    <p v-if="!member.canManage" class="note" role="note">
      <template v-if="member.isSelf">Você não pode alterar os próprios acessos. Peça a outra pessoa responsável.</template>
      <template v-else-if="member.baseRole === 'owner'">O proprietário sempre tem acesso total e não pode ter o acesso reduzido.</template>
      <template v-else>Este membro tem os mesmos acessos que você ou mais, então só o proprietário pode alterá-lo.</template>
    </p>

    <PatientPanel title="Cargo e unidades">
      <div class="fields">
        <StyledSelect v-model="roleId" label="Cargo" :options="roleOptions" :disabled="!member.canManage" :error="fieldErrors.roleId || false" @update:model-value="fieldErrors = {}" />
        <div>
          <StyledMultiSelect v-model="unitIds" label="Unidades em que atua" :options="unitOptions" placeholder="Nenhuma unidade" :error="Boolean(fieldErrors.unitIds)" />
          <p v-if="fieldErrors.unitIds" class="error" role="alert">{{ fieldErrors.unitIds }}</p>
          <p class="help">Vale quando o cargo libera algo só das unidades da pessoa.</p>
        </div>
      </div>
    </PatientPanel>

    <PatientPanel :title="`O que ${member.name.split(' ')[0]} vê e faz`"><p class="headline" aria-live="polite">{{ headline }}</p></PatientPanel>
    <PermissionIssues :issues="issues" :fix-label="fixLabel" @fix="fixAll" />

    <AppSearchInput v-model="search" placeholder="Buscar permissão" aria-label="Buscar permissão" />
    <p v-if="fieldErrors.deny" class="error" role="alert">{{ fieldErrors.deny }}</p>

    <PatientPanel v-for="group in visibleModules" :key="group.module" :title="group.label" flush>
      <p class="summary">{{ group.summary }}</p>
      <ul>
        <li v-for="entry in group.entries" :key="entry.key">
          <div class="words">
            <strong>{{ entry.label }}</strong>
            <small>{{ effective[entry.key] ? 'Liberado' : 'Sem acesso' }}{{ roleGives(entry.key) ? ' (o cargo libera)' : '' }}</small>
            <small v-if="issueOf.get(entry.key)" class="warn">{{ issueOf.get(entry.key)!.message }}</small>
            <small v-if="member.canManage && needsDoctor(entry.key)" class="warn">Só pode ser liberado para quem tem cargo de médico.</small>
            <small v-else-if="member.canManage && !canGrant(entry.key)" class="warn">Você não tem esse acesso, então não pode liberá-lo.</small>
          </div>
          <StyledSelect
            class="mode"
            :model-value="modes[entry.key] ?? 'role'"
            :options="canGrant(entry.key) ? modeOptions : modeOptions.filter((o) => o.value !== 'grant')"
            :aria-label="`Exceção para ${entry.label}`"
            :disabled="!member.canManage"
            @update:model-value="setMode(entry.key, $event)"
          />
        </li>
      </ul>
    </PatientPanel>
    <p v-if="!visibleModules.length" class="help is-empty">Nada com “{{ search.trim() }}”.</p>
  </StepDrawer>
</template>

<style scoped>
.note { margin: 0; padding: var(--ds-space-3) var(--ds-space-4); border-radius: var(--ds-radius-md); background: var(--ds-warning-bg); line-height: 1.5; color: var(--ds-warning-text); }
.headline { margin: 0; line-height: 1.5; }
.help { margin: 6px 0 0; font-size: var(--ds-font-sm); line-height: 1.4; color: var(--ds-text-muted); }
.is-empty { text-align: center; }
.error { margin: 6px 0 0; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.summary { margin: 0; padding: var(--ds-space-3) var(--ds-space-4); font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-muted); }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: var(--ds-space-4); min-height: 60px; padding: 10px var(--ds-space-4); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-base); }
.words { flex: 1; display: grid; gap: 2px; min-width: 0; }
strong { font-weight: 500; }
small { font-size: var(--ds-font-sm); line-height: 1.4; color: var(--ds-text-muted); }
.warn { color: var(--ds-warning-text); }
.mode { flex: none; width: 170px; }
@media (max-width: 640px) {
  li { flex-wrap: wrap; gap: var(--ds-space-2); padding-inline: var(--ds-space-3); }
  .summary { padding-inline: var(--ds-space-3); }
  .words { flex-basis: 100%; }
  .mode { width: 100%; }
}
</style>

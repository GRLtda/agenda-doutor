<script setup lang="ts">
/**
 * Acesso de um membro: cargo + exceções (liberar/bloquear) + unidades, com o
 * resumo do que a pessoa VÊ e FAZ. Efetiva = (cargo ∪ liberadas) − bloqueadas.
 * Ver docs/permissoes.md#tela-de-gestão.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { AlertTriangle, Search, Save } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import StyledMultiSelect from '@/components/global/StyledMultiSelect.vue'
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
    :title="`Acessos de ${member.name}`"
    :subtitle="member.email"
    :hide-finish="!member.canManage"
    :cancel-label="member.canManage ? 'Cancelar' : 'Fechar'"
    finish-label="Salvar acessos"
    :finish-icon="Save"
    :loading="saving"
    :error="formError"
    error-title="Não foi possível salvar os acessos."
    @finish="save"
    @close="emit('close')"
  >
    <template #aside><TeamAvatar :person="member" :size="40" /></template>
    <div class="member-access">
      <div v-if="!member.canManage" class="member-access__alert" role="note">
        <AlertTriangle :size="18" aria-hidden="true" />
        <span v-if="member.isSelf">Você não pode alterar os próprios acessos. Peça a outra pessoa responsável.</span>
        <span v-else-if="member.baseRole === 'owner'">O proprietário sempre tem acesso total e não pode ter o acesso reduzido.</span>
        <span v-else>Este membro tem os mesmos acessos que você ou mais, então só o proprietário pode alterá-lo.</span>
      </div>

      <div class="member-access__fields">
        <StyledSelect v-model="roleId" label="Cargo" :options="roleOptions" :disabled="!member.canManage" :error="fieldErrors.roleId || false" @update:model-value="fieldErrors = {}" />
        <div>
          <StyledMultiSelect v-model="unitIds" label="Unidades em que atua" :options="unitOptions" placeholder="Nenhuma unidade" :error="Boolean(fieldErrors.unitIds)" />
          <p v-if="fieldErrors.unitIds" class="member-access__field-error" role="alert">{{ fieldErrors.unitIds }}</p>
          <p class="member-access__hint">Usado quando o cargo libera algo "só das unidades do membro".</p>
        </div>
      </div>

      <section class="member-access__summary" aria-live="polite">
        <h3>O que {{ member.name.split(' ')[0] }} vê e faz</h3>
        <p>{{ headline }}</p>
      </section>

      <PermissionIssues :issues="issues" :fix-label="fixLabel" @fix="fixAll" />

      <FormInput v-model="search" label="Buscar permissão" placeholder="Ex.: financeiro, estoque" :icon="Search" />
      <p v-if="fieldErrors.deny" class="member-access__field-error" role="alert">{{ fieldErrors.deny }}</p>

      <section v-for="group in visibleModules" :key="group.module" class="member-module" :aria-labelledby="`mem-${group.module}`">
        <header class="member-module__header">
          <h4 :id="`mem-${group.module}`">{{ group.label }}</h4>
          <p>{{ group.summary }}</p>
        </header>
        <ul class="member-module__list">
          <li v-for="entry in group.entries" :key="entry.key" class="member-row">
            <div class="member-row__text">
              <span class="member-row__label">{{ entry.label }}</span>
              <span class="member-row__state">{{ effective[entry.key] ? 'Liberado' : 'Sem acesso' }}{{ selectedRole?.permissions.some((p) => p.key === entry.key) ? ' (o cargo libera)' : '' }}</span>
              <span v-if="issueOf.get(entry.key)" class="member-row__blocked">{{ issueOf.get(entry.key)!.message }}</span>
              <span v-if="member.canManage && needsDoctor(entry.key)" class="member-row__blocked">Só pode ser liberado para quem tem cargo de médico.</span>
              <span v-else-if="member.canManage && !canGrant(entry.key)" class="member-row__blocked">Você não tem esse acesso, então não pode liberá-lo.</span>
            </div>
            <StyledSelect
              :model-value="modes[entry.key] ?? 'role'"
              :options="canGrant(entry.key) ? modeOptions : modeOptions.filter((o) => o.value !== 'grant')"
              :label="`Exceção para ${entry.label}`"
              :disabled="!member.canManage"
              @update:model-value="setMode(entry.key, $event)"
            />
          </li>
        </ul>
      </section>
    </div>
  </StepDrawer>
</template>

<style scoped>
/* O StepDrawer já dá o espaçamento do corpo: sem padding próprio aqui. */
.member-access { display: flex; flex-direction: column; gap: var(--ds-space-5, 1.25rem); }
.member-access__fields { display: grid; gap: var(--ds-space-4, 1rem); }
@media (min-width: 900px) { .member-access__fields { grid-template-columns: 1fr 1fr; } }
.member-access__alert { display: flex; gap: 0.5rem; align-items: center; padding: 0.75rem 1rem; border-radius: var(--ds-radius-md, 10px); background: var(--ds-warning-bg, #fff7ed); color: var(--ds-warning-text, #9a3412); }
.member-access__summary { padding: 0.75rem 1rem; border-radius: var(--ds-radius-md, 10px); background: var(--ds-surface-muted, #f3f4f6); }
.member-access__summary h3 { margin: 0 0 0.25rem; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ds-text-muted, #6b7280); }
.member-access__summary p { margin: 0; }
.member-access__hint { margin: 0.35rem 0 0; font-size: 0.8rem; color: var(--ds-text-muted, #6b7280); }
.member-access__field-error { margin: 0.35rem 0 0; color: var(--ds-danger, #b91c1c); font-size: 0.85rem; }
.member-module { border: 1px solid var(--ds-border, #e5e7eb); border-radius: var(--ds-radius-md, 10px); }
.member-module__header { padding: 0.75rem 1rem; border-bottom: 1px solid var(--ds-border, #e5e7eb); }
.member-module__header h4 { margin: 0; }
.member-module__header p { margin: 0.25rem 0 0; font-size: 0.85rem; color: var(--ds-text-muted, #6b7280); }
.member-module__list { list-style: none; margin: 0; padding: 0; }
.member-row { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 0.6rem 1rem; flex-wrap: wrap; }
.member-row + .member-row { border-top: 1px solid var(--ds-border-subtle, #f3f4f6); }
.member-row__text { display: flex; flex-direction: column; gap: 0.15rem; flex: 1; min-width: 12rem; }
.member-row__label { font-weight: 600; }
.member-row__state { font-size: 0.85rem; color: var(--ds-text-muted, #6b7280); }
.member-row__blocked { font-size: 0.8rem; color: var(--ds-warning-text, #9a3412); }
</style>

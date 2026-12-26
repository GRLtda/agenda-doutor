<script setup lang="ts">
/**
 * Cargos e permissões (Configurações → Cargos e permissões). À esquerda, os
 * cargos da clínica; à direita, o que o cargo escolhido vê e faz, área por área,
 * com os botões de gestão. No celular, tocar no cargo abre a segunda parte. Quem tem `equipe.manage_permissions` cria, edita,
 * duplica e apaga; quem só tem `equipe.view` abre o cargo em modo leitura.
 * Ver docs/permissoes.md#tela-de-gestão.
 */
import { computed, onMounted, ref } from 'vue'
import { useToast } from '@/lib/toast'
import { useMediaQuery } from '@vueuse/core'
import { Trash2 } from 'lucide-vue-next'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import SettingsNote from '@/components/pages/configuracoes/SettingsNote.vue'
import SettingsWaiting from '@/components/pages/configuracoes/SettingsWaiting.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useSettingsLevel } from '@/composables/useSettingsWindow'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import FormInput from '@/components/global/FormInput.vue'
import RoleEditorDrawer from './RoleEditorDrawer.vue'
import { deleteRole, duplicateRole, fetchRoles } from '@/api/permissions'
import type { ClinicRole } from '@/api/permissions'
import { PERMISSION_CATALOG, PERMISSION_ENTRIES } from '@/permissions/catalog'
import type { PermissionKey } from '@/permissions/catalog'
import { BASE_ROLE_LABELS, MODULE_GROUPS, SCOPE_TAG } from '@/permissions/groups'
import { findPermissionIssues } from '@/permissions/dependencies'
import PermissionIssues from './PermissionIssues.vue'
import { readPermissionError } from '@/permissions/apiError'
import { headlineSummary, summarizeModule } from '@/permissions/summary'
import type { PermissionMap } from '@/permissions/summary'
import { usePermissionsStore } from '@/stores/permissions'

const emit = defineEmits<{ (e: 'changed'): void }>()
const toast = useToast()
const permissions = usePermissionsStore()
const canManage = computed(() => permissions.can('equipe.manage_permissions'))

const roles = ref<ClinicRole[]>([])
const loading = ref(true)
const loadError = ref('')
const selectedId = ref('')
const legendOpen = ref(false)
// No celular a lista e o cargo aberto aparecem um de cada vez.
const isPhone = useMediaQuery('(max-width: 768px)')
const isDetailOpen = ref(false)
useSettingsLevel(() => isPhone.value && isDetailOpen.value, { label: 'Cargos', back: closeTop })
// O voltar fecha primeiro o painel aberto por cima do cargo.
function closeTop(): void {
  if (editing.value || duplicating.value || deleting.value) editing.value = duplicating.value = deleting.value = null
  else isDetailOpen.value = false
}
function openRole(id: string): void { selectedId.value = id; isDetailOpen.value = true }
const openAreas = ref<string[]>([])
function toggleArea(module: string): void { openAreas.value = openAreas.value.includes(module) ? openAreas.value.filter((m) => m !== module) : [...openAreas.value, module] }
const editing = ref<{ role: ClinicRole | null; readOnly: boolean } | null>(null)
const deleting = ref<ClinicRole | null>(null)
const reassignTo = ref('')
const deleteError = ref('')
const deleteBusy = ref(false)
const duplicating = ref<ClinicRole | null>(null)
const duplicateName = ref('')
const duplicateError = ref('')
const duplicateBusy = ref(false)

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    roles.value = await fetchRoles()
    if (!roles.value.some((r) => r._id === selectedId.value)) selectedId.value = roles.value[0]?._id ?? ''
  } catch (error) {
    loadError.value = readPermissionError(error, 'Não conseguimos carregar os cargos. Verifique sua internet e tente de novo.').message
  } finally {
    loading.value = false
  }
}
onMounted(load)

const mapOf = (role: ClinicRole): PermissionMap => Object.fromEntries(role.permissions.map((p) => [p.key, p.scope]))
const roleSummary = (role: ClinicRole) => (role.isProtected ? 'Acesso total à clínica.' : headlineSummary(mapOf(role)))
const membersText = (count: number) => (count === 1 ? '1 membro' : `${count} membros`)
const kindOf = (role: ClinicRole) => (role.isProtected ? 'Acesso total' : role.isSystem ? 'Modelo' : 'Personalizado')
const canChange = (role: ClinicRole) => canManage.value && !role.isProtected

const issuesOf = (role: ClinicRole) => (role.isProtected ? [] : findPermissionIssues(mapOf(role)))
const currentIssues = computed(() => (current.value ? issuesOf(current.value) : []))
const cards = computed(() => roles.value.map((role) => ({
  role,
  detail: `${kindOf(role)}, ${membersText(role.memberCount)}`,
  issues: issuesOf(role).length,
})))

const current = computed(() => roles.value.find((r) => r._id === selectedId.value) ?? null)
const currentMap = computed<PermissionMap>(() => (current.value ? mapOf(current.value) : {}))
const detailGroups = computed(() => MODULE_GROUPS.map((group) => ({
  ...group,
  items: group.modules.map((module) => {
    const summary = summarizeModule(module, currentMap.value)
    return {
      module,
      label: PERMISSION_CATALOG[module].label,
      text: summary.text,
      access: summary.access,
      chips: PERMISSION_ENTRIES.filter((e) => e.module === module).map((e) => {
        const scope = currentMap.value[e.key as PermissionKey]
        return { key: e.key, label: e.label, allowed: Boolean(scope), tag: scope && e.scoped && scope !== 'all' ? SCOPE_TAG[scope] : '' }
      }),
    }
  }),
})))
const ACCESS_LABEL = { full: 'Acesso total', partial: 'Parcial', none: 'Sem acesso' } as const
const ACCESS_MEANING = { full: 'tudo da área, em toda a clínica', partial: 'só algumas ações ou só os próprios registros', none: 'a área nem aparece para a pessoa' } as const
const areas = computed(() => detailGroups.value.flatMap((g) => g.items))
const levels = computed(() => (['full', 'partial', 'none'] as const).map((level) => ({ level, count: areas.value.filter((i) => i.access === level).length })))

const reassignOptions = computed(() => roles.value.filter((r) => r._id !== deleting.value?._id && !r.isProtected).map((r) => ({ value: r._id, label: r.name })))

function onSaved(role: ClinicRole): void {
  toast.success(`Cargo "${role.name}" salvo. Quem tem esse cargo já vê as mudanças na próxima ação.`)
  editing.value = null
  selectedId.value = role._id
  void load()
  emit('changed')
}

function askDuplicate(role: ClinicRole): void {
  duplicating.value = role
  duplicateName.value = `${role.name} (cópia)`
  duplicateError.value = ''
}
async function confirmDuplicate(): Promise<void> {
  if (!duplicating.value) return
  duplicateBusy.value = true
  duplicateError.value = ''
  try {
    const copy = await duplicateRole(duplicating.value._id, duplicateName.value.trim())
    toast.success(`Cargo "${copy.name}" criado a partir de "${duplicating.value.name}".`)
    duplicating.value = null
    selectedId.value = copy._id
    await load()
    editing.value = { role: copy, readOnly: false }
  } catch (error) {
    duplicateError.value = readPermissionError(error).message
  } finally {
    duplicateBusy.value = false
  }
}

function askDelete(role: ClinicRole): void {
  deleting.value = role
  reassignTo.value = ''
  deleteError.value = ''
}
async function confirmDelete(): Promise<void> {
  if (!deleting.value) return
  if (deleting.value.memberCount > 0 && !reassignTo.value) {
    deleteError.value = `Escolha para qual cargo ${deleting.value.memberCount === 1 ? 'vai o membro que usa' : `vão os ${deleting.value.memberCount} membros que usam`} "${deleting.value.name}".`
    return
  }
  deleteBusy.value = true
  deleteError.value = ''
  try {
    const result = await deleteRole(deleting.value._id, reassignTo.value || undefined)
    toast.success(result.reassigned ? `Cargo apagado. ${result.reassigned} membro(s) mudaram de cargo.` : 'Cargo apagado.')
    deleting.value = null
    await load()
    emit('changed')
  } catch (error) {
    deleteError.value = readPermissionError(error).message
  } finally {
    deleteBusy.value = false
  }
}

defineExpose({ reload: load, roles })
</script>

<template>
  <section class="roles" aria-label="Cargos e permissões">
    <Teleport defer to="#tab-actions">
      <AppButton v-if="canManage && !loading && !loadError" variant="primary" size="sm" @click="editing = { role: null, readOnly: false }"><AnimatedIcon name="add" :size="16" />Novo cargo</AppButton>
    </Teleport>
    <SettingsNote v-if="loadError" is-error title="Os cargos não carregaram" :text="loadError"><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></SettingsNote>
    <div v-else-if="loading && !roles.length" class="columns" :class="{ 'is-phone': isPhone }" aria-busy="true"><SettingsWaiting title="Cargos da clínica" /><SettingsWaiting v-if="!isPhone" title=" " :rows="6" /></div>
    <SettingsNote v-else-if="!roles.length" title="Nenhum cargo ainda" text="Os cargos aparecem aqui assim que a clínica for configurada." />

    <div v-else class="columns" :class="{ 'is-phone': isPhone }">
      <PatientPanel v-if="!isPhone || !isDetailOpen" class="side" title="Cargos da clínica" flush>
        <ul>
          <li v-for="card in cards" :key="card.role._id">
            <button type="button" class="role" :class="{ 'is-selected': !isPhone && card.role._id === selectedId }" :aria-pressed="isPhone ? undefined : card.role._id === selectedId" @click="openRole(card.role._id)">
              <span><strong>{{ card.role.name }}</strong><small>{{ card.detail }}</small><small v-if="card.issues" class="warning">{{ card.issues === 1 ? '1 permissão precisa' : `${card.issues} permissões precisam` }} de ajuste</small></span>
              <AnimatedIcon v-if="isPhone" name="next" :size="16" />
            </button>
          </li>
        </ul>
      </PatientPanel>

      <div v-if="current && (!isPhone || isDetailOpen)" class="detail" aria-live="polite">
        <PatientPanel :title="current.name">
          <template #actions>
            <div class="actions">
              <AppButton size="sm" variant="outline" @click="editing = { role: current, readOnly: !canChange(current) }"><AnimatedIcon :name="canChange(current) ? 'edit' : 'view'" :size="16" />{{ canChange(current) ? 'Editar' : 'Ver como este cargo' }}</AppButton>
              <AppDropdownActions v-if="canChange(current)" boxed menu-width="180px">
                <template #default="{ close }">
                  <button type="button" class="dropdown-item" @click="close(); askDuplicate(current)"><AnimatedIcon name="copy" :size="16" />Duplicar</button>
                  <button type="button" class="dropdown-item delete" @click="close(); askDelete(current)"><AnimatedIcon name="trash" :size="16" />Apagar</button>
                </template>
              </AppDropdownActions>
            </div>
          </template>
          <p class="about">{{ current.description || roleSummary(current) }}</p>
          <p class="meta">Categoria: {{ BASE_ROLE_LABELS[current.baseRole] }}, {{ membersText(current.memberCount) }}<template v-if="current.baseRole === 'medico' || current.isProtected">. Conta como médico no plano</template></p>
          <div class="bar" aria-hidden="true"><span v-for="item in areas" :key="item.module" :class="item.access"></span></div>
          <ul class="levels" :class="{ 'is-open': legendOpen }">
            <li v-for="{ level, count } in levels" :key="level"><i :class="level" aria-hidden="true"></i><b>{{ count }}</b> <span>{{ ACCESS_LABEL[level] }}{{ legendOpen ? `: ${ACCESS_MEANING[level]}` : '' }}</span></li>
            <li><button type="button" class="legend__toggle" :aria-expanded="legendOpen" @click="legendOpen = !legendOpen">{{ legendOpen ? 'Fechar explicação' : 'Como ler as cores' }}</button></li>
          </ul>
        </PatientPanel>

        <PermissionIssues :issues="currentIssues" :fix-label="canChange(current) ? 'Editar cargo' : ''" @fix="editing = { role: current, readOnly: false }" />

        <PatientPanel v-for="group in detailGroups" :key="group.id" :title="group.label" :hint="group.description" flush>
          <div v-for="item in group.items" :key="item.module" class="area">
            <button type="button" :aria-expanded="openAreas.includes(item.module)" @click="toggleArea(item.module)">
              <i :class="item.access" aria-hidden="true"></i>
              <span class="name"><strong>{{ item.label }}</strong><small v-if="item.access === 'partial'">{{ item.text }}</small></span>
              <span class="level">{{ ACCESS_LABEL[item.access] }}</span>
              <AnimatedIcon name="next" class="arrow" :size="14" />
            </button>
            <ul v-if="openAreas.includes(item.module)" class="permissions">
              <li v-for="chip in item.chips" :key="chip.key" :class="{ off: !chip.allowed }">
                <AnimatedIcon :name="chip.allowed ? 'tick' : 'cancel'" :size="14" />
                <span>{{ chip.label }}<span class="sr-only">{{ chip.allowed ? ' (permitido)' : ' (não permitido)' }}</span><small v-if="chip.tag"> {{ chip.tag }}</small></span>
              </li>
            </ul>
          </div>
        </PatientPanel>
      </div>
    </div>

    <RoleEditorDrawer v-if="editing" :role="editing.role" :roles="roles" :read-only="editing.readOnly" @close="editing = null" @saved="onSaved" />

    <StepDrawer
      v-if="duplicating"
      size="sm"
      :title="`Duplicar &quot;${duplicating.name}&quot;`"
      subtitle="A cópia começa com as mesmas permissões e pode ser ajustada depois."
      finish-label="Duplicar"
      :loading="duplicateBusy"
      @finish="confirmDuplicate"
      @close="duplicating = null"
    >
      <FormInput v-model="duplicateName" label="Nome do novo cargo" :error="duplicateError" required @update:model-value="duplicateError = ''" />
    </StepDrawer>

    <StepDrawer
      v-if="deleting"
      size="sm"
      :title="`Apagar &quot;${deleting.name}&quot;`"
      subtitle="Apagar um cargo não pode ser desfeito."
      finish-label="Apagar cargo"
      :finish-icon="Trash2"
      :loading="deleteBusy"
      @finish="confirmDelete"
      @close="deleting = null"
    >
      <div class="drawer-body">
        <p v-if="deleting.memberCount > 0">
          {{ deleting.memberCount === 1 ? '1 membro usa' : `${deleting.memberCount} membros usam` }} este cargo. Escolha o novo cargo
          {{ deleting.memberCount === 1 ? 'dele' : 'deles' }} antes de apagar.
        </p>
        <p v-else>Ninguém usa este cargo. Depois de apagado, ele não aparece mais para convites nem para a equipe.</p>
        <StyledSelect v-if="deleting.memberCount > 0" v-model="reassignTo" label="Mover membros para" :options="reassignOptions" :error="Boolean(deleteError)" @update:model-value="deleteError = ''" />
        <p v-if="deleteError" class="problem" role="alert">{{ deleteError }}</p>
      </div>
    </StepDrawer>
  </section>
</template>

<style scoped>
.roles { flex: 1; display: flex; flex-direction: column; font-size: var(--ds-font-base); }
.columns { display: grid; grid-template-columns: minmax(200px, 4fr) minmax(0, 9fr); gap: var(--ds-space-4); align-items: start; }
.columns.is-phone { grid-template-columns: minmax(0, 1fr); }
.columns:not(.is-phone) > .side { position: sticky; top: 0; }
.detail { display: flex; flex-direction: column; gap: var(--ds-space-4); min-width: 0; }
ul { margin: 0; padding: 0; list-style: none; }
strong { display: block; overflow-wrap: anywhere; font-weight: 600; }
small { display: block; margin-top: 2px; font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-muted); }
.side li + li, .area + .area { border-top: 1px solid var(--ds-border); }
.role, .area > button { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; border: 0; background: none; font: inherit; text-align: left; color: inherit; cursor: pointer; }
.role { min-height: 60px; padding: 10px var(--ds-space-4); }
.role > span { flex: 1; min-width: 0; }
.role:hover, .area > button:hover { background: var(--ds-surface-subtle); }
.role:focus-visible, .area > button:focus-visible, .legend__toggle:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; border-radius: var(--ds-radius-control); }
.role.is-selected { background: var(--ds-surface-brand); }
.role.is-selected strong { color: var(--azul-principal); }
.warning { color: var(--ds-warning-text); }
.actions { display: flex; flex: none; gap: var(--ds-space-2); }
p { margin: 0; }
.about { line-height: 1.5; }
.meta { margin-top: 2px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.bar { display: flex; gap: 3px; margin: var(--ds-space-4) 0 var(--ds-space-3); }
.bar span { flex: 1; height: 8px; border-radius: 3px; }
.levels { display: flex; flex-wrap: wrap; align-items: center; gap: 6px var(--ds-space-4); font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.levels li { display: flex; align-items: center; gap: 5px; }
.levels.is-open li { width: 100%; }
.levels b { font-weight: 600; color: var(--ds-text); }
.levels li:last-child { justify-content: flex-end; width: auto; margin-left: auto; }
.legend__toggle { min-height: 28px; padding: 0; border: 0; background: none; font: inherit; font-weight: 500; color: var(--azul-principal); cursor: pointer; }
i { flex: none; width: 10px; height: 10px; border-radius: 3px; }
.full { background: var(--azul-principal); }
.partial { background: color-mix(in srgb, var(--azul-principal) 45%, var(--ds-surface)); }
.none { background: var(--ds-slate-200); }
.area > button { min-height: 56px; padding: 8px var(--ds-space-4); }
.name { flex: 1; min-width: 0; }
.name strong { font-weight: 500; }
.level { flex: none; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.arrow { flex: none; color: var(--ds-text-subtle); transition: transform .2s var(--ds-ease-out); }
[aria-expanded='true'] > .arrow { transform: rotate(90deg); }
.permissions { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: var(--ds-space-2) var(--ds-space-4); padding: 4px var(--ds-space-4) var(--ds-space-4) 38px; font-size: var(--ds-font-sm); }
.permissions li { display: flex; align-items: flex-start; gap: var(--ds-space-2); line-height: 1.4; color: var(--azul-principal); }
.permissions li > span { color: var(--ds-text); }
.permissions small { display: inline; margin: 0 0 0 4px; }
.permissions .off, .permissions .off > span { color: var(--ds-text-muted); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.drawer-body { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.problem { color: var(--ds-red-600); }
@media (prefers-reduced-motion: reduce) { .arrow { transition: none; } }
</style>

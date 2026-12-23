<script setup lang="ts">
/**
 * Cargos e permissões (Configurações → Cargos e Permissões). À esquerda, os
 * cargos da clínica com os botões de gestão; à direita, o que o cargo escolhido
 * vê e faz, área por área. Quem tem `equipe.manage_permissions` cria, edita,
 * duplica e apaga; quem só tem `equipe.view` abre o cargo em modo leitura.
 * Ver docs/permissoes.md#tela-de-gestão.
 */
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'vue-toastification'
import { Shield, ShieldPlus, Pencil, Copy, Trash2, Eye, Check, X, Info, AlertTriangle } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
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
const tagOf = (role: ClinicRole) => (role.isProtected ? { label: 'Proprietário', kind: 'owner' } : role.isSystem ? { label: 'Modelo', kind: 'model' } : { label: 'Personalizado', kind: 'custom' })
const canChange = (role: ClinicRole) => canManage.value && !role.isProtected
const levelOf = (role: ClinicRole, module: keyof typeof PERMISSION_CATALOG) => summarizeModule(module, mapOf(role)).access

const issuesOf = (role: ClinicRole) => (role.isProtected ? [] : findPermissionIssues(mapOf(role)))
const currentIssues = computed(() => (current.value ? issuesOf(current.value) : []))
const allModules = MODULE_GROUPS.flatMap((g) => g.modules)
const cards = computed(() => roles.value.map((role) => ({
  role,
  tag: tagOf(role),
  summary: roleSummary(role),
  members: membersText(role.memberCount),
  category: BASE_ROLE_LABELS[role.baseRole] ?? '',
  isDoctor: role.baseRole === 'medico' || role.isProtected,
  issues: issuesOf(role).length,
  bar: allModules.map((m) => ({ module: m, label: PERMISSION_CATALOG[m].label, level: levelOf(role, m) })),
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
const counts = computed(() => {
  const all = detailGroups.value.flatMap((g) => g.items)
  return {
    full: all.filter((i) => i.access === 'full').length,
    partial: all.filter((i) => i.access === 'partial').length,
    none: all.filter((i) => i.access === 'none').length,
    granted: Object.keys(currentMap.value).length,
    total: PERMISSION_ENTRIES.length,
  }
})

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
    deleteError.value = `Escolha para qual cargo ${deleting.value.memberCount === 1 ? 'vai o membro' : `vão os ${deleting.value.memberCount} membros`} que usam "${deleting.value.name}".`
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
    <p v-if="loadError" class="roles__error" role="alert">
      {{ loadError }}
      <AppButton size="sm" variant="default" @click="load">Tentar novamente</AppButton>
    </p>
    <div v-else-if="loading" class="roles__layout" aria-busy="true" aria-label="Carregando cargos">
      <div class="roles__side">
        <div class="roles__side-header">
          <AppSkeleton width="150px" height="1.1rem" />
          <AppSkeleton width="116px" height="2rem" border-radius="0.5rem" />
        </div>
        <ul class="roles__list">
          <li v-for="n in 4" :key="n" class="roles__card">
            <div class="roles__card-top"><AppSkeleton width="45%" height="1.1rem" /><AppSkeleton width="72px" height="1.2rem" border-radius="999px" /></div>
            <AppSkeleton width="90%" height="0.8rem" />
            <AppSkeleton height="8px" border-radius="3px" />
            <AppSkeleton width="40%" height="0.75rem" />
          </li>
        </ul>
      </div>
      <div class="roles__detail">
        <div class="detail-head">
          <div class="skeleton-stack">
            <AppSkeleton width="220px" height="1.5rem" />
            <AppSkeleton width="320px" height="0.9rem" />
            <AppSkeleton width="200px" height="0.8rem" />
          </div>
        </div>
        <div class="counts">
          <div v-for="n in 4" :key="n"><AppSkeleton width="40px" height="1.4rem" /><AppSkeleton width="110px" height="0.75rem" /></div>
        </div>
        <section v-for="g in 2" :key="g" class="group">
          <AppSkeleton width="180px" height="1rem" />
          <div class="group__grid">
            <article v-for="n in 3" :key="n" class="area">
              <div class="roles__card-top"><AppSkeleton width="40%" height="1rem" /><AppSkeleton width="78px" height="1.2rem" border-radius="999px" /></div>
              <AppSkeleton width="85%" height="0.8rem" />
              <div class="chips"><AppSkeleton v-for="c in 3" :key="c" width="82px" height="1.4rem" border-radius="999px" /></div>
            </article>
          </div>
        </section>
      </div>
    </div>
    <AppEmptyState v-else-if="!roles.length" :icon="Shield" title="Nenhum cargo ainda" text="Os cargos aparecem aqui assim que a clínica for configurada." />

    <div v-else class="roles__layout">
      <div class="roles__side">
        <div class="roles__side-header">
          <h4>Cargos da clínica</h4>
          <AppButton v-if="canManage" variant="primary" size="sm" @click="editing = { role: null, readOnly: false }">
            <ShieldPlus :size="16" aria-hidden="true" /> Novo cargo
          </AppButton>
        </div>
        <ul class="roles__list">
          <li v-for="card in cards" :key="card.role._id" class="roles__card" :class="{ 'is-selected': card.role._id === selectedId }">
            <button type="button" class="roles__card-main" :aria-pressed="card.role._id === selectedId" @click="selectedId = card.role._id">
              <span class="roles__card-top">
                <span class="roles__card-name">{{ card.role.name }}</span>
                <span class="tag" :class="`tag--${card.tag.kind}`">{{ card.tag.label }}</span>
              </span>
              <span class="roles__card-summary">{{ card.summary }}</span>
              <span class="bar" aria-hidden="true">
                <span v-for="seg in card.bar" :key="seg.module" class="bar__seg" :class="`bar__seg--${seg.level}`"></span>
              </span>
              <span class="roles__card-meta">{{ card.members }} · {{ card.category }}<template v-if="card.isDoctor"> · Conta como médico</template></span>
              <span v-if="card.issues" class="roles__card-issue"><AlertTriangle :size="14" aria-hidden="true" /> {{ card.issues === 1 ? '1 permissão precisa' : `${card.issues} permissões precisam` }} de ajuste</span>
            </button>
            <div v-if="card.role._id === selectedId" class="roles__card-actions">
              <AppButton size="sm" variant="default" @click="editing = { role: card.role, readOnly: !canChange(card.role) }">
                <component :is="canChange(card.role) ? Pencil : Eye" :size="14" aria-hidden="true" />
                {{ canChange(card.role) ? 'Editar' : 'Ver como este cargo' }}
              </AppButton>
              <AppButton v-if="canChange(card.role)" size="sm" variant="default" @click="askDuplicate(card.role)"><Copy :size="14" aria-hidden="true" /> Duplicar</AppButton>
              <AppButton v-if="canChange(card.role)" size="sm" variant="dangerous" @click="askDelete(card.role)"><Trash2 :size="14" aria-hidden="true" /> Apagar</AppButton>
            </div>
          </li>
        </ul>
      </div>

      <div v-if="current" class="roles__detail" aria-live="polite">
        <div class="detail-head">
          <div>
            <div class="detail-head__title">
              <h4>{{ current.name }}</h4>
              <span class="tag" :class="`tag--${tagOf(current).kind}`">{{ tagOf(current).label }}</span>
            </div>
            <p v-if="current.description">{{ current.description }}</p>
            <p class="detail-head__meta">Categoria: {{ BASE_ROLE_LABELS[current.baseRole] }} · {{ membersText(current.memberCount) }}<template v-if="current.baseRole === 'medico' || current.isProtected"> · Conta como médico no plano</template></p>
          </div>
          <div class="legend">
            <button type="button" class="legend__toggle" :aria-expanded="legendOpen" @click="legendOpen = !legendOpen"><Info :size="14" aria-hidden="true" /> Como ler as cores</button>
            <ul v-if="legendOpen" class="legend__panel">
              <li><span class="dot dot--full"></span>Acesso total: tudo da área, em toda a clínica</li>
              <li><span class="dot dot--partial"></span>Parcial: só algumas ações ou só os próprios registros</li>
              <li><span class="dot dot--none"></span>Sem acesso: a área nem aparece para a pessoa</li>
            </ul>
          </div>
        </div>

        <PermissionIssues :issues="currentIssues" :fix-label="canChange(current) ? 'Editar cargo' : ''" @fix="editing = { role: current, readOnly: false }" />

        <dl class="counts">
          <div><dt>áreas com acesso total</dt><dd>{{ counts.full }}</dd></div>
          <div><dt>áreas com acesso parcial</dt><dd>{{ counts.partial }}</dd></div>
          <div><dt>áreas sem acesso</dt><dd>{{ counts.none }}</dd></div>
          <div><dt>permissões de {{ counts.total }}</dt><dd>{{ counts.granted }}</dd></div>
        </dl>

        <section v-for="group in detailGroups" :key="group.id" class="group">
          <h5>{{ group.label }} <small>{{ group.description }}</small></h5>
          <div class="group__grid">
            <article v-for="item in group.items" :key="item.module" class="area" :class="{ 'is-none': item.access === 'none' }">
              <header>
                <h6>{{ item.label }}</h6>
                <span class="level" :class="`level--${item.access}`">{{ ACCESS_LABEL[item.access] }}</span>
              </header>
              <p>{{ item.text }}</p>
              <ul class="chips">
                <li v-for="chip in item.chips" :key="chip.key" class="chip" :class="{ 'is-on': chip.allowed }">
                  <Check v-if="chip.allowed" :size="13" aria-hidden="true" />
                  <X v-else :size="13" aria-hidden="true" />
                  {{ chip.label }}<span class="sr-only">{{ chip.allowed ? ' (permitido)' : ' (não permitido)' }}</span><span v-if="chip.tag" class="chip__tag"> · {{ chip.tag }}</span>
                </li>
              </ul>
            </article>
          </div>
        </section>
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
        <StyledSelect v-if="deleting.memberCount > 0" v-model="reassignTo" label="Mover membros para" :options="reassignOptions" :error="deleteError || false" @update:model-value="deleteError = ''" />
        <p v-if="deleteError" class="roles__error" role="alert">{{ deleteError }}</p>
      </div>
    </StepDrawer>
  </section>
</template>

<style scoped>
.roles__card-issue { display: inline-flex; align-items: center; gap: var(--ds-space-1); color: var(--ds-warning-text); font-size: 0.8rem; font-weight: 600; }
.roles { display: flex; flex-direction: column; gap: 1.25rem; }
.roles__error { color: var(--ds-text-danger, #dc2626); display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.roles__layout { display: flex; flex-wrap: wrap; gap: 1.5rem; align-items: flex-start; }
.roles__side { flex: 1 1 280px; max-width: 100%; display: flex; flex-direction: column; gap: 0.75rem; }
.roles__side-header { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.roles__side-header h4 { margin: 0; font-size: 0.95rem; font-weight: 700; }
.roles__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
.roles__card { border: 1px solid var(--ds-border, #e6eaf0); border-radius: var(--ds-radius-md, 12px); background: var(--ds-surface, #fff); padding: 0.85rem 1rem; display: flex; flex-direction: column; gap: 0.6rem; }
.roles__card.is-selected { border-color: var(--azul-principal, #0057ff); box-shadow: 0 0 0 1px var(--azul-principal, #0057ff); background: var(--ds-surface-brand, #eef2ff); }
.roles__card-main { display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem; width: 100%; padding: 0; margin: 0; border: 0; background: transparent; text-align: left; cursor: pointer; font: inherit; color: inherit; }
.roles__card-top { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; width: 100%; }
.roles__card-name { font-weight: 600; }
.roles__card-summary { font-size: 0.85rem; color: var(--ds-text-secondary, #334155); }
.roles__card-meta { font-size: 0.8rem; color: var(--ds-text-muted, #64748b); }
.roles__card-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; padding-top: 0.6rem; border-top: 1px solid var(--ds-border, #e6eaf0); }

.bar { display: flex; gap: 2px; width: 100%; }
.bar__seg { flex: 1; height: 8px; border-radius: 3px; background: #cbd5e1; }
.bar__seg--partial { background: #6b93ff; }
.bar__seg--full { background: var(--azul-principal, #0057ff); }

.tag { font-size: 0.75rem; font-weight: 600; padding: 0.1rem 0.55rem; border-radius: var(--ds-radius-full, 9999px); white-space: nowrap; border: 1px solid transparent; }
.tag--owner { background: #fff7ed; color: #9a3412; border-color: #fed7aa; }
.tag--model { background: var(--ds-surface-muted, #f1f4f8); color: var(--ds-text-secondary, #334155); border-color: var(--ds-border, #e6eaf0); }
.tag--custom { background: var(--ds-success-bg, #ecfdf5); color: var(--ds-success-text, #047857); border-color: var(--ds-success-border, #a7f3d0); }

.roles__detail { flex: 999 1 460px; min-width: 0; display: flex; flex-direction: column; gap: 1.25rem; }
.detail-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem; }
.detail-head__title { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
.detail-head h4 { margin: 0; font-size: 1.2rem; }
.detail-head p { margin: 0.35rem 0 0; color: var(--ds-text-secondary, #334155); }
.detail-head .detail-head__meta { font-size: 0.85rem; color: var(--ds-text-muted, #64748b); }
.legend { position: relative; }
.legend__toggle { display: inline-flex; align-items: center; gap: 0.35rem; border: 0; background: transparent; color: var(--ds-text-muted, #64748b); font: inherit; font-size: 0.85rem; cursor: pointer; padding: 0.25rem 0; }
.legend__panel { position: absolute; right: 0; z-index: 2; list-style: none; margin: 0.25rem 0 0; padding: 0.75rem 1rem; width: max-content; max-width: 320px; display: flex; flex-direction: column; gap: 0.5rem; background: var(--ds-surface, #fff); border: 1px solid var(--ds-border, #e6eaf0); border-radius: var(--ds-radius-md, 12px); box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08); font-size: 0.85rem; }
.legend__panel li { display: flex; align-items: center; gap: 0.5rem; }
.dot { flex: 0 0 12px; width: 12px; height: 12px; border-radius: 4px; background: #cbd5e1; }
.dot--partial { background: #6b93ff; }
.dot--full { background: var(--azul-principal, #0057ff); }

.counts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.6rem; margin: 0; }
.counts div { border: 1px solid var(--ds-border, #e6eaf0); border-radius: var(--ds-radius-md, 12px); padding: 0.6rem 0.9rem; background: var(--ds-surface, #fff); display: flex; flex-direction: column-reverse; }
.counts dt { font-size: 0.8rem; color: var(--ds-text-muted, #64748b); }
.counts dd { margin: 0; font-size: 1.25rem; font-weight: 700; }

.group { display: flex; flex-direction: column; gap: 0.6rem; }
.group h5 { margin: 0; font-size: 0.95rem; font-weight: 700; }
.group h5 small { font-weight: 400; font-size: 0.8rem; color: var(--ds-text-muted, #64748b); margin-left: 0.4rem; }
.group__grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 0.75rem; }
.area { border: 1px solid var(--ds-border, #e6eaf0); border-radius: var(--ds-radius-md, 12px); padding: 0.85rem 1rem; background: var(--ds-surface, #fff); display: flex; flex-direction: column; gap: 0.5rem; }
.area.is-none { background: var(--ds-surface-subtle, #f9fafc); }
.area header { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
.area h6 { margin: 0; font-size: 0.95rem; font-weight: 600; }
.area p { margin: 0; font-size: 0.85rem; color: var(--ds-text-secondary, #334155); }
.level { font-size: 0.75rem; font-weight: 600; padding: 0.1rem 0.55rem; border-radius: var(--ds-radius-full, 9999px); white-space: nowrap; border: 1px solid; }
.level--full { background: var(--azul-principal, #0057ff); color: #fff; border-color: var(--azul-principal, #0057ff); }
.level--partial { background: #e8efff; color: #0a3fb4; border-color: #c7d7fe; }
.level--none { background: var(--ds-surface-muted, #f1f4f8); color: var(--ds-text-secondary, #334155); border-color: var(--ds-border, #e6eaf0); }
.chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.4rem; }
.chip { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.15rem 0.6rem; border-radius: var(--ds-radius-full, 9999px); font-size: 0.8rem; background: var(--ds-surface, #fff); color: var(--ds-text-muted, #64748b); border: 1px dashed #cbd5e1; }
.chip.is-on { background: #e8efff; color: #0a3fb4; border: 1px solid #c7d7fe; font-weight: 500; }
.chip__tag { opacity: 0.8; }
.skeleton-stack { display: flex; flex-direction: column; gap: 0.6rem; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.drawer-body { display: flex; flex-direction: column; gap: 1rem; }
</style>

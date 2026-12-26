<script setup lang="ts">
/**
 * Criar/editar cargo: dados do cargo, visão geral e ajuste por área
 * (interruptor por ação e alcance por linha). No celular, uma área por vez.
 * O que o próprio membro não tem aparece bloqueado com o
 * motivo (anti-escalação). Ver docs/permissoes.md#tela-de-gestão.
 */
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import ChipChoice from '@/components/global/ChipChoice.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import Switch from '@/components/global/Switch.vue'
import SwitchRow from '@/components/global/SwitchRow.vue'
import AppButton from '@/components/global/AppButton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import { PERMISSION_CATALOG, PERMISSION_ENTRIES, SCOPE_LABELS, isDoctorOnlyPermission } from '@/permissions/catalog'
import type { GrantedScope, PermissionKey, PermissionModule } from '@/permissions/catalog'
import { BASE_ROLE_CHOICES, MODULE_GROUPS, SCOPE_NOTE, SCOPE_SHORT } from '@/permissions/groups'
import { ROLE_PRESETS } from '@/permissions/presets'
import { summarizeModule } from '@/permissions/summary'
import type { PermissionMap } from '@/permissions/summary'
import { canFixIssue, findPermissionIssues, fixPermissionIssues, permissionName } from '@/permissions/dependencies'
import PermissionIssues from './PermissionIssues.vue'
import { readPermissionError } from '@/permissions/apiError'
import { createRole, updateRole } from '@/api/permissions'
import type { BaseRole, ClinicRole } from '@/api/permissions'
import { getPlanLimits } from '@/api/employees'
import { usePlanAccess } from '@/composables/usePlanAccess'
import { useUnsavedSettings } from '@/composables/useSettingsWindow'
import type { PlanLimits } from './DoctorSeats.vue'
import { usePermissionsStore } from '@/stores/permissions'

const props = defineProps<{ role: ClinicRole | null; roles: ClinicRole[]; readOnly?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved', role: ClinicRole): void }>()

const mine = usePermissionsStore()
const SCOPE_RANK: Record<GrantedScope, number> = { own: 1, unit: 2, all: 3 }
const ACCESS_LABEL = { full: 'Acesso total', partial: 'Parcial', none: 'Sem acesso' } as const
const TOTAL = PERMISSION_ENTRIES.length

/**
 * Cargo de médico: a pessoa aparece como profissional na agenda e ocupa uma
 * vaga do plano. No plano de um médico só, a opção nem aparece (o dono atende).
 */
const { currentPlan } = usePlanAccess()
const hasDoctorSeats = computed(() => currentPlan.value !== 'basic')
const seats = ref<PlanLimits | null>(null)
onMounted(async () => {
  if (!hasDoctorSeats.value) return
  try {
    seats.value = await getPlanLimits()
  } catch {
    seats.value = null // sem a contagem a opção continua; a API confere a vaga ao salvar
  }
})
const seatsText = computed(() => {
  if (!seats.value) return ''
  const { availableSlots: free, includedDoctors: total } = seats.value
  if (free <= 0) return `Seu plano não tem mais vagas de médico (${total} de ${total} em uso). Fale com o suporte para aumentar.`
  return `${free === 1 ? 'Resta 1 vaga' : `Restam ${free} vagas`} de médico, de ${total} do seu plano.`
})

const form = reactive({ name: '', description: '', baseRole: 'recepcionista' as Exclude<BaseRole, 'owner'> })
const perms = ref<PermissionMap>({})
const revision = ref(1)
const search = ref('')
const preset = ref('')
const panel = ref<string>('dados')
const saving = ref(false)
const errors = reactive<Record<string, string>>({})
const formError = ref('')
const conflict = ref<ClinicRole | null>(null)

const isProtected = computed(() => Boolean(props.role?.isProtected))
const locked = computed(() => props.readOnly || isProtected.value)
const title = computed(() => (props.role ? (locked.value ? `Cargo: ${props.role.name}` : `Editar cargo ${props.role.name}`) : 'Novo cargo'))
const subtitle = computed(() => {
  if (isProtected.value) return 'O cargo de proprietário sempre tem acesso total e não pode ser alterado.'
  if (props.readOnly) return 'Visualização somente leitura: veja exatamente o que este cargo libera.'
  return 'Escolha o que este cargo vê e faz. O que ficar desligado não aparece para quem tiver o cargo.'
})
const shownName = computed(() => form.name.trim() || 'este cargo')

// Só para o aviso de sair sem salvar.
const snapshot = (): string => JSON.stringify([form.name, form.description, form.baseRole, Object.entries(perms.value).sort()])
const original = ref('')
useUnsavedSettings(() => !locked.value && snapshot() !== original.value)

function load(role: ClinicRole | null): void {
  form.name = role?.name ?? ''
  form.description = role?.description ?? ''
  form.baseRole = role && role.baseRole !== 'owner' ? role.baseRole : 'recepcionista'
  perms.value = Object.fromEntries((role?.permissions ?? []).map((p) => [p.key, p.scope]))
  revision.value = role?.revision ?? 1
  original.value = snapshot()
  conflict.value = null
  formError.value = ''
  for (const key of Object.keys(errors)) delete errors[key]
}
watch(() => props.role, load, { immediate: true })

const isDoctor = computed(() => form.baseRole === 'medico')
const isDoctorModel = computed(() => props.role?.systemKey === 'medico')
/** Tipo para onde o cargo volta quando a opção é desligada. */
const offCategory = (): 'gerente' | 'recepcionista' => {
  const own = props.role?.systemKey ?? props.role?.baseRole
  return own === 'gerente' ? 'gerente' : 'recepcionista'
}
/** Cargos antigos mantêm o que já tinham, mas o que for desligado só volta em cargo de médico. */
const keptDoctorKeys = computed(() => new Set(props.role && props.role.baseRole !== 'medico' ? props.role.permissions.map((p) => p.key).filter(isDoctorOnlyPermission) : []))
const needsDoctor = (key: PermissionKey): boolean => isDoctorOnlyPermission(key) && !isDoctor.value && !keptDoctorKeys.value.has(key)
const doctorDetail = computed(() => [
  'Quem tiver este cargo aparece como profissional na agenda e nos atendimentos, e ocupa uma vaga de médico do seu plano.',
  isDoctorModel.value ? 'No modelo Médico esta opção fica sempre ligada.' : errors.baseRole ? '' : seatsText.value,
].filter(Boolean).join(' '))
const doctorNote = computed(() => (hasDoctorSeats.value
  ? 'Só para médico. Ligue "Este cargo atende como médico" em Dados do cargo.'
  : 'Só para médico. No seu plano, quem atende é o proprietário.'))
function setDoctor(on: boolean): void {
  if (locked.value || isDoctorModel.value) return
  form.baseRole = on ? 'medico' : offCategory()
  delete errors.baseRole
  if (!on) perms.value = Object.fromEntries(Object.entries(perms.value).filter(([key]) => !needsDoctor(key as PermissionKey)))
}
if (locked.value) panel.value = 'visao-geral'

const presetChoices = computed(() => props.roles.filter((r) => r._id !== props.role?._id))
const presetOptions = computed(() => [...ROLE_PRESETS.map((p) => ({ id: p.id, name: p.name })), ...presetChoices.value.map((r) => ({ id: r._id, name: r.name }))])
const presetChips = computed(() => [{ value: '', label: 'Em branco' }, ...presetOptions.value.map(({ id, name }) => ({ value: id, label: name }))])
const typeOptions = computed(() => BASE_ROLE_CHOICES.map(({ value, label, description }) => ({ value, label, detail: description, disabled: locked.value || Boolean(props.role?.isSystem) })))
const presetName = computed(() => presetOptions.value.find((p) => p.id === preset.value)?.name ?? '')

/** O ator só concede o que tem, com alcance igual ou menor (o dono pode tudo). */
// Atos de médico dependem do tipo do cargo e da vaga, não do que o ator tem (igual à API).
const maxScopeFor = (key: PermissionKey): GrantedScope | null => (mine.isOwner || isDoctorOnlyPermission(key) ? 'all' : mine.scopeOf(key))
// Sem o acesso, o membro não liga nem desliga a linha (a API recusaria igual).
const canTouch = (key: PermissionKey): boolean => !needsDoctor(key) && (mine.isOwner || isDoctorOnlyPermission(key) || Boolean(maxScopeFor(key)))
/** Permissões ligadas que não funcionam sem outra (ex.: preencher anamnese sem ver anamnese). */
const grantable = (key: PermissionKey): GrantedScope | null => (canTouch(key) ? maxScopeFor(key) : null)
const issues = computed(() => (isProtected.value ? [] : findPermissionIssues(perms.value)))
const issueOf = computed(() => new Map(issues.value.map((i) => [i.key, i])))
const issueModules = computed(() => new Set(issues.value.map((i) => i.key.split('.')[0])))
const canFixKey = (key: PermissionKey): boolean => { const issue = issueOf.value.get(key); return Boolean(issue && !locked.value && canFixIssue(issue, grantable)) }
const fixLabel = computed(() => (!locked.value && issues.value.some((i) => canFixIssue(i, grantable)) ? 'Corrigir tudo' : ''))
function fixAll(): void {
  perms.value = fixPermissionIssues(perms.value, grantable)
}
function fixOne(key: PermissionKey): void {
  const issue = issueOf.value.get(key)
  if (issue && canFixKey(key)) perms.value = { ...perms.value, [issue.fix]: issue.fixScope }
}
const scopeChoices = (key: PermissionKey) => {
  const max = maxScopeFor(key)
  return (['own', 'unit', 'all'] as GrantedScope[]).map((s) => ({ value: s, label: SCOPE_SHORT[s], disabled: Boolean(max && SCOPE_RANK[s] > SCOPE_RANK[max]) }))
}
const capNote = (key: PermissionKey): string => {
  const max = maxScopeFor(key)
  return max && max !== 'all' ? `Seu alcance neste item é "${SCOPE_LABELS[max]}", então você não pode conceder mais que isso.` : ''
}

const searchTerm = computed(() => search.value.trim().toLowerCase())
const isSearching = computed(() => searchTerm.value.length > 0)
const isModulePanel = computed(() => !isSearching.value && panel.value in PERMISSION_CATALOG)

function blockFor(module: PermissionModule, term: string) {
  const entries = PERMISSION_ENTRIES.filter((e) => e.module === module && (!term || `${PERMISSION_CATALOG[module].label} ${e.label} ${e.description}`.toLowerCase().includes(term)))
  const summary = summarizeModule(module, perms.value)
  const touchable = PERMISSION_ENTRIES.filter((e) => e.module === module && canTouch(e.key))
  return {
    module,
    label: PERMISSION_CATALOG[module].label,
    description: PERMISSION_CATALOG[module].description,
    text: summary.text,
    access: summary.access,
    allOn: touchable.length > 0 && touchable.every((e) => perms.value[e.key]),
    entries,
  }
}
const blocks = computed(() => {
  if (isSearching.value) {
    return (Object.keys(PERMISSION_CATALOG) as PermissionModule[]).map((m) => blockFor(m, searchTerm.value)).filter((b) => b.entries.length > 0)
  }
  return isModulePanel.value ? [blockFor(panel.value as PermissionModule, '')] : []
})

const railGroups = computed(() => MODULE_GROUPS.map((group) => ({
  ...group,
  items: group.modules.map((module) => {
    const summary = summarizeModule(module, perms.value)
    const total = PERMISSION_ENTRIES.filter((e) => e.module === module).length
    return { module, label: PERMISSION_CATALOG[module].label, access: summary.access, count: `${PERMISSION_ENTRIES.filter((e) => e.module === module && perms.value[e.key]).length}/${total}` }
  }),
})))
const overview = computed(() => MODULE_GROUPS.map((group) => ({
  ...group,
  items: group.modules.map((module) => {
    const summary = summarizeModule(module, perms.value)
    return { module, label: PERMISSION_CATALOG[module].label, text: summary.text, access: summary.access }
  }),
})))

const onCount = computed(() => Object.keys(perms.value).length)
const levelCounts = computed(() => {
  const all = overview.value.flatMap((g) => g.items)
  return { full: all.filter((i) => i.access === 'full').length, partial: all.filter((i) => i.access === 'partial').length, none: all.filter((i) => i.access === 'none').length }
})

// Em tela estreita, ou a lista de áreas ou uma área por vez. Cargo novo já abre em Dados do cargo.
const isNarrow = useMediaQuery('(max-width: 899px)')
const areaOpen = ref(!props.role)
const root = ref<HTMLElement | null>(null)
async function showArea(open: boolean): Promise<void> {
  areaOpen.value = open
  if (!isNarrow.value) return
  await nextTick()
  root.value?.closest('.drawer-body')?.scrollTo?.({ top: 0 })
  root.value?.querySelector<HTMLElement>(open ? '.back' : '.rail-item.is-active')?.focus({ preventScroll: open })
}
function goTo(next: string): void {
  search.value = ''
  panel.value = next
  void showArea(true)
}
function toggle(key: PermissionKey, on: boolean): void {
  if (locked.value) return
  const next = { ...perms.value }
  if (on) next[key] = maxScopeFor(key) ?? 'all'
  else delete next[key]
  perms.value = next
  delete errors.permissions
}
function setScope(key: PermissionKey, scope: GrantedScope): void {
  if (locked.value) return
  perms.value = { ...perms.value, [key]: scope }
}
function toggleModule(module: PermissionModule, on: boolean): void {
  for (const e of PERMISSION_ENTRIES.filter((x) => x.module === module)) if (canTouch(e.key)) toggle(e.key, on)
}
function applyPreset(roleId: string): void {
  preset.value = roleId
  const ready = ROLE_PRESETS.find((p) => p.id === roleId)
  const source = ready
    ? { baseRole: 'recepcionista' as BaseRole, permissions: ready.keys.map((key) => ({ key, scope: 'all' as GrantedScope })) }
    : props.roles.find((r) => r._id === roleId)
  // Copiar um cargo de médico liga a opção, quando o plano tem essa vaga.
  if (source && !isDoctorModel.value && !props.role) setDoctor(source.baseRole === 'medico' && hasDoctorSeats.value)
  perms.value = source
    ? Object.fromEntries(source.permissions.filter((p) => canTouch(p.key)).map((p) => {
      const max = maxScopeFor(p.key)
      return [p.key, max && SCOPE_RANK[p.scope] > SCOPE_RANK[max] ? max : p.scope]
    }))
    : {}
}

async function save(): Promise<void> {
  formError.value = ''
  for (const key of Object.keys(errors)) delete errors[key]
  if (form.name.trim().length < 2) {
    errors.name = 'Dê um nome ao cargo com pelo menos 2 letras.'
    goTo('dados')
    return
  }
  saving.value = true
  const permissions = Object.entries(perms.value).map(([key, scope]) => ({ key: key as PermissionKey, scope: scope as GrantedScope }))
  try {
    const saved = props.role
      ? await updateRole(props.role._id, { name: form.name.trim(), description: form.description.trim(), baseRole: form.baseRole, permissions, revision: revision.value })
      : await createRole({ name: form.name.trim(), description: form.description.trim(), baseRole: form.baseRole, permissions })
    emit('saved', saved)
  } catch (error) {
    const info = readPermissionError(error, 'Não conseguimos salvar o cargo agora. Suas escolhas continuam na tela; tente de novo em instantes.')
    if (info.code === 'ROLE_CONFLICT' && info.details.current) {
      conflict.value = info.details.current as ClinicRole
      formError.value = info.message
    } else if (info.field === 'name' || info.field === 'description' || info.field === 'baseRole') {
      errors[info.field] = info.message
      goTo('dados')
    } else if (info.field?.startsWith('permissions') || info.code === 'PRIVILEGE_ESCALATION' || info.code === 'PERMISSION_UNKNOWN') {
      errors.permissions = info.message
    } else {
      formError.value = info.message
    }
  } finally {
    saving.value = false
  }
}

function reloadFromConflict(): void {
  if (conflict.value) load(conflict.value)
}
</script>

<template>
  <StepDrawer
    size="xxl"
    :title="title"
    :subtitle="subtitle"
    :hide-finish="locked"
    :cancel-label="locked ? 'Fechar' : 'Cancelar'"
    :finish-label="role ? 'Salvar cargo' : 'Criar cargo'"
    :finish-icon="stepIcon('tick')"
    :loading="saving"
    :error="formError && !conflict ? formError : ''"
    error-title="Não foi possível salvar o cargo."
    @finish="save"
    @close="emit('close')"
  >
    <div v-if="formError && conflict" class="conflict" role="alert">
      <span>{{ formError }}</span>
      <AppButton size="sm" variant="outline" @click="reloadFromConflict">Carregar a versão atual</AppButton>
    </div>

    <!-- Uma fatia por área: cheia, parcial ou sem acesso. -->
    <div v-show="!isNarrow || !areaOpen" class="count" aria-live="polite">
      <p><strong>{{ onCount }}</strong> de {{ TOTAL }} permissões ligadas</p>
      <div class="bar" aria-hidden="true"><i v-for="level in (['full', 'partial', 'none'] as const)" :key="level" :class="level" :style="{ flexGrow: levelCounts[level] }" /></div>
      <ul>
        <li><i class="dot full" />{{ levelCounts.full }} áreas com acesso total</li>
        <li><i class="dot partial" />{{ levelCounts.partial }} parciais</li>
        <li><i class="dot none" />{{ levelCounts.none }} sem acesso</li>
      </ul>
    </div>
    <p v-if="errors.permissions" class="error" role="alert">{{ errors.permissions }}</p>
    <PermissionIssues v-if="!isNarrow || !areaOpen" :issues="issues" :fix-label="fixLabel" @fix="fixAll" />

    <div ref="root" class="body">
      <nav v-show="!isNarrow || !areaOpen" class="rail" aria-label="Áreas do cargo">
        <AppSearchInput v-model="search" placeholder="Buscar permissão" aria-label="Buscar permissão" />
        <div v-show="!isNarrow || !isSearching" class="rail-list">
          <button v-for="[key, name] in [['dados', 'Dados do cargo'], ['visao-geral', 'Visão geral']]" :key="key" type="button" class="rail-item" :class="{ 'is-active': panel === key && !isSearching }" @click="goTo(key!)">{{ name }}</button>
          <div v-for="group in railGroups" :key="group.id" class="rail-list" role="group" :aria-labelledby="`areas-${group.id}`">
            <p :id="`areas-${group.id}`">{{ group.label }}</p>
            <button v-for="item in group.items" :key="item.module" type="button" class="rail-item" :class="{ 'is-active': panel === item.module && !isSearching }" @click="goTo(item.module)">
              <i class="dot" :class="item.access" /><span>{{ item.label }}</span>
              <AnimatedIcon v-if="issueModules.has(item.module)" name="alert" :size="16" class="issue-mark" />
              <b v-if="issueModules.has(item.module)" class="sr-only">Precisa de ajuste</b>
              <small>{{ item.count }}</small>
            </button>
          </div>
        </div>
      </nav>

      <div v-show="!isNarrow || areaOpen || isSearching" class="content">
        <AppButton v-if="isNarrow && areaOpen" class="back" variant="outline" @click="showArea(false)"><AnimatedIcon name="back" :size="16" />Todas as áreas</AppButton>
        <!-- Dados do cargo -->
        <template v-if="panel === 'dados' && !isSearching">
          <PatientPanel title="Dados do cargo">
            <div class="fields">
              <FormInput v-model="form.name" label="Nome do cargo" :disabled="locked" :error="errors.name || ''" required @update:model-value="delete errors.name" />
              <FormInput v-model="form.description" label="Descrição (opcional)" placeholder="Ex.: Atende só os próprios pacientes" :disabled="locked" :error="errors.description || ''" @update:model-value="delete errors.description" />
            </div>
          </PatientPanel>
          <PatientPanel v-if="hasDoctorSeats" title="Atendimento" flush class="doctor-option">
            <SwitchRow :model-value="isDoctor" label="Este cargo atende como médico" :detail="doctorDetail" :disabled="locked || isDoctorModel" @update:model-value="setDoctor" />
            <p v-if="errors.baseRole" class="error in-panel" role="alert">{{ errors.baseRole }}</p>
          </PatientPanel>
          <PatientPanel v-if="!isDoctor" title="Tipo do cargo" flush><ChoiceList v-model="form.baseRole" :options="typeOptions" :search-from="Infinity" label="Tipo do cargo" /></PatientPanel>
          <PatientPanel v-if="!locked" title="Começar de um modelo" hint="opcional">
            <ChipChoice :model-value="preset" :options="presetChips" label="Começar de um modelo" @update:model-value="applyPreset(String($event))" />
            <p v-if="presetName" class="help">Copiamos as permissões de "{{ presetName }}". Agora ajuste o que for diferente em cada área.</p>
          </PatientPanel>
          <AppButton class="go" variant="outline" @click="goTo('visao-geral')">Continuar</AppButton>
        </template>

        <!-- Visão geral -->
        <template v-else-if="panel === 'visao-geral' && !isSearching">
          <h3>O que {{ shownName }} faz</h3>
          <PatientPanel v-for="group in overview" :key="group.id" :title="group.label" flush>
            <button v-for="item in group.items" :key="item.module" type="button" class="area" @click="goTo(item.module)">
              <span class="words"><strong>{{ item.label }}</strong><small>{{ item.text }}</small></span>
              <span class="level"><i class="dot" :class="item.access" />{{ ACCESS_LABEL[item.access] }}</span>
              <AnimatedIcon class="arrow" name="next" :size="16" />
            </button>
          </PatientPanel>
        </template>

        <!-- Por área, ou o resultado da busca -->
        <template v-else>
          <p class="help">{{ isSearching ? `Resultados para "${search.trim()}". Limpe a busca para voltar às áreas.` : 'Ligado = a pessoa vê a tela ou o botão. Desligado = ele nem aparece para ela.' }}</p>
          <PatientPanel v-for="block in blocks" :key="block.module" :title="block.label" :hint="ACCESS_LABEL[block.access]" flush>
            <template v-if="!locked" #actions><span class="whole">Área inteira<Switch :model-value="block.allOn" :aria-label="`Marcar ${block.label} inteiro`" @update:model-value="toggleModule(block.module, $event)" /></span></template>
            <p class="text">{{ block.text }}</p>
            <div v-for="entry in block.entries" :key="entry.key" class="permission">
              <SwitchRow :model-value="Boolean(perms[entry.key])" :label="entry.label" :detail="entry.description" :disabled="locked || !canTouch(entry.key)" @update:model-value="toggle(entry.key, $event)" />
              <div v-if="entry.scoped && perms[entry.key]" class="more">
                <ChipChoice :model-value="perms[entry.key]" :options="scopeChoices(entry.key)" :label="`Alcance de ${entry.label}`" :disabled="locked || !canTouch(entry.key)" @update:model-value="setScope(entry.key, $event as GrantedScope)" />
                <p>{{ SCOPE_NOTE[perms[entry.key]!] }}</p>
                <p v-if="!isDoctor && perms[entry.key] === 'own' && entry.module !== 'prontuarios'" class="warn">Este cargo não atende como médico, então a lista ficaria vazia. Escolha outro alcance.</p>
                <p v-if="!locked && capNote(entry.key)" class="warn">{{ capNote(entry.key) }}</p>
              </div>
              <div v-if="issueOf.get(entry.key)" class="more">
                <p class="warn">{{ issueOf.get(entry.key)!.message }}</p>
                <AppButton v-if="canFixKey(entry.key)" size="sm" variant="outline" @click="fixOne(entry.key)">{{ issueOf.get(entry.key)!.kind === 'scope' ? 'Igualar alcance' : `Ligar "${permissionName(issueOf.get(entry.key)!.fix)}"` }}</AppButton>
              </div>
              <p v-if="!locked && needsDoctor(entry.key)" class="more warn">{{ doctorNote }}</p>
              <p v-else-if="!locked && keptDoctorKeys.has(entry.key) && !isDoctor" class="more warn">Acesso de médico que este cargo já tinha. Se desligar e salvar, só volta em cargo de médico.</p>
              <p v-else-if="!locked && !canTouch(entry.key)" class="more warn">Você não tem esse acesso, então não pode concedê-lo.</p>
            </div>
          </PatientPanel>
          <p v-if="isSearching && !blocks.length" class="empty">Nenhuma permissão encontrada. Tente "financeiro", "prontuário" ou "iniciar atendimento".</p>
        </template>
      </div>
    </div>
  </StepDrawer>
</template>

<style scoped>
p, ul { margin: 0; padding: 0; }
small, .help, .text, .more { font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-muted); }
.warn, .more.warn { color: var(--ds-warning-text); }
.error { font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.in-panel { padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border-danger); }
.conflict { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); border-radius: var(--ds-radius-md); background: var(--ds-warning-bg); line-height: 1.5; color: var(--ds-warning-text); }

.count { display: grid; gap: var(--ds-space-2); font-size: var(--ds-font-base); font-variant-numeric: tabular-nums; }
.count strong { font-size: var(--ds-font-xl); font-weight: 600; }
.count ul { display: flex; flex-wrap: wrap; gap: 4px var(--ds-space-4); font-size: var(--ds-font-sm); color: var(--ds-text-muted); list-style: none; }
.count li, .level { display: inline-flex; align-items: center; gap: 6px; }
.bar { display: flex; gap: 2px; height: 8px; border-radius: 99px; overflow: hidden; }
.bar i { flex: 0 1 0; transition: flex-grow var(--ds-duration-slow) ease; }
.dot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.full { background: var(--azul-principal); }
.partial { background: var(--ds-brand-400); }
.none { background: var(--ds-slate-300); }

.body { display: grid; gap: var(--ds-space-4); }
.rail { display: grid; align-content: start; gap: var(--ds-space-3); min-width: 0; }
.rail-list { display: grid; gap: 2px; }
.rail-list p { padding: var(--ds-space-3) var(--ds-space-3) 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.rail-item { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 36px; padding: 0 var(--ds-space-3); border: 0; border-radius: var(--ds-radius-sm); background: none; font: inherit; font-size: var(--ds-font-base); color: var(--ds-text); text-align: left; cursor: pointer; }
.rail-item span { flex: 1; }
.rail-item small { font-variant-numeric: tabular-nums; }
.rail-item:hover { background: var(--ds-surface-subtle); }
.rail-item.is-active { background: var(--ds-surface-brand); font-weight: 600; color: var(--azul-principal); }
.rail-item:focus-visible, .area:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.issue-mark { color: var(--ds-warning-solid); }

.content { display: grid; align-content: start; gap: var(--ds-space-4); min-width: 0; }
h3 { font-size: var(--ds-font-md); font-weight: 600; }
.help { margin-top: var(--ds-space-2); }
.content > .help { margin: 0; }
.go, .back { justify-self: start; }
.area { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 60px; padding: 10px var(--ds-space-4); border: 0; background: none; font: inherit; font-size: var(--ds-font-base); color: var(--ds-text); text-align: left; cursor: pointer; }
.area + .area, .permission { border-top: 1px solid var(--ds-border); }
.area:hover { background: var(--ds-surface-subtle); }
.words { flex: 1; display: grid; gap: 2px; min-width: 0; }
.words strong { font-weight: 500; }
.level { font-size: var(--ds-font-sm); white-space: nowrap; color: var(--ds-text-secondary); }
.arrow { color: var(--ds-text-subtle); }
.whole { display: flex; align-items: center; gap: var(--ds-space-2); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.text { padding: var(--ds-space-3) var(--ds-space-4); }
.more { display: grid; justify-items: start; gap: var(--ds-space-2); padding: 0 var(--ds-space-4) var(--ds-space-3); }
.empty { padding: var(--ds-space-8) var(--ds-space-4); text-align: center; line-height: 1.5; color: var(--ds-text-muted); }
@media (min-width: 900px) { .body { grid-template-columns: 260px minmax(0, 1fr); gap: var(--ds-space-6); } }
@media (max-width: 768px) { .rail-item { min-height: 40px; } }
@media (max-width: 640px) { .area, .text, .more { padding-inline: var(--ds-space-3); } }
@media (prefers-reduced-motion: reduce) { .bar i { transition: none; } }
</style>

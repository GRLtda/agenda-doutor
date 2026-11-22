<script setup lang="ts">
/**
 * Criar/editar cargo em três etapas: dados do cargo, visão geral e ajuste por
 * área (interruptor por ação e alcance por linha). A contagem de permissões
 * fica sempre visível e o que o próprio membro não tem aparece bloqueado com o
 * motivo (anti-escalação). Ver docs/permissoes.md#tela-de-gestão.
 */
import { computed, reactive, ref, watch } from 'vue'
import { ShieldCheck, AlertTriangle, Search, Lock } from 'lucide-vue-next'
import SideDrawer from '@/components/global/SideDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import Switch from '@/components/global/Switch.vue'
import AppButton from '@/components/global/AppButton.vue'
import { PERMISSION_CATALOG, PERMISSION_ENTRIES, SCOPE_LABELS } from '@/permissions/catalog'
import type { GrantedScope, PermissionKey, PermissionModule } from '@/permissions/catalog'
import { BASE_ROLE_CHOICES, MODULE_GROUPS, SCOPE_NOTE, SCOPE_SHORT } from '@/permissions/groups'
import { summarizeModule } from '@/permissions/summary'
import type { PermissionMap } from '@/permissions/summary'
import { readPermissionError } from '@/permissions/apiError'
import { createRole, updateRole } from '@/api/permissions'
import type { BaseRole, ClinicRole } from '@/api/permissions'
import { usePermissionsStore } from '@/stores/permissions'

const props = defineProps<{ role: ClinicRole | null; roles: ClinicRole[]; readOnly?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved', role: ClinicRole): void }>()

const mine = usePermissionsStore()
const SCOPE_RANK: Record<GrantedScope, number> = { own: 1, unit: 2, all: 3 }
const ACCESS_LABEL = { full: 'Acesso total', partial: 'Parcial', none: 'Sem acesso' } as const
const TOTAL = PERMISSION_ENTRIES.length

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
const shownName = computed(() => form.name.trim() || 'este cargo')

function load(role: ClinicRole | null): void {
  form.name = role?.name ?? ''
  form.description = role?.description ?? ''
  form.baseRole = role && role.baseRole !== 'owner' ? role.baseRole : 'recepcionista'
  perms.value = Object.fromEntries((role?.permissions ?? []).map((p) => [p.key, p.scope]))
  revision.value = role?.revision ?? 1
  conflict.value = null
  formError.value = ''
  for (const key of Object.keys(errors)) delete errors[key]
}
watch(() => props.role, load, { immediate: true })
if (locked.value) panel.value = 'resumo'

const presetChoices = computed(() => props.roles.filter((r) => r._id !== props.role?._id))
const presetRole = computed(() => props.roles.find((r) => r._id === preset.value) ?? null)

/** O ator só concede o que tem, com alcance igual ou menor (o dono pode tudo). */
const maxScopeFor = (key: PermissionKey): GrantedScope | null => (mine.isOwner ? 'all' : mine.scopeOf(key))
// Sem o acesso, o membro não liga nem desliga a linha (a API recusaria igual).
const canTouch = (key: PermissionKey): boolean => mine.isOwner || Boolean(maxScopeFor(key))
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

function goTo(next: string): void {
  search.value = ''
  panel.value = next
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
  const source = props.roles.find((r) => r._id === roleId)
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
    panel.value = 'dados'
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
    } else if (info.field === 'name' || info.field === 'description') {
      errors[info.field] = info.message
      panel.value = 'dados'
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
  <SideDrawer size="xxl" @close="emit('close')">
    <template #header>
      <div class="role-editor__header">
        <ShieldCheck :size="22" aria-hidden="true" />
        <div>
          <h2>{{ title }}</h2>
          <p v-if="isProtected">O cargo de proprietário sempre tem acesso total e não pode ser alterado.</p>
          <p v-else-if="readOnly">Visualização somente leitura: veja exatamente o que este cargo libera.</p>
          <p v-else>Escolha o que este cargo vê e faz. O que ficar desligado não aparece para quem tiver o cargo.</p>
        </div>
      </div>
    </template>

    <div class="role-editor">
      <div v-if="formError" class="role-editor__alert" role="alert">
        <AlertTriangle :size="18" aria-hidden="true" />
        <span>{{ formError }}</span>
        <AppButton v-if="conflict" size="sm" variant="secondary" @click="reloadFromConflict">Carregar a versão atual</AppButton>
      </div>

      <div class="role-editor__count" aria-live="polite">
        <div class="role-editor__count-main">
          <span><strong>{{ onCount }}</strong> de {{ TOTAL }} permissões ligadas</span>
          <span class="role-editor__progress" aria-hidden="true"><span :style="{ width: `${Math.round((onCount / TOTAL) * 100)}%` }"></span></span>
        </div>
        <ul class="role-editor__levels">
          <li><span class="dot dot--full"></span>{{ levelCounts.full }} áreas com acesso total</li>
          <li><span class="dot dot--partial"></span>{{ levelCounts.partial }} parciais</li>
          <li><span class="dot dot--none"></span>{{ levelCounts.none }} sem acesso</li>
        </ul>
      </div>
      <p v-if="errors.permissions" class="role-editor__field-error" role="alert">{{ errors.permissions }}</p>

      <div class="role-editor__body">
        <nav class="role-editor__rail" aria-label="Áreas do cargo">
          <FormInput v-model="search" label="Buscar permissão" placeholder="Ex.: financeiro, prontuário" :icon="Search" />
          <button type="button" class="rail-item rail-item--step" :class="{ 'is-active': panel === 'dados' && !isSearching }" @click="goTo('dados')">
            <strong>1 · Dados do cargo</strong><small>Nome, categoria e ponto de partida</small>
          </button>
          <button type="button" class="rail-item rail-item--step" :class="{ 'is-active': panel === 'resumo' && !isSearching }" @click="goTo('resumo')">
            <strong>2 · Visão geral</strong><small>Veja tudo numa tela só</small>
          </button>
          <p class="rail-title">3 · Ajustar por área</p>
          <div v-for="group in railGroups" :key="group.id" class="rail-group">
            <span class="rail-group__label">{{ group.label }}</span>
            <button v-for="item in group.items" :key="item.module" type="button" class="rail-item" :class="{ 'is-active': panel === item.module && !isSearching }" @click="goTo(item.module)">
              <span class="dot dot--round" :class="`dot--${item.access}`"></span>
              <span class="rail-item__label">{{ item.label }}</span>
              <small>{{ item.count }}</small>
            </button>
          </div>
        </nav>

        <div class="role-editor__content">
          <!-- 1. Dados do cargo -->
          <section v-if="panel === 'dados' && !isSearching" class="step">
            <div>
              <h3>Dados do cargo</h3>
              <p class="muted">Três informações simples. As permissões você ajusta depois.</p>
            </div>
            <FormInput v-model="form.name" label="Nome do cargo" :disabled="locked" :error="errors.name || ''" required @update:model-value="delete errors.name" />
            <FormInput v-model="form.description" label="Descrição (opcional)" placeholder="Ex.: Atende só os próprios pacientes" :disabled="locked" :error="errors.description || ''" @update:model-value="delete errors.description" />

            <fieldset class="choices" :disabled="locked || Boolean(role?.isSystem)">
              <legend>Categoria</legend>
              <button v-for="choice in BASE_ROLE_CHOICES" :key="choice.value" type="button" class="choice" :class="{ 'is-selected': form.baseRole === choice.value }" :aria-pressed="form.baseRole === choice.value" :disabled="locked || Boolean(role?.isSystem)" @click="form.baseRole = choice.value">
                <span class="choice__radio"><span></span></span>
                <span><strong>{{ choice.label }}</strong><small>{{ choice.description }}</small></span>
              </button>
            </fieldset>

            <div v-if="!locked" class="presets">
              <p class="presets__label">Começar de um modelo <span class="muted">(opcional)</span></p>
              <div class="presets__chips">
                <button type="button" class="preset" :class="{ 'is-selected': preset === '' }" :aria-pressed="preset === ''" @click="applyPreset('')">Em branco</button>
                <button v-for="r in presetChoices" :key="r._id" type="button" class="preset" :class="{ 'is-selected': preset === r._id }" :aria-pressed="preset === r._id" @click="applyPreset(r._id)">{{ r.name }}</button>
              </div>
              <p v-if="presetRole" class="presets__note">Copiamos as permissões de "{{ presetRole.name }}". Agora ajuste o que for diferente na etapa 3.</p>
            </div>

            <div><AppButton variant="primary" @click="goTo('resumo')">Continuar</AppButton></div>
          </section>

          <!-- 2. Visão geral -->
          <section v-else-if="panel === 'resumo' && !isSearching" class="step">
            <div>
              <h3>Visão geral: o que {{ shownName }} faz</h3>
              <p class="muted">Cada cartão é uma área do sistema. Clique em um para ajustar as permissões dela.</p>
            </div>
            <div v-for="group in overview" :key="group.id" class="overview-group">
              <p class="overview-group__label">{{ group.label }}</p>
              <div class="overview-group__grid">
                <button v-for="item in group.items" :key="item.module" type="button" class="overview-card" @click="goTo(item.module)">
                  <span class="overview-card__top"><strong>{{ item.label }}</strong><span class="level" :class="`level--${item.access}`">{{ ACCESS_LABEL[item.access] }}</span></span>
                  <span class="overview-card__text">{{ item.text }}</span>
                </button>
              </div>
            </div>
          </section>

          <!-- 3. Por área (ou resultado da busca) -->
          <section v-else class="step">
            <p class="muted">
              {{ isSearching ? `Resultados para "${search.trim()}". Limpe a busca para voltar às áreas.` : 'Ligado = a pessoa vê a tela ou o botão. Desligado = ele nem aparece para ela.' }}
            </p>
            <article v-for="block in blocks" :key="block.module" class="role-module" :aria-labelledby="`mod-${block.module}`">
              <header class="role-module__header">
                <div>
                  <div class="role-module__title">
                    <h4 :id="`mod-${block.module}`">{{ block.label }}</h4>
                    <span class="level" :class="`level--${block.access}`">{{ ACCESS_LABEL[block.access] }}</span>
                  </div>
                  <p>{{ block.text }}</p>
                </div>
                <div v-if="!locked" class="role-module__all">
                  <span class="muted">Marcar área inteira</span>
                  <Switch :model-value="block.allOn" :label="`Marcar ${block.label} inteiro`" class="hide-label" @update:model-value="toggleModule(block.module, $event)" />
                </div>
              </header>
              <ul class="role-module__list">
                <li v-for="entry in block.entries" :key="entry.key" class="role-row" :class="{ 'is-on': perms[entry.key] }">
                  <div class="role-row__line">
                    <div class="role-row__text">
                      <span class="role-row__label">{{ entry.label }}</span>
                      <span class="role-row__desc">{{ entry.description }}</span>
                    </div>
                    <Switch :model-value="Boolean(perms[entry.key])" :label="entry.label" class="hide-label" :disabled="locked || !canTouch(entry.key)" @update:model-value="toggle(entry.key, $event)" />
                  </div>
                  <div v-if="entry.scoped && perms[entry.key]" class="role-row__scope">
                    <p class="role-row__scope-title">De quais registros? <span class="muted">(alcance)</span></p>
                    <div class="segmented" role="group" :aria-label="`Alcance de ${entry.label}`">
                      <button v-for="choice in scopeChoices(entry.key)" :key="choice.value" type="button" class="segmented__option" :class="{ 'is-selected': perms[entry.key] === choice.value }" :aria-pressed="perms[entry.key] === choice.value" :disabled="locked || !canTouch(entry.key) || choice.disabled" @click="setScope(entry.key, choice.value)">{{ choice.label }}</button>
                    </div>
                    <p class="role-row__scope-note">{{ SCOPE_NOTE[perms[entry.key]!] }}</p>
                    <p v-if="!locked && capNote(entry.key)" class="role-row__blocked">{{ capNote(entry.key) }}</p>
                  </div>
                  <p v-if="!locked && !canTouch(entry.key)" class="role-row__blocked"><Lock :size="13" aria-hidden="true" /> Você não tem esse acesso, então não pode concedê-lo.</p>
                </li>
              </ul>
            </article>
            <div v-if="isSearching && !blocks.length" class="role-editor__empty">
              <strong>Nenhuma permissão encontrada</strong>
              <span>Tente outra palavra, como "financeiro", "prontuário" ou "iniciar atendimento".</span>
            </div>
          </section>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="role-editor__footer">
        <AppButton variant="default" @click="emit('close')">{{ locked ? 'Fechar' : 'Cancelar' }}</AppButton>
        <AppButton v-if="!locked" variant="primary" :loading="saving" @click="save">{{ role ? 'Salvar cargo' : 'Criar cargo' }}</AppButton>
      </div>
    </template>
  </SideDrawer>
</template>

<style scoped>
.muted { color: var(--ds-text-muted, #64748b); font-weight: 400; }
.role-editor { display: flex; flex-direction: column; gap: var(--ds-space-4, 1rem); }
.role-editor__header { display: flex; gap: 0.75rem; align-items: flex-start; padding: var(--ds-space-5, 1.25rem); }
.role-editor__header h2 { margin: 0; font-size: 1.15rem; }
.role-editor__header p { margin: 0.25rem 0 0; color: var(--ds-text-muted, #64748b); font-size: 0.9rem; }
.role-editor__alert { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; padding: 0.75rem 1rem; border-radius: var(--ds-radius-md, 12px); background: var(--ds-warning-bg, #fffbeb); color: var(--ds-warning-text, #92400e); }
.role-editor__field-error { margin: 0; color: var(--ds-text-danger, #dc2626); font-size: 0.9rem; }

.role-editor__count { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.5rem; font-size: 0.9rem; color: var(--ds-text-secondary, #334155); }
.role-editor__count-main { display: flex; align-items: center; gap: 0.75rem; }
.role-editor__count strong { font-size: 1rem; color: var(--ds-text, #0f172a); }
.role-editor__progress { width: 140px; height: 6px; border-radius: 3px; background: var(--ds-border, #e6eaf0); overflow: hidden; }
.role-editor__progress span { display: block; height: 100%; background: var(--azul-principal, #0057ff); border-radius: 3px; }
.role-editor__levels { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: 0.8rem; color: var(--ds-text-muted, #64748b); }
.role-editor__levels li { display: inline-flex; align-items: center; gap: 0.35rem; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #cbd5e1; flex: 0 0 8px; }
.dot--partial { background: #6b93ff; }
.dot--full { background: var(--azul-principal, #0057ff); }
.dot--round { width: 10px; height: 10px; flex-basis: 10px; }

.role-editor__body { display: flex; flex-direction: column; gap: 1rem; border-top: 1px solid var(--ds-border, #e6eaf0); padding-top: 1rem; }
@media (min-width: 900px) { .role-editor__body { flex-direction: row; align-items: flex-start; } .role-editor__rail { flex: 0 0 260px; } }
.role-editor__rail { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.role-editor__content { flex: 1; min-width: 0; }
.rail-title { margin: 0.85rem 0 0.15rem; padding: 0 0.75rem; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--ds-text-muted, #64748b); }
.rail-group { display: flex; flex-direction: column; gap: 1px; margin-bottom: 0.4rem; }
.rail-group__label { padding: 0.35rem 0.75rem 0.1rem; font-size: 0.75rem; font-weight: 600; color: var(--ds-text-secondary, #334155); }
.rail-item { display: flex; align-items: center; gap: 0.6rem; width: 100%; text-align: left; padding: 0.45rem 0.75rem; border: 1px solid transparent; border-radius: var(--ds-radius-sm, 8px); background: transparent; font: inherit; font-size: 0.9rem; color: var(--ds-text, #0f172a); cursor: pointer; }
.rail-item:hover { background: var(--ds-surface-muted, #f1f4f8); }
.rail-item.is-active { background: var(--ds-surface-brand, #eef2ff); border-color: #c7d7fe; color: #0a3fb4; font-weight: 600; }
.rail-item__label { flex: 1; }
.rail-item small { color: var(--ds-text-muted, #64748b); font-weight: 400; }
.rail-item--step { flex-direction: column; align-items: flex-start; gap: 0; padding: 0.55rem 0.75rem; }
.rail-item--step small { font-size: 0.78rem; }

.step { display: flex; flex-direction: column; gap: 1.25rem; max-width: 760px; }
.step h3 { margin: 0; font-size: 1.1rem; }
.step p { margin: 0; }
.choices { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
.choices legend { padding: 0; margin-bottom: 0.5rem; font-weight: 600; }
.choice { display: flex; align-items: center; gap: 0.85rem; text-align: left; padding: 0.7rem 1rem; border-radius: var(--ds-radius-md, 12px); border: 1px solid var(--ds-border-control, #e5e7eb); background: var(--ds-surface, #fff); font: inherit; cursor: pointer; }
.choice:disabled { cursor: not-allowed; opacity: 0.7; }
.choice.is-selected { border-color: var(--azul-principal, #0057ff); background: var(--ds-surface-brand, #eef2ff); box-shadow: 0 0 0 1px var(--azul-principal, #0057ff); }
.choice strong { display: block; }
.choice small { display: block; color: var(--ds-text-muted, #64748b); font-size: 0.82rem; }
.choice__radio { flex: 0 0 20px; width: 20px; height: 20px; border-radius: 50%; border: 2px solid #cbd5e1; display: flex; align-items: center; justify-content: center; }
.choice__radio span { width: 10px; height: 10px; border-radius: 50%; background: transparent; }
.choice.is-selected .choice__radio { border-color: var(--azul-principal, #0057ff); }
.choice.is-selected .choice__radio span { background: var(--azul-principal, #0057ff); }
.presets__label { font-weight: 600; margin-bottom: 0.5rem !important; }
.presets__chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.preset { height: 36px; padding: 0 1rem; border-radius: var(--ds-radius-full, 9999px); border: 1px solid #d1d5db; background: var(--ds-surface, #fff); font: inherit; font-weight: 600; font-size: 0.9rem; cursor: pointer; }
.preset.is-selected { background: var(--azul-principal, #0057ff); border-color: var(--azul-principal, #0057ff); color: #fff; }
.presets__note { margin-top: 0.5rem !important; font-size: 0.85rem; color: var(--ds-success-text, #047857); }

.overview-group { display: flex; flex-direction: column; gap: 0.5rem; }
.overview-group__label { font-size: 0.75rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--ds-text-muted, #64748b); }
.overview-group__grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 0.6rem; }
.overview-card { display: flex; flex-direction: column; align-items: flex-start; gap: 0.35rem; text-align: left; padding: 0.7rem 0.9rem; border-radius: var(--ds-radius-md, 12px); border: 1px solid var(--ds-border, #e6eaf0); background: var(--ds-surface, #fff); font: inherit; color: inherit; cursor: pointer; }
.overview-card:hover { border-color: #c7d7fe; }
.overview-card__top { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; width: 100%; }
.overview-card__text { font-size: 0.82rem; color: var(--ds-text-secondary, #334155); }

.level { font-size: 0.75rem; font-weight: 600; padding: 0.1rem 0.55rem; border-radius: var(--ds-radius-full, 9999px); white-space: nowrap; border: 1px solid; }
.level--full { background: var(--azul-principal, #0057ff); color: #fff; border-color: var(--azul-principal, #0057ff); }
.level--partial { background: #e8efff; color: #0a3fb4; border-color: #c7d7fe; }
.level--none { background: var(--ds-surface-muted, #f1f4f8); color: var(--ds-text-secondary, #334155); border-color: var(--ds-border, #e6eaf0); }

.role-module { border: 1px solid var(--ds-border, #e6eaf0); border-radius: var(--ds-radius-lg, 14px); overflow: hidden; }
.role-module__header { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; padding: 0.9rem 1.1rem; background: var(--ds-surface-subtle, #f9fafc); border-bottom: 1px solid var(--ds-border, #e6eaf0); }
.role-module__title { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
.role-module__header h4 { margin: 0; font-size: 1.05rem; }
.role-module__header p { margin: 0.25rem 0 0; font-size: 0.88rem; color: var(--ds-text-secondary, #334155); }
.role-module__all { display: flex; align-items: center; gap: 0.6rem; font-size: 0.85rem; }
.role-module__list { list-style: none; margin: 0; padding: 0; }
.role-row { padding: 0.9rem 1.1rem; background: var(--ds-surface-subtle, #f9fafc); }
.role-row.is-on { background: var(--ds-surface, #fff); }
.role-row + .role-row { border-top: 1px solid var(--ds-border-subtle, #eef1f5); }
.role-row__line { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
.role-row__text { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.role-row__label { font-weight: 600; }
.role-row__desc { font-size: 0.85rem; color: var(--ds-text-muted, #64748b); }
.role-row__scope { margin-top: 0.75rem; padding: 0.75rem 0.9rem; border-radius: var(--ds-radius-md, 12px); background: var(--ds-surface-brand, #eef2ff); border: 1px solid #dbe5ff; display: flex; flex-direction: column; gap: 0.5rem; }
.role-row__scope-title { margin: 0; font-size: 0.85rem; font-weight: 600; }
.role-row__scope-note { margin: 0; font-size: 0.85rem; color: var(--ds-text-secondary, #334155); }
.segmented { display: inline-flex; flex-wrap: wrap; align-self: flex-start; gap: 2px; padding: 3px; border-radius: var(--ds-radius-md, 12px); background: #e3eaff; }
.segmented__option { height: 32px; padding: 0 0.9rem; border: 0; border-radius: var(--ds-radius-sm, 8px); background: transparent; color: #1e3a8a; font: inherit; font-size: 0.85rem; font-weight: 600; cursor: pointer; }
.segmented__option.is-selected { background: var(--azul-principal, #0057ff); color: #fff; }
.segmented__option:disabled { color: #94a3b8; cursor: not-allowed; }
.segmented__option.is-selected:disabled { color: #fff; opacity: 0.7; }
.role-row__blocked { display: flex; align-items: center; gap: 0.4rem; margin: 0.5rem 0 0; font-size: 0.82rem; color: var(--ds-warning-text, #92400e); }
.role-editor__empty { display: flex; flex-direction: column; gap: 0.25rem; align-items: center; text-align: center; padding: 2.5rem 1rem; color: var(--ds-text-muted, #64748b); }
.role-editor__empty strong { color: var(--ds-text, #0f172a); }
.hide-label :deep(.switch-label) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.role-editor__footer { display: flex; justify-content: flex-end; gap: 0.75rem; padding: var(--ds-space-4, 1rem) var(--ds-space-5, 1.25rem); }
</style>

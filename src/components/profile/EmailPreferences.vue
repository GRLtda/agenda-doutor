<script setup>
/**
 * Preferências de e-mail da conta (aba "E-mails" do perfil).
 *
 * - Mostra os tipos de e-mail que a pessoa pode escolher receber, agrupados.
 * - Tipos obrigatórios (recuperação, códigos, segurança) aparecem como fixos.
 * - Tipos desativados pela administração ficam com o controle travado, e a
 *   escolha da pessoa é preservada (docs/preferencias-email.md).
 * - Comunicados promocionais exigem consentimento explícito, editável aqui.
 * - Erros de campo vão no controle; toast só para sucesso/falha global.
 */
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'vue-toastification'
import { Info } from 'lucide-vue-next'
import { getEmailPreferences, updateEmailPreferences } from '@/api/emailPreferences'
import AppButton from '@/components/global/AppButton.vue'
import Switch from '@/components/global/Switch.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'

const toast = useToast()

const isLoading = ref(true)
const isSaving = ref(false)
const loadError = ref(null)
const types = ref([])
const consent = ref({ marketing: false })
const original = ref(null)
const CATEGORY_ORDER = ['security', 'account', 'operational', 'announcement']
const CATEGORY_TITLES = {
  security: 'Segurança e acesso',
  account: 'Ações da conta',
  operational: 'Operacionais',
  announcement: 'Comunicados',
}

const groups = computed(() => {
  const byCategory = new Map()
  for (const entry of types.value) {
    if (!byCategory.has(entry.category)) byCategory.set(entry.category, [])
    byCategory.get(entry.category).push(entry)
  }
  return CATEGORY_ORDER
    .filter(category => byCategory.has(category))
    .map(category => ({ category, title: CATEGORY_TITLES[category], items: byCategory.get(category) }))
})

const draft = computed(() => ({
  types: types.value.map(entry => ({ type: entry.type, enabled: entry.userEnabled })),
  consent: consent.value.marketing,
}))

const hasUnsavedChanges = computed(() =>
  !original.value || JSON.stringify(draft.value) !== JSON.stringify(original.value))

const selectableTypes = computed(() =>
  types.value.filter(entry => entry.userConfigurable && !entry.disabledByAdmin))

async function load() {
  isLoading.value = true
  loadError.value = null
  try {
    const { data } = await getEmailPreferences()
    types.value = (data?.types ?? []).map(enhance)
    consent.value = { marketing: data?.consent?.marketing === true }
    original.value = JSON.parse(JSON.stringify(draft.value))
  } catch {
    loadError.value = 'Não foi possível carregar suas preferências de e-mail agora. Verifique a conexão e tente de novo.'
  } finally {
    isLoading.value = false
  }
}

function enhance(entry) {
  // O que o usuário controla: tipo configurável e não travado pela administração.
  return {
    ...entry,
    userEnabled: entry.userConfigurable && !entry.disabledByAdmin ? entry.enabled : entry.stored ?? entry.enabled,
    userConfigurable: entry.userConfigurable && !entry.disabledByAdmin,
  }
}

function userMessage(entry) {
  if (entry.mandatory) return 'Sempre enviado: é essencial para a segurança da sua conta.'
  if (entry.disabledByAdmin) return 'Desativado pela administração. Sua escolha fica guardada e volta a valer se o tipo for reativado.'
  return null
}

function toggle(entry, value) {
  const target = types.value.find(candidate => candidate.type === entry.type)
  if (!target || !target.userConfigurable) return
  target.userEnabled = value
}

async function save() {
  if (!hasUnsavedChanges.value || isSaving.value) return
  isSaving.value = true
  try {
    const payload = {
      preferences: selectableTypes.value.map(entry => ({ type: entry.type, enabled: Boolean(entry.userEnabled) })),
    }
    if (consent.value.marketing !== (original.value?.consent ?? consent.value.marketing)) {
      payload.marketingConsent = consent.value.marketing
    }
    const { data } = await updateEmailPreferences(payload)
    types.value = (data?.types ?? []).map(enhance)
    consent.value = { marketing: data?.consent?.marketing === true }
    original.value = JSON.parse(JSON.stringify(draft.value))
    toast.success('Preferências de e-mail salvas!')
  } catch (error) {
    toast.error(error?.response?.data?.error?.message || error?.response?.data?.message
      || 'Não foi possível salvar suas preferências agora. Tente novamente em instantes.')
  } finally {
    isSaving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="email-preferences">
    <div v-if="isLoading" class="preferences-skeleton" role="status" aria-busy="true">
      <span class="sr-only">Carregando suas preferências de e-mail...</span>
      <div v-for="n in 4" :key="n" class="skeleton-item" aria-hidden="true">
        <div class="skeleton-lines">
          <AppSkeleton width="34%" height="14px" bg="var(--ds-surface-muted)" shimmer="var(--ds-surface-subtle)" />
          <AppSkeleton width="70%" height="12px" bg="var(--ds-surface-muted)" shimmer="var(--ds-surface-subtle)" />
        </div>
        <AppSkeleton width="92px" height="28px" border-radius="999px" bg="var(--ds-surface-muted)" shimmer="var(--ds-surface-subtle)" />
      </div>
    </div>

    <div v-else-if="loadError" class="preferences-error">
      <AppEmptyState title="Não carregou agora" :text="loadError" />
      <div class="error-actions">
        <AppButton variant="primary" size="sm" @click="load">Tentar de novo</AppButton>
      </div>
    </div>

    <template v-else>
      <header class="preferences-header">
        <h3 class="section-title">Escolha os e-mails que você recebe</h3>
        <p class="section-description">
          Avisos de segurança, códigos de acesso e recuperação de senha são essenciais e sempre são enviados.
          O administrador da plataforma pode desativar temporariamente um tipo de e-mail: nesse caso sua escolha fica guardada.
        </p>
      </header>

      <section v-for="group in groups" :key="group.category" class="preference-group">
        <h4 class="group-title">{{ group.title }}</h4>
        <div class="group-items">
          <div v-for="entry in group.items" :key="entry.type" class="preference-item">
            <div class="preference-info">
              <h5 class="item-name">{{ entry.label }}</h5>
              <p class="item-description">{{ entry.description }}</p>
              <p v-if="userMessage(entry)" class="item-note">
                <Info :size="13" aria-hidden="true" /> {{ userMessage(entry) }}
              </p>
            </div>
            <div class="preference-control">
              <Switch
                v-if="entry.userConfigurable"
                :model-value="entry.userEnabled"
                :label="entry.userEnabled ? 'Receber' : 'Não receber'"
                :disabled="isSaving"
                @update:model-value="value => toggle(entry, value)"
              />
              <span v-else class="item-locked">{{ entry.mandatory ? 'Sempre enviado' : 'Desativado' }}</span>
            </div>
          </div>
        </div>
      </section>

      <section class="preference-group">
        <h4 class="group-title">Consentimento</h4>
        <div class="group-items">
          <div class="preference-item">
            <div class="preference-info">
              <h5 class="item-name">Novidades e ofertas por e-mail</h5>
              <p class="item-description">
                Aceito receber comunicações promocionais do Agenda Doutor, além dos comunicados operacionais.
                Você pode retirar este consentimento quando quiser.
              </p>
            </div>
            <div class="preference-control">
              <Switch
                v-model="consent.marketing"
                :label="consent.marketing ? 'Aceito' : 'Não aceito'"
                :disabled="isSaving"
              />
            </div>
          </div>
        </div>
      </section>

      <footer v-if="hasUnsavedChanges" class="preferences-footer">
        <AppButton variant="default" :disabled="isSaving" @click="load">Cancelar</AppButton>
        <AppButton variant="primary" :loading="isSaving" @click="save">Salvar preferências</AppButton>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.email-preferences {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.preferences-skeleton {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.skeleton-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 14px 16px;
  border: 1px solid var(--ds-border-subtle);
  border-radius: var(--ds-radius-lg);
}

.skeleton-lines {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.preferences-error {
  padding: 2rem 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.error-actions {
  display: flex;
  justify-content: center;
}

.preferences-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.section-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
  color: var(--ds-text);
}

.section-description {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.5;
  color: var(--ds-text-muted);
}

.preference-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.group-title {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ds-text-muted);
}

.group-items {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--ds-border-subtle);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface);
  overflow: hidden;
}

.preference-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1.25rem;
  padding: 14px 16px;
}

.preference-item + .preference-item {
  border-top: 1px solid var(--ds-border-subtle);
}

.preference-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.item-name {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ds-text);
}

.item-description {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.5;
  color: var(--ds-text-secondary);
}

.item-note {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 0.75rem;
  color: var(--ds-text-muted);
}

.item-locked {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ds-text-muted);
  padding: 5px 12px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-surface-muted);
  white-space: nowrap;
}

.preference-control {
  flex-shrink: 0;
  padding-top: 2px;
}

.preferences-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 4px;
}

@media (max-width: 640px) {
  .preference-item {
    flex-direction: column;
    gap: 10px;
  }

  .preference-control {
    align-self: flex-start;
  }
}
</style>

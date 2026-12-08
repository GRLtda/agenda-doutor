<script setup>
import { ref } from 'vue'
import { UserRound, Plus } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppDateRangePicker from '@/components/global/AppDateRangePicker.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import SearchableSelect from '@/components/global/SearchableSelect.vue'
import StyledMultiSelect from '@/components/global/StyledMultiSelect.vue'
import PasswordInput from '@/components/global/PasswordInput.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import PhoneInputWithDDI from '@/components/global/PhoneInputWithDDI.vue'
import TemplatesTable from '@/components/pages/configuracoes/TemplatesTable.vue'

const search = ref('Maria')
const professional = ref('')
const professionals = [
  { value: '', label: 'Todos os profissionais' },
  { value: 'a', label: 'Dra. Ana Lima' },
  ...['Bruno Reis', 'Carla Souza', 'Diego Alves', 'Elisa Prado', 'Fábio Rocha', 'Gabriela Nunes', 'Hugo Matos'].map(
    (label) => ({ value: label, label: `Dr(a). ${label}` }),
  ),
]
const demoItems = ref([
  { _id: '1', name: 'Termo de botox', isActive: true, questionCount: 8 },
  { _id: '2', name: 'Termo de preenchimento labial', isActive: false, questionCount: 1 },
  { _id: '3', name: 'Termo de bioestimulador', isActive: true, questionCount: 12 },
])
const demoColumns = [{ key: 'status', label: 'Status' }, { key: 'q', label: 'Perguntas' }]
async function demoDelete(ids) {
  demoItems.value = demoItems.value.filter((item) => !ids.includes(item._id))
  return { deleted: ids.length, failed: 0 }
}
const emptyRange = ref(null)
const range = ref([new Date(2026, 11, 1), new Date(2026, 11, 31)])
const text = ref('')
const searchable = ref(null)
const tags = ref([])
const password = ref('')
const money = ref('')
const phone = ref('')
</script>

<template>
  <main class="page">
    <h1>Controles lado a lado</h1>

    <h2>Linha de filtros (busca + select + período + botões)</h2>
    <div id="row-filters" class="ds-toolbar">
      <AppSearchInput v-model="search" class="grow" placeholder="Nome, CPF, telefone ou e-mail" />
      <StyledSelect v-model="professional" class="w-select" :options="professionals" placeholder="Profissional">
        <template #prefix><span class="prefix"><UserRound :size="14" />Profissional:</span></template>
      </StyledSelect>
      <AppDateRangePicker v-model="range" />
      <AppButton variant="outline" size="lg">Limpar</AppButton>
      <AppButton variant="primary" size="lg"><Plus :size="18" />Novo paciente</AppButton>
    </div>

    <h2>Linha de formulário (campos de texto)</h2>
    <div id="row-fields" class="ds-toolbar">
      <FormInput v-model="text" class="grow" placeholder="FormInput" />
      <SearchableSelect v-model="searchable" class="grow" :options="professionals.slice(1)" empty-label="SearchableSelect" />
      <StyledMultiSelect v-model="tags" class="grow" :options="[{ value: 'x', label: 'Tag X' }]" placeholder="MultiSelect" />
      <PasswordInput v-model="password" class="grow" placeholder="Senha" />
      <CurrencyInput class="grow" placeholder="R$ 0,00" />
      <PhoneInputWithDDI v-model="phone" class="grow" />
    </div>

    <h2>Período sem filtro e seletor com prefixo</h2>
    <div id="row-period" class="ds-toolbar">
      <AppDateRangePicker v-model="emptyRange" clearable />
      <StyledSelect v-model="professional" class="w-select" :options="professionals" prefix="Profissional:" :prefix-icon="UserRound" />
      <AppButton variant="secondary" size="lg">Secundário</AppButton>
      <AppButton variant="dangerous" size="lg">Perigo</AppButton>
      <AppButton variant="warning" size="lg">Aviso</AppButton>
    </div>

    <h2>Tabela de modelos com seleção em lote</h2>
    <TemplatesTable :items="demoItems" :columns="demoColumns" caption="Demonstração" :delete-templates="demoDelete">
      <template #cell-status="{ item }">{{ item.isActive ? 'Ativo' : 'Inativo' }}</template>
      <template #cell-q="{ item }">{{ item.questionCount }}</template>
    </TemplatesTable>

    <h2>Erro e desabilitado</h2>
    <div id="row-states" class="ds-toolbar">
      <FormInput v-model="text" class="grow" placeholder="Com erro" error="Informe o nome completo." />
      <StyledSelect v-model="professional" class="grow" :options="professionals" error="Escolha um profissional." />
      <FormInput model-value="Desabilitado" class="grow" disabled />
      <AppButton variant="default" size="lg" disabled>Desabilitado</AppButton>
    </div>

    <h2>Tamanhos de botão</h2>
    <div id="row-buttons" class="ds-toolbar">
      <AppButton variant="outline" size="sm">sm 32</AppButton>
      <AppButton variant="outline">md 40</AppButton>
      <AppButton variant="outline" size="lg">lg 44</AppButton>
      <AppButton variant="primary" size="lg">Primário lg</AppButton>
      <AppButton variant="dangerous" size="lg">Excluir lg</AppButton>
    </div>
  </main>
</template>

<style>
body { margin: 0; background: var(--ds-canvas); font-family: var(--fonte-principal); }
.page { max-width: 1200px; margin: 0 auto; padding: 24px; }
h1 { font-size: 1.5rem; margin: 0 0 8px; }
h2 { font-size: .875rem; color: var(--ds-text-muted); margin: 24px 0 8px; font-weight: 600; }
.ds-toolbar { background: var(--ds-surface); border: 1px solid var(--ds-border); border-radius: 14px; padding: 12px; }
.grow { flex: 1 1 220px; }
.w-select { flex: 0 0 320px; }
.prefix { display: inline-flex; align-items: center; gap: 6px; color: var(--ds-text-muted); font-size: .8125rem; font-weight: 600; white-space: nowrap; }
</style>

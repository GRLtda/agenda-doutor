<script setup>
import { usePermissions } from '@/composables/usePermissions'
// KitsListView.vue — Listagem e gestão de kits de procedimento
// Tabela: StockTableList (AppTableList). Documentação: docs/estoque.md
import { ref, computed, onMounted, watch } from 'vue'
import { useEstoqueStore } from '@/stores/estoque'
import { useProceduresStore } from '@/stores/procedures'
import { useToast } from '@/lib/toast'
import {
  Plus, Package, ChevronDown, ChevronUp, 
  Pencil, Trash2, X, CircleHelp,
} from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import { Checkbox } from '@/components/ui/checkbox'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import StockTableList from '@/components/estoque/StockTableList.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()

const store = useEstoqueStore()
const procStore = useProceduresStore()
const toast = useToast()

const expandido = ref(null)
const showDrawer = ref(false)
const isSaving = ref(false)
const submitError = ref('')
const fieldErrors = ref({})
const kitForm = ref(novoKit())
const page = ref(1)
const listError = ref('')
const selectedKeys = ref([])
const pendingIds = ref([])
const isDeactivating = ref(false)

function novoKit() {
  return { nome: '', descricao: '', procedimentoId: '', ativo: true, itens: [{ produtoId: '', quantidadePadrao: 1 }] }
}

const procedimentoOptions = computed(() => [
  { label: 'Selecione...', value: '' },
  ...procStore.procedures.map(p => ({ label: p.name, value: p._id }))
])

// O catálogo só é baixado ao abrir o formulário. Itens do kit que não vierem nele continuam com o nome salvo.
const produtoOptions = computed(() => {
  const options = store.produtos.map((p) => ({ label: `${p.nome} (${p.unidadeMedida})`, value: p._id }))
  const known = new Set(options.map((option) => option.value))
  for (const item of kitForm.value.itens) {
    if (item.produtoId && item.nomeProduto && !known.has(item.produtoId)) {
      known.add(item.produtoId)
      options.push({ label: item.nomeProduto, value: item.produtoId })
    }
  }
  return [{ label: 'Produto...', value: '' }, ...options]
})

async function carregar() {
  listError.value = ''
  const result = await store.fetchKits({ page: page.value, limit: 20 })
  if (!result.success) listError.value = result.error || 'Não foi possível carregar os kits.'
}

onMounted(async () => {
  // Os procedimentos dão nome à lista; se outra tela já os carregou, não baixa de novo.
  await Promise.all([carregar(), procStore.procedures.length ? null : procStore.fetchProcedures()])
})

async function carregarOpcoes() {
  const [produtos] = await Promise.all([
    store.fetchProdutos({ limit: 100, ativo: true }),
    procStore.procedures.length ? null : procStore.fetchProcedures(),
  ])
  if (!produtos.success) submitError.value = produtos.error || 'Os produtos não foram carregados porque a conexão caiu. Feche e abra de novo.'
}

function abrirFormulario() {
  fieldErrors.value = {}
  submitError.value = ''
  showDrawer.value = true
  carregarOpcoes()
}

function toggleExpandir(id) {
  expandido.value = expandido.value === id ? null : id
}

function abrirNovo() {
  kitForm.value = novoKit()
  abrirFormulario()
}

function abrirEditar(kit) {
  kitForm.value = {
    ...kit,
    descricao: kit.descricao || '',
    itens: kit.itens?.map((i) => ({ 
      produtoId: i.produtoId?._id || i.produtoId, 
      nomeProduto: i.nomeProduto,
      quantidadePadrao: i.quantidadePadrao || i.quantidade,
    })) || [],
  }
  abrirFormulario()
}

function fecharDrawer() { showDrawer.value = false; submitError.value = '' }

function adicionarItem() {
  kitForm.value.itens.push({ produtoId: '', quantidadePadrao: 1 })
}

function removerItem(idx) {
  kitForm.value.itens.splice(idx, 1)
  fieldErrors.value = {} // os erros dos itens são por posição
}

function validar() {
  const errors = {}
  if (!kitForm.value.nome?.trim()) errors.nome = 'Informe o nome do kit.'
  if (!kitForm.value.procedimentoId) errors.procedimentoId = 'Escolha o procedimento deste kit.'
  kitForm.value.itens.forEach((item, idx) => {
    const produto = store.produtos.find((p) => p._id === item.produtoId)
    if (!item.produtoId) errors[`itens.${idx}.produtoId`] = 'Escolha o produto.'
    if (!(Number(item.quantidadePadrao) > 0)) errors[`itens.${idx}.quantidadePadrao`] = 'Informe uma quantidade maior que zero.'
    else if (produto?.aceitaFracao === false && !Number.isInteger(Number(item.quantidadePadrao))) {
      errors[`itens.${idx}.quantidadePadrao`] = `"${produto.nome}" não aceita quantidade quebrada. Informe um número inteiro.`
    }
  })
  return errors
}

const clearError = (field) => { delete fieldErrors.value[field] }
const itemError = (idx) => fieldErrors.value[`itens.${idx}.produtoId`] || fieldErrors.value[`itens.${idx}.quantidadePadrao`]

async function salvar() {
  if (isSaving.value) return
  submitError.value = ''
  fieldErrors.value = validar()
  if (Object.keys(fieldErrors.value).length) return
  isSaving.value = true
  try {
    const isEdit = !!kitForm.value._id
    const payload = { ...kitForm.value, itens: kitForm.value.itens.map(({ produtoId, quantidadePadrao }) => ({ produtoId, quantidadePadrao })) }
    const result = isEdit
      ? await store.updateKit(kitForm.value._id, payload)
      : await store.createKit(payload)

    if (result.success) {
      toast.success(isEdit ? 'Kit atualizado!' : 'Kit criado!')
      fecharDrawer()
    } else if (result.fields) {
      fieldErrors.value = result.fields
    } else {
      submitError.value = result.error || 'O kit não foi salvo porque a conexão caiu. Tente de novo.'
    }
  } finally {
    isSaving.value = false
  }
}

// Desativar (um ou vários) sempre pede confirmação. Kits já inativos são ignorados.
const isConfirmOpen = computed({
  get: () => pendingIds.value.length > 0,
  set: (open) => { if (!open) pendingIds.value = [] },
})
const confirmTitle = computed(() =>
  pendingIds.value.length === 1 ? 'Desativar este kit?' : `Desativar ${pendingIds.value.length} kits?`,
)
const ehAtivo = (id) => store.kits.find((k) => k._id === id)?.ativo !== false
const ativosEntre = (ids) => ids.filter(ehAtivo)

function pedirDesativar(ids) {
  const ativos = ativosEntre(ids)
  if (ativos.length) pendingIds.value = ativos
  else toast.info('Os kits escolhidos já estão inativos.')
}

async function confirmarDesativar() {
  if (isDeactivating.value) return
  const ids = [...pendingIds.value]
  isDeactivating.value = true
  let desativados = 0
  let falhas = 0
  let motivo = ''
  try {
    for (const id of ids) {
      const res = await store.deleteKit(id)
      if (res.success) desativados += 1
      else { falhas += 1; motivo = motivo || res.error || '' }
    }
  } finally {
    isDeactivating.value = false
    pendingIds.value = []
  }
  if (desativados) toast.success(desativados === 1 ? '1 kit desativado.' : `${desativados} kits desativados.`)
  if (falhas) {
    toast.error(`Não foi possível desativar ${falhas === 1 ? '1 kit' : `${falhas} kits`}. ${motivo || 'Tente novamente em instantes.'}`)
  }
  selectedKeys.value = []
}

// Tira da seleção o que saiu da lista (outra página, recarga).
watch(() => store.kits, (kits) => {
  const ids = new Set(kits.map((k) => k._id))
  const mantidos = selectedKeys.value.filter((id) => ids.has(id))
  if (mantidos.length !== selectedKeys.value.length) selectedKeys.value = mantidos
})

const nomeProduto = (id) => store.produtos.find((p) => p._id === id)?.nome || id
const nomeProcedimento = (id) => procStore.procedures.find((p) => p._id === id)?.name || id

function irParaPagina(p) { page.value = p; carregar() }
</script>

<template>
  <div class="kits-page">
    <header class="page-header">
      <div class="header-text-container">
        <div class="title-row">
          <h1 class="title">Kits de Procedimento</h1>
          <div class="tooltip-container">
            <CircleHelp :size="20" class="help-icon" />
            <div class="tooltip-content">
              O kit é onde você junta todos os produtos necessários. Quando o procedimento é aplicado, o sistema já desconta automaticamente esses itens do estoque.
            </div>
          </div>
        </div>
        <p class="subtitle">Receitas de insumos por procedimento — usadas para sugestão FEFO.</p>
      </div>
      <AppButton v-if="can('estoque.edit')" variant="primary" @click="abrirNovo"><Plus :size="16" /> Novo Kit</AppButton>
    </header>

    <!-- Lista de kits -->
    <StockTableList
      v-model:selected-keys="selectedKeys"
      :selectable="can('estoque.edit')"
      :items="store.kits"
      selection-item-singular="kit"
      selection-item-plural="kits"
      :loading="store.loadingKits"
      :error="listError"
      :empty="store.kits.length === 0"
      empty-title="Nenhum kit cadastrado"
      :empty-text="can('estoque.edit') ? 'Crie kits para automatizar o consumo de estoque nos atendimentos.' : 'Nenhum kit foi cadastrado ainda.'"
      :columns="can('estoque.edit') ? 5 : 3"
      :page="page"
      :meta="store.kitsMeta"
      :limit="20"
      @retry="carregar"
      @page-change="irParaPagina"
    >
      <template v-if="can('estoque.edit')" #selection-actions="{ selectedKeys: keys, close }">
        <button type="button" class="dropdown-item delete" :disabled="!ativosEntre(keys).length" @click="close(); pedirDesativar(keys)">
          <Trash2 :size="14" />Desativar {{ keys.length === 1 ? 'kit' : 'kits' }}
        </button>
      </template>

      <template #default="{ isSelected, selectRow, selectAll, allSelected, someSelected }">
      <div class="table-container">
        <table>
          <caption class="sr-only">Kits de procedimento</caption>
          <thead>
            <tr>
              <th v-if="can('estoque.edit')" scope="col" class="selection-cell">
                <Checkbox
                  :model-value="someSelected ? 'indeterminate' : allSelected"
                  aria-label="Selecionar todos os kits"
                  @update:model-value="selectAll($event === true)"
                />
              </th>
              <th scope="col">Kit</th>
              <th scope="col" class="hide-mobile">Itens</th>
              <th scope="col">Status</th>
              <th v-if="can('estoque.edit')" scope="col" class="actions-header">Ações</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="kit in store.kits" :key="kit._id">
              <tr
                class="kit-row"
                :class="{ 'is-open': expandido === kit._id, 'kit-row--inativo': !kit.ativo, 'is-selected': isSelected(kit) }"
                tabindex="0"
                :aria-expanded="expandido === kit._id"
                @click="toggleExpandir(kit._id)"
                @keydown.enter.self="toggleExpandir(kit._id)"
                @keydown.space.self.prevent="toggleExpandir(kit._id)"
              >
                <td v-if="can('estoque.edit')" class="selection-cell" @click.stop>
                  <Checkbox :model-value="isSelected(kit)" :aria-label="`Selecionar ${kit.nome}`" @update:model-value="selectRow(kit, $event === true)" />
                </td>
                <td>
                  <div class="kit-header-left">
                    <div class="kit-icon"><Package :size="18" /></div>
                    <div class="kit-info">
                      <span class="kit-nome">{{ kit.nome }}</span>
                      <span class="kit-proc">{{ nomeProcedimento(kit.procedimentoId?._id || kit.procedimentoId) }}</span>
                      <!-- No celular a coluna Itens some e a contagem vem para cá. -->
                      <span class="kit-itens-count only-mobile">
                        {{ kit.itens?.length || 0 }} item(ns)
                        <component :is="expandido === kit._id ? ChevronUp : ChevronDown" :size="16" class="expand-icon" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </td>
                <td class="hide-mobile">
                  <span class="kit-itens-count">
                    {{ kit.itens?.length || 0 }} item(ns)
                    <ChevronUp v-if="expandido === kit._id" :size="16" class="expand-icon" aria-hidden="true" />
                    <ChevronDown v-else :size="16" class="expand-icon" aria-hidden="true" />
                  </span>
                </td>
                <td>
                  <span class="badge" :class="kit.ativo ? 'badge--ativo' : 'badge--inativo'">{{ kit.ativo ? 'Ativo' : 'Inativo' }}</span>
                </td>
                <td v-if="can('estoque.edit')" class="actions-cell" @click.stop>
                  <AppDropdownActions menu-width="180px">
                    <template #default="{ close }">
                      <button v-if="can('estoque.edit')" type="button" class="dropdown-item" @click.stop="close(); abrirEditar(kit)"><Pencil :size="14" />Editar</button>
                      <button v-if="kit.ativo && can('estoque.edit')" type="button" class="dropdown-item delete" @click.stop="close(); pedirDesativar([kit._id])"><Trash2 :size="14" />Desativar</button>
                    </template>
                  </AppDropdownActions>
                </td>
              </tr>

              <!-- Insumos do kit (expansível) -->
              <tr v-if="expandido === kit._id" class="kit-detail-row">
                <td colspan="5">
                  <div class="kit-itens" role="list" :aria-label="`Insumos do kit ${kit.nome}`">
                    <div class="kit-item kit-item--head" aria-hidden="true">
                      <span>Produto</span><span>Qtd. necessária</span><span>Unidade</span>
                    </div>
                    <div v-for="(item, idx) in kit.itens" :key="idx" class="kit-item" role="listitem">
                      <span class="nome-item">{{ item.nomeProduto || nomeProduto(item.produtoId?._id || item.produtoId) }}</span>
                      <span class="qtd-item">{{ item.quantidadePadrao }}</span>
                      <span class="txt-gray">{{ item.unidadeMedida || '—' }}</span>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      </template>
    </StockTableList>

    <AppConfirmDialog
      v-model="isConfirmOpen"
      :title="confirmTitle"
      description="Os kits não serão mais sugeridos em novos atendimentos. Os atendimentos já feitos não mudam."
      confirm-label="Desativar"
      :loading="isDeactivating"
      @confirm="confirmarDesativar"
    />

    <!-- Drawer -->
    <StepDrawer
      v-if="showDrawer"
      :title="kitForm._id ? 'Editar kit' : 'Novo kit'"
      :subtitle="kitForm._id ? 'Ajuste os insumos e quantidades deste kit.' : 'Crie um novo kit de procedimentos.'"
      :finish-label="kitForm._id ? 'Salvar' : 'Criar kit'"
      error-title="Não foi possível salvar."
      :loading="isSaving"
      :error="submitError"
      @finish="salvar"
      @close="fecharDrawer"
    >

      <div class="kit-form">
        <div class="field">
          <FormInput v-model="kitForm.nome" label="Nome do kit" required placeholder="Ex: Preenchimento Labial" :error="fieldErrors.nome || ''" @update:model-value="clearError('nome')" />
        </div>

        <div class="field">
          <label class="label">Procedimento <span class="req">*</span></label>
          <StyledSelect
            v-model="kitForm.procedimentoId"
            :options="procedimentoOptions"
            :error="!!fieldErrors.procedimentoId"
            @update:model-value="clearError('procedimentoId')"
          />
          <span v-if="fieldErrors.procedimentoId" class="error-msg" role="alert">{{ fieldErrors.procedimentoId }}</span>
        </div>

        <AppTextarea
          v-model="kitForm.descricao"
          label="Descrição"
          placeholder="Ex: quando usar este kit"
          :maxlength="500"
        />

        <div class="itens-section">
          <div class="itens-header">
            <span class="label">Insumos do kit <span class="req">*</span></span>
            <button class="btn-add-item" type="button" @click="adicionarItem"><Plus :size="14" /> Adicionar</button>
          </div>

          <div v-for="(item, idx) in kitForm.itens" :key="idx" class="item-block">
          <div class="item-row">
            <div class="item-input">
              <StyledSelect
                v-model="item.produtoId"
                :options="produtoOptions"
                :error="!!fieldErrors[`itens.${idx}.produtoId`]"
                @update:model-value="clearError(`itens.${idx}.produtoId`)"
              />
            </div>
            <input class="input qtd-input" :class="{ 'input--error': fieldErrors[`itens.${idx}.quantidadePadrao`] }" type="number" min="0.001" step="any" v-model.number="item.quantidadePadrao" placeholder="Qtd" aria-label="Quantidade" @input="clearError(`itens.${idx}.quantidadePadrao`)" />
            <button class="btn-remove" type="button" @click="removerItem(idx)" :disabled="kitForm.itens.length <= 1">
              <X :size="14" />
            </button>
          </div>
          <span v-if="itemError(idx)" class="error-msg" role="alert">{{ itemError(idx) }}</span>
          </div>
        </div>
      </div>

    </StepDrawer>
  </div>
</template>

<style scoped>
.kits-page { height: 100%; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
.page-header { flex-shrink: 0; display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:1rem; margin-bottom:1rem; }
.title { font-size:2rem; font-weight:700; margin-bottom:0.25rem; }
.subtitle { color:var(--cinza-texto); margin: 0; }

.header-text-container { display: flex; flex-direction: column; gap: 0.25rem; }
.title-row { display: flex; align-items: center; gap: 0.5rem; }

.tooltip-container { position: relative; cursor: help; display: flex; align-items: center; }
.help-icon { color: var(--ds-slate-400); transition: color 0.2s; }
.tooltip-container:hover .help-icon { color: var(--azul-principal); }

.tooltip-content {
  position: absolute;
  left: 0;
  top: calc(100% + 10px);
  background: var(--branco);
  color: var(--ds-slate-700);
  padding: 0.875rem 1rem;
  border-radius: 0.75rem;
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
  width: 280px;
  font-size: 0.85rem;
  line-height: 1.4;
  font-weight: 500;
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
  z-index: 100;
  border: 1px solid var(--ds-slate-200);
  pointer-events: none;
}

.tooltip-content::after {
  content: '';
  position: absolute;
  top: -12px;
  left: 15px;
  border-width: 6px;
  border-style: solid;
  border-color: transparent transparent var(--branco) transparent;
}

.tooltip-container:hover .tooltip-content {
  opacity: 1;
  visibility: visible;
}

@media (max-width: 600px) {
  .tooltip-content {
    left: -120px;
    width: 240px;
  }
  .tooltip-content::after {
    left: 135px;
  }
}

/* Tabela de kits (aparência base vem do StockTableList / AppTableList) */
.kit-row { cursor: pointer; }
.kit-row:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: -2px; }
.kit-row--inativo > td { opacity: .65; }
.kit-row.is-open > td, .kit-row.is-selected > td { background: var(--ds-slate-100); }
.selection-cell { width: 48px; padding-right: .5rem; }
thead .selection-cell { line-height: 0; }
.kit-header-left { display:flex; align-items:center; gap:.875rem; }
.kit-icon { width:40px; height:40px; background:var(--ds-brand-75); color:var(--azul-principal); border-radius:.625rem; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
.kit-info { display:flex; flex-direction:column; gap:.2rem; }
.kit-nome { font-weight:700; color:var(--ds-slate-900); font-size:.95rem; }
.kit-proc { font-size:.78rem; color:var(--ds-slate-500); }
.kit-itens-count { display:inline-flex; align-items:center; gap:.35rem; font-size:.8rem; color:var(--ds-slate-500); font-weight:600; }
.kit-itens-count.only-mobile { display:none; }
.expand-icon { color:var(--ds-slate-400); }
.actions-header { width: 80px; }

.badge { display:inline-flex; align-items:center; padding:.15rem .55rem; border-radius:999px; font-size:.68rem; font-weight:700; text-transform:uppercase; }
.badge--ativo { background:var(--ds-green-100); color:var(--ds-green-700); }
.badge--inativo { background:var(--ds-slate-100); color:var(--ds-slate-500); }

/* Insumos do kit (linha expandida) */
.kit-detail-row > td { padding: 0; background: var(--ds-slate-50); white-space: normal; }
.kit-itens { display:flex; flex-direction:column; padding:.5rem 1.25rem .75rem 5.5rem; min-width: 480px; }
.kit-item { display:grid; grid-template-columns: minmax(180px, 2fr) 1fr 1fr; gap:1rem; align-items:center; padding:.6rem 0; border-bottom:1px solid var(--ds-slate-200); font-size:.85rem; }
.kit-item:last-child { border-bottom:none; }
.kit-item--head { font-size:.75rem; font-weight:500; color:var(--ds-slate-500); padding-top:.25rem; }
.nome-item { font-weight:600; color:var(--ds-slate-700); }
.qtd-item { font-weight:700; color:var(--ds-violet-600); }
.txt-gray { color:var(--ds-slate-400); }
.sr-only { position:absolute; width:1px; height:1px; padding:0; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }

/* Drawer */

/* Kit form */
.kit-form { display:flex; flex-direction:column; gap:1.25rem; }
.field { display:flex; flex-direction:column; gap:.4rem; }
.label { font-size:.875rem; font-weight:600; color:var(--ds-slate-700); }
.req { color:var(--ds-red-500); }
.input { padding:.625rem .875rem; border:1.5px solid var(--ds-slate-200); border-radius:.75rem; font-size:.9rem; color:var(--ds-slate-900); background:var(--branco); outline:none; transition:border-color .2s; width:100%; }
.input:focus { border-color:var(--azul-principal); }

.itens-section { display:flex; flex-direction:column; gap:.6rem; }
.itens-header { display:flex; justify-content:space-between; align-items:center; }
.btn-add-item { display:inline-flex; align-items:center; gap:.3rem; padding:.3rem .75rem; border:1.5px solid var(--azul-principal); border-radius:.6rem; font-size:.8rem; font-weight:600; cursor:pointer; background:transparent; color:var(--azul-principal); }
.btn-add-item:hover { background:var(--ds-brand-75); }
.item-block { display:flex; flex-direction:column; gap:.3rem; }
.input--error { border-color:var(--ds-red-500); }
.error-msg { font-size:.8rem; color:var(--ds-red-600); }
.item-row { display:flex; gap:.5rem; align-items:center; }
.item-input { flex:1; }
.qtd-input { width:80px; flex-shrink:0; }
.btn-remove { background:none; border:1.5px solid var(--ds-slate-200); border-radius:.5rem; cursor:pointer; padding:.45rem .5rem; color:var(--ds-slate-500); display:flex; align-items:center; flex-shrink:0; }
.btn-remove:hover:not(:disabled) { background:var(--ds-red-100); border-color:var(--ds-red-300); color:var(--ds-red-600); }
.btn-remove:disabled { opacity:.35; cursor:not-allowed; }

@media (max-width: 768px) {
  .table-container .hide-mobile { display: none; }
  .kit-itens-count.only-mobile { display: inline-flex; }
  .kit-icon { display: none; }
  .kits-page .table-container th, .kits-page .table-container td { padding-left: .5rem; padding-right: .5rem; }
  .kits-page .table-container td { white-space: normal; }
  .kits-page .table-container .selection-cell { width: 40px; padding-left: 1rem; }
  .kits-page .table-container .actions-header { width: 56px; }
  .kits-page .table-container .kit-detail-row > td { padding: 0; }
  .kit-nome, .kit-proc, .nome-item { overflow-wrap: anywhere; hyphens: auto; }
  .kit-nome { font-size: .85rem; }
  .kit-itens { min-width: 0; padding: .5rem 1rem .75rem; }
  .kit-item { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr); gap: .5rem; }
}
</style>

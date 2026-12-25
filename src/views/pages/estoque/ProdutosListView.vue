<script setup>
import { usePermissions } from '@/composables/usePermissions'
import StockTableList from '@/components/estoque/StockTableList.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
// ProdutosListView.vue — Listagem de produtos do catálogo de estoque
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useEstoqueStore } from '@/stores/estoque'
import { useToast } from '@/lib/toast'
import { Plus, Package, Eye, Pencil, Trash2, SlidersHorizontal, Check, FlaskConical, Tag, AlertTriangle } from 'lucide-vue-next'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import EstoqueFormProduto from '@/components/estoque/EstoqueFormProduto.vue'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()

const store = useEstoqueStore()
const router = useRouter()
const toast = useToast()

// Filtros
const busca = ref('')
const categoriaSel = ref('')
const ativoSel = ref('')
const page = ref(1)
const listError = ref('')
const showDrawer = ref(false)
const isSaving = ref(false)
const submitError = ref('')
const produtoForm = ref(novoProdutoVazio())
const formProdutoRef = ref(null)

const categorias = ['Preenchimento', 'Toxina Botulínica', 'Skinbooster', 'Fio', 'Anestésico', 'Material cirúrgico', 'Descartáveis', 'Outros']

const ativoOptions = [
  { label: 'Todos os status', value: '' },
  { label: 'Ativo', value: 'true' },
  { label: 'Inativo', value: 'false' },
]

const categoriaOptions = [
  { label: 'Todas as categorias', value: '' },
  ...categorias.map(c => ({ label: c, value: c }))
]

function novoProdutoVazio() {
  return { nome: '', unidadeMedida: '', aceitaFracao: false, quantidadeMinima: 0, categoria: '', fabricante: '' }
}

onMounted(() => carregar())

async function carregar() {
  const params = { page: page.value, limit: 20 }
  if (busca.value)       params.busca     = busca.value
  if (categoriaSel.value) params.categoria = categoriaSel.value
  if (ativoSel.value !== '') params.ativo   = ativoSel.value
  listError.value = ''
  const result = await store.fetchProdutos(params)
  if (!result.success) listError.value = result.error || 'Não foi possível carregar os registros.'
}

function abrirNovo() {
  produtoForm.value = novoProdutoVazio()
  showDrawer.value = true
}

function abrirEditar(produto) {
  produtoForm.value = { ...produto }
  showDrawer.value = true
}

function fecharDrawer() {
  showDrawer.value = false
}

async function salvar() {
  if (isSaving.value) return
  submitError.value = ''
  if (formProdutoRef.value && !formProdutoRef.value.validate()) return
  isSaving.value = true
  try {
    const isEdit = !!produtoForm.value._id
    const result = isEdit
      ? await store.updateProduto(produtoForm.value._id, produtoForm.value)
      : await store.createProduto(produtoForm.value)

    if (result.success) {
      toast.success(isEdit ? 'Produto atualizado!' : 'Produto criado com sucesso!')
      fecharDrawer()
    } else if (result.fields) {
      formProdutoRef.value?.setErrors(result.fields)
    } else {
      submitError.value = result.error || 'O produto não foi salvo porque a conexão caiu. Tente de novo.'
    }
  } finally {
    isSaving.value = false
  }
}

// Exclusão: a primeira confirmação é simples; se o produto tem saldo ou kit ativo, a API explica o impacto
// e a pessoa confirma de novo já sabendo o que muda.
const produtoExcluir = ref(null)
const impactoExclusao = ref('')
const isDeleting = ref(false)
const isExcluirOpen = computed({
  get: () => Boolean(produtoExcluir.value),
  set: (open) => { if (!open) produtoExcluir.value = null },
})

function excluir(produto) {
  impactoExclusao.value = ''
  produtoExcluir.value = produto
}

async function confirmarExclusao() {
  if (isDeleting.value) return
  isDeleting.value = true
  try {
    const result = await store.deleteProduto(produtoExcluir.value._id, { confirmar: Boolean(impactoExclusao.value) })
    if (result.impacto && !impactoExclusao.value) {
      impactoExclusao.value = result.impacto
      return
    }
    produtoExcluir.value = null
    if (result.success) toast.success('Produto excluído.')
    else toast.error(result.error)
  } finally {
    isDeleting.value = false
  }
}

function verDetalhes(id) {
  router.push({ name: 'estoque-produto-detalhe', params: { id } })
}

function aplicarFiltros() {
  page.value = 1
  carregar()
}

function limparFiltros() {
  busca.value = ''
  categoriaSel.value = ''
  ativoSel.value = ''
  page.value = 1
  carregar()
}

const temFiltrosAtivos = computed(() => busca.value || categoriaSel.value || ativoSel.value !== '')

function irParaPagina(p) {
  page.value = p
  carregar()
}
</script>

<template>
  <div class="produtos-page">
    <!-- Header -->
    <header class="page-header">
      <div>
        <h1 class="title">Produtos</h1>
        <p class="subtitle">Catálogo de insumos cadastrados na clínica.</p>
      </div>
      <AppButton v-if="can('estoque.edit')" variant="primary" class="new-product" aria-label="Novo produto" @click="abrirNovo">
        <Plus :size="16" /><span>Novo Produto</span>
      </AppButton>
    </header>

    <AppConfirmDialog
      v-model="isExcluirOpen"
      :title="impactoExclusao ? 'Este produto está em uso' : `Excluir ${produtoExcluir?.nome || 'produto'}?`"
      :description="impactoExclusao || 'Ele não estará mais disponível para novos lotes.'"
      :confirm-label="impactoExclusao ? 'Excluir mesmo assim' : 'Excluir'"
      :loading="isDeleting"
      @confirm="confirmarExclusao"
    />

    <StockTableList :loading="store.loadingProdutos" :error="listError" :empty="store.produtos.length === 0" empty-title="Nenhum produto encontrado" :empty-text="temFiltrosAtivos ? 'Tente ajustar os filtros.' : (can('estoque.edit') ? 'Comece cadastrando o primeiro insumo.' : 'Nenhum insumo cadastrado ainda.')" :columns="6" :page="page" :meta="store.produtosMeta" :limit="20" @retry="carregar" @page-change="irParaPagina">
      <template #filters>
    <div class="filtros-bar ds-toolbar">
      <AppSearchInput
        v-model="busca"
        class="search-wrapper"
        placeholder="Buscar produto..."
        aria-label="Buscar produto"
        @enter="aplicarFiltros"
        @clear="aplicarFiltros"
      />

      <div style="width: 270px">
        <StyledSelect
          v-model="categoriaSel"
          :options="categoriaOptions"
          @update:modelValue="aplicarFiltros">
          <template #prefix><span class="select-prefix"><Tag :size="14" />Categoria:</span></template>
        </StyledSelect>
      </div>

      <div style="width: 220px">
        <StyledSelect
          v-model="ativoSel"
          :options="ativoOptions"
          @update:modelValue="aplicarFiltros">
          <template #prefix><span class="select-prefix"><Check :size="14" />Status:</span></template>
        </StyledSelect>
      </div>

      <AppButton variant="outline" size="lg" class="clear-filters" :disabled="!temFiltrosAtivos" @click="limparFiltros">Limpar</AppButton>
    </div>
      </template>
      <!-- Desktop -->
      <div class="table-container desktop-only">
        <table>
          <thead>
            <tr>
              <th><div class="th-content"><Package :size="14" /><span>Produto</span></div></th>
              <th><div class="th-content"><span>Unidade</span></div></th>
              <th><div class="th-content"><span>Categoria</span></div></th>
              <th><div class="th-content"><span>Estoque mínimo</span></div></th>
              <th><div class="th-content"><span>Status</span></div></th>
              <th class="actions-header"><div class="th-content"><SlidersHorizontal :size="14" /><span>Ações</span></div></th>
            </tr>
          </thead>
          <tbody>

              <tr v-for="p in store.produtos" :key="p._id" class="produto-row" @click="verDetalhes(p._id)">
                <td>
                  <div class="nome-wrapper">
                    <span class="nome">{{ p.nome }}</span>
                    <span v-if="p.fabricante" class="fabricante">{{ p.fabricante }}</span>
                  </div>
                </td>
                <td>
                  <span class="tag-unidade">
                    <FlaskConical :size="12" /> {{ p.unidadeMedida }}
                  </span>
                </td>
                <td>
                  <span v-if="p.categoria" class="tag-categoria">
                    <Tag :size="12" /> {{ p.categoria }}
                  </span>
                  <span v-else class="txt-gray">—</span>
                </td>
                <td>
                  <div class="alerta-minimo-card" v-if="p.quantidadeMinima != null">
                    <AlertTriangle :size="13" class="alerta-icon" />
                    <span>Min: {{ p.quantidadeMinima }}</span>
                  </div>
                  <span v-else class="txt-gray">—</span>
                </td>
                <td>
                  <span class="badge" :class="p.ativo !== false ? 'badge--ativo' : 'badge--inativo'">
                    {{ p.ativo !== false ? 'Ativo' : 'Inativo' }}
                  </span>
                </td>
                <td class="actions-cell" @click.stop>
                  <AppDropdownActions>
                    <template #default="{ close }">
                      <button
                        class="dropdown-item"
                        @click.stop="close(), verDetalhes(p._id)"
                      >
                        <Eye :size="14" />
                        Ver detalhes
                      </button>
                      <button
                        v-if="can('estoque.edit')"
                        class="dropdown-item"
                        @click.stop="close(), abrirEditar(p)"
                      >
                        <Pencil :size="14" />
                        Editar
                      </button>
                      <button
                        v-if="can('estoque.edit')"
                        class="dropdown-item delete"
                        @click.stop="close(), excluir(p)"
                      >
                        <Trash2 :size="14" />
                        Excluir
                      </button>
                    </template>
                  </AppDropdownActions>
                </td>
              </tr>

          </tbody>
        </table>
      </div>

      <!-- Mobile List -->
      <div class="mobile-list">

          <div class="mobile-grid">
            <div
              v-for="p in store.produtos" :key="p._id"
              class="produto-card"
              @click="verDetalhes(p._id)"
            >
              <div class="produto-card-header">
                <div class="nome-wrapper">
                  <span class="nome">{{ p.nome }}</span>
                  <span v-if="p.fabricante" class="fabricante">{{ p.fabricante }}</span>
                </div>
                <AppDropdownActions>
                  <template #default="{ close }">
                    <button
                      class="dropdown-item"
                      @click.stop="close(), verDetalhes(p._id)"
                    >
                      <Eye :size="14" />
                      Ver detalhes
                    </button>
                    <button
                      v-if="can('estoque.edit')"
                      class="dropdown-item"
                      @click.stop="close(), abrirEditar(p)"
                    >
                      <Pencil :size="14" />
                      Editar
                    </button>
                    <button
                      v-if="can('estoque.edit')"
                      class="dropdown-item delete"
                      @click.stop="close(), excluir(p)"
                    >
                      <Trash2 :size="14" />
                      Excluir
                    </button>
                  </template>
                </AppDropdownActions>
              </div>

              <div class="produto-card-tags">
                <span class="tag-unidade"><FlaskConical :size="12" /> {{ p.unidadeMedida }}</span>
                <span v-if="p.categoria" class="tag-categoria"><Tag :size="12" /> {{ p.categoria }}</span>
              </div>

              <div class="produto-card-footer" v-if="p.quantidadeMinima != null">
                <div class="alerta-minimo-card">
                  <AlertTriangle :size="14" class="alerta-icon" />
                  <span>Estoque Mín: {{ p.quantidadeMinima }}</span>
                </div>
                <span class="badge" :class="p.ativo !== false ? 'badge--ativo' : 'badge--inativo'">
                  {{ p.ativo !== false ? 'Ativo' : 'Inativo' }}
                </span>
              </div>
              <div class="produto-card-footer" v-else>
                <div class="spacer"></div>
                <span class="badge" :class="p.ativo !== false ? 'badge--ativo' : 'badge--inativo'">
                  {{ p.ativo !== false ? 'Ativo' : 'Inativo' }}
                </span>
              </div>
            </div>
          </div>

      </div>

    </StockTableList>

    <!-- Drawer de Formulário -->
    <StepDrawer
      v-if="showDrawer"
      :title="produtoForm._id ? 'Editar produto' : 'Novo produto'"
      :subtitle="produtoForm._id ? 'Ajuste detalhes e níveis de alerta deste item.' : 'Cadastre um novo item do catálogo.'"
      :finish-label="produtoForm._id ? 'Salvar' : 'Criar produto'"
      error-title="Não foi possível salvar."
      :loading="isSaving"
      :error="submitError"
      @finish="salvar"
      @close="fecharDrawer"
    >

      <EstoqueFormProduto ref="formProdutoRef" v-model="produtoForm" />

    </StepDrawer>
  </div>
</template>

<style scoped>
.produtos-page { height: 100%; min-height: 0; min-width: 0; display: flex; flex-direction: column; }

.page-header { flex-shrink: 0;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom:1rem;
}
.title { font-size: 2rem; font-weight: 700; margin-bottom: 0.25rem; }
.subtitle { color: var(--cinza-texto); }

/* Filtros */
.filtros-bar {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom:1rem;
}
.search-wrapper {
  flex: 1;
  min-width: 200px;
}

/* Table */

.table-container { overflow-x: auto; }

table { width: 100%; border-collapse: collapse; }
th, td {
  padding: 0.875rem 1.25rem;
  text-align: left;
  border-bottom: 1px solid var(--ds-slate-200);
  vertical-align: middle;
}
tbody tr:last-child td { border-bottom: none; }
th {
  background: var(--ds-slate-50);
  color: var(--cinza-texto);
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: .05em;
  font-weight: 600;
}
.th-content { display: flex; align-items: center; gap: 0.4rem; }
.actions-header { width: 80px; }
.actions-header .th-content { justify-content: flex-end; }

.produto-row { cursor: pointer; transition: background .15s; }
.produto-row:hover td { background: var(--ds-slate-50); }

.nome-wrapper { display: flex; flex-direction: column; gap: .2rem; }
.nome { font-weight: 600; color: var(--ds-slate-900); }
.fabricante { font-size: .78rem; color: var(--ds-slate-400); }
.txt-gray { color: var(--ds-slate-500); font-size: .875rem; }

.tag-unidade {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: .15rem .55rem;
  background: var(--ds-sky-100);
  color: var(--ds-sky-700);
  border-radius: .4rem;
  font-size: .72rem;
  font-weight: 700;
}

.tag-categoria {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  background: var(--ds-green-50);
  color: var(--ds-green-600);
  padding: .15rem .55rem;
  border-radius: .4rem;
  font-size: .72rem;
  font-weight: 700;
}

.alerta-minimo-card {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.35rem 0.65rem;
  background: var(--ds-orange-50);
  border: 1px solid var(--ds-orange-200);
  color: var(--ds-orange-700);
  border-radius: 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
}
.alerta-icon { color: var(--ds-orange-600); }

.badge {
  display: inline-flex;
  align-items: center;
  padding: .2rem .65rem;
  border-radius: 999px;
  font-size: .72rem;
  font-weight: 700;
  text-transform: uppercase;
}
.badge--ativo { background: var(--ds-green-100); color: var(--ds-green-700); }
.badge--inativo { background: var(--ds-slate-100); color: var(--ds-slate-500); }

/* Actions */
.actions-cell { text-align: right; }

/* Empty */

.btn-primary-sm {
  display: inline-flex; align-items: center; gap: .4rem;
  padding: .5rem 1.1rem; border-radius: .75rem; border: none;
  background: var(--azul-principal); color: var(--branco);
  font-size: .875rem; font-weight: 600; cursor: pointer;
}

/* Mobile */
.mobile-list { display: none; }
.mobile-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
}
.produto-card {
  display: flex; flex-direction: column; gap: 0.75rem;
  padding: 1.25rem;
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 1rem;
  box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  cursor: pointer;
  transition: box-shadow 0.2s, transform 0.2s;
}
.produto-card:hover {
  box-shadow: 0 4px 12px rgba(0,0,0,0.08);
  transform: translateY(-2px);
}
.produto-card-header {
  display: flex; justify-content: space-between; align-items: flex-start;
}
.produto-card-tags {
  display: flex; flex-wrap: wrap; gap: 0.5rem;
}
.produto-card-footer {
  display: flex; justify-content: space-between; align-items: center;
  margin-top: 0.5rem;
  padding-top: 0.75rem;
  border-top: 1px dashed var(--ds-slate-200);
}

/* Paginação */

/* Drawer */

/* Animations */
.fade-enter-active, .fade-leave-active { transition: opacity .15s, transform .15s; }
.fade-enter-from, .fade-leave-to { opacity:0; transform:translateY(-4px); }

@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }

@media (max-width: 768px) {
  .desktop-only { display: none; }
  .mobile-list { display: block; }
  .mobile-grid { padding: 0.5rem 0; }

  .filtros-bar { flex-direction: column; }
  .search-wrapper { min-width: 100%; }
}
.clear-filters { width: 88px; min-width: 88px; }
@media (max-width: 768px) {
  .title { font-size: 1.5rem; }
  .subtitle { font-size: .8125rem; }
  .page-header { flex-wrap: nowrap; align-items: center; }
  .new-product { width: 40px; padding: 0; flex-shrink: 0; }
  .new-product span { display: none; }
}
</style>

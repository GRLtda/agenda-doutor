<script setup>
// ProdutoDetailView.vue — Detalhes do produto com seus lotes
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEstoqueStore } from '@/stores/estoque'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import {
  ChevronLeft, Plus, Package, Layers, AlertTriangle,
  Trash2,
  FlaskConical, Tag, Building2, PieChart
} from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import EstoqueFormProduto from '@/components/estoque/EstoqueFormProduto.vue'
import EstoqueFormLote from '@/components/estoque/EstoqueFormLote.vue'
import EstoqueFormMovAdm from '@/components/estoque/EstoqueFormMovAdm.vue'
import EstoqueBadgeStatus from '@/components/estoque/EstoqueBadgeStatus.vue'
import StockTableList from '@/components/estoque/StockTableList.vue'

const route = useRoute()
const router = useRouter()
const store = useEstoqueStore()
const { can } = usePermissions()
const toast = useToast()

const produtoId = route.params.id

// Drawer state
const drawerAtivo = ref(null) // 'editar' | 'lote' | 'baixa'
const isSaving = ref(false)
const submitError = ref('')
const formProduto = ref({})
const formLote = ref(novoLote())
const formMovAdm = ref(novaMovAdm())

// Component template refs for validation
const formProdutoRef = ref(null)
const formLoteRef = ref(null)
const formMovAdmRef = ref(null)

function novoLote() {
  return { produtoId, numeroLote: '', dataValidade: '', saldoInicial: null, fornecedor: '', notaFiscal: '' }
}
function novaMovAdm() {
  return { produtoId, loteId: '', motivo: '', quantidade: null, observacao: '' }
}

onMounted(async () => {
  const [resProduto, resLotes] = await Promise.all([
    store.fetchProduto(produtoId),
    store.fetchLotes({ produtoId }),
  ])
  if (!resProduto.success) {
    toast.error('Produto não encontrado.')
    router.push({ name: 'estoque-produtos' })
    return
  }
  formProduto.value = { ...store.produtoAtual }
})

const produto = computed(() => store.produtoAtual)
const lotesAtivos = computed(() => store.lotes.filter((l) => l.status === 'ATIVO'))
const saldoTotal  = computed(() => store.lotes.reduce((sum, l) => sum + (l.saldoAtual || 0), 0))

function abrirEditar() {
  formProduto.value = { ...produto.value }
  submitError.value = ''
  drawerAtivo.value = 'editar'
}

function abrirNovoLote() {
  formLote.value = novoLote()
  submitError.value = ''
  drawerAtivo.value = 'lote'
}

function abrirBaixaAdm() {
  formMovAdm.value = novaMovAdm()
  submitError.value = ''
  drawerAtivo.value = 'baixa'
}

function fecharDrawer() {
  drawerAtivo.value = null
  submitError.value = ''
}

async function salvarProduto() {
  if (isSaving.value) return
  if (formProdutoRef.value && !formProdutoRef.value.validate()) {
    return
  }
  isSaving.value = true
  try {
    const res = await store.updateProduto(produto.value._id, formProduto.value)
    if (res.success) { toast.success('Produto atualizado!'); fecharDrawer() }
    else if (res.fields) formProdutoRef.value?.setErrors(res.fields)
    else submitError.value = res.error || 'O produto não foi salvo porque a conexão caiu. Tente de novo.'
  } finally {
    isSaving.value = false
  }
}

async function salvarLote() {
  if (isSaving.value) return
  if (formLoteRef.value && !formLoteRef.value.validate()) {
    return
  }
  isSaving.value = true
  try {
    const res = await store.createLote(formLote.value)
    if (res.success) {
      toast.success('Entrada de lote registrada!')
      await store.fetchLotes({ produtoId })
      fecharDrawer()
    } else if (res.fields) {
      formLoteRef.value?.setErrors(res.fields)
    } else {
      submitError.value = res.error || 'A entrada não foi registrada porque a conexão caiu. Tente de novo.'
    }
  } finally {
    isSaving.value = false
  }
}

async function salvarBaixaAdm() {
  if (isSaving.value) return
  if (formMovAdmRef.value && !formMovAdmRef.value.validate()) {
    return
  }
  isSaving.value = true
  try {
    const res = await store.registrarBaixaAdministrativa(formMovAdm.value)
    if (res.success) {
      toast.success('Baixa administrativa registrada!')
      await store.fetchLotes({ produtoId })
      fecharDrawer()
    } else if (res.fields) {
      formMovAdmRef.value?.setErrors(res.fields)
    } else {
      submitError.value = res.error || 'A baixa não foi registrada porque a conexão caiu. Tente de novo.'
    }
  } finally {
    isSaving.value = false
  }
}

async function descartar(loteId) {
  if (!confirm('Descartar este lote? O saldo restante será baixado.')) return
  const res = await store.descartarLote(loteId)
  if (res.success) toast.success('Lote descartado.')
  else toast.error(res.error)
}

function formatarData(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('pt-BR')
}
</script>

<template>
  <div class="produto-detail">
    <!-- Breadcrumb -->
    <div class="breadcrumb">
      <button class="btn-back" @click="router.push({ name: 'estoque-produtos' })">
        <ChevronLeft :size="18" /> Produtos
      </button>
      <span class="breadcrumb-sep">/</span>
      <span class="breadcrumb-current">{{ produto?.nome || '...' }}</span>
    </div>

    <!-- Skeleton inicial -->
    <template v-if="store.loadingProdutos && !produto">
      <div class="produto-header-skeleton">
        <div class="skeleton" style="width:40%;height:2rem;margin-bottom:.5rem"></div>
        <div class="skeleton" style="width:25%;height:1rem"></div>
      </div>
    </template>

    <template v-else-if="produto">
      <!-- Header do produto -->
      <div class="produto-header">
        <div class="produto-header-left">
          <div class="produto-icon-wrap">
            <Package :size="26" />
          </div>
          <div>
            <h1 class="produto-nome">{{ produto.nome }}</h1>
            <div class="produto-tags">
              <span class="tag-unidade"><FlaskConical :size="12" /> {{ produto.unidadeMedida }}</span>
              <span v-if="produto.categoria" class="tag-categoria"><Tag :size="12" /> {{ produto.categoria }}</span>
              <span v-if="produto.fabricante" class="tag-fabricante"><Building2 :size="12" /> {{ produto.fabricante }}</span>
              <span v-if="produto.aceitaFracao" class="tag-fracao"><PieChart :size="12" /> Aceita fração</span>
            </div>
          </div>
        </div>
        <div v-if="can('estoque.edit')" class="produto-header-actions">
          <button v-if="can('estoque.edit')" class="btn-secondary" @click="abrirEditar"><Package :size="15" /> Editar</button>
          <AppButton v-if="can('estoque.edit')" variant="primary" @click="abrirNovoLote"><Plus :size="15" /> Nova Entrada</AppButton>
        </div>
      </div>

      <!-- Cards de saldo -->
      <div class="saldo-cards">
        <div class="saldo-card">
          <span class="saldo-label">Saldo total</span>
          <span class="saldo-valor" :class="{ 'saldo--alerta': produto.quantidadeMinima && saldoTotal < produto.quantidadeMinima }">
            {{ saldoTotal }} {{ produto.unidadeMedida }}
          </span>
        </div>
        <div class="saldo-card">
          <span class="saldo-label">Estoque mínimo</span>
          <span class="saldo-valor">{{ produto.quantidadeMinima ?? '—' }} {{ produto.unidadeMedida }}</span>
        </div>
        <div class="saldo-card">
          <span class="saldo-label">Lotes ativos</span>
          <span class="saldo-valor">{{ lotesAtivos.length }}</span>
        </div>
        
        <!-- Alerta estoque mínimo formatado como saldo-card -->
        <div class="saldo-card saldo-card--danger" v-if="produto.quantidadeMinima && saldoTotal < produto.quantidadeMinima">
          <div class="saldo-card-danger-content">
            <AlertTriangle :size="24" class="icon-danger" />
            <div class="danger-texts">
              <span class="danger-title">Estoque Baixo</span>
              <span class="danger-desc">Recomenda-se nova entrada de mercadoria</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Tabela de Lotes -->
      <div class="section">
        <div class="section-header">
          <h2 class="section-title"><Layers :size="18" /> Lotes</h2>
          <div v-if="can('estoque.baixa') || can('estoque.edit')" class="section-actions">
            <button v-if="can('estoque.baixa')" class="btn-outline-sm" @click="abrirBaixaAdm">Baixa Administrativa</button>
            <button v-if="can('estoque.edit')" class="btn-primary-sm" @click="abrirNovoLote"><Plus :size="14" /> Nova Entrada</button>
          </div>
        </div>

        <StockTableList
          :loading="store.loadingLotes"
          :empty="store.lotes.length === 0"
          empty-title="Nenhum lote registrado"
          :empty-text="can('estoque.edit') ? 'Use Nova Entrada para registrar o primeiro lote deste produto.' : 'Ainda não há lotes para este produto.'"
          :columns="6"
        >
          <div class="table-container">
            <table>
              <thead>
                <tr>
                  <th>Nº Lote</th>
                  <th>Validade</th>
                  <th>Saldo atual</th>
                  <th>Fornecedor</th>
                  <th>Status</th>
                  <th class="actions-header">Ações</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="lote in store.lotes" :key="lote._id" class="lote-row">
                  <td class="lote-num">{{ lote.numeroLote }}</td>
                  <td :class="{ 'vencendo': lote.status === 'VENCIDO' }">{{ formatarData(lote.dataValidade) }}</td>
                  <td class="saldo-cel">{{ lote.saldoAtual }} {{ produto.unidadeMedida }}</td>
                  <td class="txt-gray">{{ lote.fornecedor || '—' }}</td>
                  <td><EstoqueBadgeStatus :status="lote.status" /></td>
                  <td class="actions-cel">
                    <button
                      v-if="lote.status === 'ATIVO' && can('estoque.edit')"
                      class="btn-discard"
                      title="Descartar lote"
                      @click="descartar(lote._id)"
                    >
                      <Trash2 :size="14" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </StockTableList>
      </div>
    </template>

    <!-- ─── Drawers ─── -->

    <!-- Editar produto -->
    <StepDrawer
      v-if="drawerAtivo === 'editar'"
      title="Editar produto"
      subtitle="Ajuste detalhes e níveis de alerta deste item."
      finish-label="Salvar"
      error-title="Não foi possível salvar."
      :loading="isSaving"
      :error="submitError"
      @finish="salvarProduto"
      @close="fecharDrawer"
    >
      <EstoqueFormProduto ref="formProdutoRef" v-model="formProduto" />
    </StepDrawer>

    <!-- Nova entrada de lote -->
    <StepDrawer
      v-if="drawerAtivo === 'lote'"
      title="Registrar entrada"
      subtitle="Adicione as informações de um novo lote recebido."
      finish-label="Registrar"
      error-title="Não foi possível salvar."
      :loading="isSaving"
      :error="submitError"
      @finish="salvarLote"
      @close="fecharDrawer"
    >
      <EstoqueFormLote ref="formLoteRef" v-model="formLote" :produtos="produto ? [produto] : []" />
    </StepDrawer>

    <!-- Baixa administrativa -->
    <StepDrawer
      v-if="drawerAtivo === 'baixa'"
      title="Baixa administrativa"
      subtitle="Registre retiradas por quebra, validade ou perdas."
      finish-label="Confirmar baixa"
      error-title="Não foi possível salvar."
      :loading="isSaving"
      :error="submitError"
      @finish="salvarBaixaAdm"
      @close="fecharDrawer"
    >
      <EstoqueFormMovAdm ref="formMovAdmRef" v-model="formMovAdm" :lotes="store.lotes.filter(l => l.status === 'ATIVO')" :produtos="produto ? [produto] : []" />
    </StepDrawer>
  </div>
</template>

<style scoped>
.produto-detail { padding: 0; }

.breadcrumb { display:flex; align-items:center; gap:.5rem; margin-bottom:1.5rem; }
.btn-back { display:inline-flex; align-items:center; gap:.25rem; background:none; border:none; cursor:pointer; color:var(--azul-principal); font-weight:600; font-size:.875rem; padding:.25rem; border-radius:.5rem; }
.btn-back:hover { background:var(--ds-brand-75); }
.breadcrumb-sep { color:var(--ds-slate-300); }
.breadcrumb-current { font-weight:600; color:var(--ds-slate-900); font-size:.875rem; }

.produto-header {
  display:flex; justify-content:space-between; align-items:center;
  flex-wrap:wrap; gap:1rem; margin-bottom:1.5rem;
  padding:1.5rem; background:var(--branco); border:1.5px solid var(--ds-slate-200); border-radius:1rem;
}
.produto-header-left { display:flex; align-items:center; gap:1rem; flex-wrap:wrap; }
.produto-icon-wrap {
  width:56px; height:56px; background:var(--ds-brand-75); color:var(--azul-principal);
  border-radius:.875rem; display:flex; align-items:center; justify-content:center; flex-shrink:0;
}
.produto-nome { font-size:1.5rem; font-weight:700; color:var(--ds-slate-900); margin:0 0 .5rem; }
.produto-tags { display:flex; flex-wrap:wrap; gap:.4rem; }
.tag-unidade { display:inline-flex; align-items:center; gap:.25rem; background:var(--ds-sky-100); color:var(--ds-sky-700); padding:.15rem .55rem; border-radius:.4rem; font-size:.72rem; font-weight:700; }
.tag-categoria { display:inline-flex; align-items:center; gap:.25rem; background:var(--ds-green-50); color:var(--ds-green-600); padding:.15rem .55rem; border-radius:.4rem; font-size:.72rem; font-weight:700; }
.tag-fabricante { display:inline-flex; align-items:center; gap:.25rem; background:var(--ds-slate-100); color:var(--ds-violet-600); padding:.15rem .55rem; border-radius:.4rem; font-size:.72rem; font-weight:700; }
.tag-fracao { display:inline-flex; align-items:center; gap:.25rem; background:var(--ds-yellow-100); color:var(--ds-amber-800); padding:.15rem .55rem; border-radius:.4rem; font-size:.72rem; font-weight:700; }
.produto-header-actions { display:flex; gap:.75rem; flex-wrap:wrap; }

.btn-secondary {
  display:inline-flex; align-items:center; gap:.4rem;
  padding:.5rem 1rem; border:1.5px solid var(--ds-slate-200); border-radius:.75rem;
  font-size:.875rem; font-weight:600; cursor:pointer; background:var(--branco); color:var(--ds-slate-700);
}
.btn-secondary:hover { background:var(--ds-slate-50); }

.saldo-cards { display:grid; grid-template-columns:repeat(auto-fill,minmax(200px,1fr)); gap:1rem; margin-bottom:1.25rem; }
.saldo-card {
  display:flex; flex-direction:column; gap:.35rem;
  padding:1.25rem; background:var(--branco); border:1.5px solid var(--ds-slate-200); border-radius:1rem;
}
.saldo-label { font-size:.78rem; color:var(--ds-slate-400); font-weight:600; text-transform:uppercase; letter-spacing:.04em; }
.saldo-valor { font-size:1.5rem; font-weight:800; color:var(--ds-slate-900); }
.saldo--alerta { color:var(--ds-red-600); }

.saldo-card--danger {
  background: var(--ds-orange-50);
  border-color: var(--ds-orange-200);
  flex-direction: row;
  align-items: center;
  padding: 1rem 1.25rem;
}
.saldo-card-danger-content {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.icon-danger {
  color: var(--ds-orange-600);
  flex-shrink: 0;
}
.danger-texts {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.danger-title {
  font-size: 0.82rem;
  font-weight: 800;
  color: var(--ds-orange-800);
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.danger-desc {
  font-size: 0.75rem;
  color: var(--ds-orange-700);
  font-weight: 500;
  line-height: 1.2;
}

.section-header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:.75rem; margin-bottom:1rem; }
.section-title { display:flex; align-items:center; gap:.5rem; font-size:1.1rem; font-weight:700; color:var(--ds-slate-900); margin:0; }
.section-actions { display:flex; gap:.5rem; flex-wrap:wrap; }
.btn-outline-sm {
  padding:.4rem .875rem; border:1.5px solid var(--ds-slate-200); border-radius:.65rem;
  font-size:.82rem; font-weight:600; cursor:pointer; background:var(--branco); color:var(--ds-slate-700);
}
.btn-outline-sm:hover { background:var(--ds-slate-50); }
.btn-primary-sm {
  display:inline-flex; align-items:center; gap:.35rem;
  padding:.4rem .875rem; border:none; border-radius:.65rem;
  font-size:.82rem; font-weight:600; cursor:pointer;
  background:var(--azul-principal); color:var(--branco);
}

.lote-num { font-weight:700; color:var(--ds-slate-900); }
.saldo-cel { font-weight:700; color:var(--ds-emerald-600); }
.txt-gray { color:var(--ds-slate-400); }
.vencendo { color:var(--ds-red-600); font-weight:600; }
.actions-cel { text-align:right; }
.btn-discard {
  background:none; border:1.5px solid var(--ds-red-300); border-radius:.5rem; cursor:pointer;
  padding:.35rem .5rem; color:var(--ds-red-600); display:inline-flex; align-items:center;
}
.btn-discard:hover { background:var(--ds-red-100); }

.skeleton { background:var(--ds-slate-200); border-radius:.4rem; animation:pulse 1.5s ease infinite; }
.produto-header-skeleton { padding: 1rem 0; }

@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }

/* A aparência da tabela (cabeçalho, linhas, rolagem) vem do StockTableList. */
.section :deep(table) { min-width: 540px; }

@media (max-width: 768px) {
  .btn-outline-sm, .btn-primary-sm { min-height: 44px; }
}
</style>

<script setup>
// Janelas do estoque num lugar só: produto, entrada, baixa, descartar lote e excluir produto.
// A tela chama pelo ref (`forms.entry(product)`) e recebe "changed" com { kind, id } quando algo foi salvo.
import { computed, ref } from 'vue'
import { useToast } from '@/lib/toast'
import { useEstoqueStore } from '@/stores/estoque'
import { discardLabel } from '@/utils/stock'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import EstoqueFormLote from './EstoqueFormLote.vue'
import EstoqueFormMovAdm from './EstoqueFormMovAdm.vue'
import EstoqueFormProduto from './EstoqueFormProduto.vue'

const props = defineProps({ products: { type: Array, required: true } }) // buildCatalog().products
const emit = defineEmits(['changed'])
const store = useEstoqueStore()
const toast = useToast()

const kind = ref('') // 'product', 'entry' ou 'withdraw'
const values = ref({})
const choices = ref([]) // produtos que a janela oferece
const form = ref(null)
const isSaving = ref(false)
const error = ref('')
const active = computed(() => props.products.filter(({ ativo }) => ativo !== false))
const lots = computed(() => choices.value.find(({ _id }) => _id === values.value.produtoId)?.lots.filter(({ stage }) => stage !== 'expired') || [])

function open(next, start, products = []) { kind.value = next; values.value = start; choices.value = products; error.value = '' }
const FIELDS = ['_id', 'nome', 'descricao', 'categoria', 'fabricante', 'unidadeMedida', 'aceitaFracao', 'quantidadeMinima', 'ativo']
const product = current => open('product', current
  ? Object.fromEntries(FIELDS.filter(field => current[field] !== undefined).map(field => [field, current[field]]))
  : { nome: '', unidadeMedida: '', aceitaFracao: false, quantidadeMinima: 0, categoria: '', fabricante: '' })
const entry = current => open('entry', { produtoId: current?._id || '', numeroLote: '', dataValidade: '', saldoInicial: null, fornecedor: '', notaFiscal: '' }, current ? [current] : active.value)
const withdraw = (current, lot) => open('withdraw', { produtoId: current._id, loteId: lot?._id || '', motivo: '', quantidade: null, observacao: '' }, [current])

const copy = computed(() => ({
  product: values.value._id
    ? { title: 'Editar produto', subtitle: 'Ajuste os dados e o mínimo em casa.', finish: 'Salvar', done: 'Produto atualizado!', failed: 'O produto não foi salvo' }
    : { title: 'Novo produto', subtitle: 'Cadastre um produto que a clínica usa.', finish: 'Criar produto', done: 'Produto criado com sucesso!', failed: 'O produto não foi salvo' },
  entry: { title: 'Registrar entrada', subtitle: 'Anote o lote que chegou.', finish: 'Registrar', done: 'Entrada registrada!', failed: 'A entrada não foi registrada' },
  withdraw: { title: 'Dar baixa', subtitle: 'Para o que saiu sem ser usado em paciente.', finish: 'Confirmar baixa', done: 'Baixa registrada!', failed: 'A baixa não foi registrada' },
})[kind.value])
const send = () => ({
  product: () => (values.value._id ? store.updateProduto(values.value._id, values.value) : store.createProduto(values.value)),
  entry: () => store.createLote(values.value),
  withdraw: () => store.registrarBaixaAdministrativa(values.value),
})[kind.value]()

async function save() {
  if (isSaving.value) return
  error.value = ''
  if (!form.value.validate()) return
  isSaving.value = true
  try {
    const result = await send()
    if (result.success) {
      const id = kind.value === 'product' ? result.data?._id : values.value.produtoId
      toast.success(copy.value.done)
      emit('changed', { kind: kind.value, id })
      kind.value = ''
    } else if (result.fields) form.value.setErrors(result.fields)
    else error.value = result.error || `${copy.value.failed} porque a conexão caiu. Tente de novo.`
  } finally { isSaving.value = false }
}

// ---- Descartar e excluir ---- Produto com saldo ou em kit: a API explica o impacto e a pergunta é feita de novo.
const asked = ref(null) // { lot } ou { product, impact }
const isAskOpen = ref(false)
const isLeaving = ref(false)
function ask(what) { asked.value = what; isAskOpen.value = true }
const question = computed(() => {
  const { lot, product: leaving, impact } = asked.value || {}
  if (lot) return { title: `Descartar o lote ${lot.numeroLote}?`, text: `${lot.product.nome}: ${discardLabel(lot)}. O descarte fica no Histórico de atividades e não aparece em Movimentações. Não dá para desfazer.`, button: 'Descartar' }
  if (impact) return { title: 'Este produto está em uso', text: impact, button: 'Excluir mesmo assim' }
  return { title: `Excluir ${leaving?.nome || 'produto'}?`, text: 'Ele não estará mais disponível para novos lotes.', button: 'Excluir' }
})
async function confirm() {
  if (isLeaving.value) return
  isLeaving.value = true
  try {
    const { lot, product: leaving, impact } = asked.value
    const result = lot ? await store.descartarLote(lot._id) : await store.deleteProduto(leaving._id, { confirmar: Boolean(impact) })
    if (result.impacto && !impact) { asked.value = { product: leaving, impact: result.impacto }; return }
    isAskOpen.value = false
    if (!result.success) { toast.error(result.error); return }
    toast.success(lot ? 'Lote descartado.' : 'Produto excluído.')
    emit('changed', lot ? { kind: 'discard', id: lot.product._id } : { kind: 'remove', id: leaving._id })
  } finally { isLeaving.value = false }
}
defineExpose({ product, entry, withdraw, discard: lot => ask({ lot }), remove: leaving => ask({ product: leaving, impact: '' }) })
</script>

<template>
  <StepDrawer v-if="kind" :title="copy.title" :subtitle="copy.subtitle" :finish-label="copy.finish" error-title="Não foi possível salvar." :loading="isSaving" :error="error" @finish="save" @close="kind = ''">
    <EstoqueFormProduto v-if="kind === 'product'" ref="form" v-model="values" />
    <EstoqueFormLote v-else-if="kind === 'entry'" ref="form" v-model="values" :produtos="choices" />
    <EstoqueFormMovAdm v-else ref="form" v-model="values" :lotes="lots" :produtos="choices" />
  </StepDrawer>
  <AppConfirmDialog v-model="isAskOpen" :title="question.title" :description="question.text" :confirm-label="question.button" :loading="isLeaving" @confirm="confirm" />
</template>

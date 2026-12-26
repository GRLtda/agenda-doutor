<script setup>
// Janela de criar e editar kit: nome, procedimento e os produtos com a quantidade. Etapas e rodapé vêm do padrão: docs/sidebar-etapas.md
import { computed, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import FormInput from '@/components/global/FormInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import { useToast } from '@/lib/toast'
import { useEstoqueStore } from '@/stores/estoque'
import { measureOf } from '@/utils/stock'
import AmountField from './AmountField.vue'

const props = defineProps({
  kit: { type: Object, default: null }, // vazio: kit novo
  products: { type: Array, required: true }, // buildCatalog().products
  procedures: { type: Array, required: true },
})
const emit = defineEmits(['saved', 'close'])
const store = useEstoqueStore()
const toast = useToast()

const idOf = value => value?._id || value || ''
const kitForm = ref(props.kit
  ? { _id: props.kit._id, nome: props.kit.nome, descricao: props.kit.descricao || '', procedimentoId: idOf(props.kit.procedimentoId), ativo: props.kit.ativo, itens: (props.kit.itens || []).map(item => ({ produtoId: idOf(item.produtoId), nomeProduto: item.nomeProduto, quantidadePadrao: item.quantidadePadrao || item.quantidade })) }
  : { nome: '', descricao: '', procedimentoId: '', ativo: true, itens: [{ produtoId: '', quantidadePadrao: 1 }] })
const isSaving = ref(false)
const submitError = ref('')
const fieldErrors = ref({})

const procedimentoOptions = computed(() => [{ label: 'Selecione...', value: '' }, ...props.procedures.map(({ name, _id }) => ({ label: name, value: _id }))])
// Item do kit que não está mais entre os produtos ativos continua com o nome salvo.
const produtoOptions = computed(() => {
  const options = props.products.filter(({ ativo }) => ativo !== false).map(({ _id, nome, unidadeMedida }) => ({ label: `${nome} (${measureOf(unidadeMedida, 1)})`, value: _id }))
  const known = new Set(options.map(({ value }) => value))
  for (const { produtoId, nomeProduto } of kitForm.value.itens) {
    if (produtoId && nomeProduto && !known.has(produtoId)) { known.add(produtoId); options.push({ label: nomeProduto, value: produtoId }) }
  }
  return [{ label: 'Produto...', value: '' }, ...options]
})

function adicionarItem() { kitForm.value.itens.push({ produtoId: '', quantidadePadrao: 1 }) }
function removerItem(idx) {
  kitForm.value.itens.splice(idx, 1)
  fieldErrors.value = {} // os erros dos itens são por posição
}
function validar() {
  const errors = {}
  if (!kitForm.value.nome?.trim()) errors.nome = 'Informe o nome do kit.'
  if (!kitForm.value.procedimentoId) errors.procedimentoId = 'Escolha o procedimento deste kit.'
  kitForm.value.itens.forEach((item, idx) => {
    const produto = props.products.find(({ _id }) => _id === item.produtoId)
    if (!item.produtoId) errors[`itens.${idx}.produtoId`] = 'Escolha o produto.'
    if (!(Number(item.quantidadePadrao) > 0)) errors[`itens.${idx}.quantidadePadrao`] = 'Informe uma quantidade maior que zero.'
    else if (produto?.aceitaFracao === false && !Number.isInteger(Number(item.quantidadePadrao))) errors[`itens.${idx}.quantidadePadrao`] = `"${produto.nome}" não aceita quantidade quebrada. Informe um número inteiro.`
  })
  return errors
}
const clearError = field => { delete fieldErrors.value[field] }
const itemError = idx => fieldErrors.value[`itens.${idx}.produtoId`] || fieldErrors.value[`itens.${idx}.quantidadePadrao`]

async function salvar() {
  if (isSaving.value) return
  submitError.value = ''
  fieldErrors.value = validar()
  if (Object.keys(fieldErrors.value).length) return
  isSaving.value = true
  try {
    const { _id, ...values } = kitForm.value
    const payload = { ...values, itens: values.itens.map(({ produtoId, quantidadePadrao }) => ({ produtoId, quantidadePadrao })) }
    const result = _id ? await store.updateKit(_id, payload) : await store.createKit(payload)
    if (result.success) {
      toast.success(_id ? 'Kit atualizado!' : 'Kit criado!')
      emit('saved', _id || result.data?._id)
    } else if (result.fields) fieldErrors.value = result.fields
    else submitError.value = result.error || 'O kit não foi salvo porque a conexão caiu. Tente de novo.'
  } finally { isSaving.value = false }
}
</script>

<template>
  <StepDrawer
    :title="kit ? 'Editar kit' : 'Novo kit'"
    :subtitle="kit ? 'Ajuste os produtos e as quantidades deste kit.' : 'Junte os produtos que um procedimento usa.'"
    :finish-label="kit ? 'Salvar' : 'Criar kit'"
    error-title="Não foi possível salvar." :loading="isSaving" :error="submitError" @finish="salvar" @close="$emit('close')"
  >
    <div class="stock-form">
      <FormInput v-model="kitForm.nome" label="Nome do kit" required placeholder="Ex: Preenchimento labial" :error="fieldErrors.nome || ''" @update:model-value="clearError('nome')" />
      <StyledSelect v-model="kitForm.procedimentoId" label="Procedimento" required :options="procedimentoOptions" :error="fieldErrors.procedimentoId" @update:model-value="clearError('procedimentoId')" />
      <AppTextarea v-model="kitForm.descricao" label="Descrição" placeholder="Ex: quando usar este kit" :maxlength="500" />
      <div class="field">
        <div class="items-title"><span class="label">O que vai dentro<span class="required">*</span></span><AppButton size="sm" variant="outline" @click="adicionarItem">Adicionar produto</AppButton></div>
        <div v-for="(item, idx) in kitForm.itens" :key="idx" class="field">
          <div class="item">
            <StyledSelect v-model="item.produtoId" aria-label="Produto" :options="produtoOptions" :error="Boolean(fieldErrors[`itens.${idx}.produtoId`])" @update:model-value="clearError(`itens.${idx}.produtoId`)" />
            <AmountField v-model="item.quantidadePadrao" class="amount" placeholder="Qtd." @update:model-value="clearError(`itens.${idx}.quantidadePadrao`)" />
            <AppButton size="sm" variant="ghost" class="remove" aria-label="Tirar este produto" title="Tirar" :disabled="kitForm.itens.length <= 1" @click="removerItem(idx)"><AnimatedIcon name="trash" :size="16" /></AppButton>
          </div>
          <span v-if="itemError(idx)" class="error" role="alert">{{ itemError(idx) }}</span>
        </div>
      </div>
    </div>
  </StepDrawer>
</template>

<style scoped src="./stockForm.css"></style>
<style scoped>
.items-title { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); }
.item { display: grid; grid-template-columns: minmax(0, 1fr) 88px 36px; align-items: center; gap: var(--ds-space-2); }
.remove { width: 36px; padding: 0; color: var(--ds-text-subtle); }
.remove:hover:not(:disabled) { color: var(--ds-red-600); }
</style>

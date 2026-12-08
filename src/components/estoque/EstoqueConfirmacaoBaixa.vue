<script setup>
// EstoqueConfirmacaoBaixa.vue — Modal de confirmação FEFO para médico
// Exibe sugestão de lotes antes de confirmar a baixa por atendimento
import { ref, computed } from 'vue'
import { CheckCircle, AlertTriangle, X, Loader } from 'lucide-vue-next'
import EstoqueBadgeStatus from './EstoqueBadgeStatus.vue'

const props = defineProps({
  sugestao: {
    type: Array, // item da sugestao: { produtoId, nomeProduto, quantidadeNecessaria, lotesSugeridos, saldoDisponivel, suficiente }
    required: true,
  },
  isLoading: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['confirm', 'cancel'])

const todosInsuficientes = computed(() =>
  props.sugestao.some((item) => !item.suficiente)
)

function confirmar() {
  emit('confirm', props.sugestao)
}

function cancelar() {
  emit('cancel')
}

function formatarData(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('pt-BR')
}
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="cancelar">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">

        <!-- Header -->
        <div class="modal-header">
          <div class="modal-header-text">
            <h2 id="modal-title" class="modal-title">Confirmar consumo de estoque</h2>
            <p class="modal-subtitle">Sugestão FEFO — lotes selecionados por ordem de vencimento</p>
          </div>
          <button class="close-btn" @click="cancelar" aria-label="Fechar">
            <X :size="20" />
          </button>
        </div>

        <!-- Corpo -->
        <div class="modal-body">
          <div v-if="todosInsuficientes" class="alert alert--warning">
            <AlertTriangle :size="18" />
            <p>Um ou mais produtos estão com estoque insuficiente. Revise antes de confirmar.</p>
          </div>

          <div v-for="item in sugestao" :key="item.produtoId" class="produto-item">
            <div class="produto-header">
              <span class="produto-nome">{{ item.nomeProduto }}</span>
              <div class="produto-meta">
                <span class="qtd-label">Necessário:</span>
                <span class="qtd-valor">{{ item.quantidadeNecessaria }}</span>
                <span class="saldo-label">Disponível:</span>
                <span class="saldo-valor" :class="{ 'saldo--insuficiente': !item.suficiente }">
                  {{ item.saldoDisponivel }}
                </span>
              </div>
            </div>

            <!-- Aviso de insuficiência -->
            <div v-if="!item.suficiente" class="insuf-badge">
              <AlertTriangle :size="13" />
              Estoque insuficiente para este item
            </div>

            <!-- Lotes sugeridos -->
            <div class="lotes-lista">
              <div
                v-for="(lote, idx) in item.lotesSugeridos"
                :key="lote.loteId"
                class="lote-row"
              >
                <div class="lote-info">
                  <span class="lote-num">{{ lote.numeroLote }}</span>
                  <span class="lote-data">Validade: {{ formatarData(lote.dataValidade) }}</span>
                </div>
                <div class="lote-debitado">
                  <span class="debitado-label">Débito:</span>
                  <span class="debitado-valor">{{ lote.quantidadeDebitada }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="modal-footer">
          <button class="btn btn--cancel" @click="cancelar" :disabled="isLoading">
            Cancelar
          </button>
          <button
            class="btn btn--confirm"
            @click="confirmar"
            :disabled="isLoading || todosInsuficientes"
          >
            <Loader v-if="isLoading" :size="16" class="spin" />
            <CheckCircle v-else :size="16" />
            {{ isLoading ? 'Registrando...' : 'Confirmar baixa' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.4);
  backdrop-filter: blur(2px);
  z-index: 9000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.modal {
  background: var(--branco);
  border-radius: 1.25rem;
  width: 100%;
  max-width: 540px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0,0,0,0.2);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 1.5rem;
  border-bottom: 1px solid var(--ds-slate-100);
}

.modal-title {
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--ds-slate-900);
  margin: 0 0 0.25rem;
}

.modal-subtitle {
  font-size: 0.8rem;
  color: var(--ds-slate-400);
  margin: 0;
}

.close-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 0.25rem;
  color: var(--ds-slate-500);
  border-radius: 0.5rem;
  display: flex;
  align-items: center;
}

.close-btn:hover { background: var(--ds-slate-100); }

.modal-body {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.alert {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  font-size: 0.84rem;
}

.alert--warning {
  background: var(--ds-amber-50);
  border: 1px solid var(--ds-amber-200);
  color: var(--ds-amber-800);
}

.alert p { margin: 0; }

.produto-item {
  border: 1px solid var(--ds-slate-200);
  border-radius: 1rem;
  overflow: hidden;
}

.produto-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 0.875rem 1rem;
  background: var(--ds-slate-50);
  flex-wrap: wrap;
  gap: 0.5rem;
}

.produto-nome {
  font-weight: 700;
  font-size: 0.95rem;
  color: var(--ds-slate-900);
}

.produto-meta {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.8rem;
}

.qtd-label, .saldo-label { color: var(--ds-slate-400); }
.qtd-valor {
  font-weight: 700;
  color: var(--ds-slate-900);
  background: var(--ds-slate-200);
  padding: 0.1rem 0.4rem;
  border-radius: 0.35rem;
}
.saldo-valor {
  font-weight: 700;
  color: var(--ds-emerald-600);
  background: var(--ds-emerald-100);
  padding: 0.1rem 0.4rem;
  border-radius: 0.35rem;
}
.saldo--insuficiente {
  color: var(--ds-red-600);
  background: var(--ds-red-100);
}

.insuf-badge {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.4rem 1rem;
  background: var(--ds-red-100);
  color: var(--ds-red-700);
  font-size: 0.78rem;
  font-weight: 600;
}

.lotes-lista {
  padding: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.lote-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 0.75rem;
  background: var(--branco);
  border: 1px solid var(--ds-slate-100);
  border-radius: 0.6rem;
  font-size: 0.82rem;
}

.lote-info {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.lote-num { font-weight: 700; color: var(--ds-slate-700); }
.lote-data { color: var(--ds-slate-400); font-size: 0.75rem; }

.lote-debitado {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}
.debitado-label { color: var(--ds-slate-400); }
.debitado-valor { font-weight: 700; color: var(--ds-violet-600); }

.modal-footer {
  padding: 1.25rem 1.5rem;
  border-top: 1px solid var(--ds-slate-100);
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 1.25rem;
  border-radius: 0.75rem;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  border: none;
  transition: all 0.15s ease;
}

.btn:disabled { opacity: 0.5; pointer-events: none; }

.btn--cancel {
  background: var(--ds-slate-100);
  color: var(--ds-slate-700);
}
.btn--cancel:hover { background: var(--ds-slate-200); }

.btn--confirm {
  background: var(--azul-principal);
  color: var(--branco);
}
.btn--confirm:hover { filter: brightness(1.1); }

@keyframes spin { to { transform: rotate(360deg); } }
.spin { animation: spin 0.8s linear infinite; }
</style>

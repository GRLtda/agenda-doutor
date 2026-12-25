<script setup>
import { toast } from 'vue-sonner'

function showDefaultToast() {
  toast('Toast do Sonner apareceu', {
    description: 'Esse e o componente Sonner do shadcn-vue em teste.',
  })
}

function showSuccessToast() {
  toast.success('Acao concluida', {
    description: 'O feedback visual esta funcionando.',
  })
}

function showErrorToast() {
  toast.error('O paciente não foi salvo', {
    description: 'Exemplo de toast de erro para comparacao.',
  })
}

function showActionToast() {
  toast('Paciente atualizado', {
    description: 'Voce pode adicionar uma acao no proprio toast.',
    action: {
      label: 'Desfazer',
      onClick: () => toast.info('Acao desfeita'),
    },
  })
}
</script>

<template>
  <main class="components-page">
    <section class="components-panel">
      <p class="eyebrow">Laboratorio de componentes</p>
      <h1>Sonner</h1>
      <p class="description">
        Pagina isolada para testar o toast do shadcn-vue sem adicionar nada na sidebar.
      </p>

      <div class="actions">
        <button type="button" class="test-button primary" @click="showDefaultToast">
          Mostrar toast
        </button>
        <button type="button" class="test-button" @click="showSuccessToast">
          Sucesso
        </button>
        <button type="button" class="test-button" @click="showErrorToast">
          Erro
        </button>
        <button type="button" class="test-button" @click="showActionToast">
          Com acao
        </button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.components-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 2rem;
  background:
    linear-gradient(135deg, rgba(59, 130, 246, 0.08), transparent 34%),
    linear-gradient(225deg, rgba(16, 185, 129, 0.1), transparent 38%),
    var(--ds-slate-50);
}

.components-panel {
  width: min(100%, 620px);
  padding: 2rem;
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 18px;
}

.eyebrow {
  margin: 0 0 0.75rem;
  color: var(--azul-principal);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

h1 {
  margin: 0;
  color: var(--ds-slate-900);
  font-size: clamp(2rem, 5vw, 3rem);
  line-height: 1;
}

.description {
  margin: 1rem 0 0;
  color: var(--ds-slate-500);
  font-size: 1rem;
  line-height: 1.6;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 1.75rem;
}

.test-button {
  min-height: 2.75rem;
  padding: 0 1rem;
  border: 1px solid var(--ds-slate-300);
  border-radius: 10px;
  background: var(--branco);
  color: var(--ds-slate-900);
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, color 0.18s ease;
}

.test-button:hover {
  border-color: var(--ds-slate-400);
  background: var(--ds-slate-50);
}

.test-button.primary {
  border-color: var(--azul-principal);
  background: var(--azul-principal);
  color: var(--branco);
}

.test-button.primary:hover {
  border-color: var(--ds-brand-700);
  background: var(--ds-brand-700);
}
</style>

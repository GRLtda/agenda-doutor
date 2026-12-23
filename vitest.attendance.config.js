import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// Tela de atendimento: sessão/minimizar, contrato de erros e widget.
// Documentação: docs/atendimento.md#testes
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'vue-toastification': fileURLToPath(new URL('./src/lib/sonnerToastification.js', import.meta.url)),
    },
  },
  test: { environment: 'jsdom', include: ['tests/attendance-*.spec.js', 'tests/records-api-v2.spec.js', 'tests/facial-plannings-api-v2.spec.js', 'tests/budgets-api-v2.spec.js', 'tests/budgets-ui.spec.js'], clearMocks: true },
})

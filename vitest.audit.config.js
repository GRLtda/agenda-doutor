import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// Auditoria: envelope do cliente e tela Histórico de Atividades.
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'vue-toastification': fileURLToPath(new URL('./src/lib/sonnerToastification.js', import.meta.url)),
    },
  },
  test: { environment: 'jsdom', include: ['tests/audit-api-envelope.spec.js', 'tests/audit-log-*.spec.js'], clearMocks: true },
})

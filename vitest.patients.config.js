import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// Cabeçalho das abas e tabelas dos detalhes do paciente.
// Documentação: docs/detalhes-paciente.md
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'vue-toastification': fileURLToPath(new URL('./src/lib/sonnerToastification.js', import.meta.url)),
    },
  },
  test: { environment: 'jsdom', include: ['tests/patient-tabs*.spec.js', 'tests/patient-records*.spec.js', 'tests/patients-api-v2.spec.js'], clearMocks: true },
})
